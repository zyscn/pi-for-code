# Pi Workspace

[简体中文](#简体中文) · [English](#english)

## 简体中文

一个以 **pi agent** 为后端的 VS Code 编程助手。参考 Claude Code for VS Code 的侧边栏交互，提供聊天、工具执行、权限确认、文件上下文和会话恢复；界面使用独立的 Pi 品牌和资源。

### 开始使用

需要 **VS Code 1.96+** 和支持 `agent_settled` 事件的 **Pi 1.4.0+**。当前版本已在 Windows、VS Code 1.143.1、Pi 1.4.0 下验证。

1. 安装 Pi，并在终端中完成模型配置或 `/login`：

   ```sh
   npm install -g @earendil-works/pi-coding-agent
   pi
   ```

2. 在 VS Code 的扩展菜单中选择 **Install from VSIX… / 从 VSIX 安装…**，安装 `pi-for-code-0.3.0.vsix`。也可以运行：

   ```sh
   code --install-extension pi-for-code-0.3.0.vsix
   ```

3. 打开一个本地项目，点击活动栏上的 **π**，或按 `Ctrl+Alt+P`（macOS：`Cmd+Alt+P`）。扩展自动启动该项目下的 Pi RPC 进程。

扩展复用 Pi 的 `~/.pi/agent/` 配置、模型、登录信息和环境变量，无需在扩展中重新填写 API Key。无法连接时，使用“更多操作 → 查看运行日志”或命令 `Pi: Show Agent Logs`。

### 功能

- **局域网手机远程**：手机加载与电脑相同的 React 界面和主题，共用当前工作区的同一个 Pi 进程和会话。消息、思考、工具结果、权限审批、模型、执行方式、附件、会话恢复、分叉和回退实时同步。文件、差异、日志和常用设置在两端使用相同面板；“在电脑编辑器中打开”会打开电脑上的 VS Code 编辑器。
- **侧边栏和编辑器聊天**：两种视图共享同一个 agent 会话；顶部和编辑器标签显示会话名称，没有名称时使用首条消息，新会话显示“新会话”。对话只显示消息内容和操作，不显示“你”或“π Pi”标签；支持 Markdown、代码高亮、复制代码、思考过程和实时工具输出。
- **权限模式**：默认 Ask 在修改文件、执行命令和调用自定义工具前确认；Auto 自动执行；Plan 只允许读取和搜索，先输出方案。权限菜单中的“设置默认执行方式”可打开 VS Code 的 `pi.permissionMode` 设置。
- **文件上下文**：输入 `@` 搜索文件，或点击 `+` 在扩展内搜索、添加工作区文件或图片；编辑器右键或 `Ctrl+Alt+K` 添加选中代码，保留未保存的编辑内容和行号。
- **模型和思考深度**：模型列表来自 Pi 的可用模型；思考级别来自当前模型实际支持的值。
- **Resume**：自动保存、恢复本工作区最后一个会话，亦可打开本项目通过 Pi CLI 创建的会话。通过 `/resume` 或顶部 Resume 按钮打开列表，每条会话旁可删除会话，确认后移入系统回收站。删除当前会话会先切到新会话；当前会话运行中需先停止。
- **会话导入导出**：顶部更多操作菜单可以把当前会话导出为 `.jsonl`，或导入属于当前工作区的 Pi 会话并立即切换。底部上下文百分比按钮可以查看会话 ID、文件、模型、权限、上下文、费用和消息数，并执行 `/compact` 压缩会话。
- **悬浮提问和执行时间线**：阅读长回复时，该轮提问悬浮在聊天区顶部，进入下一轮后自动切换；思考、回复和工具操作由连续竖线与圆点串起。完成节点为绿色，执行中为强调色，失败为红色，已停止为灰色方点；工具详情、思考过程仍可展开。错误信息单独显示为红点和文本，不带额外竖线。底部运行状态使用独立的三条起伏短线动画，与圆点左对齐，不连接时间线。
- **对话导航**：对话右侧每个圆点对应一次提问，悬停预览内容，点击滚动到该轮对话；当前阅读位置自动高亮，恢复历史会话时也会重建导航。圆点支持键盘上下键、Home / End 和 Enter；轮次较多时导航可以滚动。阅读旧消息时暂停跟随实时回复，点击“最新消息”回到底部。
- **会话分支**：对应 Pi 的 `/tree`、`/fork`、`/clone`。把鼠标移到用户消息上，点击分支按钮，可以“回到这里重新编辑”：在当前会话中回到这条消息之前，原分支保留在会话树里。也可以先总结离开的分支再回去，或把之前的对话分叉到新会话。顶部“会话树”按钮或 `/tree` 显示全部分支，可以跳到任意节点；“克隆当前分支”或 `/clone` 把当前对话复制到新会话。
- **回退代码**：同一个分支菜单的“代码”部分可以把 Pi 在这条消息之后改过的文件恢复原样，可以单独回退，也可以同时回到这里或分叉。执行前会在菜单里列出要恢复和要删除的文件。
- **改动查看**：对 Pi `edit` / `write` 工具记录前后快照，显示增删行，点击文件在共用面板查看 diff，也可以在电脑编辑器中打开。
- **运行控制**：Esc 停止任务；运行中可发送即时补充指令，或选择在当前任务结束后发送；停止时同时清空队列。
- **VS Code 主题**：跟随深浅色和高对比度主题，适配窄侧边栏，支持减少动态效果。

| 输入或快捷键 | 操作 |
| --- | --- |
| `Enter` / `Shift+Enter` | 发送 / 换行，兼容中文输入法组合输入 |
| `Esc` | 关闭菜单或停止任务 |
| `Ctrl+Alt+P` | 打开聊天 |
| `Ctrl+Alt+K` | 添加编辑器选中代码 |
| `@文件名` | 搜索和添加上下文文件 |
| `/new`、`/clear` | 开始新会话 |
| `/resume` | 打开 Resume，恢复或删除历史会话 |
| `/tree` | 打开会话树，回到任意节点 |
| `/fork` | 选择一条消息，分叉到新会话 |
| `/clone` | 克隆当前会话 |
| `/model` | 打开模型菜单 |
| `/compact [说明]` | 压缩会话上下文 |
| `/help` | 显示使用帮助 |

Pi 中安装的扩展命令、技能命令和提示模板也会出现在 `/` 补全中。用鼠标点击补全列表中的命令会直接执行；用 Enter / Tab 选择则填入输入框，方便追加参数。在输入框开头输入 `/` 打开命令补全。Resume、模型、分叉和添加文件都在扩展内打开，命令面板里的 `Pi: Resume Session`、`Pi: Select Model` 也一样。旧 `/history` 和 `pi.history` 命令保留为兼容别名。删除会话使用 VS Code 的系统回收站接口，失败时显示错误，不会退回永久删除。Pi 的终端专用内置命令（例如 `/login`）需要在 Pi 终端中使用；RPC 本身不提供这些终端界面。

### 设置

在 VS Code 设置中搜索 `@ext:zyscn.pi-for-code`。

| 设置 | 默认值 | 说明 |
| --- | --- | --- |
| `pi.executable` | `pi` | 可执行文件名或绝对路径，支持 Windows `.exe` 和 `.cmd` |
| `pi.additionalArgs` | `[]` | 额外 CLI 参数，例如 `--no-mcp`；不能覆盖 RPC、会话、工具或扩展参数 |
| `pi.model` | `""` | 初始 `provider/model-id`；为空使用 Pi 默认值，恢复会话保留已保存的模型 |
| `pi.thinkingLevel` | `medium` | 新进程的初始思考级别，恢复会话保留已保存的级别 |
| `pi.permissionMode` | `ask` | 首次打开和新建会话时的默认执行权限，可选 `ask`（询问权限）、`auto`（自动执行）、`plan`（规划模式）；界面中的切换只作用于当前会话 |
| `pi.language` | `auto` | 界面与提示语言：`auto` 跟随 VS Code 显示语言（非中文时用英文），也可固定为 `en` 或 `zh` |
| `pi.autoResume` | `true` | 恢复此工作区上次打开的会话 |
| `pi.contextMaxBytes` | `131072` | 单个文本附件大小上限，超过时可改为添加选中代码 |
| `pi.remotePort` | `7681` | 局域网手机访问端口；更改后重新开启访问，服务默认关闭 |

`pi.executable`、额外参数、初始模型和默认权限属于机器设置，不能被项目内的 VS Code 设置覆盖。改变 CLI 参数后执行 `Pi: Restart Agent`。多根工作区当前使用第一个文件夹；需要另一个工作目录时请单独打开它。

修改默认执行权限不会中断当前任务或立即改变当前会话；下次新建会话或重新加载扩展时采用新默认值。需要立即切换时，使用输入框的执行方式菜单。

### 手机远程

1. 让电脑和手机连接同一 Wi-Fi / 局域网，保持电脑上的 VS Code 和项目打开。
2. 在 Pi 顶部“更多操作 → 手机远程”中点击“开启局域网访问”。也可以运行命令 `Pi: 开启局域网手机访问`。
3. 用手机扫描二维码，或把连接链接发到自己的手机浏览器打开。多个网卡时选择手机可访问的电脑地址。

手机和电脑复用同一套界面、同一个会话与工具审批。发送确认、文件搜索、文件预览和会话树菜单只返回操作发起页面，阅读位置、展开状态和未发送草稿保留在各自设备。手机临时离线后自动重新连接并获取最新状态；提交失败的消息不会自动重发。

服务默认关闭，不另起 Pi 进程。链接的访问令牌用于首次连接，随后使用 HttpOnly 会话 Cookie；拒绝跨站请求和未经配对的接口访问。“关闭局域网访问”或关闭 VS Code 后，全部连接与原链接失效。需要重新开启并扫码连接。链接允许操作当前项目，只分享给自己的设备。

默认监听端口为 `7681`。Windows 首次出现防火墙提示时，允许 VS Code 在专用网络通信。手机打不开时，检查所选 IP 地址、端口防火墙和路由器的客户端隔离设置。此入口用于局域网，未配置公网转发或独立后台运行。

手机的会话导入使用浏览器文件选择，导出下载到手机；电脑继续使用系统文件对话框。手机导入导出最多 8 MB，文件预览最多 2 MB。新增文件夹、编辑器面板等电脑操作会在电脑执行。更多高级设置仍可在 VS Code 设置中调整。

附件最多 12 个，图片单张最多 5 MB；模型是否支持图片由 Pi 和模型提供商校验。附件是明确添加时的快照，Pi 工具操作的是磁盘文件。差异面板只追踪当前打开过程中的 `edit` / `write` 调用，不追踪通过 shell、MCP 或其他工具产生的文件改动，也不会从历史会话重建 diff。

会话分支本身只改变对话，不会回滚文件；需要同时恢复代码时，使用分支菜单的“代码”部分。分叉和克隆会生成新的会话文件，原会话仍在历史会话中。Pi RPC 本身没有会话树跳转命令，因此由随扩展加载的 Pi 扩展命令完成。跳转后，扩展会在会话文件中追加一条不进入模型上下文的位置标记；这样重启 Pi（例如切换权限模式或重新连接）后，仍停留在所选分支。选择“总结”时，Pi 会用当前模型为离开的分支生成摘要，会产生一次模型调用。

回退代码只覆盖 Pi 的 `edit` / `write` 工具：每次修改前，扩展在 Pi 进程内保存文件原内容（单个文件最大 2 MB），存放在 VS Code 为扩展提供的全局存储目录中，30 天未用的快照会被清理。会话文件的工具结果里只记录文件名和快照的哈希，所以分叉、克隆和恢复的历史会话都能回退。通过 shell、MCP 或其他工具产生的改动不会被追踪；回退会覆盖之后对这些文件的手动修改；编辑器里有未保存修改的文件需要先保存或撤销。只对安装此版本之后的修改有效。

Ask 通过随扩展加载的 Pi `tool_call` 钩子拦截工具；Plan 还使用 `--no-extensions --no-mcp --tools read,grep,find,ls`。它们不是操作系统沙箱。普通模式继续使用用户已安装的 Pi 扩展和 MCP；工作区需要被 VS Code 信任。聊天 Webview 启用 CSP，Markdown 经过 DOMPurify 清理，不能直接执行 shell 或打开任意命令链接。

### 开发和验证

```sh
npm ci
npm run build
npm run check
npm test
npx playwright install chromium
npm run test:ui
npm run test:pi
npm run test:host
npm run package
```

按 `F5` 运行 **Run Pi Extension** 启动扩展开发宿主，或用 `npm run watch` 监听改动。`npm run preview` 在 `http://127.0.0.1:4318` 打开带预览数据的独立 Webview，供界面调试使用。

- 单元和进程检查：JSONL 跨字节分片、中文和 Unicode 分隔符、消息重建（含跨轮次重复的工具调用 ID）、会话树分支与消息定位、代码快照与逐字节恢复、RPC 并发响应、超时、异常退出、关闭和权限策略。
- 浏览器检查：深浅色与 280px / 390px 布局、消息发送、文件补全、模型和模式切换、权限交互、Markdown 清理、diff 操作、会话树和分支菜单、点击即执行的命令、扩展内的历史 / 模型 / 分叉 / 添加文件界面、回退代码确认、草稿保存。
- `test:pi`：运行真实 Pi，通过本地模拟 OpenAI 服务完成工具调用，验证拒绝/允许写入、自动模式、只读规划、会话持久化、代码快照与恢复、会话树跳转（含重启后保持位置）、克隆和分叉；不调用付费模型，不读取个人凭据。
- `test:host`：在隔离 VS Code 用户配置中验证扩展激活、RPC 接入、未保存的代码选择、流式回复、编辑器面板、新会话、回退代码、会话树跳转、克隆和分叉。Windows 默认使用标准 VS Code 安装路径；其他位置可通过 `VSCODE_EXECUTABLE` 指定。

### 项目结构

```text
src/extension.ts     VS Code 注册、Webview 和命令
src/controller.ts    共享会话、模型、权限交互和改动记录
src/remote-server.ts 局域网 HTTP / SSE、配对、客户端隔离和生命周期
src/rpc.ts           独立 Pi 进程、JSONL、请求关联和生命周期
src/conversation.ts  流式消息与持久化消息重建
src/workspace.ts     文件附件、路径校验和会话发现
src/tree.ts          会话树读取、分支视图和消息定位
src/checkpoints.ts   代码快照校验、恢复计划和清理
src/guard.ts         Pi 工具权限钩子、代码快照和会话树跳转命令
webview/             React 聊天界面、Markdown 和 VS Code 主题
webview/remote-browser.ts 手机浏览器通信、重连、复制和下载
webview/panels.tsx   两端共用的扫码、文件、差异、日志和设置面板
tests/               协议、界面、真实 Pi 和扩展宿主检查
```

不依赖复制 Claude Code 的私有实现。Pi 是独立安装的后端；扩展包内只包含宿主逻辑、Webview 和权限钩子。捆绑依赖的许可见 `THIRD_PARTY_NOTICES.txt`。

## English

Pi Workspace is a VS Code coding assistant backed by the **pi agent**. It mirrors the sidebar interaction of Claude Code for VS Code — chat, tool execution, permission prompts, file context, and session resume — with its own Pi branding and assets.

### Getting started

Requires **VS Code 1.96+** and **Pi 1.4.0+** (for the `agent_settled` event). Verified on Windows with VS Code 1.143.1 and Pi 1.4.0.

1. Install Pi and finish model setup or `/login` in a terminal:

   ```sh
   npm install -g @earendil-works/pi-coding-agent
   pi
   ```

2. In the VS Code Extensions view choose **Install from VSIX…** and pick `pi-for-code-0.3.0.vsix`, or run:

   ```sh
   code --install-extension pi-for-code-0.3.0.vsix
   ```

3. Open a local project and click **π** in the activity bar, or press `Ctrl+Alt+P` (`Cmd+Alt+P` on macOS). The extension starts a Pi RPC process for that project.

The extension reuses Pi's `~/.pi/agent/` configuration, models, credentials, and environment variables, so there is no API key to re-enter. If it cannot connect, use **More actions → View log** or the command `Pi: Show Agent Logs`.

### Features

- **Phone remote**: your phone loads the same React UI and theme and shares the current workspace's Pi process and session. Messages, thinking, tool results, approvals, model, permission mode, attachments, resume, fork, and rewind stay in sync. Files, diffs, logs, and common settings use the same panels on both ends; "open in the computer's editor" opens VS Code on the computer.
- **Sidebar and editor chat**: both surfaces share one agent session. The conversation title appears in the header and the editor tab — the session name, else the first message, else "New session". Turns show only content and actions, with Markdown, syntax highlighting, code copy, thinking, and live tool output.
- **Permission modes**: Ask confirms before edits, commands, and custom tools; Auto runs without asking; Plan allows only reading and searching and proposes an implementation plan first. "Set the default permission mode" in the permission menu opens the `pi.permissionMode` setting.
- **File context**: type `@` to search files, or click `+` to search and attach workspace files or images inside the extension. Right-click in the editor or press `Ctrl+Alt+K` to attach a selection, keeping unsaved edits and line numbers.
- **Models and thinking depth**: the model list comes from Pi; thinking levels come from what the current model actually supports.
- **Resume**: the last session in this workspace is saved and restored automatically, and sessions created by the Pi CLI in this project can be opened too. `/resume` or the Resume button opens the list; each row can delete its session into the system trash after confirmation. Deleting the current session switches to a new one first, and a running session must be stopped.
- **Session import and export**: the top More actions menu exports the current session as `.jsonl`, or imports a Pi session that belongs to this workspace and switches to it. The context percentage button at the bottom shows session ID, file, model, permission mode, context, cost, and message count, and runs `/compact`.
- **Floating prompt and execution timeline**: while reading a long reply, that turn's prompt stays pinned above the chat and switches at the next turn. Thinking, replies, and tool calls are threaded by one continuous line and dots: green for done, accent for running, red for failed, a grey square for stopped; tool details and thinking stay expandable. Errors appear as their own red dot and text without an extra line. The running indicator at the bottom uses three independent wave strokes aligned with the dots, not connected to the timeline.
- **Conversation navigation**: one dot per prompt on the right of the transcript; hover for a preview, click to scroll there. The current reading position highlights automatically and is rebuilt when resuming. Dots support arrow keys, Home / End, and Enter, and the list scrolls when there are many turns. Reading older messages pauses live following; "Latest" returns to the bottom.
- **Session branches**: Pi's `/tree`, `/fork`, and `/clone`. Hover a user message and click the branch button to "rewind and edit here": return to just before that message in the current session, keeping the original branch in the session tree. You can also summarize the branch you leave first, or fork the earlier conversation into a new session. The "Session tree" button or `/tree` shows every branch and jumps to any node; "Clone this branch" or `/clone` copies the current conversation into a new session.
- **Code rewind**: the Code section of the same branch menu restores files Pi changed after that message — individually, or together with rewinding or forking. The menu lists the files it will restore and delete before you confirm.
- **Change review**: Pi's `edit` / `write` tool calls are snapshotted before and after, showing added and removed lines; click a file to see the diff in the shared panel or open it in the computer's editor.
- **Run control**: Esc stops a task. While running you can send an immediate instruction or queue one for after the current task; stopping also clears the queue.
- **VS Code themes**: follows light, dark, and high-contrast themes, adapts to a narrow sidebar, and respects reduced motion.

| Input | Action |
| --- | --- |
| `Enter` / `Shift+Enter` | Send / newline, compatible with IME composition |
| `Esc` | Close a menu or stop the task |
| `Ctrl+Alt+P` | Open chat |
| `Ctrl+Alt+K` | Attach the editor selection |
| `@filename` | Search and attach a context file |
| `/new`, `/clear` | Start a new session |
| `/resume` | Open Resume to restore or delete sessions |
| `/tree` | Open the session tree and jump to any node |
| `/fork` | Pick a message and fork it into a new session |
| `/clone` | Clone the current session |
| `/model` | Open the model menu |
| `/compact [note]` | Compact the session context |
| `/help` | Show help |

Extension commands, skill commands, and prompt templates installed in Pi also appear in the `/` completion list. Clicking a completion runs it immediately; Enter / Tab only fills the composer so arguments can follow. Type `/` at the start of the input to open completions. Resume, models, fork, and attach open inside the extension, and so do `Pi: Resume Session` and `Pi: Select Model` from the Command Palette. The old `/history` and `pi.history` remain as aliases. Session deletion uses the VS Code trash API and reports errors instead of deleting permanently. Pi's terminal-only built-in commands such as `/login` still need the Pi terminal; RPC does not expose those terminal flows.

### Settings

Search `@ext:zyscn.pi-for-code` in VS Code settings.

| Setting | Default | Description |
| --- | --- | --- |
| `pi.executable` | `pi` | Executable name or absolute path; Windows `.exe` and `.cmd` are supported |
| `pi.additionalArgs` | `[]` | Extra CLI arguments such as `--no-mcp`; cannot override RPC, session, tool, or extension arguments |
| `pi.model` | `""` | Initial `provider/model-id`; empty uses Pi's default, and resumed sessions keep their saved model |
| `pi.thinkingLevel` | `medium` | Initial thinking level for a new process; resumed sessions keep their saved level |
| `pi.permissionMode` | `ask` | Default permission mode when the chat first opens and when a new session starts: `ask`, `auto`, or `plan`. The switch in the UI only affects the current session |
| `pi.language` | `auto` | Language for the extension UI and messages: `auto` follows the VS Code display language (English when it is not Chinese), `en`, or `zh` |
| `pi.autoResume` | `true` | Resume the last session opened in this workspace |
| `pi.contextMaxBytes` | `131072` | Size limit for a single text attachment; attach a selection instead when a file is larger |
| `pi.remotePort` | `7681` | Port for LAN phone access; restart access after changing it. The service is off by default |

`pi.executable`, the extra arguments, the initial model, and the default permission mode are machine settings and cannot be overridden by workspace settings. Run `Pi: Restart Agent` after changing CLI arguments. Multi-root workspaces currently use the first folder; open another folder separately to work there.

Changing the default permission mode neither interrupts a running task nor changes the current session immediately; the next new session or extension reload picks it up. To switch right away, use the permission mode menu in the composer.

### Phone remote

1. Put the computer and phone on the same Wi-Fi / LAN and keep VS Code open with the project.
2. In Pi's top **More actions → Phone remote** panel click **Turn on LAN access**, or run the command `Pi: Turn on LAN phone access`.
3. Scan the QR code with the phone, or send the pairing link to the phone's browser. With several network adapters, pick the address the phone can reach.

Phone and computer share one interface, one session, and the same tool approvals. Send confirmations, file search, file preview, and the session tree menu only return to the surface that started them; reading position, expanded state, and unsent drafts stay per device. After a brief disconnect the phone reconnects and fetches the latest state; a message whose submission failed is not resent automatically.

The service is off by default and never starts a second Pi process. The link's access token is used for the first connection; afterwards an HttpOnly session cookie is used. Cross-site requests and unpaired API access are rejected. Turning access off or closing VS Code invalidates every connection and the old link; turn it on and scan again. The link allows acting on the current project, so only share it with your own devices.

The default port is `7681`. On Windows, allow VS Code on private networks the first time the firewall prompt appears. If the phone cannot connect, check the chosen IP address, the port's firewall rule, and the router's client isolation setting. This entry point is for the LAN; public forwarding and background operation are not configured.

On the phone, session import uses the browser file picker and export downloads to the phone; the computer keeps the system file dialog. Phone import and export are limited to 8 MB and file preview to 2 MB. Computer-only actions such as creating folders or editor panels run on the computer. Advanced settings remain in the VS Code settings.

At most 12 attachments, and 5 MB per image; whether a model accepts images is validated by Pi and the provider. Attachments are snapshots taken when you add them, while Pi tools act on files on disk. The change panel only tracks `edit` / `write` calls in the current run, not changes made through the shell, MCP, or other tools, and it does not rebuild diffs from historical sessions.

A branch only changes the conversation and never rolls back files; use the Code section of the branch menu to restore both. Fork and clone create a new session file while the original stays in the session history. Pi RPC has no session tree jump command of its own, so the extension ships a Pi extension command that performs it. After a jump the extension appends a position marker to the session file that never enters model context, so restarting Pi (for example to change permission mode or reconnect) keeps the selected branch. Choosing "summarize" has the current model summarize the branch you leave, which costs one model call.

Code rewind only covers Pi's `edit` / `write` tools: before each change the extension saves the file's previous content inside the Pi process (2 MB per file) in the global storage directory VS Code provides for extensions, and snapshots unused for 30 days are pruned. Tool results in the session file record only the file name and the snapshot hash, so forked, cloned, and resumed historical sessions can all rewind. Changes made through the shell, MCP, or other tools are not tracked; rewinding overwrites later manual edits to those files; files with unsaved changes in the editor must be saved or reverted first. Rewind only covers changes made after installing this version.

Ask intercepts tools through the Pi `tool_call` hook that ships with the extension; Plan also uses `--no-extensions --no-mcp --tools read,grep,find,ls`. Neither is an OS sandbox. The normal modes keep using the Pi extensions and MCP servers you installed, and the workspace must be trusted by VS Code. The chat webview enforces a CSP and sanitizes Markdown with DOMPurify, so it cannot run shell commands or open arbitrary command links.

### Development and checks

```sh
npm ci
npm run build
npm run check
npm test
npx playwright install chromium
npm run test:ui
npm run test:pi
npm run test:host
npm run package
```

Press `F5` and run **Run Pi Extension** to start the extension development host, or `npm run watch` to rebuild on change. `npm run preview` opens a standalone webview with preview data at `http://127.0.0.1:4318` for UI work.

- Unit and process checks: JSONL split across byte boundaries, CJK and Unicode separators, message reconstruction (including tool call IDs repeated across turns), session tree branches and message lookup, code snapshots and byte-exact restore, concurrent RPC responses, timeouts, abnormal exits, shutdown, and permission policy.
- Browser checks: dark and light themes at 280 px and 390 px widths, sending, file completion, model and mode switching, approval interaction, Markdown sanitizing, diff actions, the session tree and branch menu, click-to-run commands, the in-extension history / model / fork / attach views, rewind confirmation, and draft persistence.
- `test:pi`: runs the real Pi against a local mock OpenAI service to exercise tool calls and verify deny/allow writes, auto mode, read-only planning, session persistence, snapshots and restore, the session tree jump (including surviving a restart), clone, and fork. It calls no paid models and reads no personal credentials.
- `test:host`: verifies activation, RPC wiring, unsaved selections, streaming replies, the editor panel, new sessions, code rewind, the session tree jump, clone, and fork in an isolated VS Code user profile. Windows uses the standard VS Code install path; set `VSCODE_EXECUTABLE` for other locations.

### Project layout

```text
src/extension.ts     VS Code registration, webview, and commands
src/controller.ts    Shared session, models, permission prompts, and change tracking
src/remote-server.ts LAN HTTP / SSE, pairing, client isolation, and lifecycle
src/rpc.ts           Separate Pi process, JSONL, request correlation, and lifecycle
src/conversation.ts  Streaming and persisted message reconstruction
src/workspace.ts     File attachments, path checks, and session discovery
src/tree.ts          Session tree reading, branch view, and message lookup
src/checkpoints.ts   Snapshot verification, restore planning, and pruning
src/guard.ts         Pi tool permission hooks, code snapshots, and the tree jump command
shared/i18n.ts       Chinese and English strings plus the language resolver
webview/             React chat UI, Markdown, and VS Code theming
webview/remote-browser.ts Phone browser transport, reconnect, copy, and download
webview/panels.tsx   Shared QR, file, diff, log, and settings panels
tests/               Protocol, UI, real Pi, and extension host checks
```

No Claude Code proprietary implementation is copied. Pi is a separately installed backend; the package contains only host logic, the webview, and the permission hooks. Licenses for bundled dependencies are in `THIRD_PARTY_NOTICES.txt`.
