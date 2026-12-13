import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { RemoteServer, type RemotePeer } from '../../src/remote-server';
import type { HostMessage, HostSink, SettingsInfo, Snapshot } from '../../src/protocol';

let settings: SettingsInfo = { executable: 'pi', model: '', permissionMode: 'ask', thinkingLevel: 'medium', autoResume: true, contextMaxBytes: 131072, remotePort: 7681 };
let state: Snapshot = { lang: 'zh', connection: 'ready', workspace: 'pi', workspacePath: 'C:/workspace/pi', running: false, activity: '', mode: 'ask', defaultMode: 'ask', thinkingLevel: 'medium', thinkingLevels: ['off', 'low', 'medium', 'high'], models: [{ id: 'test-model', name: 'Test Model', provider: 'test', reasoning: true, contextWindow: 200000 }, { id: 'other', name: 'Other Model', provider: 'test', reasoning: true, contextWindow: 128000 }], model: { id: 'test-model', name: 'Test Model', provider: 'test', reasoning: true, contextWindow: 200000 }, items: [], attachments: [], changes: [], sessions: [{ id: 'history', title: '已有会话', path: '/sessions/history.jsonl', modified: Date.now() }], commands: [], queue: [], tokens: 0, cost: 0, statuses: [], sessionId: 'remote-session', activeFile: { path: 'C:/workspace/pi/example.ts', label: 'example.ts', selection: false }, theme: { className: 'vscode-light', variables: { '--vscode-sideBar-background': '#f6f5f2', '--vscode-foreground': '#353532', '--vscode-descriptionForeground': '#77766f', '--vscode-widget-border': '#dedcd5', '--vscode-input-background': '#ffffff', '--vscode-errorForeground': '#bd4f42' } } };
const sinks = new Set<HostSink>(); let generation = 0; let sequence = 0;
const snapshot = (): HostMessage => ({ type: 'snapshot', state: structuredClone({ ...state, remote: server.info() }) });
const broadcast = () => { for (const sink of sinks) sink(snapshot()); };
const finish = () => { state.running = false; state.activity = ''; state.dialog = undefined; state.items.push({ id: `a-${sequence++}`, role: 'assistant', text: '已同步电脑和手机。', status: 'done' }); broadcast(); };
const files = [{ path: 'C:/workspace/pi/example.ts', label: 'example.ts' }, { path: 'C:/workspace/pi/readme.md', label: 'readme.md' }];
const peer: RemotePeer = {
  subscribe(sink) { sinks.add(sink); sink(snapshot()); return { dispose() { sinks.delete(sink); } }; },
  async handle(message, reply) {
    switch (message.type) {
      case 'ready': broadcast(); break;
      case 'send': {
        if (['/resume', '/model', '/tree', '/fork'].includes(message.text ?? '')) { reply({ type: 'open', target: message.text!.slice(1) as any }); reply({ type: 'sent' }); break; }
        const current = ++generation; state.items.push({ id: `u-${sequence++}`, role: 'user', text: message.text ?? '', timestamp: Date.now() }); state.running = true; state.activity = '正在思考';
        if (message.text === 'APPROVAL') state.dialog = { type: 'extension_ui_request', id: 'approval', method: 'confirm', title: '允许执行命令？' };
        reply({ type: 'sent' }); broadcast(); if (message.text !== 'APPROVAL' && message.text !== 'WAIT') setTimeout(() => { if (generation === current) finish(); }, 100); break;
      }
      case 'dialog': if (state.dialog?.id === message.id) { generation++; finish(); } break;
      case 'stop': generation++; state.running = false; state.activity = ''; state.dialog = undefined; broadcast(); break;
      case 'newSession': generation++; state.items = []; state.running = false; state.dialog = undefined; state.attachments = []; state.mode = settings.permissionMode; state.sessionId = `new-${sequence++}`; broadcast(); break;
      case 'setMode': state.mode = message.mode!; broadcast(); break;
      case 'setModel': state.model = state.models.find(model => model.id === message.modelId)!; broadcast(); break;
      case 'setThinking': state.thinkingLevel = message.level!; broadcast(); break;
      case 'files': reply({ type: 'files', requestId: message.requestId!, files: files.filter(file => file.label.includes(message.query ?? '')) }); break;
      case 'attach': case 'attachActive': state.attachments.push({ id: `file-${sequence++}`, label: 'example.ts', path: message.path ?? files[0].path }); broadcast(); break;
      case 'removeAttachment': state.attachments = state.attachments.filter(file => file.id !== message.id); broadcast(); break;
      case 'tree': reply({ type: 'tree', rows: state.items.filter(item => item.role === 'user' || item.role === 'assistant').map((item, index, items) => ({ id: item.id, kind: item.role as 'user' | 'assistant', text: item.text, time: item.timestamp ?? 1, depth: 0, active: true, current: index === items.length - 1, leaf: index === items.length - 1 })) }); break;
      case 'navigate': case 'fork': { const index = state.items.findIndex(item => item.id === (message.id ?? message.entryId)); if (index >= 0) { const text = state.items[index].text; state.items = state.items.slice(0, index); reply({ type: 'draft', text, ifEmpty: true }); broadcast(); } break; }
      case 'resume': broadcast(); break;
      case 'switchSession': state.sessionId = 'history'; state.items = [{ id: 'history-u', role: 'user', text: '历史消息', timestamp: 1 }, { id: 'history-a', role: 'assistant', text: '历史回复', status: 'done' }]; broadcast(); break;
      case 'deleteSession': state.sessions = state.sessions.filter(session => session.path !== message.path); broadcast(); reply({ type: 'sessionDeleted', path: message.path! }); break;
      case 'openFile': reply({ type: 'resource', resource: { title: 'example.ts', text: 'const value = 1;', path: files[0].path } }); break;
      case 'diff': reply({ type: 'resource', resource: { title: 'example.ts', before: 'const value = 0;\n', text: 'const value = 1;\n', path: files[0].path } }); break;
      case 'logs': reply({ type: 'resource', resource: { title: 'Pi 运行日志', text: 'Remote connected.' } }); break;
      case 'settings': case 'permissionSettings': reply({ type: 'settings', settings }); break;
      case 'saveSettings': settings = message.settings!; state.defaultMode = settings.permissionMode; broadcast(); reply({ type: 'settings', settings, saved: true }); break;
      case 'remote': reply({ type: 'remote', info: server.info() }); break;
      case 'exportSession': reply({ type: 'download', name: 'session.jsonl', text: JSON.stringify({ type: 'session', cwd: state.workspacePath, id: state.sessionId }) + '\n' }); break;
      case 'importSessionData': state.sessionId = 'imported'; state.items = [{ id: 'import-u', role: 'user', text: '导入的消息', timestamp: 1 }]; broadcast(); break;
    }
  }
};
const server = new RemoteServer(peer, path.resolve('dist'), broadcast);
void (async () => {
  const info = await server.start(4319, '127.0.0.1'); const url = new URL(info.urls[0]); url.hostname = '127.0.0.1';
  await mkdir('.test-host', { recursive: true }); await writeFile('.test-host/remote-preview.json', JSON.stringify({ url: url.href }));
  console.log('Remote UI fixture ready.');
})();
process.on('SIGTERM', () => { void server.stop().then(() => process.exit()); });
