import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowUp, ArrowDown, Plus, History, MoreHorizontal, X, ChevronDown, ChevronRight, FileCode2, Search, Sparkles, Terminal, Check, Circle, Square, LoaderCircle, ShieldCheck, Shield, BookOpen, Paperclip, Settings2, ExternalLink, RotateCcw, Copy, Lightbulb, GitCompareArrows, PanelRightClose, ArrowLeft, MessageSquare, Send, ListPlus, Image, AtSign, CornerDownLeft, GitBranch, GitFork, CornerUpLeft, CopyPlus, Undo2, Workflow, Upload, Download, Gauge, Smartphone } from 'lucide-react';
import type { ChatItem, PermissionMode, RemoteInfo, ResourceInfo, SettingsInfo, Snapshot, TreeRow, UiRequest, WebviewMessage } from '../src/protocol';
import { conversationTitle } from '../src/protocol';
import { isRemote, onHost, post, savedDraft, saveDraft } from './bridge';
import { Panel, RemotePanel, ResourcePanel, SettingsPanel } from './panels';
import { Markdown } from './markdown';
import { ConversationNavigation } from './navigation';
import { ResumeView } from './resume';
import { conversationTurns, TimelineStep } from './transcript';
import { t, setLang, type MsgKey } from '../shared/i18n';
import './style.css';

const initial: Snapshot = { lang: 'en', connection: 'connecting', workspace: '', workspacePath: '', running: false, activity: '', mode: 'ask', defaultMode: 'ask', thinkingLevel: 'medium', thinkingLevels: ['off', 'low', 'medium', 'high'], models: [], items: [], attachments: [], changes: [], sessions: [], commands: [], queue: [], tokens: 0, cost: 0, statuses: [] };
const modes = { ask: { label: '询问权限', description: '修改文件、运行命令前确认', icon: ShieldCheck }, auto: { label: '自动执行', description: '允许 Pi 执行工具和修改文件', icon: Sparkles }, plan: { label: '规划模式', description: '只读和搜索，先给出实现方案', icon: BookOpen } } as const;
const modeKeys = Object.keys(modes) as PermissionMode[];
const thinkingLabels = { off: '关闭思考', minimal: '极简思考', low: '轻量思考', medium: '标准思考', high: '深度思考', xhigh: '更深思考', max: '最大思考' } as const;
/** Labels live in the table above so a language switch only re-renders. */
const modeView = (key: PermissionMode) => ({ label: t(modes[key].label), description: t(modes[key].description), icon: modes[key].icon });
const thinkingLabel = (level: string): string => (level in thinkingLabels ? t(thinkingLabels[level as keyof typeof thinkingLabels]) : level);
const restoreActions = {
  code: { label: '回退代码', message: { type: 'rewindCode' } },
  navigate: { label: '回退并回到这里', message: { type: 'navigate', restore: true } },
  fork: { label: '回退并分叉', message: { type: 'fork', restore: true } }
} satisfies Record<string, { label: MsgKey; message: WebviewMessage }>;
function IconButton({ label, children, onClick, disabled }: { label: string; children: React.ReactNode; onClick: (event: React.MouseEvent<HTMLButtonElement>) => void; disabled?: boolean }) {
  return <button className="icon-button" aria-label={label} title={label} onClick={onClick} disabled={disabled}>{children}</button>;
}
function PiLogo({ large = false }: { large?: boolean }) { return <div className={`pi-logo ${large ? 'large' : ''}`} aria-hidden="true"><svg viewBox="0 0 32 32"><path d="M7 10h19M12 10v12c0 3-1.5 4-3 4M22 10v13c0 3 2.5 3 4 1" /></svg></div>; }

function ToolCard({ item }: { item: ChatItem }) {
  const [open, setOpen] = useState(false);
  const label = item.toolName === 'read' ? t('读取') : item.toolName === 'edit' ? t('编辑') : item.toolName === 'write' ? t('写入') : ['bash', 'powershell'].includes(item.toolName ?? '') ? t('运行命令') : item.toolName;
  const detail = String(item.args?.path ?? item.args?.command ?? item.args?.pattern ?? item.args?.query ?? '');
  const isShell = ['bash', 'powershell'].includes(item.toolName ?? '');
  return <div className={`tool-card ${item.status}`}>
    <button className="tool-summary" onClick={() => setOpen(!open)} aria-expanded={open}>
      {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      {isShell ? <Terminal size={14} /> : <FileCode2 size={14} />}
      <span className="tool-label">{label}</span><span className="tool-detail" title={detail}>{detail}</span>
      {item.status === 'running' ? <LoaderCircle className="spin tool-status" size={13} /> : item.status === 'error' ? <X className="tool-status danger" size={13} /> : item.status === 'stopped' ? <Square className="tool-status" size={11} /> : <Check className="tool-status success" size={13} />}
    </button>
    {open && <div className="tool-content">
      <pre className="tool-args">{JSON.stringify(item.args, null, 2)}</pre>
      {item.text && <pre className="tool-output">{item.text}</pre>}
      <div className="tool-meta">{item.durationMs !== undefined ? `${(item.durationMs / 1000).toFixed(1)}${t('秒')}` : ''}{Boolean(item.args?.path) && <button onClick={() => post({ type: 'openFile', path: String(item.args?.path) })}>{t('打开文件')} <ExternalLink size={11} /></button>}</div>
    </div>}
  </div>;
}
function Message({ item, busy, onBranch }: { item: ChatItem; busy: boolean; onBranch: (item: ChatItem, anchor: DOMRect) => void }) {
  const [copied, setCopied] = useState(false);
  if (item.role === 'tool') return <TimelineStep status={item.status ?? 'done'}><ToolCard item={item} /></TimelineStep>;
  if (item.role === 'notice') return <TimelineStep><div className="notice"><Markdown text={item.text} /></div></TimelineStep>;
  if (item.role === 'user') return <div className="turn-prompt">{item.timestamp !== undefined && <time className="message-time" dateTime={new Date(item.timestamp).toISOString()}>{new Date(item.timestamp).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}</time>}<div className="user-message"><div className="user-text">{item.text || t('（图片或附件）')}</div>{item.timestamp !== undefined && <div className="message-actions user-actions"><IconButton label={t('分叉或回到这里')} disabled={busy} onClick={event => onBranch(item, event.currentTarget.getBoundingClientRect())}><GitBranch size={12} /></IconButton></div>}</div></div>;
  if (!item.text && !item.thinking && !item.error) return null;
  return <>
    {item.thinking && <TimelineStep status={item.text ? 'done' : item.status ?? 'done'}><details className="thinking"><summary><Lightbulb size={13} />{item.status === 'running' && !item.text ? t('正在思考') : t('思考过程')}<ChevronDown size={12} /></summary><div>{item.thinking}</div></details></TimelineStep>}
    {item.text && <TimelineStep status={item.error ? 'done' : item.status ?? 'done'}><div className="assistant-message">
      <Markdown text={item.text} />
      <div className="message-actions assistant-actions"><IconButton label={copied ? t('已复制') : t('复制回复')} onClick={() => { post({ type: 'copy', text: item.text }); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <Check size={12} /> : <Copy size={12} />}</IconButton></div>
    </div></TimelineStep>}
    {item.error && <TimelineStep status="error"><div className="inline-error">{item.error}</div></TimelineStep>}
  </>;
}
function Approval({ request }: { request: UiRequest }) {
  const [value, setValue] = useState(request.prefill ?? '');
  const respond = (fields: Record<string, unknown>) => post({ type: 'dialog', id: request.id, ...fields });
  return <section className="approval" aria-label={t('Pi 工具权限确认')}>
    <div className="approval-title"><Shield size={16} /><strong>{request.title ?? t('Pi 需要你的确认')}</strong></div>
    {request.message && <pre>{request.message}</pre>}
    {request.method === 'select' && <div className="approval-options">{request.options?.map(option => <button key={option} onClick={() => respond({ value: option })}>{option}<ChevronRight size={13} /></button>)}</div>}
    {['input', 'editor'].includes(request.method) && <textarea autoFocus placeholder={request.placeholder} value={value} onChange={e => setValue(e.target.value)} rows={request.method === 'editor' ? 4 : 2} />}
    <div className="approval-actions"><button className="subtle-button" onClick={() => respond({ cancelled: true })}>{request.method === 'confirm' ? t('拒绝') : t('取消')}</button>
      {request.method === 'confirm' ? <button className="primary-button" onClick={() => respond({ confirmed: true })}>{t('允许这一次')} <Check size={13} /></button> : request.method !== 'select' && <button className="primary-button" onClick={() => respond({ value })}>{t('提交')} <ArrowUp size={13} /></button>}
    </div>
  </section>;
}
function TreeView({ state, rows, close, fork = false }: { state: Snapshot; rows: TreeRow[]; close: () => void; fork?: boolean }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string>();
  const busy = state.running || state.connection !== 'ready';
  // /fork lists every user message, like Pi's selector, and forks on one click.
  const shown = fork ? rows.filter(row => row.kind === 'user') : rows;
  const visible = query ? shown.filter(row => row.text.toLowerCase().includes(query.toLowerCase())) : shown;
  const act = (message: WebviewMessage) => { post(message); close(); };
  return <div className="history-view tree-view"><div className="history-heading"><IconButton label={t('返回聊天')} onClick={close}><ArrowLeft size={16} /></IconButton><h2>{fork ? t('从消息分叉') : t('会话树')}</h2><span>{shown.length}</span>{!fork && <button className="tree-clone" disabled={busy || !rows.length} title={t('把当前分支复制到新会话')} onClick={() => act({ type: 'clone' })}><CopyPlus size={12} />{t('克隆当前分支')}</button>}</div>
    <div className="search-box"><Search size={14} /><input placeholder={fork ? t('搜索要分叉的消息') : t('搜索这个会话的消息')} value={query} onChange={e => setQuery(e.target.value)} autoFocus /></div>
    {fork && <p className="tree-hint">{t('点击一条消息：它之前的对话复制到新会话，消息放回输入框，原会话不变。')}</p>}
    {!visible.length && <div className="history-empty"><Workflow size={25} /><p>{query ? t('没有匹配的消息') : fork ? t('还没有可以分叉的消息') : t('还没有可以跳转的消息')}</p>{!fork && <span>{t('回到之前的消息继续后，原来的分支会保留在这里。')}</span>}</div>}
    {visible.map(row => { const indent = 8 + (query || fork ? 0 : row.depth) * 14; return <div className={`tree-node ${row.active ? 'active' : ''}`} key={row.id}>
      <button className="tree-row" style={{ paddingLeft: indent }} disabled={fork && busy} aria-expanded={fork ? undefined : selected === row.id} onClick={() => fork ? act({ type: 'fork', entryId: row.id }) : setSelected(selected === row.id ? undefined : row.id)}>
        <span className={`tree-role ${row.kind}`}>{row.kind === 'user' ? t('你') : row.kind === 'assistant' ? 'π' : <BookOpen size={10} />}</span><span className="tree-text">{row.text || t('（无文本）')}</span>{row.current && <span className="session-current">{t('当前')}</span>}
      </button>
      {!fork && selected === row.id && <div className="tree-actions" style={{ marginLeft: indent }}>
        <button disabled={busy || row.leaf} onClick={() => act({ type: 'navigate', entryId: row.id })}><CornerUpLeft size={13} />{row.kind === 'user' ? t('回到这条消息之前，放回输入框') : t('回到这里继续')}</button>
        <button disabled={busy || row.leaf} onClick={() => act({ type: 'navigate', entryId: row.id, summarize: true })}><BookOpen size={13} />{t('总结离开的分支后跳转')}</button>
        {row.kind === 'user' && <button disabled={busy} onClick={() => act({ type: 'fork', entryId: row.id })}><GitFork size={13} />{t('从这里分叉到新会话')}</button>}
      </div>}
    </div>; })}
  </div>;
}

function App() {
  const [state, setState] = useState(initial);
  const [draft, setDraft] = useState(savedDraft);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(isRemote);
  const [transportError, setTransportError] = useState(t('正在连接电脑…'));
  const [panel, setPanel] = useState<'remote' | 'resource' | 'settings'>();
  const [remoteInfo, setRemoteInfo] = useState<RemoteInfo>({ enabled: false, urls: [], clients: 0 });
  const [resource, setResource] = useState<ResourceInfo>();
  const [settings, setSettings] = useState<SettingsInfo>();
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [menu, setMenu] = useState<'more' | 'model' | 'mode' | 'thinking' | 'usage' | 'branch' | 'attach' | undefined>();
  const [view, setView] = useState<'chat' | 'resume' | 'tree' | 'fork'>('chat');
  const [tree, setTree] = useState<TreeRow[]>([]);
  const [branchMenu, setBranchMenu] = useState<{ item: ChatItem; left: number; width: number; top?: number; bottom?: number; maxHeight: number; files: { file: string; created: boolean }[]; confirm?: keyof typeof restoreActions }>();
  const [attachQuery, setAttachQuery] = useState('');
  const [attachFiles, setAttachFiles] = useState<{ path: string; label: string }[]>([]);
  const [behavior, setBehavior] = useState<'steer' | 'followUp'>('steer');
  const [files, setFiles] = useState<{ path: string; label: string }[]>([]);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const [modelQuery, setModelQuery] = useState('');
  const [atBottom, setAtBottom] = useState(true);
  const [changesOpen, setChangesOpen] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const mentionRequest = useRef('');
  const attachRequest = useRef('');
  const sendingText = useRef('');
  const draftRef = useRef(draft); draftRef.current = draft;
  const atMatch = /(?:^|\s)@([^\s@]*)$/.exec(draft);
  const slashMatch = /^\/([^\s]*)$/.exec(draft);
  const slashCommands = [{ name: 'new', description: t('开始新会话') }, { name: 'resume', description: t('恢复会话') }, { name: 'tree', description: t('打开会话树，回到任意节点') }, { name: 'fork', description: t('从之前的消息分叉到新会话') }, { name: 'clone', description: t('克隆当前会话') }, { name: 'model', description: t('选择模型') }, { name: 'compact', description: t('压缩当前上下文') }, { name: 'help', description: t('快捷键和使用帮助') }, ...state.commands].filter(c => c.name.includes(slashMatch?.[1] ?? ''));
  const suggestions = atMatch ? files.map(f => ({ name: f.label, path: f.path })) : slashMatch ? slashCommands.map(c => ({ name: c.name, description: c.description })) : [];
  useEffect(() => {
    const unsubscribe = onHost(message => {
      if (message.type === 'snapshot') { const lang = message.state.lang ?? 'en'; setLang(lang); document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'; setState(message.state); }
      // Updating the ref right away keeps a following 'sent' from clearing text placed here.
      else if (message.type === 'draft') { if (!message.ifEmpty || !draftRef.current.trim()) { draftRef.current = message.text; setDraft(message.text); } }
      else if (message.type === 'sent') { setPending(false); if (draftRef.current === sendingText.current) setDraft(''); input.current?.focus(); }
      else if (message.type === 'sendFailed') { setPending(false); setError(message.error); input.current?.focus(); }
      else if (message.type === 'files') { if (message.requestId === mentionRequest.current) setFiles(message.files); if (message.requestId === attachRequest.current) setAttachFiles(message.files); }
      else if (message.type === 'tree') setTree(message.rows);
      else if (message.type === 'remote') { setRemoteInfo(message.info); setPanel('remote'); setMenu(undefined); }
      else if (message.type === 'resource') { setResource(message.resource); setPanel('resource'); setMenu(undefined); }
      else if (message.type === 'settings') { setSettings(message.settings); setSettingsSaved(!!message.saved); setPanel('settings'); setMenu(undefined); }
      else if (message.type === 'actionError') { setError(message.error); setPending(false); }
      else if (message.type === 'transport') { setOffline(!message.connected); setTransportError(message.error ?? t('正在连接电脑…')); if (!message.connected) setPending(false); }
      else if (message.type === 'open') {
        if (message.target === 'model' || message.target === 'attach') { setView('chat'); setMenu(message.target); setModelQuery(''); setAttachQuery(''); }
        else setView(message.target);
      }
    });
    post({ type: 'ready' }); return unsubscribe;
  }, []);
  useEffect(() => { if ((view === 'tree' || view === 'fork') && !state.running) post({ type: 'tree' }); }, [view, state.running, state.connection, state.sessionId, state.items.length]);
  useEffect(() => {
    if (menu !== 'attach') return;
    const timeout = setTimeout(() => { const id = `attach-${Date.now()}`; attachRequest.current = id; post({ type: 'files', query: attachQuery, requestId: id }); }, 130);
    return () => clearTimeout(timeout);
  }, [menu, attachQuery]);
  useEffect(() => { saveDraft(draft); if (input.current) { input.current.style.height = 'auto'; input.current.style.height = `${Math.min(input.current.scrollHeight, 180)}px`; } }, [draft]);
  useEffect(() => { setAtBottom(true); }, [state.sessionId]);
  useEffect(() => { if (atBottom && transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight; }, [state.items, state.activity, state.dialog, atBottom, view]);
  useEffect(() => {
    if (!atMatch) { setFiles([]); return; }
    setSuggestionIndex(0);
    const timeout = setTimeout(() => { const id = String(Date.now()); mentionRequest.current = id; post({ type: 'files', query: atMatch[1], requestId: id }); }, 130);
    return () => clearTimeout(timeout);
  }, [atMatch?.[1]]);
  useEffect(() => { setSuggestionIndex(0); }, [slashMatch?.[1]]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { if (panel) { setPanel(undefined); return; } setMenu(undefined); if (state.running && !atMatch && !slashMatch) post({ type: 'stop' }); } };
    document.addEventListener('keydown', escape); return () => document.removeEventListener('keydown', escape);
  }, [state.running, !!atMatch, !!slashMatch, panel]);
  const send = () => {
    if (!draft.trim() || pending || offline || state.connection !== 'ready') return;
    sendingText.current = draft; setPending(true); setError(''); setAtBottom(true); post({ type: 'send', text: draft, behavior });
  };
  const chooseSuggestion = (index: number) => {
    const suggestion = suggestions[index]; if (!suggestion) return;
    if ('path' in suggestion) { post({ type: 'attach', path: suggestion.path }); setDraft(draft.replace(/@[^\s@]*$/, '')); }
    else setDraft(`/${suggestion.name} `);
    input.current?.focus();
  };
  // A clicked command runs at once; keyboard selection still fills the composer so arguments can follow.
  const runCommand = (name: string) => {
    if (pending || offline) return;
    if (slashMatch) setDraft('');
    setError(''); setPending(true); setAtBottom(true);
    sendingText.current = `/${name}`; post({ type: 'send', text: `/${name}`, behavior });
  };
  const attachFile = (path: string) => { post({ type: 'attach', path }); setMenu(undefined); };
  // Fixed so the transcript's scroll box cannot clip it; aligned to the button but kept inside narrow sidebars.
  const openBranch = (item: ChatItem, anchor: DOMRect) => {
    const width = Math.min(280, innerWidth - 32), left = Math.max(8, Math.min(anchor.right - width, innerWidth - width - 8));
    const below = innerHeight - anchor.bottom - 12, above = anchor.top - 12;
    // Same rule as the host: each file as it was before its first tracked edit after this message.
    const files = new Map<string, boolean>();
    for (const later of state.items.slice(state.items.findIndex(i => i.id === item.id) + 1)) if (later.checkpoint && !files.has(later.checkpoint.file)) files.set(later.checkpoint.file, later.checkpoint.blob === null);
    setBranchMenu({ item, left, width, files: [...files].map(([file, created]) => ({ file, created })), ...(below >= 360 || below >= above ? { top: anchor.bottom + 4, maxHeight: below } : { bottom: innerHeight - anchor.top + 4, maxHeight: above }) }); setMenu('branch');
  };
  const branch = (message: WebviewMessage) => { post(message); setMenu(undefined); };
  const mode = modeView(state.mode); const ModeIcon = mode.icon;
  const percent = state.model?.contextWindow ? Math.min(100, state.tokens / state.model.contextWindow * 100) : 0;
  const hasMessages = state.items.length > 0;
  const turns = conversationTurns(state.items);
  const title = conversationTitle(state);
  useEffect(() => { document.title = title; }, [title]);
  return <div className="app">
    <header className="header"><div className="conversation-title" title={title}>{title}</div><div className="header-actions">
      <IconButton label={t('新建会话')} disabled={state.running} onClick={() => { post({ type: 'newSession' }); setView('chat'); setError(''); }}><Plus size={16} /></IconButton>
      <IconButton label="Resume" onClick={() => { post({ type: 'resume' }); setView(view === 'resume' ? 'chat' : 'resume'); }}><History size={15} /></IconButton>
      <IconButton label={t('会话树')} onClick={() => setView(view === 'tree' ? 'chat' : 'tree')}><Workflow size={15} /></IconButton>
      <div className="menu-anchor"><IconButton label={t('更多操作')} onClick={() => setMenu(menu === 'more' ? undefined : 'more')}><MoreHorizontal size={17} /></IconButton>{menu === 'more' && <div className="popover more-menu">
        {[{ label: t('手机远程'), type: 'remote', icon: Smartphone }, { label: t('在编辑器中打开'), type: 'openEditor', icon: ExternalLink }, { label: t('导入会话'), type: 'importSession', icon: Upload }, { label: t('导出会话'), type: 'exportSession', icon: Download }, { label: t('克隆当前会话'), type: 'clone', icon: CopyPlus }, { label: t('重新连接 Pi'), type: 'restart', icon: RotateCcw }, { label: t('扩展设置'), type: 'settings', icon: Settings2 }, { label: t('查看运行日志'), type: 'logs', icon: Terminal }].map(action => <button key={action.type} onClick={() => { setError(''); post({ type: action.type }); setMenu(undefined); }}><action.icon size={14} />{action.label}</button>)}
      </div>}</div>
    </div></header>
    {offline && <div className="transport-banner" role="status">{transportError}<button onClick={() => location.reload()}>{t('重新连接')}</button></div>}
    {(error || state.error) && <div className="error-banner" role="alert"><div>{error || state.error}</div><div className="error-actions"><button onClick={() => { setError(''); post({ type: 'restart' }); }}>{t('重试')}</button><button onClick={() => post({ type: 'settings' })}>{t('设置')}</button><button onClick={() => post({ type: 'logs' })}>{t('日志')}</button></div></div>}
    {view === 'resume' ? <ResumeView state={state} close={() => setView('chat')} /> : view === 'tree' || view === 'fork' ? <TreeView key={view} state={state} rows={tree} fork={view === 'fork'} close={() => setView('chat')} /> : <>
      <div className={`transcript-area ${state.items.some(item => item.role === 'user') ? 'has-navigation' : ''}`}>
      <main className="transcript" ref={transcript} onScroll={event => { const el = event.currentTarget; setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 70); }}>
        {!hasMessages ? <div className="welcome"><div className="welcome-eyebrow"><span />{t('你的代码伙伴')}</div><PiLogo large /><h1>{t('今天想一起构建什么？')}</h1><p>{t('理解代码，解决问题，把想法变成现实。')}</p><div className="starter-grid">
          {[{ icon: Search, title: t('读懂这个项目'), description: t('架构、入口与关键模块'), prompt: t('请探索当前项目，说明它的用途、技术栈、目录结构和主要入口，给出简明的架构概览。'), attach: false }, { icon: GitCompareArrows, title: t('检查代码改动'), description: t('发现问题，提出建议'), prompt: t('请检查当前工作区的 Git 改动，指出潜在的 bug 和需要改进的地方。先审查，不要修改文件。'), attach: false }, { icon: Sparkles, title: t('实现一个功能'), description: t('从需求到可运行的代码'), prompt: t('我想在这个项目中实现一个功能：'), attach: false }, { icon: FileCode2, title: t('解释当前文件'), description: t('梳理逻辑与设计思路'), prompt: t('请解释我附加的文件或选中代码，包括核心逻辑、依赖关系和需要注意的地方。'), attach: true }].map(starter => <button className="starter" key={starter.title} onClick={() => { setDraft(starter.prompt); if (starter.attach && state.activeFile) post({ type: 'attachActive' }); input.current?.focus(); }}><starter.icon size={17} /><strong>{starter.title}</strong><span>{starter.description}</span><ChevronRight className="starter-arrow" size={13} /></button>)}
        </div><div className="welcome-note"><span className={`connection-dot ${state.connection}`} />{state.connection === 'ready' ? t('已连接 Pi · 使用你的现有配置') : state.connection === 'error' ? t('连接遇到问题，请检查 Pi 设置') : t('正在连接 Pi…')}</div></div> : <div className="messages">{turns.map((turn, index) => <section className="conversation-turn" id={turn.prompt ? `turn-${turn.id}` : undefined} key={turn.id}>
          {turn.prompt && <Message item={turn.prompt} busy={state.running || state.connection !== 'ready'} onBranch={openBranch} />}
          <div className="turn-timeline" role="list" aria-label={t('执行过程')}>{turn.items.map(item => <Message item={item} key={item.id} busy={state.running || state.connection !== 'ready'} onBranch={openBranch} />)}
          </div>
          {state.running && index === turns.length - 1 && <div className="activity" role="status"><span className="activity-wave" aria-hidden="true"><span /><span /><span /></span><span>{state.dialog ? t('等待你的确认') : state.activity || t('正在处理')}</span></div>}
        </section>)}</div>}
      </main>
      {hasMessages && <ConversationNavigation items={state.items} transcript={transcript} onNavigate={() => setAtBottom(false)} />}
      {!atBottom && hasMessages && <button className="scroll-bottom" aria-label={t('滚动到最新消息')} onClick={() => { setAtBottom(true); }}><ArrowDown size={14} />{t('最新消息')}</button>}
      </div>
      <div className="bottom-area">
        {state.dialog && <Approval key={state.dialog.id} request={state.dialog} />}
        {state.queue.length > 0 && <div className="queue"><ListPlus size={13} /><span>{state.queue.length} {t('条补充指令等待处理')}</span></div>}
        {state.changes.length > 0 && <div className="changes"><button className="changes-heading" onClick={() => setChangesOpen(!changesOpen)}><GitCompareArrows size={13} /><span>{state.changes.length} {t('个文件已修改')}</span><span className="change-counts"><b>+{state.changes.reduce((n, c) => n + c.additions, 0)}</b><i>−{state.changes.reduce((n, c) => n + c.deletions, 0)}</i></span>{changesOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}</button>{changesOpen && <div className="changes-list">{state.changes.map(change => <button key={change.path} onClick={() => post({ type: 'diff', path: change.path })}><FileCode2 size={12} /><span>{change.path.replace(state.workspacePath, '').replace(/^[\\/]/, '')}</span><b>+{change.additions}</b><i>−{change.deletions}</i><ExternalLink size={11} /></button>)}</div>}</div>}
        {state.activeFile && <div className="active-context"><button title={t('把当前文件或选中代码添加到上下文')} onClick={() => post({ type: 'attachActive' })}><FileCode2 size={12} /><span>{state.activeFile.label}</span>{state.activeFile.selection && <em>{t('选中代码')}</em>}<Plus size={12} /></button></div>}
        <div className={`composer ${state.running ? 'is-running' : ''}`}>
          {state.attachments.length > 0 && <div className="attachments">{state.attachments.map(a => <span className="attachment" key={a.id}>{a.image ? <Image size={12} /> : <FileCode2 size={12} />}<button onClick={() => post({ type: 'openFile', path: a.path })} title={a.path}>{a.label}{a.startLine ? `:${a.startLine}-${a.endLine}` : ''}</button><button className="remove-attachment" aria-label={t('移除 {label}', { label: a.label })} onClick={() => post({ type: 'removeAttachment', id: a.id })}><X size={11} /></button></span>)}</div>}
          <div className="input-wrap">
            {suggestions.length > 0 && <div className="suggestions" role="listbox" aria-label={atMatch ? t('添加文件') : t('快捷命令')}>{suggestions.map((suggestion, index) => <button role="option" aria-selected={index === suggestionIndex} className={index === suggestionIndex ? 'selected' : ''} key={suggestion.name} onClick={() => atMatch ? chooseSuggestion(index) : runCommand(suggestion.name)}>{atMatch ? <FileCode2 size={13} /> : <Terminal size={13} />}<span>{atMatch ? suggestion.name : `/${suggestion.name}`}</span>{'description' in suggestion && <small>{suggestion.description}</small>}</button>)}</div>}
            <textarea ref={input} aria-label={t('发送消息给 Pi')} rows={3} value={draft} spellCheck={false} placeholder={state.running ? t('补充指令，或告诉 Pi 调整方向…') : t('描述你的想法，@ 添加文件…')} disabled={!state.workspacePath} onChange={e => setDraft(e.target.value)} onKeyDown={event => {
              if (event.nativeEvent.isComposing) return;
              if (suggestions.length && ['ArrowDown', 'ArrowUp', 'Tab'].includes(event.key)) { event.preventDefault(); if (event.key === 'Tab') chooseSuggestion(suggestionIndex); else setSuggestionIndex(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length); return; }
              if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (suggestions.length) chooseSuggestion(suggestionIndex); else send(); }
            }} />
          </div>
          <div className="composer-toolbar"><div className="composer-tools"><div className="menu-anchor attach-anchor"><IconButton label={t('添加文件或图片')} onClick={() => { setMenu(menu === 'attach' ? undefined : 'attach'); setAttachQuery(''); }}><Plus size={17} /></IconButton>{menu === 'attach' && <div className="popover attach-menu"><div className="popover-label">{t('添加到上下文')}</div>
              <div className="search-box"><Search size={12} /><input aria-label={t('搜索工作区文件')} placeholder={t('搜索工作区文件或图片')} value={attachQuery} onChange={e => setAttachQuery(e.target.value)} onKeyDown={event => { if (event.key === 'Enter' && attachFiles[0]) { event.preventDefault(); attachFile(attachFiles[0].path); } }} autoFocus /></div>
              {state.activeFile && !attachQuery && <button onClick={() => { post({ type: 'attachActive' }); setMenu(undefined); }}><FileCode2 size={14} /><div><strong>{state.activeFile.label}</strong><small>{state.activeFile.selection ? t('编辑器中选中的代码') : t('编辑器中的当前文件')}</small></div></button>}
              <div className="attach-list">{attachFiles.map(file => <button key={file.path} title={file.path} onClick={() => attachFile(file.path)}>{/\.(png|jpe?g|webp|gif)$/i.test(file.label) ? <Image size={13} /> : <FileCode2 size={13} />}<span>{file.label}</span></button>)}{!attachFiles.length && <div className="popover-empty">{t('没有匹配的文件')}</div>}</div>
            </div>}</div><div className="menu-anchor mode-anchor"><button className={`mode-button ${state.mode}`} disabled={state.running} onClick={() => setMenu(menu === 'mode' ? undefined : 'mode')} title={mode.description}><ModeIcon size={13} /><span>{mode.label}</span><ChevronDown size={11} /></button>{menu === 'mode' && <div className="popover mode-menu"><div className="popover-label">{t('执行方式')}<span>{t('当前会话')}</span></div>{modeKeys.map(key => { const item = modeView(key); return <button key={key} onClick={() => { post({ type: 'setMode', mode: key }); setMenu(undefined); }}><item.icon size={15} /><div><strong>{item.label}</strong><small>{item.description}</small></div>{state.mode === key && <Check size={13} />}</button>; })}<button className="permission-settings" onClick={() => { post({ type: 'permissionSettings' }); setMenu(undefined); }}><Settings2 size={15} /><div><strong>{t('设置默认执行方式')}</strong><small>{t('默认：{mode} · 新会话生效', { mode: modeView(state.defaultMode ?? 'ask').label })}</small></div><ExternalLink size={12} /></button></div>}</div></div>
            <div className="send-tools">{state.running && <button className="queue-behavior" onClick={() => setBehavior(behavior === 'steer' ? 'followUp' : 'steer')} title={behavior === 'steer' ? t('在下一个工具批次结束后补充指令') : t('等待当前任务完成后发送')}>{behavior === 'steer' ? t('立即补充') : t('任务后发送')}</button>}{state.running && <IconButton label={t('停止当前任务')} disabled={offline} onClick={() => post({ type: 'stop' })}><Square size={13} fill="currentColor" /></IconButton>}<button className="send-button" aria-label={state.running ? t('发送补充指令') : t('发送消息')} title={t('Enter 发送')} disabled={!draft.trim() || pending || offline || state.connection !== 'ready'} onClick={send}>{pending ? <LoaderCircle size={15} className="spin" /> : <ArrowUp size={17} strokeWidth={2.4} />}</button></div>
          </div>
        </div>
        <footer className="footer"><div className="model-controls"><div className="menu-anchor"><button className="model-button" disabled={state.running} onClick={() => { setMenu(menu === 'model' ? undefined : 'model'); setModelQuery(''); }} title={state.model ? `${state.model.provider}/${state.model.id}` : t('选择模型')}><span>{state.model?.name ?? t('选择模型')}</span><ChevronDown size={10} /></button>{menu === 'model' && <div className="popover model-menu"><div className="popover-label">{t('选择模型')} <span>{state.models.length}</span></div><div className="search-box"><Search size={12} /><input aria-label={t('搜索模型')} placeholder={t('搜索模型或提供商')} value={modelQuery} onChange={e => setModelQuery(e.target.value)} autoFocus /></div><div className="model-list">{state.models.filter(m => `${m.name} ${m.provider} ${m.id}`.toLowerCase().includes(modelQuery.toLowerCase())).map(model => <button key={`${model.provider}/${model.id}`} onClick={() => { post({ type: 'setModel', provider: model.provider, modelId: model.id }); setMenu(undefined); }}><div><strong>{model.name}</strong><small>{model.provider}</small></div>{state.model?.id === model.id && state.model.provider === model.provider && <Check size={13} />}</button>)}{!state.models.length && <div className="popover-empty">{t('先在 Pi 中配置模型或登录提供商。')}</div>}</div></div>}</div>
          {state.model?.reasoning && <div className="menu-anchor"><button className="thinking-button" disabled={state.running} title={t('思考深度')} onClick={() => setMenu(menu === 'thinking' ? undefined : 'thinking')}><Lightbulb size={11} /><span>{thinkingLabel(state.thinkingLevel)}</span></button>{menu === 'thinking' && <div className="popover thinking-menu"><div className="popover-label">{t('思考深度')}</div>{state.thinkingLevels.map(level => <button key={level} onClick={() => { post({ type: 'setThinking', level }); setMenu(undefined); }}>{thinkingLabel(level)}{level === state.thinkingLevel && <Check size={12} />}</button>)}</div>}</div>}
        </div><div className="menu-anchor usage-anchor"><button className="usage" aria-label={t('查看当前会话状态')} title={t('查看当前会话状态')} onClick={() => setMenu(menu === 'usage' ? undefined : 'usage')}><svg className="context-ring" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5.5" /><circle className="ring-progress" cx="8" cy="8" r="5.5" strokeDasharray={`${percent * 0.3456} 34.56`} /></svg><span>{state.tokens > 0 ? `${Math.round(percent)}%` : state.connection === 'ready' ? t('就绪') : state.connection === 'connecting' ? t('连接中') : t('离线')}</span></button>{menu === 'usage' && <div className="popover usage-menu"><div className="popover-label">{t('查看当前会话状态')}<span>{state.connection === 'ready' ? t('已连接') : state.connection}</span></div><div className="usage-details"><div><span>{t('会话')}</span><strong>{title}</strong></div><div><span>{t('会话 ID')}</span><strong title={state.sessionId}>{state.sessionId || t('未创建')}</strong></div><div><span>{t('会话文件')}</span><strong title={state.sessionFile}>{state.sessionFile ? state.sessionFile.split(/[\\/]/).pop() : t('未创建')}</strong></div><div><span>{t('模型')}</span><strong>{state.model ? `${state.model.provider}/${state.model.id}` : t('未选择')}</strong></div><div><span>{t('执行方式')}</span><strong>{modeView(state.mode).label}</strong></div><div><span>{t('上下文')}</span><strong>{state.tokens.toLocaleString()} / {(state.model?.contextWindow ?? 0).toLocaleString()} tokens</strong></div><div><span>{t('费用')}</span><strong>${state.cost.toFixed(4)}</strong></div><div><span>{t('消息')}</span><strong>{state.items.length}</strong></div></div><button className="compact-action" disabled={state.running || state.connection !== 'ready'} onClick={() => { post({ type: 'compact' }); setMenu(undefined); }}><Gauge size={14} /><div><strong>{t('压缩会话')}</strong><small>{t('执行 /compact，减少当前上下文占用')}</small></div></button></div>}</div></footer>
        {!state.workspacePath && <button className="open-workspace" onClick={() => post({ type: 'openWorkspace' })}>{t('打开项目文件夹')} <ExternalLink size={12} /></button>}
        {state.statuses.length > 0 && <div className="extension-status">{state.statuses.join(' · ')}</div>}
      </div>
    </>}
    {menu === 'branch' && branchMenu && <div className="popover branch-menu" style={{ left: branchMenu.left, width: branchMenu.width, top: branchMenu.top, bottom: branchMenu.bottom, maxHeight: branchMenu.maxHeight }}>{branchMenu.confirm ? <div className="restore-confirm">
      <div className="popover-label">{t('恢复 {n} 个文件到这条消息之前', { n: branchMenu.files.length })}</div>
      <ul>{branchMenu.files.map(f => <li key={f.file}><FileCode2 size={12} /><span title={f.file}>{f.file}</span>{f.created && <em>{t('删除')}</em>}</li>)}</ul>
      <p>{t('只恢复 Pi 用 edit / write 改过的文件，之后对这些文件的手动修改会被覆盖；shell 命令造成的改动不会撤销。')}</p>
      <div className="approval-actions"><button className="subtle-button" onClick={() => setBranchMenu({ ...branchMenu, confirm: undefined })}>{t('返回')}</button><button className="primary-button" onClick={() => branch({ ...restoreActions[branchMenu.confirm!].message, id: branchMenu.item.id })}>{t(restoreActions[branchMenu.confirm].label)} <Check size={13} /></button></div>
    </div> : <><div className="popover-label">{t('对话')}</div>
      <button onClick={() => branch({ type: 'navigate', id: branchMenu.item.id })}><CornerUpLeft size={15} /><div><strong>{t('回到这里重新编辑')}</strong><small>{t('在当前会话中回到这条消息之前，原分支保留在会话树')}</small></div></button>
      <button onClick={() => branch({ type: 'navigate', id: branchMenu.item.id, summarize: true })}><BookOpen size={15} /><div><strong>{t('总结后回到这里')}</strong><small>{t('先由模型总结离开的分支，再附到新位置')}</small></div></button>
      <button onClick={() => branch({ type: 'fork', id: branchMenu.item.id })}><GitFork size={15} /><div><strong>{t('分叉到新会话')}</strong><small>{t('把这条消息之前的对话复制到新会话，原会话不变')}</small></div></button>
      <div className="popover-label">{t('代码')}{branchMenu.files.length > 0 && <span>{t('之后 Pi 改了 {n} 个文件', { n: branchMenu.files.length })}</span>}</div>
      {branchMenu.files.length ? <>
        <button onClick={() => setBranchMenu({ ...branchMenu, confirm: 'code' })}><Undo2 size={15} /><div><strong>{t('回退代码到这里')}</strong><small>{t('把文件恢复到这条消息之前，对话不变')}</small></div></button>
        <button onClick={() => setBranchMenu({ ...branchMenu, confirm: 'navigate' })}><Undo2 size={15} /><div><strong>{t('回退代码并回到这里')}</strong><small>{t('恢复文件，并在当前会话中回到这条消息之前')}</small></div></button>
        <button onClick={() => setBranchMenu({ ...branchMenu, confirm: 'fork' })}><Undo2 size={15} /><div><strong>{t('回退代码并分叉')}</strong><small>{t('恢复文件，并把之前的对话复制到新会话')}</small></div></button>
      </> : <div className="popover-empty">{t('这条消息之后 Pi 没有修改过文件。')}</div>}
    </>}</div>}
    {menu && <button className="menu-backdrop" tabIndex={-1} aria-label={t('关闭菜单')} onClick={() => setMenu(undefined)} />}
    {panel && <Panel title={panel === 'remote' ? t('手机远程') : panel === 'settings' ? t('Pi 设置') : resource?.title ?? t('文件预览')} close={() => { setPanel(undefined); setError(''); }} error={error}>
      {panel === 'remote' && <RemotePanel info={state.remote ?? remoteInfo} offline={offline} />}
      {panel === 'resource' && resource && <ResourcePanel resource={resource} />}
      {panel === 'settings' && settings && <SettingsPanel settings={settings} offline={offline} saved={settingsSaved} />}
    </Panel>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<App />);
