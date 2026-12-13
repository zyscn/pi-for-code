import * as vscode from 'vscode';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { diffLines } from 'diff';
import { Conversation } from './conversation';
import { PiRpc } from './rpc';
import { Attachment, HostMessage, HostSink, ModelInfo, OpenTarget, PermissionMode, SettingsInfo, Snapshot, ThinkingLevel, TreeRow, UiRequest, WebviewMessage, cleanPrompt, treeCommand } from './protocol';
import { RemoteServer } from './remote-server';
import { RestoreTarget, applyRestore, prepareRestore, pruneCheckpoints, restorePlan } from './checkpoints';
import { buildTreeRows, findUserEntry, loadSessionTree } from './tree';
import { composePrompt, createAttachment, listSessions, samePath, sessionDirectory, validateSession, workspaceFile } from './workspace';
import { t, getLang, setLang, langFromLocale, type Lang } from '../shared/i18n';

function modelInfo(model: any): ModelInfo | undefined {
  return model ? { id: model.id, name: model.name ?? model.id, provider: model.provider, contextWindow: model.contextWindow ?? 0, reasoning: !!model.reasoning } : undefined;
}
/** The four ways a tree jump can be described: files restored or not, summarised or not. */
function navigateNotice(files: number, summarize: boolean) {
  if (files) return summarize
    ? t('已把 {n} 个文件恢复到这条消息之前，并总结离开的分支、回到所选位置，原分支保留在会话树中。', { n: files })
    : t('已把 {n} 个文件恢复到这条消息之前，并回到所选位置，原分支保留在会话树中。', { n: files });
  return summarize ? t('已总结离开的分支、回到所选位置，原分支保留在会话树中。') : t('已回到所选位置，原分支保留在会话树中。');
}
const dialogs = new Set(['confirm', 'select', 'input', 'editor']);
export class PiController implements vscode.Disposable {
  readonly conversation = new Conversation();
  readonly output = vscode.window.createOutputChannel('Pi Agent');
  private rpc?: PiRpc;
  private starting?: Promise<void>;
  private disposed = false;
  private mutation: Promise<unknown> = Promise.resolve();
  private sinks = new Set<(message: HostMessage) => void>();
  private remoteSinks = new Set<HostSink>();
  private changed = new Map<string, { before: string; after: string }>();
  private beforeTools = new Map<string, Promise<{ file: string; text: string } | undefined>>();
  private diffContents = new Map<string, string>();
  private currentSessionFile?: string;
  private promptPending = false;
  private treeReady = false;
  private treeResult?: { cancelled: boolean; error?: string };
  private opened?: { target: OpenTarget; at: number };
  private readonly checkpointDir: string;
  private dialogQueue: UiRequest[] = [];
  private dialogTimers = new Map<string, NodeJS.Timeout>();
  private timer?: NodeJS.Timeout;
  private remoteServer?: RemoteServer;
  private remoteMutation: Promise<unknown> = Promise.resolve();
  private logs: string[] = [];
  private statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 90);
  private subscriptions: vscode.Disposable[] = [];
  state: Snapshot;

  constructor(private context: vscode.ExtensionContext) {
    const config = vscode.workspace.getConfiguration('pi');
    const root = vscode.workspace.workspaceFolders?.[0];
    this.state = {
      lang: this.resolveLang(),
      connection: 'disconnected', workspace: root?.name ?? t('打开文件夹开始'), workspacePath: root?.uri.fsPath ?? '',
      running: false, activity: '', mode: config.get<PermissionMode>('permissionMode', 'ask'), defaultMode: config.get<PermissionMode>('permissionMode', 'ask'), thinkingLevel: config.get<ThinkingLevel>('thinkingLevel', 'medium'),
      thinkingLevels: ['off', 'minimal', 'low', 'medium', 'high'], models: [], items: [], attachments: [], changes: [], sessions: [], commands: [], queue: [], tokens: 0, cost: 0, statuses: [], remote: { enabled: false, urls: [], clients: 0 }
    };
    this.statusBar.command = 'pi.open'; this.statusBar.tooltip = t('打开 Pi 聊天'); this.statusBar.show();
    // guard.ts stores what Pi's edits replaced here; sessions only keep references to these blobs.
    this.checkpointDir = path.join(context.globalStorageUri.fsPath, 'checkpoints');
    void pruneCheckpoints(this.checkpointDir, 30 * 24 * 60 * 60 * 1000);
    this.subscriptions.push(vscode.workspace.registerTextDocumentContentProvider('pi-diff', { provideTextDocumentContent: uri => this.diffContents.get(uri.toString()) ?? '' }));
    this.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(() => this.updateActiveFile()));
    this.subscriptions.push(vscode.window.onDidChangeTextEditorSelection(() => this.updateActiveFile()));
    this.subscriptions.push(vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration('pi.permissionMode')) {
        this.state.defaultMode = vscode.workspace.getConfiguration('pi').get<PermissionMode>('permissionMode', 'ask');
        if (!this.rpc?.alive && !this.starting) this.state.mode = this.state.defaultMode;
      }
      if (event.affectsConfiguration('pi.language')) this.state.lang = this.resolveLang();
      if (event.affectsConfiguration('pi')) this.broadcast();
    }));
    this.updateActiveFile();
    const updateTheme = () => { this.state.theme = { className: vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Light ? 'vscode-light' : vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.HighContrastLight ? 'vscode-high-contrast-light' : vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.HighContrast ? 'vscode-high-contrast' : 'vscode-dark', variables: {} }; this.schedule(); };
    this.subscriptions.push(vscode.window.onDidChangeActiveColorTheme(updateTheme)); updateTheme();
  }
  /** `pi.language` wins; otherwise follow the VS Code display language, defaulting to English. */
  private resolveLang(): Lang {
    const preference = vscode.workspace.getConfiguration('pi').get<string>('language', 'auto');
    setLang(preference === 'zh' || preference === 'en' ? preference : langFromLocale(vscode.env.language));
    return getLang();
  }
  subscribe(sink: (message: HostMessage) => void, remote = false) {
    this.sinks.add(sink); sink({ type: 'snapshot', state: this.snapshot() });
    if (remote) this.remoteSinks.add(sink);
    return { dispose: () => { this.sinks.delete(sink); this.remoteSinks.delete(sink); } };
  }
  snapshot(): Snapshot {
    return { ...this.state, items: this.conversation.items, running: this.conversation.running || this.promptPending, activity: this.conversation.activity, queue: this.conversation.queue, dialog: this.dialogQueue[0], attachments: this.state.attachments.map(({ text, image, ...a }) => ({ ...a, ...(image ? { image: { ...image, data: '' } } : {}) })) };
  }
  private post(message: HostMessage) { for (const sink of this.sinks) if (message.type === 'snapshot' || !this.remoteSinks.has(sink)) sink(message); }
  private log(text: string) { this.output.appendLine(text); this.logs.push(text.slice(0, 4096)); if (this.logs.length > 300) this.logs.shift(); }
  async startRemote(port?: number) {
    const run = this.remoteMutation.catch(() => {}).then(async () => {
      await this.connect();
      if (!this.remoteServer) this.remoteServer = new RemoteServer(this, path.join(this.context.extensionPath, 'dist'), () => { this.state.remote = this.remoteServer!.info(); this.broadcast(); });
      return this.remoteServer.start(port ?? vscode.workspace.getConfiguration('pi').get<number>('remotePort', 7681));
    }); this.remoteMutation = run; return run;
  }
  async stopRemote() { const run = this.remoteMutation.catch(() => {}).then(async () => { await this.remoteServer?.stop(); }); this.remoteMutation = run; return run; }
  private broadcast() {
    if (this.disposed) return;
    this.statusBar.text = `${this.snapshot().running ? '$(loading~spin)' : '$(comment-discussion)'} Pi${this.state.model ? ` · ${this.state.model.name}` : ''}`;
    this.post({ type: 'snapshot', state: this.snapshot() });
  }
  private schedule() { if (!this.timer) this.timer = setTimeout(() => { this.timer = undefined; this.broadcast(); }, 40); }
  private updateActiveFile() {
    const editor = vscode.window.activeTextEditor;
    const folder = editor ? vscode.workspace.getWorkspaceFolder(editor.document.uri) : undefined;
    this.state.activeFile = editor && folder && folder.uri.fsPath === this.state.workspacePath ? { path: editor.document.uri.fsPath, label: vscode.workspace.asRelativePath(editor.document.uri, false), selection: !editor.selection.isEmpty } : undefined;
    this.schedule();
  }
  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.mutation.catch(() => {}).then(operation); this.mutation = next; return next;
  }
  async connect() {
    if (this.disposed) throw new Error(t('Pi 扩展已关闭。'));
    if (this.starting) return this.starting;
    if (this.rpc?.alive && this.state.connection === 'ready') return;
    this.starting = this.startAgent();
    try { await this.starting; } finally { this.starting = undefined; }
  }
  private async startAgent() {
    if (!vscode.workspace.isTrusted) throw new Error(t('请先信任此工作区，再运行 Pi。'));
    if (!this.state.workspacePath) throw new Error(t('请先在 VS Code 中打开一个本地文件夹。'));
    if (this.rpc) await this.rpc.stop();
    this.state.connection = 'connecting'; this.state.error = undefined; this.broadcast();
    const config = vscode.workspace.getConfiguration('pi');
    const args = config.get<string[]>('additionalArgs', []);
    if (args.some(arg => /^(--mode|--session(?:-id|-dir)?|--continue|--resume|--fork|--no-session|--print|--tools|--exclude-tools|--extension|-e|-p|-t|-r|-c)(=|$)/.test(arg))) {
      this.state.connection = 'error'; this.state.error = t('pi.additionalArgs 不能覆盖 RPC、会话、工具或扩展参数。'); this.broadcast(); throw new Error(this.state.error);
    }
    let session = this.currentSessionFile;
    if (!session && config.get('autoResume', true)) session = this.context.workspaceState.get<string>('lastSession');
    if (session) session = await validateSession(this.state.workspacePath, session).catch(() => undefined);
    const launchArgs = [...args, '--mode', 'rpc', '--approve', '--extension', path.join(this.context.extensionPath, 'dist', 'guard.mjs')];
    if (!session) launchArgs.push('--thinking', this.state.thinkingLevel);
    const selected = this.state.model ? `${this.state.model.provider}/${this.state.model.id}` : !session ? config.get<string>('model') : undefined;
    if (selected) launchArgs.push('--model', selected);
    if (session) launchArgs.push('--session', session);
    if (this.state.mode === 'plan') launchArgs.push('--no-extensions', '--no-mcp', '--tools', 'read,grep,find,ls');
    const rpc = new PiRpc(); this.rpc = rpc;
    rpc.on('log', line => this.log(String(line)));
    rpc.on('event', event => { if (this.rpc === rpc) this.onEvent(event); });
    rpc.on('exit', ({ expected, error }) => {
      if (this.rpc !== rpc || expected || this.disposed) return;
      this.conversation.running = false; this.promptPending = false; this.clearDialogs();
      this.state.connection = 'error'; this.state.error = error.message; this.log(error.message); this.broadcast();
    });
    try {
      const initial = await rpc.start({ executable: config.get('executable', 'pi'), args: launchArgs, cwd: this.state.workspacePath, env: { ...process.env, PI_VSCODE_PERMISSION_MODE: this.state.mode, PI_VSCODE_CHECKPOINT_DIR: this.checkpointDir, PI_VSCODE_LOCALE: this.state.lang } });
      this.applyState(initial);
      await this.refresh(true);
      this.state.connection = 'ready'; this.broadcast();
    } catch (error) {
      this.state.connection = 'error'; this.state.error = (error as Error).message; this.log(this.state.error);
      await rpc.stop(); this.broadcast(); throw error;
    }
  }
  private applyState(data: any) {
    this.state.model = modelInfo(data.model); this.state.thinkingLevel = data.thinkingLevel ?? this.state.thinkingLevel;
    this.state.sessionId = data.sessionId; this.state.sessionName = data.sessionName; this.state.sessionFile = data.sessionFile;
    this.currentSessionFile = data.sessionFile;
    this.conversation.running = !!(data.isStreaming || data.isCompacting);
    if (data.sessionFile) void this.context.workspaceState.update('lastSession', data.sessionFile);
  }
  private async refresh(messages = false) {
    const rpc = this.rpc; if (!rpc?.alive) return;
    const requests = await Promise.allSettled([
      rpc.request('get_state'), rpc.request('get_available_models'), rpc.request('get_available_thinking_levels'), rpc.request('get_session_stats'), rpc.request('get_commands'),
      messages ? rpc.request('get_messages') : Promise.resolve(undefined), listSessions(this.state.workspacePath)
    ]);
    if (rpc !== this.rpc) return;
    const value = (index: number) => requests[index].status === 'fulfilled' ? (requests[index] as PromiseFulfilledResult<any>).value : undefined;
    if (value(0)) this.applyState(value(0));
    if (value(1)) this.state.models = value(1).models.map(modelInfo).filter(Boolean);
    if (value(2)) this.state.thinkingLevels = value(2).levels;
    if (value(3)) { this.state.tokens = value(3).contextUsage?.tokens ?? 0; this.state.cost = value(3).cost ?? 0; }
    if (value(4)) {
      const commands = value(4).commands as { name: string; description?: string }[];
      this.treeReady = commands.some(c => c.name === treeCommand);
      this.state.commands = commands.filter(c => c.name !== treeCommand).map(c => ({ name: c.name, description: c.description }));
    }
    if (value(5)) this.conversation.reset(value(5).messages);
    if (value(6)) this.state.sessions = value(6);
    this.broadcast();
  }
  private onEvent(event: Record<string, any>) {
    if (event.type === 'extension_ui_request') { this.onUiRequest(event as UiRequest); return; }
    this.conversation.handle(event);
    if (event.type === 'agent_start') this.promptPending = false;
    if (event.type === 'tool_execution_end') void this.finishTool(event);
    if (event.type === 'agent_settled') {
      this.promptPending = false; this.clearDialogs();
      void this.refresh().catch(error => this.log(String(error)));
    }
    this.schedule();
  }
  private async readSnapshot(requested: string) {
    const file = path.resolve(this.state.workspacePath, requested);
    const relative = path.relative(this.state.workspacePath, file);
    if (relative.startsWith('..') || path.isAbsolute(relative)) return undefined;
    try { const stat = await fs.stat(file); if (stat.size > 2 * 1024 * 1024) return undefined; return { file, text: await fs.readFile(file, 'utf8') }; }
    catch (error) { return (error as NodeJS.ErrnoException).code === 'ENOENT' ? { file, text: '' } : undefined; }
  }
  private async finishTool(event: Record<string, any>) {
    const sessionId = this.state.sessionId;
    const before = await this.beforeTools.get(event.toolCallId); this.beforeTools.delete(event.toolCallId);
    if (!before || event.isError) return;
    const after = await this.readSnapshot(before.file); if (!after) return;
    if (sessionId !== this.state.sessionId) return;
    const original = this.changed.get(before.file)?.before ?? before.text;
    if (original === after.text) this.changed.delete(before.file); else this.changed.set(before.file, { before: original, after: after.text });
    this.updateChanges();
  }
  private updateChanges() {
    this.state.changes = [...this.changed.entries()].map(([file, contents]) => {
      const parts = diffLines(contents.before, contents.after);
      return { path: file, additions: parts.filter(p => p.added).reduce((n, p) => n + (p.count ?? 0), 0), deletions: parts.filter(p => p.removed).reduce((n, p) => n + (p.count ?? 0), 0) };
    }); this.broadcast();
  }
  private onUiRequest(request: UiRequest) {
    if (request.method === 'notify' && typeof request.message === 'string') {
      try {
        const record = JSON.parse(request.message);
        if (record.tag === 'pi-vscode:file-before') {
          if (typeof record.toolCallId === 'string' && typeof record.file === 'string' && typeof record.before === 'string') {
            this.beforeTools.set(record.toolCallId, Promise.resolve({ file: record.file, text: record.before }));
          }
          return;
        }
        if (record.tag === 'pi-vscode:tree') { this.treeResult = { cancelled: record.cancelled === true, error: typeof record.error === 'string' ? record.error : undefined }; return; }
      } catch { /* Normal human-readable Pi notification. */ }
    }
    if (dialogs.has(request.method)) {
      this.dialogQueue.push(request);
      if (request.timeout) this.dialogTimers.set(request.id, setTimeout(() => { this.removeDialog(request.id); this.broadcast(); }, request.timeout));
    } else if (request.method === 'notify') this.notice(request.message ?? '');
    else if (request.method === 'set_editor_text') this.post({ type: 'draft', text: String(request.text ?? '') });
    else if (request.method === 'setTitle') this.state.sessionName = request.title;
    else if (request.method === 'setStatus') {
      this.state.statuses = request.statusText ? [String(request.statusText)] : [];
    } else if (request.method === 'setWidget' && Array.isArray(request.widgetLines)) this.notice(request.widgetLines.join('\n'));
    this.broadcast();
  }
  private removeDialog(id: string) {
    const timer = this.dialogTimers.get(id); if (timer) clearTimeout(timer);
    this.dialogTimers.delete(id); this.dialogQueue = this.dialogQueue.filter(request => request.id !== id);
  }
  private clearDialogs() { for (const timer of this.dialogTimers.values()) clearTimeout(timer); this.dialogTimers.clear(); this.dialogQueue = []; }
  private notice(text: string) { this.conversation.items.push({ id: randomUUID(), role: 'notice', text }); this.broadcast(); }
  private requireIdle() { if (this.snapshot().running) throw new Error(t('请先停止当前任务，再切换会话、模型或模式。')); }

  async send(text: string, behavior: 'steer' | 'followUp' = 'steer', reply: HostSink = message => this.post(message)) {
    const trimmed = text.trim(); if (!trimmed) return;
    if (this.promptPending) throw new Error(t('上一条消息正在提交。'));
    const command = /^\/(new|clear|resume|history|tree|fork|clone|model|compact|help)(?:\s|$)/.exec(trimmed)?.[1];
    const local = command === 'history' ? 'resume' : command;
    if (local) {
      if (local === 'new' || local === 'clear') await this.newSession();
      else if (local === 'resume' || local === 'tree' || local === 'fork' || local === 'model') await this.open(local, reply);
      else if (local === 'clone') await this.clone();
      else if (local === 'compact') { await this.connect(); this.requireIdle(); this.conversation.running = true; this.conversation.activity = t('正在压缩上下文'); this.broadcast(); try { await this.rpc!.request('compact', { customInstructions: trimmed.slice(8).trim() || undefined }, 180000); } finally { this.conversation.running = false; await this.refresh(true); } }
      else this.notice(t('快捷命令：/new 新会话 · /resume 恢复会话 · /tree 会话树 · /fork 分叉 · /clone 克隆 · /model 切换模型 · /compact 压缩上下文。输入 @ 添加文件，Enter 发送，Shift+Enter 换行，Esc 停止。'));
      reply({ type: 'sent' }); return;
    }
    await this.connect();
    if (this.promptPending) throw new Error(t('上一条消息正在提交。'));
    const attachments = [...this.state.attachments];
    const wasRunning = this.conversation.running;
    this.promptPending = true; this.broadcast();
    try {
      const result = await this.rpc!.request('prompt', { ...composePrompt(trimmed, attachments), ...(wasRunning ? { streamingBehavior: behavior } : {}) }, 60000);
      this.state.attachments = this.state.attachments.filter(a => !attachments.some(sent => sent.id === a.id));
      this.promptPending = false;
      if (result?.disposition === 'handled') await this.refresh();
      else { const state = await this.rpc!.request('get_state'); this.applyState(state); }
      reply({ type: 'sent' }); this.broadcast();
    } catch (error) { this.promptPending = false; this.broadcast(); throw error; }
  }
  async stop() {
    if (!this.rpc?.alive) return;
    for (const request of this.dialogQueue) await this.rpc.write({ type: 'extension_ui_response', id: request.id, cancelled: true });
    this.clearDialogs();
    await this.rpc.request('clear_queue'); await this.rpc.request('abort', {}, 60000);
    this.promptPending = false; this.conversation.running = false; this.broadcast();
  }
  async restart() { return this.exclusive(async () => { await this.stop(); await this.rpc?.stop(); this.state.connection = 'disconnected'; await this.connect(); }); }
  async newSession() { return this.exclusive(() => this.createSession()); }
  private async createSession() {
    await this.connect(); this.requireIdle();
    this.state.defaultMode = vscode.workspace.getConfiguration('pi').get<PermissionMode>('permissionMode', 'ask');
    // Change process-level permissions before creating an empty session, which Pi may not have saved yet.
    await this.changeMode(this.state.defaultMode);
    const result = await this.rpc!.request('new_session'); if (result.cancelled) throw new Error(t('Pi 扩展取消了会话切换。'));
    this.changed.clear(); this.beforeTools.clear(); this.state.changes = []; this.state.attachments = []; this.clearDialogs(); await this.refresh(true);
  }
  private async switchSessionInternal(file: string) {
    await this.connect(); this.requireIdle(); const sessionPath = await validateSession(this.state.workspacePath, file);
    const result = await this.rpc!.request('switch_session', { sessionPath }); if (result.cancelled) throw new Error(t('Pi 扩展取消了会话切换。'));
    this.changed.clear(); this.beforeTools.clear(); this.state.changes = []; this.state.attachments = []; this.clearDialogs(); await this.refresh(true);
  }
  async switchSession(file: string) { return this.exclusive(() => this.switchSessionInternal(file)); }
  async deleteSession(file: string, expectedId: string) { return this.exclusive(async () => {
    const sessionPath = await validateSession(this.state.workspacePath, file, expectedId);
    const listed = this.state.sessions.find(session => session.id === expectedId && samePath(session.path, file));
    if (!listed) throw new Error(t('会话列表已变化，请重新打开 Resume 后再试。'));
    if (listed.id === this.state.sessionId || (this.currentSessionFile && samePath(this.currentSessionFile, sessionPath))) {
      this.requireIdle();
      await this.createSession();
      if (this.state.sessionId === listed.id || (this.currentSessionFile && samePath(this.currentSessionFile, sessionPath))) throw new Error(t('无法离开当前会话，未执行删除。'));
    }
    // Recycle only. If the platform cannot use trash, surface its error without permanently deleting.
    await vscode.workspace.fs.delete(vscode.Uri.file(sessionPath), { useTrash: true, recursive: false });
    const lastSession = this.context.workspaceState.get<string>('lastSession');
    if (lastSession && samePath(lastSession, sessionPath)) await this.context.workspaceState.update('lastSession', undefined);
    this.state.sessions = await listSessions(this.state.workspacePath); this.broadcast();
  }); }
  async exportSession() {
    return this.exclusive(async () => {
      const sessionFile = this.currentSessionFile;
      if (!sessionFile) throw new Error(t('当前还没有可导出的会话。'));
      const source = await validateSession(this.state.workspacePath, sessionFile);
      const target = await vscode.window.showSaveDialog({
        defaultUri: vscode.Uri.file(path.join(this.state.workspacePath, `${this.state.sessionName?.trim() || 'pi-session'}.jsonl`)),
        filters: { [t('Pi 会话')]: ['jsonl'] },
        saveLabel: t('导出会话')
      });
      if (!target) return;
      if (samePath(source, target.fsPath)) { this.notice(t('导出目标就是当前会话文件，无需重复复制。')); return; }
      await fs.copyFile(source, target.fsPath);
      this.notice(t('会话已导出到 {path}', { path: target.fsPath }));
    });
  }
  async importSession() {
    return this.exclusive(async () => {
      this.requireIdle();
      const picked = await vscode.window.showOpenDialog({ canSelectMany: false, openLabel: t('导入会话'), filters: { [t('Pi 会话')]: ['jsonl'] } });
      if (!picked?.[0]) return;
      const source = picked[0].fsPath;
      const handle = await fs.open(source, 'r');
      let header: any;
      try { const buffer = Buffer.alloc(8192); const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0); header = JSON.parse(buffer.subarray(0, bytesRead).toString('utf8').split('\n')[0]); }
      finally { await handle.close(); }
      if (header?.type !== 'session' || !header.cwd || !samePath(header.cwd, this.state.workspacePath)) throw new Error(t('只能导入属于当前工作区的 Pi 会话。'));
      const directory = sessionDirectory(this.state.workspacePath); await fs.mkdir(directory, { recursive: true });
      const parsed = path.parse(source); let destination = path.join(directory, `${parsed.name}.jsonl`); let suffix = 1;
      while (samePath(destination, source) || await fs.stat(destination).then(() => true, () => false)) destination = path.join(directory, `${parsed.name}-${suffix++}.jsonl`);
      await fs.copyFile(source, destination); await this.switchSessionInternal(destination); this.state.sessions = await listSessions(this.state.workspacePath); this.notice(t('已导入会话：{name}', { name: path.basename(destination) }));
    });
  }
  async setMode(mode: PermissionMode) { return this.exclusive(async () => {
    if (!['ask', 'auto', 'plan'].includes(mode)) throw new Error(t('未知权限模式。'));
    this.requireIdle(); await this.changeMode(mode);
  }); }
  private async changeMode(mode: PermissionMode) {
    if (mode === this.state.mode) return;
    this.state.mode = mode;
    await this.rpc?.stop(); this.state.connection = 'disconnected'; await this.connect();
  }
  async setModel(provider: string, modelId: string) { return this.exclusive(async () => {
    await this.connect(); this.requireIdle();
    if (!this.state.models.some(m => m.provider === provider && m.id === modelId)) throw new Error(t('该模型不在 Pi 的可用模型列表中。'));
    await this.rpc!.request('set_model', { provider, modelId }); await this.refresh();
  }); }
  /** Commands open webview views and menus instead of VS Code pickers. Replayed on 'ready' for a view that was still loading. */
  async open(target: OpenTarget, reply?: HostSink) {
    if (target === 'resume') { this.state.sessions = await listSessions(this.state.workspacePath); this.broadcast(); }
    if (!reply) this.opened = { target, at: Date.now() }; (reply ?? (message => this.post(message)))({ type: 'open', target });
  }
  showError(text: string) { this.log(text); this.state.error = text; this.broadcast(); }
  private loadTree() { return loadSessionTree((type, fields) => this.rpc!.request(type, fields), this.currentSessionFile); }
  async treeRows(): Promise<TreeRow[]> {
    if (!this.rpc?.alive) return [];
    const { entries, leafId } = await this.loadTree(); return buildTreeRows(entries, leafId);
  }
  /** Tree rows name entries directly; chat items are matched to the active branch by message timestamp. */
  private async entryFor(target: { entryId?: string; itemId?: string }) {
    const { entries, leafId } = await this.loadTree();
    const item = this.conversation.items.find(i => i.id === target.itemId && i.role === 'user');
    const entry = target.entryId ? entries.find(e => e.id === target.entryId) : item?.timestamp !== undefined ? findUserEntry(entries, leafId, item.timestamp) : undefined;
    if (!entry?.kind) throw new Error(t('会话已经变化，找不到这条消息。请重新打开会话树后再试。'));
    return entry;
  }
  /** Checks everything a code rewind needs before anything changes. The webview has already shown this file list. */
  private async checkRestore(itemId?: string) {
    const index = this.conversation.items.findIndex(item => item.id === itemId && item.role === 'user');
    const plan = index < 0 ? [] : restorePlan(this.conversation.items, index);
    if (!plan.length) throw new Error(t('这条消息之后没有可以回退的文件改动。'));
    const files = plan.map(checkpoint => path.resolve(this.state.workspacePath, checkpoint.file));
    const dirty = vscode.workspace.textDocuments.filter(document => document.isDirty && files.some(file => samePath(file, document.uri.fsPath)));
    if (dirty.length) throw new Error(t('请先保存或撤销编辑器中这些文件的修改：{files}', { files: dirty.map(document => vscode.workspace.asRelativePath(document.uri, false)).join(', ') }));
    return prepareRestore(this.state.workspacePath, this.checkpointDir, plan);
  }
  private async restore(targets: RestoreTarget[]) {
    await applyRestore(targets);
    for (const { file, data } of targets) {
      const key = [...this.changed.keys()].find(changed => samePath(changed, file)); if (!key) continue;
      const text = data?.toString('utf8') ?? '', { before } = this.changed.get(key)!;
      if (text === before) this.changed.delete(key); else this.changed.set(key, { before, after: text });
    }
    this.updateChanges();
  }
  async rewindCode(itemId?: string) { return this.exclusive(async () => {
    this.requireIdle(); const targets = await this.checkRestore(itemId); await this.restore(targets);
    this.notice(t('已把 {n} 个文件恢复到这条消息之前，对话保持不变。', { n: targets.length }));
  }); }
  async fork(target: { entryId?: string; itemId?: string }, restore = false, reply: HostSink = message => this.post(message)) { return this.exclusive(async () => {
    await this.connect(); this.requireIdle();
    const entry = await this.entryFor(target); if (entry.kind !== 'user') throw new Error(t('只能从用户消息分叉。'));
    const files = restore ? await this.checkRestore(target.itemId) : [];
    const result = await this.rpc!.request('fork', { entryId: entry.id }, 60000); if (result.cancelled) throw new Error(t('Pi 扩展取消了分叉。'));
    if (files.length) await this.restore(files);
    await this.refresh(true);
    reply({ type: 'draft', text: cleanPrompt(String(result.text ?? entry.text)) });
    this.notice(files.length ? t('已把 {n} 个文件恢复到这条消息之前，并分叉到新会话，可以修改这条消息后重新发送。原会话保留在历史会话中。', { n: files.length }) : t('已分叉到新会话，可以修改这条消息后重新发送。原会话保留在历史会话中。'));
  }); }
  async clone() { return this.exclusive(async () => {
    await this.connect(); this.requireIdle();
    if (!this.conversation.items.some(item => item.role === 'user')) throw new Error(t('当前会话还没有消息，无需克隆。'));
    const result = await this.rpc!.request('clone', {}, 60000); if (result.cancelled) throw new Error(t('Pi 扩展取消了克隆。'));
    await this.refresh(true); this.notice(t('已克隆到新会话，之后的对话不会影响原会话。'));
  }); }
  /** In-place /tree navigation through the guard's command. A user message goes back to the composer, as in Pi. */
  async navigate(target: { entryId?: string; itemId?: string }, summarize = false, restore = false, reply: HostSink = message => this.post(message)) { return this.exclusive(async () => {
    await this.connect(); this.requireIdle();
    if (!this.treeReady) throw new Error(t('Pi 没有加载会话树扩展，请重新连接 Pi 后再试。'));
    const entry = await this.entryFor(target);
    const files = restore ? await this.checkRestore(target.itemId) : [];
    this.treeResult = undefined;
    if (summarize) { this.conversation.running = true; this.conversation.activity = t('正在总结离开的分支'); this.broadcast(); }
    try {
      const accepted = await this.rpc!.request('prompt', { message: `/${treeCommand} ${entry.id}${summarize ? ' summarize' : ''}` }, summarize ? 180000 : 60000);
      if (accepted?.disposition !== 'handled') throw new Error(t('Pi 没有执行会话树跳转。'));
    } finally { if (summarize) this.conversation.running = false; }
    // The command reports through a notify that Pi writes before its prompt response.
    const result = this.treeResult as { cancelled: boolean; error?: string } | undefined;
    if (!result) throw new Error(t('Pi 没有返回会话树跳转结果。'));
    if (result.error) throw new Error(result.error);
    if (result.cancelled) throw new Error(t('Pi 扩展取消了跳转。'));
    if (files.length) await this.restore(files);
    await this.refresh(true);
    if (entry.kind === 'user') reply({ type: 'draft', text: entry.text, ifEmpty: true });
    this.notice(navigateNotice(files.length, summarize));
  }); }
  async attach(uri?: vscode.Uri, selection?: vscode.Selection) {
    if (!uri) { await this.open('attach'); return; }
    if (this.state.attachments.length >= 12) throw new Error(t('一次最多添加 12 个文件。'));
    const attachment = await createAttachment(this.state.workspacePath, uri, selection);
    if (!this.state.attachments.some(a => a.path === attachment.path && a.startLine === attachment.startLine && a.endLine === attachment.endLine)) this.state.attachments.push(attachment);
    this.broadcast();
  }
  async openFile(requested: string) {
    const match = /^(.*?)(?::(\d+)(?::\d+)?)?$/.exec(requested); if (!match) return;
    const file = await workspaceFile(this.state.workspacePath, match[1]);
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
    const line = Math.min(document.lineCount - 1, Math.max(0, Number(match[2] ?? 1) - 1));
    await vscode.window.showTextDocument(document, { preview: true, selection: new vscode.Range(line, 0, line, 0) });
  }
  async showDiff(file: string) {
    const contents = this.changed.get(file); if (!contents) return;
    const revision = randomUUID();
    const uri = (side: string) => vscode.Uri.from({ scheme: 'pi-diff', path: `/${path.basename(file)}`, query: `${revision}-${side}` });
    const before = uri('before'), after = uri('after');
    this.diffContents.set(before.toString(), contents.before); this.diffContents.set(after.toString(), contents.after);
    await vscode.commands.executeCommand('vscode.diff', before, after, `Pi · ${path.relative(this.state.workspacePath, file)}`, { preview: true });
  }
  settings(): SettingsInfo {
    const config = vscode.workspace.getConfiguration('pi');
    return { executable: config.get('executable', 'pi'), model: config.get('model', ''), permissionMode: config.get<PermissionMode>('permissionMode', 'ask'), thinkingLevel: config.get<ThinkingLevel>('thinkingLevel', 'medium'), autoResume: config.get('autoResume', true), contextMaxBytes: config.get('contextMaxBytes', 131072), remotePort: config.get('remotePort', 7681) };
  }
  private async saveSettings(settings?: SettingsInfo) {
    if (!settings || typeof settings.executable !== 'string' || !settings.executable.trim() || typeof settings.model !== 'string' || !['ask', 'auto', 'plan'].includes(settings.permissionMode) || !['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'].includes(settings.thinkingLevel) || typeof settings.autoResume !== 'boolean' || !Number.isInteger(settings.contextMaxBytes) || settings.contextMaxBytes < 1024 || settings.contextMaxBytes > 1048576 || !Number.isInteger(settings.remotePort) || settings.remotePort < 1024 || settings.remotePort > 65535) throw new Error(t('设置值无效，请检查端口、上下文限制和执行方式。'));
    const config = vscode.workspace.getConfiguration('pi');
    // Only these known settings can be changed; arbitrary command or workspace settings are never accepted.
    for (const key of ['executable', 'model', 'permissionMode', 'thinkingLevel', 'autoResume', 'contextMaxBytes', 'remotePort'] as const) await config.update(key, settings[key], vscode.ConfigurationTarget.Global);
  }
  private async previewFile(requested: string, reply: HostSink) {
    const match = /^(.*?)(?::(\d+)(?::\d+)?)?$/.exec(requested); if (!match) return;
    const file = await workspaceFile(this.state.workspacePath, match[1]); const stat = await fs.stat(file);
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error(t('文件预览最多支持 2 MB。'));
    const mime: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
    const imageType = mime[path.extname(file).toLowerCase()];
    if (imageType) { reply({ type: 'resource', resource: { title: path.relative(this.state.workspacePath, file), text: '', path: requested, image: `data:${imageType};base64,${(await fs.readFile(file)).toString('base64')}` } }); return; }
    const document = await vscode.workspace.openTextDocument(vscode.Uri.file(file)); const text = document.getText();
    if (Buffer.byteLength(text) > 2 * 1024 * 1024) throw new Error(t('文件预览最多支持 2 MB。'));
    if (text.includes('\0')) throw new Error(t('不支持预览二进制文件。'));
    reply({ type: 'resource', resource: { title: path.relative(this.state.workspacePath, file), text, path: requested } });
  }
  private async importSessionData(text: string) { return this.exclusive(async () => {
    this.requireIdle(); if (Buffer.byteLength(text) > 8 * 1024 * 1024) throw new Error(t('会话超过 8 MB。'));
    const lines = text.trim().split('\n'); let header: any;
    try { header = JSON.parse(lines[0]); for (const line of lines.slice(1)) JSON.parse(line); } catch { throw new Error(t('会话文件不是有效的 JSONL。')); }
    if (header?.type !== 'session' || typeof header.id !== 'string' || typeof header.cwd !== 'string' || !samePath(header.cwd, this.state.workspacePath)) throw new Error(t('只能导入属于当前工作区的 Pi 会话。'));
    const directory = sessionDirectory(this.state.workspacePath); await fs.mkdir(directory, { recursive: true });
    const destination = path.join(directory, `import-${randomUUID()}.jsonl`); await fs.writeFile(destination, text, { flag: 'wx' }); await this.switchSessionInternal(destination);
    this.state.sessions = await listSessions(this.state.workspacePath); this.notice(t('会话已导入。'));
  }); }
  async handle(message: WebviewMessage, reply: HostSink = result => this.post(result), remote = false) {
    if (!message || typeof message.type !== 'string') return;
    try {
      switch (message.type) {
        case 'ready':
          this.broadcast();
          if (!remote && this.opened && Date.now() - this.opened.at < 5000) reply({ type: 'open', target: this.opened.target });
          await this.connect(); break;
        case 'send': await this.send(String(message.text ?? ''), message.behavior === 'followUp' ? 'followUp' : 'steer', reply); break;
        case 'stop': await this.stop(); break;
        case 'restart': await this.restart(); break;
        case 'newSession': await this.newSession(); break;
        case 'history':
        case 'resume': this.state.sessions = await listSessions(this.state.workspacePath); this.broadcast(); break;
        case 'deleteSession':
          if (!message.path || !message.id) throw new Error(t('未指定要删除的会话。'));
          await this.deleteSession(message.path, message.id); reply({ type: 'sessionDeleted', path: message.path }); break;
        case 'importSession': await this.importSession(); break;
        case 'importSessionData': if (!remote) throw new Error(t('请使用导入会话按钮。')); await this.importSessionData(String(message.text ?? '')); break;
        case 'exportSession':
          if (!remote) { await this.exportSession(); break; }
          if (!this.currentSessionFile) throw new Error(t('当前还没有可导出的会话。'));
          { const file = await validateSession(this.state.workspacePath, this.currentSessionFile); if ((await fs.stat(file)).size > 8 * 1024 * 1024) throw new Error(t('会话超过 8 MB，请在电脑上导出。')); reply({ type: 'download', name: path.basename(file), text: await fs.readFile(file, 'utf8') }); } break;
        case 'compact': await this.send('/compact', 'steer', reply); break;
        case 'switchSession': if (message.path) await this.switchSession(message.path); break;
        case 'tree': reply({ type: 'tree', rows: await this.treeRows() }); break;
        case 'fork': await this.fork({ entryId: message.entryId, itemId: message.id }, message.restore === true, reply); break;
        case 'clone': await this.clone(); break;
        case 'navigate': await this.navigate({ entryId: message.entryId, itemId: message.id }, message.summarize === true, message.restore === true, reply); break;
        case 'rewindCode': await this.rewindCode(message.id); break;
        case 'setMode': if (message.mode) await this.setMode(message.mode); break;
        case 'setModel': if (message.provider && message.modelId) await this.setModel(message.provider, message.modelId); break;
        case 'setThinking':
          await this.exclusive(async () => { await this.connect(); this.requireIdle(); if (!message.level || !this.state.thinkingLevels.includes(message.level)) throw new Error(t('该模型不支持这个思考级别。'));
            await this.rpc!.request('set_thinking_level', { level: message.level }); await this.refresh(); }); break;
        case 'attach': if (message.path) await this.attach(vscode.Uri.file(await workspaceFile(this.state.workspacePath, message.path))); else await this.attach(); break;
        case 'attachActive': { const editor = vscode.window.activeTextEditor; if (editor) await this.attach(editor.document.uri, editor.selection); break; }
        case 'removeAttachment': this.state.attachments = this.state.attachments.filter(a => a.id !== message.id); this.broadcast(); break;
        case 'files': {
          const files = await vscode.workspace.findFiles(new vscode.RelativePattern(this.state.workspacePath, '**/*'), '**/{node_modules,.git,dist,build,out,.next,.venv,venv}/**', 3000);
          const query = String(message.query ?? '').toLowerCase();
          reply({ type: 'files', requestId: String(message.requestId ?? ''), files: files.map(uri => ({ path: uri.fsPath, label: path.relative(this.state.workspacePath, uri.fsPath).split(path.sep).join('/') })).filter(f => f.label.toLowerCase().includes(query)).slice(0, 30) }); break;
        }
        case 'dialog': {
          const request = this.dialogQueue.find(d => d.id === message.id); if (!request || !this.rpc?.alive) break;
          const response: Record<string, unknown> = { type: 'extension_ui_response', id: request.id };
          if (message.cancelled) response.cancelled = true;
          else if (request.method === 'confirm') response.confirmed = message.confirmed === true;
          else response.value = String(message.value ?? '');
          this.removeDialog(request.id); this.broadcast(); await this.rpc.write(response); break;
        }
        case 'openFile': if (message.path) await this.previewFile(message.path, reply); break;
        case 'diff': { const contents = this.changed.get(message.path ?? ''); if (contents) reply({ type: 'resource', resource: { title: path.relative(this.state.workspacePath, message.path!), text: contents.after, before: contents.before, path: message.path } }); break; }
        case 'openFileInEditor': if (message.path) await this.openFile(message.path); break;
        case 'diffInEditor': if (message.path) await this.showDiff(message.path); break;
        case 'openLink': if (message.value && /^https?:\/\//i.test(message.value)) await vscode.env.openExternal(vscode.Uri.parse(message.value)); break;
        case 'copy': await vscode.env.clipboard.writeText(String(message.text ?? '')); break;
        case 'settings':
        case 'permissionSettings': reply({ type: 'settings', settings: this.settings() }); break;
        case 'saveSettings': await this.exclusive(() => this.saveSettings(message.settings)); reply({ type: 'settings', settings: this.settings(), saved: true }); break;
        case 'logs': reply({ type: 'resource', resource: { title: t('Pi 运行日志'), text: this.logs.join('\n') || t('暂无运行日志。') } }); break;
        case 'remote':
          if (remote && message.action) throw new Error(t('请在电脑上开启或关闭局域网访问。'));
          if (message.action === 'start') await this.startRemote(); else if (message.action === 'stop') await this.stopRemote();
          reply({ type: 'remote', info: this.state.remote ?? { enabled: false, urls: [], clients: 0 } }); break;
        case 'theme':
          if (!remote && message.theme && /^vscode-(dark|light|high-contrast|high-contrast-light)$/.test(message.theme.className) && Object.entries(message.theme.variables).every(([name, value]) => /^(--vscode-[\w-]+|--accent(?:-strong)?)$/.test(name) && typeof value === 'string' && value.length < 512)) { this.state.theme = message.theme; this.broadcast(); } break;
        case 'openEditor': await vscode.commands.executeCommand('pi.openEditor'); break;
        case 'openWorkspace': await vscode.commands.executeCommand('vscode.openFolder'); break;
      }
    } catch (error) {
      const text = (error as Error).message; this.log(text);
      if (message.type === 'send') reply({ type: 'sendFailed', text: message.text ?? '', error: text });
      else if (message.type === 'deleteSession') reply({ type: 'sessionDeleteFailed', path: message.path ?? '', error: text });
      else reply({ type: 'actionError', error: text });
    }
  }
  dispose() {
    this.disposed = true; if (this.timer) clearTimeout(this.timer); this.clearDialogs();
    void this.remoteServer?.stop();
    void this.rpc?.stop(); this.sinks.clear(); this.remoteSinks.clear(); this.subscriptions.forEach(s => s.dispose()); this.statusBar.dispose(); this.output.dispose();
  }
}
