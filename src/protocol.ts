import { t, type Lang } from '../shared/i18n';

export type PermissionMode = 'ask' | 'auto' | 'plan';
export type ThinkingLevel = 'off' | 'minimal' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export interface ModelInfo { id: string; name: string; provider: string; reasoning: boolean; contextWindow: number }
export interface ContentBlock { type: string; text?: string; thinking?: string; id?: string; name?: string; arguments?: Record<string, unknown> }
export interface PiMessage {
  role: string; content?: string | ContentBlock[]; timestamp?: number; toolCallId?: string; toolName?: string;
  isError?: boolean; errorMessage?: string; stopReason?: string; summary?: string; display?: boolean; details?: unknown;
  usage?: { input: number; output: number; cacheRead: number; cacheWrite: number; totalTokens: number; cost?: { total: number } };
}
/** A file's content before a Pi edit/write: a blob in the checkpoint store, or null when the file did not exist. */
export interface Checkpoint { file: string; blob: string | null }
export interface ChatItem {
  id: string; role: 'user' | 'assistant' | 'tool' | 'notice'; text: string; thinking?: string;
  status?: 'running' | 'done' | 'error' | 'stopped'; toolName?: string; args?: Record<string, unknown>;
  toolCallId?: string; durationMs?: number; error?: string; timestamp?: number; checkpoint?: Checkpoint;
}
/** One visible session-tree entry, flattened in display order. `current` marks the visible position of the leaf. */
export interface TreeRow { id: string; kind: 'user' | 'assistant' | 'summary'; text: string; time: number; depth: number; active: boolean; current: boolean; leaf: boolean }
export interface Attachment { id: string; label: string; path: string; text?: string; startLine?: number; endLine?: number; image?: { type: 'image'; data: string; mimeType: string } }
export interface ChangeInfo { path: string; additions: number; deletions: number }
export interface SessionInfo { path: string; id: string; title: string; modified: number }
export interface UiRequest { type: 'extension_ui_request'; id: string; method: string; title?: string; message?: string; options?: string[]; placeholder?: string; prefill?: string; timeout?: number; [key: string]: unknown }
export interface RemoteInfo { enabled: boolean; urls: string[]; clients: number; port?: number }
export interface ThemeInfo { className: string; variables: Record<string, string> }
export interface ResourceInfo { title: string; text: string; before?: string; path?: string; image?: string }
export interface SettingsInfo { executable: string; model: string; permissionMode: PermissionMode; thinkingLevel: ThinkingLevel; autoResume: boolean; contextMaxBytes: number; remotePort: number }
export interface Snapshot {
  lang: Lang;
  connection: 'disconnected' | 'connecting' | 'ready' | 'error'; error?: string;
  workspace: string; workspacePath: string; activeFile?: { label: string; path: string; selection: boolean };
  running: boolean; activity: string; mode: PermissionMode; defaultMode: PermissionMode; thinkingLevel: ThinkingLevel; thinkingLevels: ThinkingLevel[];
  model?: ModelInfo; models: ModelInfo[]; items: ChatItem[]; attachments: Attachment[]; changes: ChangeInfo[];
  sessionId?: string; sessionName?: string; sessionFile?: string; sessions: SessionInfo[]; dialog?: UiRequest;
  commands: { name: string; description?: string }[]; queue: string[];
  tokens: number; cost: number; statuses: string[];
  remote?: RemoteInfo; theme?: ThemeInfo;
}
/** Webview views and composer menus the host can open, so commands never need VS Code pickers. */
export type OpenTarget = 'resume' | 'tree' | 'fork' | 'model' | 'attach';
export type HostMessage = { type: 'snapshot'; state: Snapshot } | { type: 'draft'; text: string; ifEmpty?: boolean } | { type: 'sent' } | { type: 'sendFailed'; text: string; error: string } | { type: 'files'; requestId: string; files: { path: string; label: string }[] } | { type: 'tree'; rows: TreeRow[] } | { type: 'open'; target: OpenTarget } | { type: 'sessionDeleted'; path: string } | { type: 'sessionDeleteFailed'; path: string; error: string }
  | { type: 'remote'; info: RemoteInfo } | { type: 'resource'; resource: ResourceInfo } | { type: 'settings'; settings: SettingsInfo; saved?: boolean }
  | { type: 'download'; name: string; text: string } | { type: 'actionError'; error: string } | { type: 'transport'; connected: boolean; error?: string };
export type HostSink = (message: HostMessage) => void;
export interface WebviewMessage { type: string; text?: string; path?: string; id?: string; entryId?: string; summarize?: boolean; restore?: boolean; value?: string; confirmed?: boolean; cancelled?: boolean; mode?: PermissionMode; provider?: string; modelId?: string; level?: ThinkingLevel; query?: string; requestId?: string; behavior?: 'steer' | 'followUp'; command?: string; action?: 'start' | 'stop'; theme?: ThemeInfo; settings?: SettingsInfo }
/** Registered by guard.ts; RPC has no in-place tree navigation command of its own. */
export const treeCommand = 'pi-vscode-tree';

export function plainText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text).join('\n\n');
}
export function cleanPrompt(text: string): string {
  const marker = '\n\n<vscode_context>\n';
  return text.includes(marker) ? text.slice(0, text.lastIndexOf(marker)) : text;
}
/** Share the current conversation title between the webview, sidebar and editor tab. */
export function conversationTitle(state: Pick<Snapshot, 'sessionName' | 'items'>): string {
  const prompt = state.items.find(item => item.role === 'user' && item.text.trim())?.text;
  const title = state.sessionName?.trim() || (prompt ? cleanPrompt(prompt).trim().split(/\r?\n/)[0] : '');
  return title.replace(/\s+/g, ' ').slice(0, 90) || t('新会话');
}
