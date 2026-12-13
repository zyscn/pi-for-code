/**
 * Two languages, one table.
 *
 * The key *is* the Chinese string, so `zh` renders the key itself and this file
 * only carries the English column. `keyof typeof en` is everything `t()` accepts,
 * which means editing a Chinese literal without updating this table fails the type
 * check instead of silently falling back to Chinese at runtime.
 *
 * Placeholders use `{name}` and are filled by `fill()`.
 */
export type Lang = 'zh' | 'en';

const en = {
  // ---- window / workspace ----
  '打开文件夹开始': 'Open a folder to start',
  '打开 Pi 聊天': 'Open Pi chat',
  '未命名会话': 'Untitled session',
  '新会话': 'New session',

  // ---- extension lifecycle ----
  'Pi 扩展已关闭。': 'The Pi extension has been disposed.',
  '请先信任此工作区，再运行 Pi。': 'Trust this workspace before running Pi.',
  '请先在 VS Code 中打开一个本地文件夹。': 'Open a local folder in VS Code first.',
  'pi.additionalArgs 不能覆盖 RPC、会话、工具或扩展参数。': 'pi.additionalArgs cannot override RPC, session, tool, or extension arguments.',

  // ---- session / model guards ----
  '请先停止当前任务，再切换会话、模型或模式。': 'Stop the current task before switching sessions, models, or modes.',
  '上一条消息正在提交。': 'The previous message is still being submitted.',
  'Pi 扩展取消了会话切换。': 'Pi cancelled the session switch.',
  'Pi 扩展取消了分叉。': 'Pi cancelled the fork.',
  'Pi 扩展取消了克隆。': 'Pi cancelled the clone.',
  'Pi 扩展取消了跳转。': 'Pi cancelled the jump.',
  '会话列表已变化，请重新打开 Resume 后再试。': 'The session list changed. Reopen Resume and try again.',
  '无法离开当前会话，未执行删除。': 'Could not leave the current session, so nothing was deleted.',
  '会话不属于当前工作区。': 'That session does not belong to this workspace.',
  '会话文件已变化，请重新打开 Resume 后再试。': 'That session file changed. Reopen Resume and try again.',
  '会话已经变化，找不到这条消息。请重新打开会话树后再试。': 'This session changed and that message is gone. Reopen the session tree and try again.',
  '只能从用户消息分叉。': 'Only user messages can be forked from.',
  '当前会话还没有消息，无需克隆。': 'This session has no messages, so there is nothing to clone.',
  'Pi 没有加载会话树扩展，请重新连接 Pi 后再试。': 'Pi did not load the session tree extension. Reconnect Pi and try again.',
  'Pi 没有执行会话树跳转。': 'Pi did not perform the session tree jump.',
  'Pi 没有返回会话树跳转结果。': 'Pi did not return a session tree result.',
  '该模型不在 Pi 的可用模型列表中。': 'That model is not in Pi\'s available model list.',
  '该模型不支持这个思考级别。': 'That model does not support this thinking level.',
  '未知权限模式。': 'Unknown permission mode.',
  '一次最多添加 12 个文件。': 'You can attach at most 12 files at a time.',

  // ---- export / import ----
  '当前还没有可导出的会话。': 'There is no session to export yet.',
  'Pi 会话': 'Pi session',
  '导出会话': 'Export session',
  '导入会话': 'Import session',
  '导出目标就是当前会话文件，无需重复复制。': 'That target is the current session file, so nothing was copied.',
  '会话已导出到 {path}': 'Session exported to {path}',
  '已导入会话：{name}': 'Imported session: {name}',
  '会话已导入。': 'Session imported.',
  '未指定要删除的会话。': 'No session was given to delete.',
  '请使用导入会话按钮。': 'Use the import session button instead.',
  '只能导入属于当前工作区的 Pi 会话。': 'Only Pi sessions that belong to this workspace can be imported.',
  '会话文件不是有效的 JSONL。': 'That session file is not valid JSONL.',
  '会话超过 8 MB。': 'The session exceeds 8 MB.',
  '会话超过 8 MB，请在电脑上导出。': 'The session exceeds 8 MB. Export it on the computer.',

  // ---- code rewind / preview ----
  '这条消息之后没有可以回退的文件改动。': 'No file changes after this message can be rewound.',
  '请先保存或撤销编辑器中这些文件的修改：{files}': 'Save or revert these modified files in the editor first: {files}',
  '已把 {n} 个文件恢复到这条消息之前，对话保持不变。': 'Restored {n} files to their state before this message; the conversation is unchanged.',
  '快照中的路径不在工作区内：{file}': 'The snapshot path is outside the workspace: {file}',
  '回退所需的快照已不存在：{file}': 'The snapshot needed for the rewind no longer exists: {file}',
  '回退所需的快照已损坏：{file}': 'The snapshot needed for the rewind is corrupted: {file}',
  '文件预览最多支持 2 MB。': 'File previews are limited to 2 MB.',
  '不支持预览二进制文件。': 'Binary files cannot be previewed.',
  '只能打开当前工作区内的文件。': 'Only files inside the current workspace can be opened.',
  '不支持二进制文件，请添加代码或图片。': 'Binary files are not supported. Attach code or an image instead.',
  '图片超过 5 MB，请先压缩。': 'The image exceeds 5 MB. Compress it first.',
  '{label} 超过上下文大小限制。可选中需要的代码再添加。': '{label} exceeds the context size limit. Select the part you need and attach that.',
  '设置值无效，请检查端口、上下文限制和执行方式。': 'Those settings are invalid. Check the port, context limit, and permission mode.',

  // ---- folder / permission settings ----
  'Pi 可执行文件': 'Pi executable',
  '默认模型': 'Default model',
  '默认执行方式': 'Default permission mode',
  '默认思考深度': 'Default thinking level',
  '单个文本附件上限（字节）': 'Text attachment limit (bytes)',
  '局域网端口': 'LAN port',
  '自动恢复上次会话': 'Resume the last session automatically',
  '保存设置': 'Save settings',
  '设置已保存。': 'Settings saved.',

  // ---- notices (host) ----
  '会话已移入回收站。': 'Session moved to the trash.',
  '已克隆到新会话，之后的对话不会影响原会话。': 'Cloned into a new session; later replies will not affect the original.',
  '已分叉到新会话，可以修改这条消息后重新发送。原会话保留在历史会话中。': 'Forked into a new session. Edit the message and send it again; the original stays in the session history.',
  '已把 {n} 个文件恢复到这条消息之前，并分叉到新会话，可以修改这条消息后重新发送。原会话保留在历史会话中。': 'Restored {n} files to their state before this message and forked into a new session. Edit the message and send it again; the original stays in the session history.',
  '已回到所选位置，原分支保留在会话树中。': 'Jumped back to that point; the branch you left stays in the session tree.',
  '已把 {n} 个文件恢复到这条消息之前，并回到所选位置，原分支保留在会话树中。': 'Restored {n} files to their state before this message and jumped back; the branch you left stays in the session tree.',
  '已总结离开的分支、回到所选位置，原分支保留在会话树中。': 'Summarized the branch you left, then jumped back; that branch stays in the session tree.',
  '已把 {n} 个文件恢复到这条消息之前，并总结离开的分支、回到所选位置，原分支保留在会话树中。': 'Restored {n} files to their state before this message, summarized the branch you left, and jumped back; that branch stays in the session tree.',
  'Pi 运行日志': 'Pi agent log',
  '暂无运行日志。': 'No log output yet.',
  '请在电脑上开启或关闭局域网访问。': 'Turn LAN access on or off on the computer.',
  '快捷命令：/new 新会话 · /resume 恢复会话 · /tree 会话树 · /fork 分叉 · /clone 克隆 · /model 切换模型 · /compact 压缩上下文。输入 @ 添加文件，Enter 发送，Shift+Enter 换行，Esc 停止。':
    'Quick commands: /new new session · /resume resume · /tree session tree · /fork fork · /clone clone · /model switch model · /compact compact context. Type @ to attach a file, Enter to send, Shift+Enter for a newline, Esc to stop.',

  // ---- activity (host) ----
  '正在思考': 'Thinking',
  '正在回复': 'Responding',
  '已停止': 'Stopped',
  '正在压缩上下文': 'Compacting context',
  '正在总结离开的分支': 'Summarizing the branch you left',
  '正在重试 ({n})': 'Retrying ({n})',
  '准备执行 {tool}': 'Preparing {tool}',
  '正在执行 {tool}': 'Running {tool}',
  '工具': 'tool',

  // ---- tree rows ----
  '压缩摘要：{text}': 'Compaction summary: {text}',
  '分支摘要：{text}': 'Branch summary: {text}',
  '回复已中断': 'Reply interrupted',

  // ---- rpc ----
  '无法启动 Pi：{message}。请安装 Pi 或设置 pi.executable。': 'Could not start Pi: {message}. Install Pi or set pi.executable.',
  'Pi 进程已退出 ({code}){stderr}': 'The Pi process exited ({code}){stderr}',
  'Pi 尚未连接。': 'Pi is not connected yet.',
  'Pi {type} 请求超时。可查看日志或重启 Agent。': 'The Pi {type} request timed out. Check the log or restart the agent.',
  'Pi 连接已关闭。': 'The Pi connection is closed.',
  'Pi 正在重启或关闭。': 'Pi is restarting or shutting down.',

  // ---- guard (runs inside the Pi child) ----
  '允许执行 {tool}？': 'Run {tool}?',
  'VS Code 会话树跳转（扩展内部使用）': 'VS Code session tree jump (internal)',

  // ---- remote server errors ----
  '局域网服务正在启动，请稍后再试。': 'LAN access is still starting. Try again in a moment.',
  '局域网请求失败。': 'The LAN request failed.',
  '端口 {port} 已被占用，请在 Pi 设置中修改局域网端口。': 'Port {port} is already in use. Change the LAN port in the Pi settings.',
  '请发送 JSON。': 'Send JSON.',
  '请求超过 16 MB。': 'The request exceeds 16 MB.',
  '访问地址不受支持。': 'That access address is not supported.',
  '拒绝跨站请求。': 'Cross-site requests are rejected.',
  '无效的连接请求。': 'Invalid pairing request.',
  '连接链接已失效，请重新扫描电脑上的二维码。': 'The pairing link expired. Scan the QR code on the computer again.',
  '连接数量已达上限，请重新开启局域网访问。': 'The connection limit was reached. Turn LAN access off and on again.',
  '请从电脑上的手机远程入口扫描二维码连接。': 'Pair from the phone remote panel on the computer by scanning its QR code.',
  '无效的客户端。': 'Invalid client.',
  '客户端不属于此连接。': 'That client does not belong to this connection.',
  '最多同时连接 16 个页面。': 'At most 16 pages can be connected at once.',
  '无效或过大的请求。': 'Invalid or oversized request.',
  '无效的客户端请求。': 'Invalid client request.',
  '连接已断开，请等待重新连接后再操作。': 'The connection dropped. Wait for it to reconnect before trying again.',
  '不支持此操作。': 'That action is not supported.',
  '接口不存在。': 'No such endpoint.',
  '请求方法不受支持。': 'That request method is not supported.',

  // ---- webview: connection ----
  '正在连接电脑…': 'Connecting to the computer…',
  '已连接 Pi · 使用你的现有配置': 'Connected to Pi · using your existing configuration',
  '连接遇到问题，请检查 Pi 设置': 'Connection problem. Check the Pi settings.',
  '正在连接 Pi…': 'Connecting to Pi…',
  '重新连接': 'Reconnect',
  '就绪': 'Ready',
  '连接中': 'Connecting',
  '离线': 'Offline',

  // ---- webview: modes and thinking ----
  '询问权限': 'Ask permission',
  '修改文件、运行命令前确认': 'Confirm before edits and commands',
  '自动执行': 'Auto',
  '允许 Pi 执行工具和修改文件': 'Let Pi run tools and edit files',
  '规划模式': 'Plan',
  '只读和搜索，先给出实现方案': 'Read and search only; propose a plan first',
  '关闭思考': 'No thinking',
  '极简思考': 'Minimal thinking',
  '轻量思考': 'Light thinking',
  '标准思考': 'Standard thinking',
  '深度思考': 'Deep thinking',
  '更深思考': 'Deeper thinking',
  '最大思考': 'Maximum thinking',
  '执行方式': 'Permission mode',
  '当前会话': 'This session',
  '设置默认执行方式': 'Set the default permission mode',
  '默认：{mode} · 新会话生效': 'Default: {mode} · applies to new sessions',

  // ---- webview: header and menus ----
  '新建会话': 'New session',
  '会话树': 'Session tree',
  '更多操作': 'More actions',
  '手机远程': 'Phone remote',
  '在编辑器中打开': 'Open in editor',
  '克隆当前会话': 'Clone this session',
  '重新连接 Pi': 'Reconnect Pi',
  '扩展设置': 'Extension settings',
  '查看运行日志': 'View log',
  '重试': 'Retry',
  '设置': 'Settings',
  '日志': 'Log',
  '关闭菜单': 'Close menu',
  '关闭面板': 'Close panel',
  'Pi 设置': 'Pi settings',
  '文件预览': 'File preview',

  // ---- webview: welcome ----
  '你的代码伙伴': 'Your coding partner',
  '今天想一起构建什么？': 'What shall we build today?',
  '理解代码，解决问题，把想法变成现实。': 'Understand code, solve problems, ship ideas.',
  '读懂这个项目': 'Understand this project',
  '架构、入口与关键模块': 'Architecture, entry points, key modules',
  '请探索当前项目，说明它的用途、技术栈、目录结构和主要入口，给出简明的架构概览。': 'Explore this project and explain what it does, its stack, its directory layout, and its main entry points. Give a concise architecture overview.',
  '检查代码改动': 'Review my changes',
  '发现问题，提出建议': 'Spot problems, suggest fixes',
  '请检查当前工作区的 Git 改动，指出潜在的 bug 和需要改进的地方。先审查，不要修改文件。': 'Review the uncommitted changes in this workspace and point out potential bugs and improvements. Only review; do not edit files.',
  '实现一个功能': 'Build a feature',
  '从需求到可运行的代码': 'From requirement to running code',
  '我想在这个项目中实现一个功能：': 'I want to build a feature in this project: ',
  '解释当前文件': 'Explain this file',
  '梳理逻辑与设计思路': 'Walk through logic and design',
  '请解释我附加的文件或选中代码，包括核心逻辑、依赖关系和需要注意的地方。': 'Explain the file or selection I attached: its core logic, dependencies, and anything worth watching out for.',

  // ---- webview: transcript ----
  '已连接': 'Connected',
  '等待你的确认': 'Waiting for your approval',
  '正在处理': 'Working',
  '执行过程': 'Execution steps',
  '思考过程': 'Thinking',
  '思考': 'Thinking',
  '（图片或附件）': '(image or attachment)',
  '分叉或回到这里': 'Fork or rewind here',
  '复制回复': 'Copy reply',
  '已复制': 'Copied',
  '已完成': 'Done',
  '进行中': 'Running',
  '失败': 'Failed',
  '记录': 'Record',
  '读取': 'Read',
  '编辑': 'Edit',
  '写入': 'Write',
  '运行命令': 'Run command',
  '秒': 's',
  '打开文件': 'Open file',

  // ---- webview: approval ----
  'Pi 工具权限确认': 'Pi tool approval',
  'Pi 需要你的确认': 'Pi needs your confirmation',
  '拒绝': 'Deny',
  '取消': 'Cancel',
  '允许这一次': 'Allow once',
  '提交': 'Submit',

  // ---- webview: composer ----
  '添加文件或图片': 'Attach a file or image',
  '添加到上下文': 'Add to context',
  '搜索工作区文件': 'Search workspace files',
  '搜索工作区文件或图片': 'Search workspace files or images',
  '编辑器中选中的代码': 'Selection in the editor',
  '编辑器中的当前文件': 'Current file in the editor',
  '没有匹配的文件': 'No matching files',
  '把当前文件或选中代码添加到上下文': 'Attach the current file or selection',
  '选中代码': 'Selection',
  '移除 {label}': 'Remove {label}',
  '添加文件': 'Attach files',
  '快捷命令': 'Quick commands',
  '发送消息给 Pi': 'Send a message to Pi',
  '补充指令，或告诉 Pi 调整方向…': 'Add instructions, or tell Pi to change course…',
  '描述你的想法，@ 添加文件…': 'Describe what you want. Type @ to attach files.',
  '发送补充指令': 'Send additional instructions',
  '发送消息': 'Send message',
  'Enter 发送': 'Enter to send',
  '立即补充': 'Steer now',
  '任务后发送': 'Send after task',
  '在下一个工具批次结束后补充指令': 'Add the instruction after the next tool batch',
  '等待当前任务完成后发送': 'Send once the current task finishes',
  '停止当前任务': 'Stop the current task',
  '正在连接': 'Connecting',
  '选择模型': 'Select model',
  '搜索模型': 'Search models',
  '搜索模型或提供商': 'Search models or providers',
  '先在 Pi 中配置模型或登录提供商。': 'Configure a model or sign in to a provider in Pi first.',
  '思考深度': 'Thinking level',
  '查看当前会话状态': 'Session status',
  '会话': 'Session',
  '会话 ID': 'Session ID',
  '会话文件': 'Session file',
  '模型': 'Model',
  '上下文': 'Context',
  '费用': 'Cost',
  '消息': 'Messages',
  '未创建': 'Not created',
  '未选择': 'None',
  '压缩会话': 'Compact session',
  '执行 /compact，减少当前上下文占用': 'Run /compact to shrink the current context',
  '打开项目文件夹': 'Open a project folder',
  '最近消息': 'Latest',
  '滚动到最新消息': 'Scroll to the latest message',
  '最新消息': 'Latest',
  '条补充指令等待处理': 'queued instructions pending',
  '个文件已修改': 'files changed',

  // ---- webview: branch menu ----
  '对话': 'Conversation',
  '代码': 'Code',
  '回到这里重新编辑': 'Rewind and edit here',
  '在当前会话中回到这条消息之前，原分支保留在会话树': 'Return to just before this message in this session; the branch stays in the tree',
  '总结后回到这里': 'Summarize, then rewind here',
  '先由模型总结离开的分支，再附到新位置': 'Have the model summarize the branch you leave, then attach it at the new spot',
  '分叉到新会话': 'Fork into a new session',
  '把这条消息之前的对话复制到新会话，原会话不变': 'Copy the conversation up to this message into a new session; the original is untouched',
  '之后 Pi 改了 {n} 个文件': 'Pi changed {n} files after this',
  '回退代码到这里': 'Rewind code to here',
  '把文件恢复到这条消息之前，对话不变': 'Restore files to before this message; the conversation is unchanged',
  '回退代码并回到这里': 'Rewind code and return here',
  '恢复文件，并在当前会话中回到这条消息之前': 'Restore files and return to before this message in this session',
  '回退代码并分叉': 'Rewind code and fork',
  '恢复文件，并把之前的对话复制到新会话': 'Restore files and copy the earlier conversation into a new session',
  '这条消息之后 Pi 没有修改过文件。': 'Pi did not change any file after this message.',
  '恢复 {n} 个文件到这条消息之前': 'Restore {n} files to before this message',
  '删除': 'Delete',
  '只恢复 Pi 用 edit / write 改过的文件，之后对这些文件的手动修改会被覆盖；shell 命令造成的改动不会撤销。':
    'Only files Pi changed with edit / write are restored. Manual edits made to them afterwards are overwritten, and changes made by shell commands are not undone.',
  '返回': 'Back',

  // ---- webview: tree ----
  '返回聊天': 'Back to chat',
  '开始新会话': 'Start a new session',
  '恢复会话': 'Resume a session',
  '打开会话树，回到任意节点': 'Open the session tree and jump to any node',
  '从之前的消息分叉到新会话': 'Fork from an earlier message into a new session',
  '压缩当前上下文': 'Compact the current context',
  '快捷键和使用帮助': 'Shortcuts and help',
  '回退代码': 'Rewind code',
  '回退并回到这里': 'Rewind and return here',
  '回退并分叉': 'Rewind and fork',
  '从消息分叉': 'Fork from a message',
  '把当前分支复制到新会话': 'Copy this branch into a new session',
  '克隆当前分支': 'Clone this branch',
  '搜索要分叉的消息': 'Search messages to fork from',
  '搜索这个会话的消息': 'Search messages in this session',
  '点击一条消息：它之前的对话复制到新会话，消息放回输入框，原会话不变。': 'Pick a message: the conversation before it is copied into a new session, the message goes back to the composer, and the original is unchanged.',
  '没有匹配的消息': 'No matching messages',
  '还没有可以分叉的消息': 'No messages to fork from yet',
  '还没有可以跳转的消息': 'No messages to jump to yet',
  '回到之前的消息继续后，原来的分支会保留在这里。': 'When you rewind and continue, the branch you leave is kept here.',
  '你': 'You',
  '（无文本）': '(no text)',
  '当前': 'Current',
  '回到这条消息之前，放回输入框': 'Rewind to before this message and restore it to the composer',
  '回到这里继续': 'Continue from here',
  '总结离开的分支后跳转': 'Summarize the branch you leave, then jump',
  '从这里分叉到新会话': 'Fork into a new session from here',

  // ---- webview: resume ----
  '搜索会话': 'Search sessions',
  '搜索这个项目的会话': 'Search this project\'s sessions',
  '没有匹配的会话': 'No matching sessions',
  '对话会自动保存在这里': 'Conversations are saved here automatically',
  '也可以恢复在 Pi 终端中创建的会话。': 'You can also resume sessions created in the Pi terminal.',
  '请先停止当前任务，再删除当前会话': 'Stop the current task before deleting this session',
  '移入回收站': 'Move to trash',
  '删除会话：{title}': 'Delete session: {title}',
  '删除确认：{title}': 'Confirm deletion: {title}',
  '将“{title}”移入回收站？': 'Move “{title}” to the trash?',
  '当前对话会切到新会话，可从系统回收站恢复此记录。': 'The chat switches to a new session. You can restore this entry from the system trash.',
  '可从系统回收站恢复此记录。': 'You can restore this entry from the system trash.',

  // ---- webview: panels ----
  '局域网访问已开启 · {n} 个页面在线': 'LAN access is on · {n} pages connected',
  '手机与电脑连接同一 Wi-Fi 后，在这里开启访问。': 'Join the same Wi-Fi as your computer, then turn on access here.',
  '扫码打开同一会话，可发送消息、审批工具和管理会话。电脑需保持 VS Code 运行。': 'Scan to open the same session: send messages, approve tools, and manage sessions. Keep VS Code running on the computer.',
  '电脑地址': 'Computer address',
  '选择局域网地址': 'Choose a LAN address',
  '手机连接二维码': 'Phone pairing QR code',
  '连接链接': 'Pairing link',
  '手机连接链接': 'Phone pairing link',
  '复制连接链接': 'Copy pairing link',
  '链接包含访问令牌，持有链接的人可以操作此项目。关闭访问后，链接和所有连接立即失效。': 'The link contains an access token, and anyone holding it can act on this project. Turning access off invalidates the link and all connections immediately.',
  '关闭局域网访问': 'Turn off LAN access',
  '开启局域网访问': 'Turn on LAN access',
  '在电脑的“手机远程”面板中关闭局域网访问。': 'Turn LAN access off from the phone remote panel on the computer.',
  '复制内容': 'Copy contents',
  '在电脑编辑器中打开': 'Open in the computer\'s editor',
  'provider/model-id，留空使用 Pi 默认值': 'provider/model-id, empty uses Pi\'s default',
  '默认执行方式用于新会话；可执行文件在重新连接 Pi 时生效，默认模型和思考深度在重新加载扩展后采用。端口在下次开启局域网访问时生效。':
    'The default permission mode applies to new sessions. The executable applies when Pi reconnects; the default model and thinking level apply after the extension reloads. The port applies the next time LAN access starts.',

  // ---- markdown / remote browser ----
  '复制代码': 'Copy code',
  '复制': 'Copy',
  '[图片：{alt}]': '[image: {alt}]',
  '连接失败，请重试。': 'Connection failed. Try again.',
  '连接已失效，请重新扫描电脑上的二维码。': 'The connection expired. Scan the QR code on the computer again.',
  '与电脑的连接已断开，正在重新连接…': 'Disconnected from the computer; reconnecting…',
  '与电脑的连接已断开，请等待重新连接后再操作。': 'Disconnected from the computer. Wait for it to reconnect.',
  '浏览器无法复制，请长按选择文本。': 'This browser cannot copy. Long-press to select the text.',
  '手机网络已断开，网络恢复后会自动连接电脑。': 'The phone lost its network. It reconnects to the computer automatically.',
  '第 {n} 轮': 'Turn {n}',
  '第 {n} 轮：{text}': 'Turn {n}: {text}',
  '图片或附件': 'image or attachment',
  '对话导航': 'Conversation navigation',
} as const;

export type MsgKey = keyof typeof en;

function fill(template: string, params?: Record<string, string | number>) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
}

export function translate(lang: Lang, key: MsgKey, params?: Record<string, string | number>) {
  return lang === 'zh' ? fill(key, params) : fill(en[key] ?? key, params);
}

let current: Lang = 'en';

/** Set once per surface: the extension host on activation, the webview on each snapshot. */
export function setLang(next: Lang) { current = next; }
export function getLang() { return current; }
export function t(key: MsgKey, params?: Record<string, string | number>) { return translate(current, key, params); }

/** `zh` for any Chinese locale, `en` for everything else. */
export function langFromLocale(locale: string | undefined): Lang {
  return (locale ?? '').toLowerCase().startsWith('zh') ? 'zh' : 'en';
}
