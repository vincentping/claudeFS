# claudeFS

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/dgejoeopjlibbnbglaheaokkhmddedcf?label=Chrome%20Web%20Store&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/claudefs/dgejoeopjlibbnbglaheaokkhmddedcf)
[![Edge Add-ons](https://img.shields.io/badge/Edge%20Add--ons-install-0078D7?logo=microsoftedge&logoColor=white)](https://microsoftedge.microsoft.com/addons/detail/claudefs/mfngoeppdmboplcgllagnnggehdcigna)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Connect a local folder to [claude.ai](https://claude.ai) — the "FS" stands for file system. A browser extension (MV3) for Chrome and Edge: authorize a folder once, and Claude can read, search, and edit the files in it right from the chat — no desktop app, no API key, no command line. Works on the free claude.ai plan.

**Who it's for:** anyone whose work lives in a pile of text files — code, Markdown, notes, drafts — and who wants to keep discussing them with Claude in the browser instead of re-uploading them every session. It complements terminal and IDE tools rather than replacing them: the chat side stays for thinking and review, while the files are always current and conclusions get written straight back.

![claudeFS demo — Claude edits a local file with diff confirmation](docs/demo.gif)

▶ [Watch the full demo (90s)](https://youtu.be/j7PDsVeVXGw)

[English](#english) | [中文](#中文)

## English

📝 [Read the announcement post](https://vincentping.com/en/claudefs-claude-ai-local-folder)

### Getting Started

**Prerequisites:** a Chromium-based browser (Chrome, Edge, etc.) with Manifest V3 and File System Access API support, plus a [claude.ai](https://claude.ai) account.

### Install

- **Chrome:** install from the [Chrome Web Store](https://chromewebstore.google.com/detail/claudefs/dgejoeopjlibbnbglaheaokkhmddedcf).
- **Edge:** install from the [Microsoft Edge Add-ons store](https://microsoftedge.microsoft.com/addons/detail/claudefs/mfngoeppdmboplcgllagnnggehdcigna).
- **From source:** clone or download this repository (no build step needed), then load the `src/` folder via Developer mode → "Load unpacked".

### Use

1. Open [claude.ai](https://claude.ai).
2. Click the connect button at the bottom right of the page and pick a local folder.
3. Ask Claude something like "read xx file" — that's it.

> Tip: the file tools only appear in Claude's available tool list after it discovers them — if Claude doesn't use the tools at first, rephrase and mention file operations explicitly.

> Use **Chat** mode. If your claude.ai shows a Chat / Cowork switch, the file tools work in Chat; Cowork tasks run in Anthropic's cloud and can't reach your local folder.

### Troubleshooting

**claudeFS shows as connected, but Claude says it can't find the file tools** (for example, it says `list_allowed_directories` isn't available, or that it runs in a cloud container and can't reach your computer).

You are most likely in a **Cowork** task, not a Chat. Cowork runs in Anthropic's cloud, separate from your browser tab, so the tools claudeFS adds in the tab never reach it. Rephrasing the request won't help.

1. Start a new conversation in **Chat** mode: pick Chat on the Chat / Cowork switch, or use "New chat" in the sidebar instead of a task entry.
2. Check that claudeFS still shows as connected at the bottom right.
3. Ask something like: "Use claudeFS's list_allowed_directories to show which folder is connected."

Cowork's own "connect this computer" feature is unrelated to claudeFS; you don't need it.

### Privacy

All file operations run locally in your browser; the extension itself sends nothing to any server. File content that Claude reads via the tools goes only into your claude.ai conversation — the same as if you had pasted or uploaded it there yourself. Your folder reference is stored only in the browser's local storage (IndexedDB). Full policy: [PRIVACY.md](./PRIVACY.md).

### Safety

Every write operation (write / edit / move / delete, etc.) shows a diff confirmation dialog before touching your disk — you review the change and decide whether to approve it.

### Limitations

The text tools are text-only: read, search, and edit work on plain-text files (code, Markdown, JSON, CSV, etc.). Images and audio are handled separately by `read_media_file`, which hands them to Claude as native image/audio content. Office documents (docx / xlsx / pptx) and PDFs are not supported — use claude.ai's own file upload for those. Most per-file operations are capped at 5 MB.

claude.ai is gradually moving accounts to a new experience, which only offers local tools to Claude when the page runs as the desktop app. So on claude.ai pages, claudeFS makes the page run in desktop-client mode: it adds `Claude/x.y.z` and `Electron/x.y.z` tokens to the user agent string the page sees and provides a no-op desktop interface. This stays inside the page; it changes nothing on the network and sends nothing anywhere. Sign-in pages are left alone, and the page reloads once after you sign in. This relies on how claude.ai works today and may need an update if claude.ai changes. Details: [docs/claude-ai-new-experience.md](docs/claude-ai-new-experience.md).

### History

- **2026-12 — Update notices.** Store updates install silently, and a claude.ai tab that was already open stops working with claudeFS until it is refreshed. From version 0.3.0, such a tab shows a note in the claudeFS panel with a refresh button. After an update, the toolbar icon shows a green dot, and the popup shows the new version, a one-line summary and a link to this history; opening the popup clears the dot. The popup also has a permanent link to the usage instructions. These notices first appear on the update after 0.3.0, not on the update to it.
- **2026-12 — claude.ai stopped loading with claudeFS enabled.** After a claude.ai update, pages showed "Couldn't load this page" while claudeFS 0.2.0 was on, and the tools were unavailable. claude.ai had started to refuse the desktop interface unless the user agent also carries an `Electron/` token. Version 0.3.0 adds that token, so the page loads and the tools work again. Details: [docs/claude-ai-new-experience.md](docs/claude-ai-new-experience.md#follow-up-electron-user-agent-check-2026-12-06).
- **2026-11 — Support for the new claude.ai experience.** On accounts moved to the new claude.ai experience, claudeFS connected but Claude never received its tools, because the new client only sends local tools from the desktop app. Version 0.2.0 runs claude.ai pages in desktop-client mode so the tools work again on both the classic and the new experience. Thanks to Ahmet Soyköse from Türkiye for the detailed report, sharing the bootstrap files, and testing the fix. Investigation and details: [docs/claude-ai-new-experience.md](docs/claude-ai-new-experience.md).
- **2026-10 – 2026-11 — WSL folders blocked, then restored.** A Chromium security fix ([issue 553114097](https://issues.chromium.org/issues/553114097)) made Chrome and Edge refuse every folder under `\\wsl.localhost\` ("contains system files"). claudeFS reported the regression as [issue 573422635](https://issues.chromium.org/issues/573422635). Chromium fixed it on 2026-10-29 and merged the fix to M156–M158, so project folders under the WSL home directory open again. Full timeline and details: [docs/chromium-wsl-folder-access.md](docs/chromium-wsl-folder-access.md).

### Disclaimer

claudeFS is an independent open-source project, not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic.

### License

MIT — see [LICENSE](./LICENSE).

## 中文

📝 [阅读发布博文](https://vincentping.com/cn/claudefs-claude-ai-local-folder)

一个支持 Chrome 与 Edge 的浏览器扩展（MV3，名字中的 FS 即 file system 文件系统），让你在 [claude.ai](https://claude.ai) 授权一个本地文件夹后，Claude 能像 agent 一样直接读写该文件夹里的文件——零安装、无 API Key、无命令行，claude.ai 免费版即可使用。

**适合谁用：**工作内容是一堆文本文件的人——代码、Markdown、笔记、草稿——想在浏览器里持续和 Claude 讨论这些文件，而不是每开一次新对话就重新上传一遍。它与终端和 IDE 里的工具是互补分工：对话端负责思考与审阅，文件始终是最新的，讨论结论能直接写回文件夹。

### 快速开始

**前置条件：**一个支持 Manifest V3 与 File System Access API 的 Chromium 内核浏览器（Chrome、Edge 等），以及一个 [claude.ai](https://claude.ai) 账号。

### 安装

- **Chrome：**从 [Chrome 应用商店](https://chromewebstore.google.com/detail/claudefs/dgejoeopjlibbnbglaheaokkhmddedcf) 直接安装。
- **Edge：**从 [Microsoft Edge 扩展商店](https://microsoftedge.microsoft.com/addons/detail/claudefs/mfngoeppdmboplcgllagnnggehdcigna) 直接安装。
- **源码安装：**克隆或下载本仓库（无需构建），在开发者模式下"加载已解压的扩展程序"，选择 `src/` 文件夹。

### 使用

1. 打开 [claude.ai](https://claude.ai)。
2. 点击页面右下角的连接按钮，选择要授权的本地文件夹。
3. 对 Claude 说"读一下 xx 文件"之类的话即可。

> 提示：文件工具需要 Claude 先检索到，才会出现在它当次对话可用的工具列表里——如果它一开始没用工具，换个更明确提到文件操作的说法再试一次。

> 请使用 **Chat** 模式。如果你的 claude.ai 有 Chat / Cowork 切换，文件工具只在 Chat 里可用；Cowork 任务运行在 Anthropic 的云端，访问不到你本地的文件夹。

### 常见问题

**claudeFS 显示已连接，但 Claude 说找不到文件工具**（例如说 `list_allowed_directories` 不在可用工具里，或者说自己运行在云端容器、连不到你的电脑）。

这基本是因为你在 **Cowork** 任务里，而不是 Chat。Cowork 运行在 Anthropic 的云端，跟你的浏览器标签页是分开的，claudeFS 在标签页里提供的工具到不了那边，换什么说法都没用。

1. 用 **Chat** 模式新开一个对话：在 Chat / Cowork 切换里选 Chat，或者用侧边栏的“新对话”，不要从任务入口进去。
2. 确认右下角 claudeFS 仍显示已连接。
3. 对 Claude 说类似：“用 claudeFS 的 list_allowed_directories 看看连接了哪个目录。”

Cowork 自带的“链接到这台电脑”功能与 claudeFS 无关，用 claudeFS 不需要它。

### 隐私

所有文件操作都在你本地浏览器完成，扩展自身不向任何服务器传输任何数据；Claude 通过工具读到的文件内容，只会进入你正在使用的 claude.ai 对话（等同于你手动粘贴/上传给 Claude）。你选的文件夹引用仅保存在浏览器本地存储（IndexedDB）中。完整政策见 [PRIVACY.md](./PRIVACY.md)。

### 安全

所有写操作（write / edit / move / delete 等）执行前都会弹出 diff 确认，你可以查看改动内容后再决定是否放行。

### 限制

文本工具仅限纯文本：读取、搜索、编辑只处理纯文本文件（代码、Markdown、JSON、CSV 等）。图片与音频由 `read_media_file` 单独支持，会作为原生的图片／音频内容交给 Claude。Office 文档（docx / xlsx / pptx）与 PDF 不支持——这类文件请走 claude.ai 自身的上传功能。多数单文件操作有 5MB 大小上限。

claude.ai 正在逐步把账户切换到新版界面。新版只有在页面作为桌面 App 运行时，才会把本地工具交给 Claude。因此 claudeFS 会让 claude.ai 页面以桌面客户端模式运行：在页面看到的 user agent 里加上 `Claude/x.y.z` 和 `Electron/x.y.z` 标记，并提供一个空的桌面端接口。这只发生在页面内部，不改变任何网络请求，也不向任何地方发送数据。登录页不受影响，登录后页面会自动刷新一次。这依赖 claude.ai 目前的实现方式，claude.ai 改版后可能需要更新扩展。详见 [docs/claude-ai-new-experience.md](docs/claude-ai-new-experience.md)。

### 更新历史

- **2026-12 — 更新提示。**商店更新是静默安装的，而此前已打开的 claude.ai 标签页在刷新之前无法继续使用 claudeFS。从 0.3.0 版起，这样的标签页会在 claudeFS 面板里显示一条提示和一个刷新按钮。更新后工具栏图标会出现一个绿色圆点，弹窗里显示新版本号、一句话说明和指向本更新历史的链接；点开弹窗后圆点消失。弹窗里还新增了一个常驻的使用说明链接。这些提示要到 0.3.0 之后的下一次更新才会出现，升级到 0.3.0 这一次没有。
- **2026-12 — 启用 claudeFS 后 claude.ai 无法加载。**claude.ai 更新后，开着 claudeFS 0.2.0 时页面会提示 "Couldn't load this page"，工具也无法使用。原因是 claude.ai 开始要求 user agent 里同时带有 `Electron/` 标记，否则拒绝桌面端接口。0.3.0 版补上了这个标记，页面恢复加载，工具恢复可用。细节见 [docs/claude-ai-new-experience.md](docs/claude-ai-new-experience.md#follow-up-electron-user-agent-check-2026-12-06)。
- **2026-11 — 支持新版 claude.ai。**账户被切换到新版 claude.ai 后，claudeFS 能连接，但 Claude 一直拿不到它的工具，原因是新版客户端只在桌面 App 里才发送本地工具。0.2.0 版让 claude.ai 页面以桌面客户端模式运行，新旧两种界面下工具都恢复可用。感谢来自土耳其（Türkiye）的 Ahmet Soyköse 提供详细的报告、分享引导数据并帮忙测试。排查经过与细节见 [docs/claude-ai-new-experience.md](docs/claude-ai-new-experience.md)。
- **2026-10 – 2026-11 — WSL 目录被拦截，后恢复。**Chromium 的一个安全修复（[issue 553114097](https://issues.chromium.org/issues/553114097)）使 Chrome 与 Edge 拒绝打开 `\\wsl.localhost\` 下的任何文件夹（提示"包含系统文件"）。claudeFS 将这一回归报告为 [issue 573422635](https://issues.chromium.org/issues/573422635)，Chromium 于 2026-10-29 修复并合入 M156–M158，WSL home 目录下的项目文件夹恢复可用。完整经过与细节见 [docs/chromium-wsl-folder-access.md](docs/chromium-wsl-folder-access.md)。

### 免责声明

本项目并非 Anthropic 官方产品，与 Anthropic 无关联、未获其背书。Claude 是 Anthropic 的商标。

### License

MIT，见 [LICENSE](./LICENSE)。
