import { BrowserWindow, shell } from 'electron'
import { createServer, request as httpRequest } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { json } from 'node:stream/consumers'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import {
  belongsToConnection,
  endpoint,
  type AccessToken,
  type Connection
} from '../shared/connections'
import { Store, type Credential } from './store'
import { connectionSession, connectionTLS } from './network'
import { accessHeaders } from './access'

interface SessionResponse {
  session_id: string
  token: string
  expires_at: number
  refresh_token: string
  refresh_expires_at: number
}

export function confirmationPopup(connection: Connection, url: string): boolean {
  if (!belongsToConnection(url, connection.url)) return false
  const root = new URL(endpoint(connection.url, 'oauth/')).pathname
  const path = new URL(url).pathname
  return path.startsWith(root) && /^[a-zA-Z0-9_-]+\/reauth$/.test(path.slice(root.length))
}

class ConfirmationRequired extends Error {}

class RequestError extends Error {
  constructor(readonly status: number) {
    super(
      status === 401 || status === 403 ? 'Sign in again.' : 'WebUI request failed (' + status + ').'
    )
  }
}

export class Sessions {
  private pending = new Map<string, Promise<AccessToken | null>>()
  private versions = new Map<string, number>()
  private browsers = new Map<string, () => void>()
  private timer?: ReturnType<typeof setInterval>

  constructor(
    private store: Store,
    private changed: (id: string, access: AccessToken | null) => void,
    private failed: (id: string, message: string) => void
  ) {}

  private connection(id: string): Connection {
    const connection = this.store.connections.find((item) => item.id === id)
    if (!connection) throw new Error('Unknown connection')
    return connection
  }

  private async request<T>(
    id: string,
    path: string,
    token?: string,
    body?: unknown,
    method?: string
  ): Promise<T> {
    const connection = this.connection(id)
    // Chromium adds browser Fetch Metadata even to Session.fetch with cookies
    // omitted. Use the native transport for bearer operations, as the relay does.
    const url = new URL(endpoint(connection.url, path))
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const headers = await accessHeaders(connectionSession(connection), url.href, connection)
    const data = body === undefined ? undefined : JSON.stringify(body)
    return new Promise<T>((resolve, reject) => {
      const request = send(
        url,
        {
          ...connectionTLS(connection),
          method: method ?? (data === undefined ? 'GET' : 'POST'),
          headers: {
            ...headers,
            ...(token ? { Authorization: 'Bearer ' + token } : {}),
            ...(data === undefined
              ? {}
              : {
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(data)
                })
          },
          signal: AbortSignal.timeout(20000)
        },
        (response) => {
          const status = response.statusCode ?? 0
          if (status < 200 || status >= 300) {
            response.resume()
            reject(new RequestError(status))
            return
          }
          // Never include response contents (which can contain credentials) in errors.
          void json(response).then(
            (value) => resolve(value as T),
            () => reject(new Error('Invalid WebUI session response.'))
          )
        }
      )
      request.on('error', reject)
      request.end(data)
    })
  }

  private unchanged(id: string, version: number): void {
    this.connection(id)
    if ((this.versions.get(id) ?? 0) !== version) throw new Error('Login was cancelled')
  }

  private async accept(
    id: string,
    response: SessionResponse,
    userId: string,
    version: number,
    embedded = false
  ): Promise<AccessToken> {
    this.unchanged(id, version)
    if (
      !response.token ||
      !response.refresh_token ||
      !response.session_id ||
      !Number.isFinite(response.expires_at)
    ) {
      throw new Error('Invalid session response')
    }
    const previous = this.store.credentials[id]
    const credential: Credential = {
      userId,
      sessionId: response.session_id,
      token: response.token,
      expiresAt: response.expires_at,
      refreshToken: response.refresh_token,
      refreshExpiresAt: response.refresh_expires_at,
      embedded
    }
    this.store.credentials[id] = credential
    try {
      await this.store.saveCredentials()
    } catch (error) {
      // Keep the pending refresh recoverable if saving its replacement fails.
      if (this.store.credentials[id] === credential) {
        if (previous) this.store.credentials[id] = previous
        else delete this.store.credentials[id]
      }
      throw error
    }
    this.unchanged(id, version)
    const access = { token: response.token, expiresAt: response.expires_at }
    this.changed(id, access)
    return access
  }

  async signedIn(id: string, token: string): Promise<AccessToken> {
    if (typeof token !== 'string' || !token || token.length > 16384)
      throw new Error('Invalid token')
    const existing = this.store.credentials[id]
    if (existing?.token === token && existing.sessionId)
      return { token, expiresAt: existing.expiresAt }
    const version = this.versions.get(id) ?? 0
    const info = await this.request<{ id: string; role: string; expires_at: number | null }>(
      id,
      'api/v1/auths/',
      token
    )
    this.unchanged(id, version)
    if (!['user', 'admin'].includes(info.role)) throw new Error('Account approval is required.')
    if (existing && existing.userId !== info.id)
      throw new Error('Sign out before changing accounts.')
    const config = await this.request<{ features?: { auth_sessions?: boolean } }>(
      id,
      'api/config',
      token
    )
    this.unchanged(id, version)
    if (config.features?.auth_sessions) {
      const response = await this.request<SessionResponse>(id, 'api/v1/auths/sessions', token, {
        name: this.store.effectiveDeviceName
      })
      return this.accept(id, response, info.id, version)
    }
    this.store.credentials[id] = { userId: info.id, token, expiresAt: info.expires_at }
    await this.store.saveCredentials()
    this.unchanged(id, version)
    const access = { token, expiresAt: info.expires_at }
    this.changed(id, access)
    return access
  }

  refresh(id: string, force = false): Promise<AccessToken | null> {
    const pending = this.pending.get(id)
    if (pending) return pending
    const operation = this.renew(id, force).finally(() => {
      if (this.pending.get(id) === operation) this.pending.delete(id)
    })
    this.pending.set(id, operation)
    return operation
  }

  private async renew(id: string, force: boolean): Promise<AccessToken | null> {
    const current = this.store.credentials[id]
    if (!current) return null
    const version = this.versions.get(id) ?? 0
    try {
      // An upgraded server may reject the saved token before it can issue a session.
      if (!current.sessionId) return await this.signedIn(id, current.token)
      if (
        !force &&
        !current.refreshRequestId &&
        (current.expiresAt === null || current.expiresAt > Date.now() / 1000 + 90)
      ) {
        return { token: current.token, expiresAt: current.expiresAt }
      }
      if (!current.refreshToken) return { token: current.token, expiresAt: current.expiresAt }
      current.refreshRequestId ??= randomUUID()
      // Persist before sending so a restart can repeat the exact rotation request.
      await this.store.saveCredentials()
      this.unchanged(id, version)
      const response = await this.request<SessionResponse>(
        id,
        'api/v1/auths/sessions/refresh',
        undefined,
        {
          refresh_token: current.refreshToken,
          request_id: current.refreshRequestId
        }
      )
      return await this.accept(id, response, current.userId, version, current.embedded)
    } catch (error) {
      if (
        error instanceof RequestError &&
        [401, 403].includes(error.status) &&
        this.store.credentials[id] === current
      ) {
        this.unchanged(id, version)
        await this.signedOut(id, false)
      }
      throw error
    }
  }

  async signedOut(id: string, revoke = true): Promise<void> {
    const credential = this.store.credentials[id]
    this.versions.set(id, (this.versions.get(id) ?? 0) + 1)
    this.browsers.get(id)?.()
    this.pending.delete(id)
    delete this.store.credentials[id]
    this.changed(id, null)
    await this.store.saveCredentials()
    if (revoke && credential?.sessionId) {
      await this.request(
        id,
        'api/v1/auths/sessions/' + credential.sessionId,
        credential.token,
        undefined,
        'DELETE'
      ).catch(() => {
        this.failed(id, 'Signed out locally. WebUI was unavailable for session revocation.')
      })
    }
  }

  // Only a successful sign-in in this connection's own main frame can start
  // an embedded grant. Challenge and anonymous refresh responses set no session.
  watchSignIn(connection: Connection, guest: Electron.WebContents): void {
    const profile = guest.session
    const root = endpoint(connection.url, 'api/v1/auths/')
    const paths = new Set([
      'signin',
      'signup',
      'ldap',
      'mfa/verify',
      'mfa/enroll/confirm',
      'sessions/refresh/browser'
    ])
    profile.webRequest.onCompleted((details) => {
      if (
        guest.isDestroyed() ||
        details.webContentsId !== guest.id ||
        details.frame !== guest.mainFrame ||
        !belongsToConnection(guest.getURL(), connection.url) ||
        details.method !== 'POST' ||
        details.statusCode !== 200 ||
        !details.url.startsWith(root) ||
        !paths.has(details.url.slice(root.length)) ||
        (details.url === root + 'sessions/refresh/browser' &&
          this.store.credentials[connection.id]) ||
        this.browsers.has(connection.id)
      )
        return
      // Bound logins issue the access cookie only after the first successful
      // browser refresh. That response is already watched above.
      if (
        Object.entries(details.responseHeaders ?? {}).some(
          ([name, values]) =>
            name.toLowerCase() === 'x-webui-session-binding' && values.includes('required')
        )
      )
        return
      const version = this.versions.get(connection.id) ?? 0
      void this.signInWithBrowser(connection.id).catch((error) => {
        if (!guest.isDestroyed() && version === (this.versions.get(connection.id) ?? 0))
          this.failed(connection.id, String(error))
      })
    })
    guest.once('destroyed', () => profile.webRequest.onCompleted(null))
  }

  // The connection profile supplies HttpOnly cookies only for identity and approval.
  // The verifier and all native credentials stay in the main process.
  private async browserRequest<T>(connection: Connection, sessionId?: string): Promise<T> {
    const path = sessionId ? 'sessions/' + encodeURIComponent(sessionId) + '/authorize' : ''
    const response = await connectionSession(connection).fetch(
      endpoint(connection.url, 'api/v1/auths/' + path),
      {
        method: sessionId ? 'POST' : 'GET',
        credentials: 'include',
        headers: { Origin: new URL(connection.url).origin },
        redirect: 'error',
        cache: 'no-store',
        signal: AbortSignal.timeout(20000)
      }
    )
    if (sessionId && response.status === 403) {
      const error = (await response.json().catch(() => null)) as {
        detail?: string | { code?: string }
      } | null
      const detail = error?.detail
      // Open WebUI 0.14.2 asks for device approval with a detail object before
      // the browser authorize call succeeds. Show the same confirmation window.
      if (
        detail === 'reauthentication_required' ||
        (detail && typeof detail === 'object' && detail.code === 'confirm_device_login')
      )
        throw new ConfirmationRequired()
    }
    if (!response.ok) throw new RequestError(response.status)
    return response.json() as Promise<T>
  }

  async signInWithBrowser(id: string, provider?: string): Promise<boolean> {
    if (this.browsers.has(id)) throw new Error('Browser sign-in is already open.')
    const version = this.versions.get(id) ?? 0
    const connection = this.connection(id)
    const profile = connectionSession(connection)
    let embeddedUser: string | undefined
    if (provider === undefined) {
      const cookies = await profile.cookies.get({
        url: endpoint(connection.url, 'api/v1/auths/'),
        name: 'refresh_token',
        httpOnly: true
      })
      if (!cookies.length) return false
      // Transitional servers set HttpOnly cookies AND return a bearer to WebUI.
      // Their existing signedIn(token) bridge owns the login. Do not pair twice.
      const identity = await this.browserRequest<{ id: string; role: string; token?: string }>(
        connection
      )
      this.unchanged(id, version)
      if (identity.token || !identity.id || !['admin', 'user'].includes(identity.role)) return false
      const current = this.store.credentials[id]
      if (current) {
        if (current.userId === identity.id) return true
        await this.signedOut(id)
        throw new Error('Sign out before changing accounts.')
      }
      embeddedUser = identity.id
    }
    const config = await this.request<{
      features?: { auth_sessions?: boolean }
      oauth?: { providers?: Record<string, unknown> }
    }>(id, 'api/config')
    this.unchanged(id, version)
    // Keep embedded sign-in working when native sessions are disabled or unsupported.
    if (!config.features?.auth_sessions) return false
    if (provider !== undefined) {
      if (!Object.hasOwn(config.oauth?.providers ?? {}, provider))
        throw new Error('This WebUI does not support this sign-in provider.')
      if (
        Object.keys(connection.headers ?? {}).length > 0 ||
        (await accessHeaders(profile, endpoint(connection.url, 'api/config'), connection)).Cookie
      )
        return false
    }
    this.unchanged(id, version)
    if (this.browsers.has(id)) return false
    const verifier = randomBytes(32).toString('base64url')
    const state = randomBytes(32).toString('base64url')
    const path = '/callback/' + randomBytes(24).toString('base64url')
    const server = createServer()
    server.requestTimeout = 5000
    server.headersTimeout = 5000
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => {
        server.removeListener('error', reject)
        resolve()
      })
    })
    // Another login may have finished its own preflight while the port was binding.
    if (this.browsers.has(id)) {
      server.close()
      return false
    }
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Could not open sign-in callback')
    const redirectURI = 'http://127.0.0.1:' + address.port + path
    let confirmation: BrowserWindow | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const callback = new Promise<string>((resolve, reject) => {
        this.browsers.set(id, () => reject(new Error('Browser sign-in cancelled')))
        timer = setTimeout(() => reject(new Error('Browser sign-in timed out')), 600000)
        server.on('error', reject)
        let consumed = false
        server.on('request', (request, response) => {
          const url = new URL(request.url ?? '/', redirectURI)
          const returnedState = url.searchParams.get('state') ?? ''
          const code = url.searchParams.get('code')
          if (
            consumed ||
            request.method !== 'GET' ||
            url.pathname !== path ||
            Buffer.byteLength(returnedState) !== Buffer.byteLength(state) ||
            !timingSafeEqual(Buffer.from(returnedState), Buffer.from(state)) ||
            !code ||
            code.length > 8192
          ) {
            response.writeHead(400).end('Invalid sign-in callback.')
            return
          }
          consumed = true
          response.writeHead(200, {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'Content-Security-Policy': "default-src 'none'",
            'Referrer-Policy': 'no-referrer'
          })
          response.end('Return to Tether to finish signing in. You can close this tab.')
          resolve(code)
        })
      })
      // Attach a rejection handler before network setup, which can itself fail.
      void callback.catch(() => {})
      this.unchanged(id, version)
      const pending = await this.request<{ session_id: string }>(
        id,
        'api/v1/auths/sessions/requests',
        undefined,
        {
          name: this.store.effectiveDeviceName,
          redirect_uri: redirectURI,
          state,
          code_challenge: createHash('sha256').update(verifier).digest('base64url')
        }
      )
      this.unchanged(id, version)
      let code: string
      if (provider !== undefined) {
        await shell.openExternal(
          endpoint(connection.url, 'auth/sessions/' + encodeURIComponent(pending.session_id)) +
            '?provider=' +
            encodeURIComponent(provider)
        )
        code = await callback
      } else {
        try {
          const result = await this.browserRequest<{ redirect_uri: string }>(
            connection,
            pending.session_id
          )
          const redirect = new URL(result.redirect_uri)
          const value = redirect.searchParams.get('code')
          if (
            redirect.origin + redirect.pathname !== redirectURI ||
            redirect.username ||
            redirect.password ||
            redirect.hash ||
            redirect.searchParams.get('state') !== state ||
            !value ||
            value.length > 8192
          )
            throw new Error('Invalid WebUI sign-in callback.')
          code = value
        } catch (error) {
          if (!(error instanceof ConfirmationRequired)) throw error
          this.unchanged(id, version)
          // A restored browser can outlive the five-minute login window.
          // Resume this same PKCE request in its profile, without a native bridge.
          const webPreferences = {
            session: profile,
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            webviewTag: false
          }
          confirmation = new BrowserWindow({
            width: 352,
            height: 320,
            useContentSize: true,
            webPreferences
          })
          const cancel = this.browsers.get(id)
          if (cancel) confirmation.once('closed', cancel)
          confirmation.webContents.setWindowOpenHandler(({ url }) =>
            confirmationPopup(connection, url)
              ? { action: 'allow', overrideBrowserWindowOptions: { webPreferences } }
              : { action: 'deny' }
          )
          await confirmation.loadURL(
            endpoint(connection.url, 'auth/sessions/' + encodeURIComponent(pending.session_id))
          )
          code = await callback
        }
      }
      this.unchanged(id, version)
      const result = await this.request<SessionResponse>(
        id,
        'api/v1/auths/sessions/exchange',
        undefined,
        {
          session_id: pending.session_id,
          code,
          code_verifier: verifier,
          redirect_uri: redirectURI
        }
      )
      this.unchanged(id, version)
      const info = await this.request<{ id: string }>(id, 'api/v1/auths/', result.token)
      const existing = this.store.credentials[id]
      this.unchanged(id, version)
      if ((existing && existing.userId !== info.id) || (embeddedUser && embeddedUser !== info.id))
        throw new Error('Sign out before changing accounts.')
      await this.accept(id, result, info.id, version, provider === undefined)
      return true
    } finally {
      clearTimeout(timer)
      this.browsers.delete(id)
      if (confirmation && !confirmation.isDestroyed()) confirmation.destroy()
      server.closeAllConnections()
      server.close()
    }
  }

  start(): void {
    const renew = (): void => {
      for (const id of Object.keys(this.store.credentials)) {
        void this.refresh(id).catch(() =>
          this.failed(
            id,
            this.store.credentials[id]
              ? 'Could not renew the connection. Retrying.'
              : 'Sign in again.'
          )
        )
      }
    }
    renew()
    this.timer = setInterval(renew, 30000)
  }

  stop(): void {
    clearInterval(this.timer)
    for (const cancel of this.browsers.values()) cancel()
    for (const connection of this.store.connections) {
      this.versions.set(connection.id, (this.versions.get(connection.id) ?? 0) + 1)
    }
  }

  credential(id: string): Credential | undefined {
    return this.store.credentials[id]
  }
}
