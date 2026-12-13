import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Conversation } from '../src/conversation';
import { cleanPrompt } from '../src/protocol';
import { setLang } from '../shared/i18n';

// These cases assert the Chinese copy, so pin it instead of inheriting the host locale.
setLang('zh');

test('reconstructs delta-only text and reasoning blocks without duplicating end snapshots', () => {
  const conversation = new Conversation();
  conversation.handle({ type: 'agent_start' });
  conversation.handle({ type: 'message_start', message: { role: 'assistant', timestamp: 1, content: [] } });
  const update = (type: string, contentIndex: number, fields: object) => conversation.handle({ type: 'message_update', assistantMessageEvent: { type, contentIndex, ...fields } });
  update('thinking_delta', 0, { delta: '想一想' }); update('text_delta', 1, { delta: '你好' }); update('text_delta', 1, { delta: ' Pi' }); update('text_end', 1, { content: '你好 Pi' });
  assert.equal(conversation.items[0].text, '你好 Pi'); assert.equal(conversation.items[0].thinking, '想一想');
  conversation.handle({ type: 'message_end', message: { role: 'assistant', content: [{ type: 'text', text: '最终回复' }], stopReason: 'stop' } });
  assert.equal(conversation.items[0].text, '最终回复');
  conversation.handle({ type: 'agent_end', willRetry: true }); assert.equal(conversation.running, true);
  conversation.handle({ type: 'agent_settled', aborted: false }); assert.equal(conversation.running, false);
});
test('aborted replies and tools stay stopped instead of becoming completed', () => {
  const conversation = new Conversation();
  conversation.handle({ type: 'message_start', message: { role: 'assistant', content: [] } });
  conversation.handle({ type: 'message_end', message: { role: 'assistant', content: [{ type: 'text', text: 'partial' }], stopReason: 'aborted' } });
  assert.equal(conversation.items[0].status, 'stopped');
  conversation.handle({ type: 'tool_execution_start', toolCallId: 'stopped', toolName: 'bash', args: {} });
  conversation.handle({ type: 'agent_settled', aborted: true });
  assert.equal(conversation.items[1].status, 'stopped');
  conversation.reset([{ role: 'assistant', content: [{ type: 'text', text: 'partial' }], stopReason: 'aborted' }]);
  assert.equal(conversation.items[0].status, 'stopped');
});

test('correlates tools, replaces partial output, and restores them from persisted messages', () => {
  const conversation = new Conversation();
  conversation.handle({ type: 'tool_execution_start', toolCallId: 'call-a', toolName: 'bash', args: { command: 'npm test' } });
  conversation.handle({ type: 'tool_execution_update', toolCallId: 'call-a', partialResult: { content: [{ type: 'text', text: 'partial' }] } });
  conversation.handle({ type: 'tool_execution_end', toolCallId: 'call-a', result: { content: [{ type: 'text', text: 'failed' }] }, isError: true, durationMs: 30 });
  assert.equal(conversation.items[0].text, 'failed'); assert.equal(conversation.items[0].status, 'error');
  conversation.reset([
    { role: 'assistant', content: [{ type: 'text', text: 'Run tests' }, { type: 'toolCall', id: 'call-a', name: 'bash', arguments: { command: 'npm test' } }] },
    { role: 'toolResult', toolCallId: 'call-a', content: [{ type: 'text', text: 'passed' }], isError: false }
  ]);
  assert.equal(conversation.items[1].text, 'passed'); assert.equal(conversation.items[1].args?.command, 'npm test');
});
test('context does not clutter displayed user messages and unrelated XML remains intact', () => {
  assert.equal(cleanPrompt('Review\n\n<vscode_context>\nFile: test.ts\nsecret\n</vscode_context>'), 'Review');
  assert.equal(cleanPrompt('Explain <vscode_context>'), 'Explain <vscode_context>');
});
test('tool items carry code checkpoints from live events and persisted results; user items keep their timestamp', () => {
  const conversation = new Conversation(); const checkpoint = { file: 'a.ts', blob: null };
  conversation.handle({ type: 'tool_execution_start', toolCallId: 'w', toolName: 'write', args: { path: 'a.ts' } });
  conversation.handle({ type: 'tool_execution_end', toolCallId: 'w', result: { content: [], details: { piVscodeCheckpoint: checkpoint } }, isError: false });
  assert.deepEqual(conversation.items[0].checkpoint, checkpoint);
  conversation.reset([
    { role: 'user', content: 'go', timestamp: 7 },
    { role: 'assistant', content: [{ type: 'toolCall', id: 'w', name: 'write', arguments: { path: 'a.ts' } }] },
    { role: 'toolResult', toolCallId: 'w', content: [], details: { piVscodeCheckpoint: checkpoint } }
  ]);
  assert.equal(conversation.items[0].timestamp, 7); assert.deepEqual(conversation.items.find(item => item.role === 'tool')?.checkpoint, checkpoint);
});
test('tool call ids reused across turns keep each result, checkpoint and key on its own call', () => {
  const conversation = new Conversation(); const blob = 'b'.repeat(64);
  const write = (text: string, before: string | null) => [
    { role: 'assistant', content: [{ type: 'toolCall', id: 'call_0', name: 'write', arguments: { path: 'a.ts' } }] },
    { role: 'toolResult', toolCallId: 'call_0', content: [{ type: 'text', text }], details: { piVscodeCheckpoint: { file: 'a.ts', blob: before } } }
  ];
  conversation.reset([{ role: 'user', content: 'one', timestamp: 1 }, ...write('first', null), { role: 'user', content: 'two', timestamp: 2 }, ...write('second', blob)]);
  assert.deepEqual(conversation.items.filter(item => item.role === 'tool').map(tool => [tool.text, tool.checkpoint?.blob]), [['first', null], ['second', blob]]);
  conversation.handle({ type: 'tool_execution_start', toolCallId: 'call_0', toolName: 'write', args: {} });
  conversation.handle({ type: 'tool_execution_end', toolCallId: 'call_0', result: { content: [{ type: 'text', text: 'third' }] }, isError: false });
  assert.deepEqual(conversation.items.filter(item => item.role === 'tool').map(tool => tool.text), ['first', 'second', 'third']);
  assert.equal(new Set(conversation.items.map(item => item.id)).size, conversation.items.length, 'React keys stay unique');
});
