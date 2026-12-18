# Bug: Tether 0.2.0 shows "Sign in again." against Open WebUI 0.14.2 (403 confirm_device_login not handled)

| | |
|---|---|
| **Tether** | 0.2.0 (Windows x64, commit `fd70fc85`, released 2026-12-18 01:25:55 UTC) |
| **Open WebUI** | 0.14.2 (commit `e18db2e4`, released 2026-12-18 01:23:38 UTC), server at `https://ai.mrnet.work` behind Cloudflare, `features.tether: true`, `features.auth_sessions: true` |
| **Platform** | Windows 10 Pro 22H2 x64 (10.0.19045) |
| **Status** | Fixed locally in this fork: branch `main` @ `a58214a` (fix commit `cea78cd` on `fix/confirm-device-login`); verified with an unpacked production build |
| **Upstream issue/PR** | none yet — not filed against `open-webui/tether` |

## Summary

Tether 0.2.0 cannot complete its browser sign-in handshake against Open WebUI 0.14.2. Every attempt ends with the error **"Sign in again."** after the embedded WebUI page appears to sign in. Tether never stores a session credential, so no relay WebSocket to `/api/v1/tether/connect` is opened and the machine never appears in Open WebUI's machine list.

The cause is a server/client contract mismatch introduced by Open WebUI 0.14.2: the first `POST /api/v1/auths/sessions/{id}/authorize` call now returns `403 {"detail":{"code":"confirm_device_login","name":"<device>"}}`, and Tether 0.2.0 only recognises the string form `detail === "reauthentication_required"` as "show the confirmation window".

## Environment

- Tether 0.2.0, Windows x64, installed from GitHub release (product version 0.2.0.0)
- Open WebUI 0.14.2 — latest tag as of this report; no newer Tether than 0.2.0 exists
- Server reachable, `GET /api/config` returns `{ "features": { "tether": true, "auth_sessions": true } }` (verified against the live server)

## Steps to reproduce

1. Install Tether 0.2.0 on Windows.
2. Add / select a connection to an Open WebUI 0.14.2 server (`https://<host>`).
3. Sign in through Tether's embedded WebUI sign-in (password or SSO).

## Expected

- Sign-in completes; if the server wants device approval, the Tether **confirmation window** opens ("Sign in on a new device" / "Allow *<device>* to sign in as *<email>*?").
- After approving, Tether exchanges the code and stores a session credential.

## Actual

- The embedded page signs in fine, then Tether shows **"Sign in again."**
- `%APPDATA%\Tether\data\credentials.enc` stays at 33 bytes (an empty encrypted object, `{}`) — expected is a credential with a `sessionId` (in our test, 1166 bytes after the fix).
- No WebSocket from Tether to `/api/v1/tether/connect` is ever opened.
- No confirmation window ever appears.

Re-adding the connection, signing out/in, clearing profile data and restarting Tether make no difference.

## Root cause

### Tether 0.2.0's browser sign-in sequence

`src/main/sessions.ts`, `browserRequest()` (called from `signInWithBrowser()` around line 470):

```ts
private async browserRequest<T>(connection: Connection, sessionId?: string): Promise<T> {
  const path = sessionId ? 'sessions/' + encodeURIComponent(sessionId) + '/authorize' : ''
  const response = await connectionSession(connection).fetch(
    endpoint(connection.url, 'api/v1/auths/' + path),
    { method: sessionId ? 'POST' : 'GET', credentials: 'include', ... }
  )
  if (sessionId && response.status === 403) {
    const error = (await response.json().catch(() => null)) as { detail?: string } | null
    if (error?.detail === 'reauthentication_required') throw new ConfirmationRequired()
  }
  if (!response.ok) throw new RequestError(response.status)   // 403 -> "Sign in again."
  return response.json() as Promise<T>
}
```

- Only a 403 whose `detail` is the **string** `"reauthentication_required"` maps to `ConfirmationRequired`.
- `ConfirmationRequired` is what makes `signInWithBrowser()` open the 352×320 `BrowserWindow` at `/auth/sessions/{session_id}` so the user can approve the device (lines 481–515). That page's own script calls `confirmedPost('/auths/sessions/{id}/authorize', 'device')`, which handles `confirm_device_login` itself and retries with `?confirm=true`.
- Anything else falls through to `RequestError(403)` → the UI error **"Sign in again."** → no `exchange`, no credential, no relay.

### Open WebUI 0.14.2's `authorize` (`backend/open_webui/routers/sessions.py`)

```python
@router.post('/{session_id}/authorize')
async def authorize(session_id: UUID, request: Request, user=Depends(get_human_user), confirm: bool = False):
    ...
    if direct_login:
        ...
        if not confirm or intent.get('sid') != sid:
            raise HTTPException(403, {'code': 'confirm_device_login', 'name': row.data['name']})
    elif not confirm:
        raise HTTPException(403, {'code': 'confirm_device_login', 'name': row.data['name']})
    else:
        await confirm_session_proof(request, proof)
    ...
```

The first `authorize` call (no `?confirm=true`) therefore always returns `403` with an **object** `detail`: `{"detail": {"code": "confirm_device_login", "name": "<device name>"}}`. Tether's `detail === "reauthentication_required"` check does not match it.

Open WebUI's own frontend helper `confirmedPost()` in `src/lib/apis/auths/reauth.ts` does handle it:

```ts
const confirmDevice = action === 'device' && error?.detail?.code === 'confirm_device_login';
if (!confirmDevice && error?.detail !== 'reauthentication_required') return response;
```

So the Open WebUI confirmation page Tether opens for `ConfirmationRequired` would work — Tether just never recognises the 0.14.2 shape as a confirmation request.

## Regression timeline (verified from both repositories)

| Time (UTC) | Event |
|---|---|
| 2026-12-17 09:10 | **Open WebUI v0.14.1** tagged. `authorize` has no `confirm` parameter and returns the code directly. Works with Tether 0.2.0. |
| 2026-12-17 20:47–22:20 | Open WebUI `dev`: native-session rework. Commit `e55d2796` (21:50) adds `confirm_device_login` only for *direct* device logins; password logins still surface `reauthentication_required` from `confirm_session_proof()`, which Tether 0.2.0 handles. |
| 2026-12-17 22:15 | **Tether commit `f6060bc2`**: adds `ConfirmationRequired` in `browserRequest` for `detail === 'reauthentication_required'` — written against that dev state. |
| 2026-12-18 00:30 | **Open WebUI commit `072fc59f` / PR #36683** "fix: show which app is asking before a native sign-in completes" merged. Adds the `elif not confirm:` branch so **all** logins get `confirm_device_login` first; also updates Open WebUI's own `confirmedPost()`. |
| 2026-12-18 01:23 | Open WebUI **v0.14.2** tagged (`e18db2e4`, "Merge pull request #36687 … 0.14.2"). |
| 2026-12-18 01:25 | Tether **v0.2.0** released (`fd70fc85`). Its `browserRequest` has no knowledge of the object-shaped `detail`. |

Result: 0.14.1 + 0.2.0 works; 0.14.2 + 0.2.0 fails with "Sign in again.".

## Version compatibility

| Tether | Open WebUI | Works |
|---|---|---|
| 0.2.0 | 0.14.1 | yes |
| 0.2.0 | **0.14.2** | **no — this bug** |
| ≤ 0.1.16 | ≤ 0.14.1 (writes `localStorage.token`) | yes |
| ≤ 0.1.16 | 0.14.2 (no `localStorage.token`) | no (separate, older incompatibility) |

## Fix (implemented in this fork)

Commit `cea78cd` on branch `fix/confirm-device-login`, merged into `main` as `a58214a`. One file, `src/main/sessions.ts` (+11/−2):

```diff
     if (sessionId && response.status === 403) {
-      const error = (await response.json().catch(() => null)) as { detail?: string } | null
-      if (error?.detail === 'reauthentication_required') throw new ConfirmationRequired()
+      const error = (await response.json().catch(() => null)) as {
+        detail?: string | { code?: string }
+      } | null
+      const detail = error?.detail
+      // Open WebUI 0.14.2 asks for device approval with a detail object before
+      // the browser authorize call succeeds. Show the same confirmation window.
+      if (
+        detail === 'reauthentication_required' ||
+        (detail && typeof detail === 'object' && detail.code === 'confirm_device_login')
+      )
+        throw new ConfirmationRequired()
     }
```

Why this shape:

- **Backwards compatible**: the original string check is untouched, so older servers (0.14.1, any server still returning `reauthentication_required`) behave exactly as before.
- **Narrowed, no blind property access**: `detail` is typed `string | { code?: string }` and the object branch is guarded with `detail && typeof detail === 'object'` — the same idiom the repository already uses for untrusted payloads (e.g. `connections.ts:1069`, `sessions.ts:159`).
- **Throws `ConfirmationRequired`**, which routes through the existing UI path: `signInWithBrowser()` opens `/auth/sessions/{session_id}` in a 352×320 `BrowserWindow`; the Open WebUI page then runs its own `confirmedPost(..., 'device')` (it receives `confirm_device_login`, shows the device name, retries with `?confirm=true`), and Tether's callback receives the code and completes `/exchange`.
- **No server change needed**: Open WebUI 0.14.2 is behaving as designed (PR #36683 deliberately added the prompt for all logins). The fix belongs in Tether. Rolling the server back to 0.14.1 avoids the issue but loses the new approval prompt.

## Verification performed

All checks run against the committed blob (LF), with the repository's own tooling:

| Check | Result |
|---|---|
| `prettier --check src/main/sessions.ts` (repo `.prettierrc.yaml`) | pass |
| `eslint src/main/sessions.ts` (repo flat config) | 0 errors, 0 warnings |
| `npm run typecheck:node` (`tsc --noEmit -p tsconfig.node.json`) | exit 0 |
| `npm test` | exit 0 (no test files are tracked in the repo) |
| `npm run build` (typecheck + svelte-check + electron-vite) | exit 0; compiled `out/main/index.js` contains `detail.code === "confirm_device_login"` |

### End-to-end (live server, Windows)

1. Built an unpacked production app from fork `main`: `electron-builder --dir --win` → `dist\win-unpacked\`.
   - `resources\app.asar` contains the fixed condition; all 986 file-entry SHA-256 integrity hashes verify; the packaged `tether.exe` keeps the official electron-builder fuses (integrity validation enabled).
   - (Local build note: the native rebuild of `node-pty` was skipped with `--config.npmRebuild=false` because this machine has no MSVC build tools; `node-pty` 1.1.0 loads its N-API win32-x64 prebuilds at runtime. Code-signing of the installer was skipped too — neither is a source change.)
2. Stopped any other Tether instance, launched `dist\win-unpacked\tether.exe`:
   - `Tether started { version: '0.2.0', platform: 'win32' }`, no errors in stdout/stderr or `main.log`.
   - Main process holds established connections to `ai.mrnet.work` (172.67.165.253:443).
   - Open Terminal relay is active (`GET /api/config` 200, `GET /agents` 200, terminal WebSocket accepted).
3. Signed in through Tether against Open WebUI 0.14.2 (`https://ai.mrnet.work`):
   - the **confirmation window** opened ("Sign in on a new device") instead of "Sign in again.", and after approving,
   - `credentials.enc` grew from 33 bytes to **1166 bytes** (credential with `sessionId`),
   - `config.json` records the connection as selected, and the relay session is live (terminal tunnel `WebSocket /tunnel [accepted]`).

Observed before the fix on the same machine: `credentials.enc` stayed 33 bytes forever and Tether logged the sign-in failure ("Sign in again.").

## Workaround (until a fixed Tether is released)

- Pin the Open WebUI server to **v0.14.1** (`ghcr.io/open-webui/open-webui:v0.14.1`); back up the database first in case 0.14.2 migrated it. This loses PR #36683's device-approval prompt.
- Or build Tether from `main` of this fork (`dist\win-unpacked\tether.exe`) until the fix lands upstream.

## Additional context

- No existing issue or PR in `open-webui/tether` matches: searched `confirm_device_login`, `reauthentication_required`, `0.14.2`, `sign in again`, `device login` — no hits. Older "not connected" issues (`#31`, `#40`, `#56`) are different, pre-0.2.0 causes; `#82` is 0.2.0 but about a Linux home mount.
- Upstream latest at time of writing: Tether `main` = `fd70fc8` (v0.2.0, no commits since); Open WebUI latest release = v0.14.2.

## Related changes in this fork

- Branch `fix/confirm-device-login` — `cea78cd` "fix: handle confirm_device_login 403 in browser sign-in"
- Merge commit `a58214a` on `main`
- This document: `docs/bug-report-confirm-device-login.md`
