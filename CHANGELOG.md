# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.2.0] - 2026-12-17

### Added

- **Sign in with Open WebUI 0.14.2.** When you sign in to Open WebUI in Tether, Open Terminal and your integrations now connect automatically after you finish any two-step verification. This works with the new sign-in system in 0.14.2 and with older versions of Open WebUI.
- **Approve this computer from Tether.** If Open WebUI restores an earlier sign-in and needs to verify your identity before connecting this computer, Tether opens a confirmation window. You can confirm with your password or your usual sign-in provider.

### Fixed

- **Sign in again after a server upgrade.** If Open WebUI rejects an old saved login, Tether clears it so you can sign in again. Tether keeps your saved login if the connection drops temporarily.
- **Premature “Sign in again” message.** Tether could ask you to sign in again while Open WebUI was still finishing your first sign-in. Tether now waits for that step to finish before connecting your computer.
- **Both Open Terminal restart buttons apply your file restrictions.** Previously, “Restart to apply” could discard your changes and leave Open Terminal running with unrestricted file access. Now both “Restart to apply” and “Apply and restart” save the “Restrict file access” switch, workspace folder, and network access setting.
- **Workspace errors appear below “Restrict file access”.** With restrictions turned on, both restart buttons stay disabled until you choose a folder. If Tether rejects the folder, it keeps your edits so you can correct them and try again.

## [0.1.16] - 2026-11-16

### Added

- **Use MCP tools from your computer in Open WebUI.** In Settings → Integrations → Tools, choose MCP and connect a server by its web address or launch an installed server with Local command (stdio). New tool connections default to Streamable HTTP and stay off until you enable them. Select the enabled server from Open WebUI's tools menu. This requires an Open WebUI version with Tether MCP support and external tools enabled. Local commands run with your account's access, outside Open Terminal's workspace sandbox. See the [MCP setup guide](docs/mcp.md) for examples.

### Changed

- **Add and edit connections in a separate dialog.** Models, tools, and terminals now have Save and Cancel controls instead of saving each field as you edit it. Tools offers both OpenAPI and MCP. Leave a key blank to keep it, or choose Remove saved key to clear it. Saving an MCP connection closes its current sessions; the next use starts a new connection.
- **Previously saved integrations must be added again.** Model, tool, and terminal connections saved under Settings → Integrations in 0.1.14 or 0.1.15 are not carried over to the new settings layout. Record their addresses and keys before upgrading, then add them again after the update.
- **Open Terminal startup errors show what failed.** Errors now identify Open Terminal or the sandbox check and include the available error details and recent output, with readable line breaks and text you can copy. Windows sandbox errors retain details that were previously replaced with only "Process exited with code 1". The remaining Windows sandbox startup failure is not yet confirmed resolved.

### Fixed

- **Tooltips no longer leave black fullscreen Spaces on macOS.** A tooltip could enter fullscreen alongside the main window and leave a black Space when it disappeared. Tooltip windows now stay out of fullscreen and Mission Control, addressing the remaining case reported after 0.1.15.

## [0.1.15] - 2026-11-15

### Fixed

- **Connect through gateways using custom headers.** Add headers under Advanced when creating or editing a WebUI connection.
- **Closing a fullscreen Mac window no longer leaves a black Space.** Tether exits fullscreen before hiding to the background or opening Spotlight. Spotlight itself cannot enter native fullscreen and stays out of Mission Control.
- **Windows sandbox sessions can find their launcher.** MXC executables and libraries are now installed outside the app archive, where the SDK can find and run them on both x64 and ARM64.

## [0.1.14] - 2026-11-13

### Added

- **Connect your own models, tools, and terminals.** Requires Open WebUI 0.13.4 or later. Settings → Integrations lets you add Ollama, LM Studio, other OpenAI-compatible model servers, OpenAPI tools, and Open Terminal servers running in Docker or on another computer. Enter a name, address, and optional key, then turn each connection on or off. Enabled connections are available to your connected Open WebUIs. Keys stay on your computer and are saved securely when secure storage is available.

### Fixed

- **Cloudflare sign-in no longer closes before login finishes.** Tether keeps the sign-in window open through Cloudflare's intermediate pages and preserves the login state needed to return from providers such as Microsoft Entra ID and Authentik.
- **Broken Open Terminal installations are repaired automatically.** Tether checks whether an existing installation can start and reinstalls missing or broken packages with fresh downloads. A failed repair is retried on the next start instead of being treated as complete. This addresses the reported Windows startup failures with Open Terminal 0.17.7 and earlier versions.
- **Open Terminal setup respects corporate network settings.** Python and Node downloads now use the system's network settings, including configured proxies, while honoring proxy environment variables and bypass rules. Python package installation also uses certificates trusted by the operating system.
- **Windows sandbox startup can find its installed files.** Fixed the missing-library error that prevented the workspace sandbox from starting in the installed Windows app, before it could check whether the device supports sandboxing.
- **Restarting a Linux launcher no longer triggers repeated logging error dialogs.** Installed builds keep writing log files without trying to write to a console that has closed.
- **Local connections recover sooner after sleep or screen unlock.** Tether checks whether the connection is still alive and reconnects when it has stopped responding.
- **Running several operations at once no longer disconnects everything when the connection gets busy.** Tether queues outgoing work and refuses only a new operation when the active-operation limit is reached. A missing message in one operation also leaves the others connected. Compatible Open WebUIs can now run up to 64 operations at once.

## [0.1.13] - 2026-11-09

### Added

- **Optional workspace sandbox for Open Terminal on macOS and supported Windows devices.** Settings → Open Terminal → Sandbox lets you choose one shared local workspace and apply it to new sessions. Sandboxed commands run offline by default; an optional Network access toggle permits outbound internet connections. Browser, desktop, and direct HTTP access remain disabled while Tether's WebUI connection stays available. Unsupported devices or failed containment checks leave Open Terminal stopped. See the [sandbox guide](docs/sandbox.md) for platform validation requirements and process-lifetime limitations.

## [0.1.12] - 2026-11-09

### Fixed

- **Spotlight text in light mode.** Typed text now appears dark on Spotlight's light background and light on its dark background, including when Tether's appearance differs from your computer's. Previously, text could stay white in light mode and become difficult to read.
- **Connection rejected after completing sign-in.** Tether now keeps the full sign-in session for the saved WebUI address when checking the connection, renewing sign-in, and connecting Open Terminal. This fixes cases where a server protected by Cloudflare Access and an additional login service such as Authentik sent Tether back to sign-in, then showed **WebUI redirects to a different address**, even though you had just signed in successfully.

## [0.1.11] - 2026-11-09

### Added

- **UI scale before sign-in.** Settings → General now includes a UI Scale control from 75% to 200%. It resizes Tether and embedded WebUI pages, including sign-in screens, and remembers your choice across restarts.

### Fixed

- **Automatic terminal connection after upgrading WebUI.** Tether now upgrades saved legacy logins when WebUI gains session support, allowing Open Terminal to connect without a factory reset or removing the connection. Temporary failures keep the saved login and retry automatically.

## [0.1.10] - 2026-11-08

### Fixed

- **Copying Open Terminal's address and key.** With **Allow HTTP access** enabled, **Copy URL and API key** now works when the bottom panel is showing the standalone local terminal because the selected WebUI connection has no running terminal of its own. Previously, the panel could show a working address while Copy reported **HTTP access is not running for this connection**. The button also stays disabled while Open Terminal starts or restarts and becomes available once it is running.

## [0.1.9] - 2026-11-08

### Added

- **Approve a certificate for your WebUI server.** When adding or editing a connection whose HTTPS certificate Tether does not recognize, you can now review its details and choose **Trust Certificate**. Tether remembers that approval for this saved connection and uses it when opening WebUI, signing in, and connecting Open Terminal. If the certificate changes, Tether asks you to edit the connection and review it again. Expired certificates and certificates for a different server address remain blocked.

### Fixed

- **Sign-in through Cloudflare Access.** Adding a WebUI address protected by Cloudflare Access now opens its sign-in window inside Tether and checks the address again after you finish. Tether keeps that Access sign-in available when opening WebUI, renewing your WebUI sign-in, and connecting Open Terminal. Cloudflare's sign-in redirects and pop-up windows can now complete instead of being rejected as an address change or stopping with **ERR_ABORTED**.

## [0.1.8] - 2026-11-07

### Added

- **Choose whether other apps can connect to Open Terminal directly.** In **Settings → Open Terminal**, turn on **Allow HTTP access** to make a connection address available. Choose **This computer** for local access or **All interfaces** to allow connections from other devices using your computer's network address. An API key is required, and these direct connections are not encrypted. Changing either setting automatically restarts Open Terminal and interrupts active sessions.
- **Copy Open Terminal connection details.** With HTTP access enabled, click **Copy URL and API key** to copy the address and key for the selected WebUI connection. Both change when Open Terminal restarts. When connecting from another device, replace `127.0.0.1` in the copied address with your computer's network address.

### Changed

- **The desktop app is now named Open WebUI Tether.** The installed app, shortcuts, window titles, menus, and About screen use the full name so it is easier to recognize on your computer.

- **Open Terminal runs without a direct connection address by default when supported.** Tether now uses a private local connection with newer Open Terminal versions, while your saved WebUI connections continue to work. Older versions automatically keep using an API-key-protected connection on this computer, even when **Allow HTTP access** is off. Settings shows when this fallback is active and explains that updating Open Terminal is required to turn off direct access.
- **Issue reports include your setup.** The GitHub issue form now requires your Tether version and platform, asks what happened and how to reproduce it, and automatically adds the version and platform to the issue title. Editing those fields updates the title too.
- **Open WebUI website link in About.** Click the **Open WebUI Inc.** copyright line in **Settings → About** to open **openwebui.com** in your browser.

## [0.1.7] - 2026-11-07

### Added

- **Send feedback from Settings.** Click **Send feedback** at the bottom of the Settings sidebar to open Tether's GitHub issue form in your browser. The button is available from every Settings tab and translated into all 16 supported languages.

### Changed

- **Simpler app and menu-bar icons.** Replaced the dense dotted artwork with a small grid of larger black and gray dots on a plain white background. Updated the Mac, Windows, and Linux app icons, along with the matching monochrome Mac menu-bar symbol and its Retina version.
- **Clearer Settings selection.** Inactive Settings items and the feedback button now use a slightly more muted color in light and dark mode, making the selected item and hover state stand out more.

## [0.1.6] - 2026-11-07

### Fixed

- **Terminal panel cannot close when zoomed in.** At zoom levels such as 120% or 150%, the WebUI page could cover the terminal panel's close button and other controls. Tether now keeps the page within the available space as you zoom or resize the window, leaving those controls visible and clickable.
- **Connection and sign-in failures with system proxies.** Checking a WebUI address, signing in, and renewing your sign-in now use the same network settings as Tether's built-in browser, including your system proxy. This fixes cases where Tether rejected a reachable WebUI address or could not start sign-in because those requests were taking a different network route.

## [0.1.5] - 2026-11-07

### Changed

- **New app icon.** Replaced the solid Open WebUI mark with a dotted version on a light dot-grid background. Updated the app icons for Mac, Windows, and Linux.

### Fixed

- **Mac menu-bar icon.** Tether now uses a simple monochrome symbol that adapts to light and dark menu bars, instead of shrinking the full app icon. Included a sharper version for Retina displays.
- **Connection name label.** Added a small gap between **Name** and **optional** when adding or editing a connection, so the two labels no longer run together.

## [0.1.4] - 2026-11-06

### Fixed

- **Broken WebUI addresses.** Adding or editing a connection now checks that the address is reachable and serves Open WebUI before saving it. Unreachable servers, broken redirects, and addresses pointing to another kind of website show an error. If a new address fails the check, your existing connection and sign-in are kept. Working local HTTP addresses are still supported.
- **Unexpected browser windows when opening a connection.** If a WebUI address redirects elsewhere, such as from `http://` to `https://`, Tether now asks you to edit the connection to use the final address instead of unexpectedly opening your browser.
- **Appearance resetting after restart.** Tether now keeps your saved light, dark, or automatic appearance when a connection opens. An older WebUI's previous appearance can no longer overwrite that choice during startup.
- **Installed agents not found when opening Tether from Finder.** Open Terminal now also looks in common installation folders for agent tools such as Codex, Claude Code, Cursor, and OpenCode, plus Homebrew-installed tools on Mac. This fixes cases where an installed agent or a program it needs could be found from a terminal but not from Tether. Agent chats require compatible Open Terminal and WebUI versions, with the agent installed and signed in on your computer.

## [0.1.3] - 2026-11-06

### Fixed

- **Sign-in on older WebUI versions.** Clicking a sign-in provider or opening a WebUI that signs in automatically no longer stops just because the server lacks Tether's browser sign-in support. Tether continues sign-in inside the app and keeps the same login session through redirects and pop-up windows. Servers that support browser sign-in still open your default browser. Some providers, including Google, may still refuse sign-in inside desktop apps.
- **Location lookups that stall message sending.** When location sharing is enabled in WebUI, Tether now stops waiting for a location after at most 10 seconds, including time spent waiting for permission. WebUI can then continue sending without a location. This timeout applies on Mac, Windows, and Linux; getting a location still depends on your system's location services.
- **Mac permission prompts.** Added the description macOS needs when Tether requests your location. Corrected how the app includes its camera, microphone, Documents, and Downloads permission descriptions so macOS can read them too.
- **Access from sign-in pages and embedded content.** Location access is now limited to the saved WebUI page. Sign-in popups, embedded pages, and pages outside the saved WebUI address cannot use that permission. Tether's app controls are also kept off external sign-in pages.

## [0.1.2] - 2026-11-05

### Changed

- **Fewer pauses during remote transfers.** Tether can now send more data before waiting for a reply from WebUI, helping large file transfers, terminal output, and browser images move faster on connections with noticeable delay. This requires a WebUI version that supports the change. Older WebUI versions keep the previous behavior and still connect normally.
- **Terminal input gets a turn during busy transfers.** File transfers, terminal traffic, and browser updates now take turns sending small pieces of data over the shared connection, so one large transfer does not send everything ahead of the others.
- **Downloads in the README.** Added direct download links for Mac, Windows, and Linux, plus a link to Snap and Flatpak packages. The README also links to the new manifesto explaining how Tether lets you reach your own computer from another device, and directs bug reports and ideas to GitHub issues.

### Fixed

- **Memory use when a remote connection falls behind.** Limited how much terminal and browser output Tether keeps waiting to send. If too much builds up, Tether closes the affected connection instead of continuing to collect output in memory.

## [0.1.1] - 2026-11-05

### Added

- **Chrome connection choice.** In **Settings → Open Terminal**, choose **Launch Chrome** for a separate browser profile or **Connect to running Chrome** to use your existing website logins. Connecting to running Chrome requires Open Terminal 0.16.3 or later. Enable remote debugging in Chrome and approve the connection when Chrome asks. Leave **Connection URL** blank to find Chrome automatically, or enter the address of the Chrome instance you want to use. Click **Restart to apply** after changing these settings.
- **Browser and desktop switches.** Turn WebUI's browser tools and Open Terminal's desktop viewing and control on or off separately under **Tools**. Desktop access requires a supported system. Click **Restart to apply** to apply either change.
- **File browsing starting folder.** Choose **Home directory**, **File system**, or **Custom folder** under **File browser starts at**. Use **Browse** to pick a custom folder. This changes where file browsing begins; it does not restrict which files or folders commands can access.
- **Terminal session limit.** Set the maximum number of terminal sessions Open Terminal can keep open at once. The field stays blank unless you set a limit, and clearing it restores Open Terminal's default.

### Changed

- **Open Terminal settings layout.** Common options now appear under **Tools** and **Files**, with the environment-variable editor tucked into a collapsed **Advanced** section. Changes in the regular controls and Advanced stay in sync both ways. **Restart to apply** remains visible when Advanced is closed.

### Fixed

- **Settings arrows and labels.** Aligned the Back arrow with its label and gave the browser and file-folder dropdown arrows their own space so they do not overlap the selected text.
- **Mac downloads.** Corrected Mac packaging so Intel and Apple silicon downloads are built separately.

## [0.1.0] - 2026-11-05

### Added

- **Spotlight for quick questions.** Press **Cmd+Shift+I** on macOS or **Ctrl+Shift+I** on Windows and Linux to open a small prompt window over your current app. Start typing immediately, choose one of your saved WebUI connections, and press Enter to send into a new chat. Tether opens that WebUI so you can continue the conversation. Change or disable the shortcut in Settings, or open Spotlight from the tray menu.
- **Screenshots and pasted images.** Drag across part of your screen in Spotlight to attach a screenshot, or paste an image from your clipboard. Preview and remove attachments before sending, with up to four images per prompt. On Linux with a screen picker, choose a screen first, then select the area to capture. Open Terminal is not required.
- **Clipboard text and saved Spotlight drafts.** Enable **Paste clipboard into Spotlight** in General settings to fill an empty prompt with copied text. Closing Spotlight keeps your unsent text, images, and chosen connection while Tether stays running. Failed or unconfirmed sends keep the draft too. Drag the prompt window to move it; Tether remembers its position.
- **Background notifications.** Get alerts when a chat finishes or fails, a calendar reminder is due, or a channel message arrives, even when the relevant saved connection is not open. Clicking an alert brings up its chat, channel, or calendar in the correct connection. Notifications work without Open Terminal installed and continue after you uninstall it. Keep Tether running and enable notifications in WebUI to receive them.
- **Screen sharing in WebUI calls.** Use WebUI's existing Screen Share control from inside Tether. The call panel shows a live preview and can attach a screenshot of your screen with each spoken turn.
- **Right-click menus.** Cut, copy, paste, undo, redo, and choose spelling corrections in text fields. Right-click a link to copy it or open it in your browser, or right-click an image to copy or save it.
- **Language selection.** Choose English, Arabic, Bulgarian, Dutch, French, German, Hebrew, Hindi, Italian, Japanese, Korean, Polish, Russian, Spanish, Simplified Chinese, or Traditional Chinese in General settings. Connection screens, Settings, Spotlight, and terminal controls use the selected language, with right-to-left layouts for Arabic and Hebrew.
- **Automatic-update control.** Turn **Automatic desktop updates** on or off in About to choose whether Tether downloads app updates automatically. You can still check for updates and download them manually when it is off. Open Terminal's update setting remains separate.

### Changed

- **Matching appearance in Tether and WebUI.** Changing Tether's light, dark, or automatic appearance also updates open, compatible WebUI connections. Changing the appearance in WebUI updates Tether's surrounding window, and switching connections follows that connection's appearance.
- **Remembered window size and position.** Tether reopens at its previous size and location, including whether it was maximized. If the monitor you used is disconnected, the window opens on an available display.

### Fixed

- **Browser startup through Tether.** Fixed a startup timing issue that could leave WebUI's browser panel blank or show an error when opening a browser on this computer.
- **Recovery after app crashes.** Tether reloads its main window if the app interface crashes. After a graphics crash, it tries one restart with fallback graphics settings and remembers those settings for later launches.

## [0.0.1] - 2026-11-05

### Added

- **Multiple Open WebUI connections.** Save your work and personal WebUI addresses and switch between them from the bottom bar. Each connection keeps its page open, so switching does not reload your chats or clear unfinished messages.
- **Separate accounts.** Sign into different accounts on the same WebUI address. Each saved connection keeps its own sign-in and browsing data.
- **Persistent sign-in.** Stay signed in across app restarts on compatible WebUI versions. Tether renews your sign-in automatically and retries interrupted renewals, including after restarting the app. Browser-based sign-in opens in your default browser and returns you to Tether.
- **Connection editing.** Rename a saved connection without interrupting its open page. Change its address to connect somewhere else, or remove it and sign out. Changing an address clears the previous sign-in.
- **Page controls.** Refresh the current WebUI or open it in your default browser. The title bar follows the page or chat you are viewing.
- **Optional local files and commands.** Install Open Terminal to let your connected WebUI accounts work on this computer. The first connection offers an install prompt with a **Not now** option. You can use WebUI without installing it and set it up later in Settings.
- **Access from another browser.** While Tether is running, sign into the same account on a compatible WebUI from another browser to use this computer's files and commands. You do not need to open incoming connections to your computer or configure your router. All signed-in, compatible WebUI connections remain connected when you switch tabs.
- **Computer names in WebUI.** Your terminal and new sign-in sessions use your computer's name. Set a custom device name in Settings, or leave it blank to use the name shown in the field.
- **Connection status.** The terminal indicator shows whether the selected WebUI is connected to this computer. It distinguishes **Connected to WebUI** from **Running locally · Not connected to WebUI**. Tether reconnects automatically when the connection drops and retries when WebUI does not yet support Tether.
- **Open Terminal setup and updates.** Install or update Open Terminal from Settings without installing Python yourself. Choose a specific Open Terminal version or use the latest, with optional updates at startup. Uninstalling stops local access and keeps your files and saved WebUI connections.
- **Starting folder.** Choose the folder Open Terminal uses for files and commands with a folder picker. Leaving it blank uses your user folder and shows that folder's path as a placeholder. Use **Restart to apply** after changing it.
- **Built-in terminal panel.** Open the bottom panel to read and copy Open Terminal output or run commands yourself in the **Shell** tab. Resize or collapse the panel without stopping the shell.
- **Background operation.** Keep Tether running when you close its window, start it minimized, and enable launch at login on macOS and Windows. Bring it forward from any app with **Cmd+Shift+T** on macOS or **Ctrl+Shift+T** on Windows and Linux. The shortcut can be changed or disabled.
- **Appearance and settings.** Choose light, dark, or system appearance and search Settings by name. The connection screen has slowly rotating chain artwork that pauses when the window is hidden and respects reduced-motion preferences.
- **App updates and release notes.** Check for Tether updates, see download progress, and restart to install from About. Click the version in the bottom bar to open About, then **Read changelog** to view release notes inside the app.
- **Factory reset.** Clear Tether's settings, saved connections, local sign-ins, and installed components after confirmation. Your hosted WebUI data and personal files are kept.
