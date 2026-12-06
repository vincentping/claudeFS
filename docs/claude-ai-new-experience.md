# claude.ai new experience: claudeFS tools never reach the model

- Status: **fixed in claudeFS 0.2.0** — verified on new- and classic-experience accounts (2026-11-05)
- Update 2026-12-06: a claude.ai update broke 0.2.0 again (page fails to load); see [Follow-up: Electron user agent check](#follow-up-electron-user-agent-check-2026-12-06). Fixed in claudeFS 0.3.0 and verified end to end.
- Affects: accounts moved to the claude.ai "new experience". What reliably tells it apart: the app_start bootstrap gates in the `claude_ai_hub_web_delivery` bundle (the `claude_ai_hub_backend` gate), and messages are sent through `PerformAction` instead of `/completion`. The UI strings that come with it call it "Chat and Cowork unified" / "New chat engine". On the one new-experience account tested, the new-chat page had no Chat / Cowork switch (the classic experience has one), but whether Chat and Cowork are actually merged there was not verified.
- Recorded: 2026-11-05
- Reported and tested by: Ahmet Soyköse (Türkiye)

## Symptoms

On an account with the new experience, everything looks normal on the extension side, but Claude never uses the tools:

- The `mcp-server-connected` handshake succeeds: `initialize` arrives (clientInfo `claude-ai`, with the `io.modelcontextprotocol/ui` extension), `tools/list` is called and returns all tools.
- claudeFS shows up in Customize > Connectors and in the chat toggle, and its tools are enabled in account settings (`enabled_mcp_tools` has every `local:claudeFS:*` set to `true`).
- No `tools/call` ever arrives. Claude says it only sees Claude Docs / the visualize server and that its connector list is empty.
- Messages are sent with `/claudeai-rpc/anthropic.bard.api.v1alpha.ConversationService/PerformAction` instead of `/completion`, and the request bodies are tiny (100–400 bytes) with no tool names in them.

On an old-experience account the same extension version works (`[COMPLETION] ... mode=legacy`, then `tool_approval_gate`, then `tools/call`).

## Root cause

The new frontend can forward local MCP tools to the model. The send-message action inside `PerformActionRequest` (its `action` oneof) has a repeated `client_tools` field (`ClientToolDeclaration`, field 16), and the declaration builder includes local tools marked `hostedBy: "desktop"`, which is how tools registered through `mcp-server-connected` are stored.

But the caller only does this when it believes the page is running inside the Claude desktop app. Simplified:

```js
const o = isDesktopApp();                 // xn() in the 2026-11-05 build
const p = servedByThisComputer || linksThisComputer || servedByLinkedComputer;
const h = o && !p;
// ...
buildDeclarations(state, {
  ...,
  ...(h ? {} : { omitServer: () => true })   // not desktop: drop every local server
});
```

`isDesktopApp()` requires both:

1. `navigator.userAgent` matches `/claude(nest|gov)?\/([^ ]+)/i`, i.e. contains a `Claude/x.y.z` token
2. `window.claudeAppBindings` exists

The result is cached per page load. In a normal browser tab the first check fails, so every local server is filtered out and the request goes out with no tools. Defining only a `claudeAppBindings` stub from DevTools is not enough: the user agent check still fails, and it runs too late anyway.

This is a client-side gate. The server accepts `client_tools` from a browser tab once the page passes it (the HTTP `User-Agent` header is not changed by the shim); confirmed in testing.

## Fix (claudeFS 0.2.0)

claudeFS already impersonates the desktop shell's `mcp-server-connected` handshake. 0.2.0 extends that to the environment check with `src/adapters/claude/desktop-shim.js` (MAIN world, `document_start`, before claude.ai's scripts):

- appends ` Claude/<version>` to `navigator.userAgent` (skipped if a Claude token is already there)
- installs a no-op `window.claudeAppBindings` with `registerBinding` / `unregisterBinding` (skipped if the real one exists)
- leaves sign-in pages alone (`/login`, `/logout`, `/magic-link`, `/sso-callback`, `/oauth`, `/onboarding`, `/verify`, `/invites`): with a desktop user agent the login page switches to the "Claude for Windows" desktop sign-in flow, which can't be completed in a tab. Since the desktop check is made once per page load, the shim reloads the page once when the address leaves those pages without a full reload, so it applies after signing in.
- `localStorage.setItem('claudefs.desktopShim', 'off')` disables it; `claudefs.desktopShimVersion` overrides the version

It runs on every claude.ai page, for both the new and the classic experience. Telling them apart is possible only after app_start has loaded, which is too late for the check, so it would need a remembered flag plus a reload; since the classic experience showed no meaningful side effects (below), it was kept simple.

### Reported version

claude.ai shows a hard "Upgrade your app" wall to a desktop user agent whose version falls in a range disabled by the remote config `nest_version_info` (GrowthBook key `3659052604`, checked by `Ns()` in the main bundle; it was not present in the 2026-11-04 bootstrap). It exists to retire old desktop builds, so it only blocks versions below a floor. Measured on 2026-11-05: `0.1.0`, `0.1.9` and `0.2.0` are blocked; `0.3.0` and everything above it that was tried (up to `1.0.0`) pass, so the disabled range is effectively `<0.3.0`.

The shim reports `0.383.0`: a value well above that floor and the one the tools were verified with. It is not a real desktop app version (an earlier note claimed it came from app_start; it is actually the `lucide-react` version mentioned in a system prompt there). If the wall comes back after a claude.ai update, raise the default, or override at runtime with `localStorage.setItem('claudefs.desktopShimVersion', '…')`.

### Diagnostics

`src/adapters/claude/debug.js` is off by default. To collect a report: run `localStorage.setItem('claudefs.debug', 'on')` in the console on claude.ai, reload, reproduce the problem, then run `claudefsDebug()`. The report covers the shim state, detected experience, handshake, MCP call counts, and PerformAction body sizes. It records no chat or file content and is never sent anywhere.

To tell whether the tools reached the model, look at the `tools/call` count and at the size of the PerformAction request for the first message: several KB with the tools, a few hundred bytes without. Until 2026-12-06 the report also counted claudeFS tool names found in the request body. That was removed: claude.ai now gzips the tool declarations when they are 8 KB or larger and the browser has `CompressionStream`, so the names are no longer readable in the body and the count was always 0 even when the tools worked.

### Side effects and limits

- The page treats itself as the desktop app. Observed: a `cmdK` desktop binding is registered, and two small unlabeled web-only controls on the new-chat page no longer show. No device-verification, "Trusted folders" or upgrade screens appeared.
- The Chat / Cowork switch and "Chats and tasks" exist on plain claude.ai too; they are not caused by the shim.
- claudeFS works in **Chat** mode only. Cowork tasks run in Anthropic's cloud, where the browser's local folder isn't reachable, with or without the shim.
- It depends on claude.ai internals and can break with any frontend update, including a future bump to the minimum version behind the upgrade wall.

## Follow-up: Electron user agent check (2026-12-06)

**Symptoms.** With claudeFS 0.2.0 enabled, claude.ai shows "Couldn't load this page. Reload the page to continue." about 3 seconds after loading, the sidebar never appears, and the claudeFS panel stays on "Waiting for claude.ai…". With the shim switched off (`claudefs.desktopShim` = `off`) the page loads normally, but the handshake times out on all 5 attempts: the chunk that listens for `mcp-server-connected` is only loaded in desktop mode. Seen on a new-experience account in Chrome 158.

**Root cause.** The shell now refuses to start when `claudeAppBindings` exists but the user agent has no ` Electron/` token. In the 2026-12-06 build (`shared-981-B-kHVDV6.js`):

```js
HH = "claudeAppBindings" in globalThis && navigator.userAgent.includes(" Electron/");
y8 = () => /* … */ "claudeAppBindings" in window && !HH /* … */;
// shared-960: YS.visits || (y8() ? YS.refuse() : …)
```

`YS.refuse()` leads to the "Couldn't load this page" toast. 0.2.0 added only `Claude/0.383.0`, so it hit this check.

Ruled out:

- The reported version: `1.0.0`, `1.5000.0` and `99.0.0` fail the same way, so this is not the upgrade wall.
- The `Claude/` token alone: with the token and no `claudeAppBindings` the page loads, but nothing answers the handshake.
- Window focus: giving the page focus and pointer input changes nothing.

**Fix.** The shim appends ` Claude/<version> Electron/37.0.0` to `navigator.userAgent`. claude.ai was only seen to test for the ` Electron/` substring; `37.0.0` is the value the fix was tried with, not a checked requirement. The `claudeAppBindings` stub is unchanged. The frontend now also reads `claudeAppBindings.window` and `claudeAppBindings.listMcpServers`, and one code path returns early unless `listMcpServers` and `connectToMcpServer` both exist, but the handshake succeeded without them.

**Verified so far** (by injecting the new user agent and the 0.2.0 stub into the page, extension shim off): the page loads, the handshake succeeds on the second attempt, and `initialize` and `tools/list` each arrive once. Appending the tokens at the end and inserting them in the real desktop order (`Claude/x Chrome/y Electron/z Safari/…`) both work.

**End-to-end test (2026-12-06).** With the changed extension loaded unpacked on a new-experience account (Chrome 158, Chat mode): the page loads, the handshake succeeds, and Claude called `list_allowed_directories` and `list_directory` and got correct results. claude.ai's own permission prompt appeared for `list_directory`. The first-message PerformAction request was 9.9 KB (23.5 KB on 2026-11-05, before the tool declarations were gzipped). A second run with 0.3.0 created, read, edited and deleted a test file (`write_file`, `read_text_file`, `edit_file`, `delete_file`), each write behind the diff confirmation, and the result was checked on disk. Not tested: the sign-in flow, the classic experience.

**How it was found.** Bisecting the shim showed that `claudeAppBindings` alone breaks the page. A debugger breakpoint on the function that builds the toast text, then on the function that starts leaving the shell (`ot` in `shared-960`), gave the call stack down to the `y8()` check.

## Test results (2026-11-05)

**New experience** (Ahmet's account): the PerformAction request for the user's message was **23,544 bytes and carried all 21 claudeFS tool names** (before: 100–382 bytes with none). Claude made 7 claudeFS tool calls (`search_files`, `list_allowed_directories`, `list_directory`, `read_text_file`) and got results back. One `read_text_file` returned `ok:false` because Claude guessed a filename before searching; the folder had no readme.

**Classic experience** (maintainer's account): in Chat mode `list_allowed_directories`, `list_directory` and `read_text_file` all worked. Compared with the shim switched off, the UI was the same apart from the small controls noted above.

**Ahmet's retest** on both of Ahmet's accounts: the tools worked on both. Ahmet found that the login page turned into the "Claude for Windows" screen while the extension was on, which led to the sign-in handling above. Verified afterwards: with the extension on, the login page shows the normal Google / Apple / email options, and after signing in the page reloads once by itself with the shim and claudeFS active.

## How it was investigated

The minified frontend changes with every build, so the method matters more than the names.

1. **Get the asset list.** While claude.ai loads, it fetches
   `https://claude.ai/edge-api/bootstrap/<org-uuid>/app_start?statsig_hashing_algorithm=djb2&growthbook_format=sdk&include_system_prompts=true`.
   Its `gated_imports` object lists gated bundles. New-experience accounts have an extra `claude_ai_hub_web_delivery` entry (and the `claude_ai_hub_backend` gate). Each entry has `secret`, `hash` and `preload`; the files are served from `https://assets-proxy.anthropic.com/claude-ai/v2/assets/v1/`, with the entry at `<secret>-<hash>.js` and the preload chunks by name. Shared chunks they import (`shared-*.js`) are in the same place.
   The bootstrap also contains account data (email, UUIDs, Intercom JWT); don't share it.
2. **Compare accounts.** Diffing app_start between an old- and a new-experience account shows the gate, the extra bundle and the new UI strings ("Chat and Cowork unified", "New chat engine", "chats that have run on Anthropic's cloud", "Verify this device").
3. **Find the tool path.** Search the hub chunks for stable strings, not minified names:
   - `ConversationService` / `PerformActionRequest` / `client_tools` — protobuf descriptors
   - `localName==="clientTools"` — where declarations are copied into the request
   - `hostedBy==="desktop"` — the declaration builder that picks local tools
   - `omitServer` — the caller that decides whether local servers are dropped
   - `claudeAppBindings` and the `claude(nest|gov)?\/` regex — the desktop check
4. **Follow imports.** Minified names are local to each chunk; resolve them through the chunk's `import{a as b}from"./file.js"` statements before reading a definition.

Where things were in the 2026-11-05 build (`gated_imports_build_id` `9f9f2a4beb`):

| What | Chunk | Minified name |
|---|---|---|
| Caller with `omitServer` and the desktop check | `f2bbe5b0…-B5nDzWeM.js` | `xn` (imported as `Gx`) |
| Declaration builder (`hostedBy==="desktop"`) | `63e1be79…-B2fyN8Rp.js` | `nh` (exported as `xd`) |
| Desktop check (`Gx`) | `shared-l-p-m-w-1-CL3efpaA.js` | `Gx` |
| User agent + `claudeAppBindings` test | `shared-l-p-m-w-0-zzAmVzUa.js` | `U6`, `tG` |
| Local server filter (not built-in, not plugin, not Chrome extension) | `shared-p-m-0-CstnVOlW.js` | `lB`, `M_` |
| Protobuf descriptors (`PerformActionRequest`, `ConversationService`) | `2445b997…-CUWXkOHw.js` | — |
| Descriptor with the `client_tools` field | `2445b997…-CUWXkOHw.js` | — |

## Timeline

| Date | Event |
|---|---|
| 2026-11-03 | Ahmet Soyköse (Türkiye) reported that claudeFS works on an old-experience account but not on a new-experience one, with detailed logs (handshake OK, no `tools/call`, small PerformAction bodies). |
| 2026-11-04 | First look at the frontend loaded by an old-experience account: session-based MCP code and `ClientToolCall` were present, but `PerformAction` was not, so the new experience had to be a separate bundle. Asked Ahmet for the script list. |
| 2026-11-04 | Ahmet sent app_start files from both accounts, which exposed `claude_ai_hub_web_delivery`. |
| 2026-11-05 | Traced the hub bundle to the `omitServer` / desktop check described above. Pushed `experiment/new-experience` with the shim and diagnostics, and sent Ahmet a test link. |
| 2026-11-05 | Tested on a new-experience account. Hit the "Upgrade your app" wall at version 0.1.0; raised the shim version to 0.383.0 and it cleared. Tools then reached the model: 23.5 KB PerformAction with all 21 tools, 7 successful tool calls. Fix confirmed working. |
| 2026-11-05 | Traced the wall to the remote config `nest_version_info` and measured the floor by trying versions: `<0.3.0` is blocked. Kept 0.383.0 as a fixed default rather than resolving the version dynamically. |
| 2026-11-05 | Tested the classic experience (Chat mode works; no meaningful side effects). Ahmet retested on both experiences and found the sign-in page problem; fixed by leaving sign-in pages alone and reloading once after sign-in. Released as 0.2.0. |
| 2026-12-06 | 0.2.0 found broken on a new-experience account: the page fails to load with the shim on. Traced to the shell refusing `claudeAppBindings` without an ` Electron/` user agent token. Shim changed to append `Electron/37.0.0`; read and write tools verified end to end; version set to 0.3.0. Removed the tool-name count from the debug report (tool declarations are now gzipped). |
