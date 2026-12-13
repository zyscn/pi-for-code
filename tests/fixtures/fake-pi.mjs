import readline from 'node:readline';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
const emit = record => process.stdout.write(JSON.stringify(record) + '\n');
let streaming = false;
let pendingApproval;
let thinkingLevel = 'medium';
let sessionFile;
let importedSessionId;
// A minimal session tree: entries keep their ids across fork/clone like Pi's createBranchedSession.
let entries = [];
let leaf = null;
let session = 1;
const branch = from => { const byId = new Map(entries.map(e => [e.id, e])); const result = []; for (let e = byId.get(from); e; e = byId.get(e.parentId)) result.unshift(e); return result; };
const append = message => { const entry = { type: 'message', id: `e${entries.length + 1}-${session}`, parentId: leaf, timestamp: new Date().toISOString(), message }; entries.push(entry); leaf = entry.id; };
const model = { id: 'test-model', name: 'Test Model', provider: 'test', reasoning: true, contextWindow: 200000 };
const input = readline.createInterface({ input: process.stdin });
input.on('line', line => {
  const command = JSON.parse(line);
  const response = data => emit({ type: 'response', command: command.type, id: command.id, success: true, data });
  const failure = error => emit({ type: 'response', command: command.type, id: command.id, success: false, error });
  switch (command.type) {
    case 'get_state': response({ model, thinkingLevel, sessionId: importedSessionId ?? `test-session-${session}`, sessionFile, isStreaming: streaming, isCompacting: false }); break;
    case 'set_thinking_level': thinkingLevel = command.level; response(); break;
    case 'get_available_models': response({ models: [model] }); break;
    case 'get_available_thinking_levels': response({ levels: ['off', 'low', 'medium', 'high'] }); break;
    case 'get_session_stats': response({ cost: 0, contextUsage: { tokens: 1234 }, tokens: { total: 1234 } }); break;
    case 'get_messages': response({ messages: branch(leaf).map(e => e.message) }); break;
    case 'get_entries': {
      const index = command.since ? entries.findIndex(e => e.id === command.since) : -1;
      if (command.since && index < 0) failure(`Entry not found: ${command.since}`); else response({ entries: entries.slice(index + 1), leafId: leaf });
      break;
    }
    case 'get_commands': response({ commands: [{ name: 'pi-vscode-tree', description: 'guard', source: 'extension' }] }); break;
    case 'prompt': {
      if (command.message === 'APPROVAL_TEST') {
        streaming = true; emit({ type: 'agent_start' });
        const user = { role: 'user', content: command.message, timestamp: Date.now() }; append(user); emit({ type: 'message_start', message: user });
        pendingApproval = () => { const assistant = { role: 'assistant', content: [{ type: 'text', text: 'Approval response count: 1' }], timestamp: Date.now(), stopReason: 'stop' }; append(assistant); emit({ type: 'message_start', message: assistant }); emit({ type: 'message_end', message: assistant }); streaming = false; emit({ type: 'agent_settled', aborted: false }); };
        emit({ type: 'extension_ui_request', id: 'remote-approval', method: 'confirm', title: 'Approve test tool?' }); response({ disposition: 'started' }); break;
      }
      if (command.message.startsWith('/pi-vscode-tree ')) {
        const target = entries.find(e => e.id === command.message.split(' ')[1]);
        if (target) leaf = target.message.role === 'user' ? target.parentId : target.id;
        emit({ type: 'extension_ui_request', id: 'tree', method: 'notify', message: JSON.stringify(target ? { tag: 'pi-vscode:tree', cancelled: false } : { tag: 'pi-vscode:tree', error: 'Entry not found' }) });
        response({ disposition: 'handled' }); break;
      }
      streaming = true; emit({ type: 'agent_start' });
      const user = { role: 'user', content: command.message, timestamp: Date.now() + entries.length };
      const assistant = { role: 'assistant', content: [], timestamp: Date.now(), stopReason: 'pending' };
      append(user);
      emit({ type: 'message_start', message: user }); emit({ type: 'message_end', message: user });
      emit({ type: 'message_start', message: assistant }); response({ disposition: 'started' });
      setTimeout(() => {
        if (command.message.includes('DIFF_TEST')) {
          const file = path.resolve('changed.ts'); const existed = fs.existsSync(file);
          const before = existed ? fs.readFileSync(file, 'utf8') : '';
          emit({ type: 'tool_execution_start', toolCallId: 'write-diff', toolName: 'write', args: { path: 'changed.ts', content: 'const after = true;\n' } });
          fs.writeFileSync(file, 'const after = true;\n');
          emit({ type: 'extension_ui_request', id: 'snapshot', method: 'notify', message: JSON.stringify({ tag: 'pi-vscode:file-before', toolCallId: 'write-diff', file, before }) });
          // Like guard.ts: keep the replaced bytes and reference them from the tool result.
          const store = process.env.PI_VSCODE_CHECKPOINT_DIR; const blob = existed ? crypto.createHash('sha256').update(before).digest('hex') : null;
          if (store && blob) { fs.mkdirSync(store, { recursive: true }); fs.writeFileSync(path.join(store, blob), before); }
          emit({ type: 'tool_execution_end', toolCallId: 'write-diff', toolName: 'write', result: { content: [{ type: 'text', text: 'Written.' }], details: store ? { piVscodeCheckpoint: { file: 'changed.ts', blob } } : undefined }, isError: false });
        }
        emit({ type: 'message_update', assistantMessageEvent: { type: 'text_delta', contentIndex: 0, delta: '你好\u2028Pi ✅' } });
        assistant.content = [{ type: 'text', text: '你好\u2028Pi ✅' }]; assistant.stopReason = 'stop'; append(assistant);
        emit({ type: 'message_end', message: assistant }); emit({ type: 'agent_end', messages: [assistant], willRetry: false });
        streaming = false; emit({ type: 'agent_settled', aborted: false });
      }, 60); break;
    }
    case 'fork': {
      const target = entries.find(e => e.id === command.entryId);
      if (target?.message.role !== 'user') { failure('Invalid entry ID for forking'); break; }
      entries = branch(target.parentId); leaf = target.parentId; session++;
      response({ text: target.message.content, cancelled: false }); break;
    }
    case 'clone': entries = branch(leaf); session++; response({ cancelled: false }); break;
    case 'extension_ui_response': { const finish = pendingApproval; pendingApproval = undefined; finish?.(); break; }
    case 'abort': pendingApproval = undefined; streaming = false; emit({ type: 'agent_settled', aborted: true }); response(); break;
    case 'clear_queue': response({ steering: [], followUp: [] }); break;
    case 'new_session': entries = []; leaf = null; sessionFile = undefined; importedSessionId = undefined; session++; response({ cancelled: false }); break;
    case 'switch_session': { const records = fs.readFileSync(command.sessionPath, 'utf8').trim().split('\n').map(line => JSON.parse(line)); importedSessionId = records[0].id; sessionFile = command.sessionPath; entries = records.filter(record => record.type === 'message'); leaf = entries.at(-1)?.id ?? null; session++; response({ cancelled: false }); break; }
    case 'crash': process.exit(7); break;
    case 'hang': break;
    default: failure('Unknown test command');
  }
});
