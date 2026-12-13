import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildTreeRows, findUserEntry, loadSessionTree, readSessionEntries, summarizeEntry } from '../src/tree';
import { setLang } from '../shared/i18n';

// These cases assert the Chinese copy, so pin it instead of inheriting the host locale.
setLang('zh');

let clock = 1000;
const message = (id: string, parentId: string | null, role: string, content: unknown, extra: object = {}) => ({ type: 'message', id, parentId, timestamp: '2026-10-26T12:00:00.000Z', message: { role, content, timestamp: clock++, ...extra } });
// sys → u1 → tool step → a1 → { u2 → a2 | u2b → a2b → marker (leaf) }
const session: any[] = [
  message('sys', null, 'system', ''),
  message('u1', 'sys', 'user', 'Explain the project\n\n<vscode_context>\nFile: "a.ts"\nsecret\n</vscode_context>'),
  message('call1', 'u1', 'assistant', [{ type: 'toolCall', id: 'c1', name: 'read', arguments: { path: 'a.ts' } }], { stopReason: 'toolUse' }),
  message('result1', 'call1', 'toolResult', [{ type: 'text', text: 'file' }], { toolCallId: 'c1' }),
  message('a1', 'result1', 'assistant', [{ type: 'text', text: 'It is a VS Code extension.' }], { stopReason: 'stop' }),
  message('u2', 'a1', 'user', 'Add a test'),
  message('a2', 'u2', 'assistant', [{ type: 'text', text: 'Added.' }], { stopReason: 'stop' }),
  message('u2b', 'a1', 'user', 'Add two tests'),
  message('a2b', 'u2b', 'assistant', [], { stopReason: 'aborted' }),
  { type: 'custom', id: 'marker', parentId: 'a2b', timestamp: '2026-10-26T12:00:00.000Z', customType: 'pi-vscode-leaf', data: {} }
];
const entries = session.flatMap(entry => summarizeEntry(entry) ?? []);

test('summaries hide bookkeeping and tool-only steps but keep failed replies and clean user text', () => {
  const byId = new Map(entries.map(e => [e.id, e]));
  assert.equal(byId.get('u1')!.text, 'Explain the project'); assert.equal(byId.get('u1')!.kind, 'user');
  for (const hidden of ['sys', 'call1', 'result1', 'marker']) assert.equal(byId.get(hidden)!.kind, undefined, hidden);
  assert.equal(byId.get('a2b')!.kind, 'assistant'); assert.equal(byId.get('a2b')!.text, '回复已中断');
  assert.equal(summarizeEntry({ type: 'branch_summary', id: 's', parentId: 'a1', timestamp: '', summary: 'Tried X' })!.text, '分支摘要：Tried X');
  assert.equal(summarizeEntry({ type: 'session', id: 'header', version: 3 }), undefined);
});
test('rows follow Pi /tree: active branch first, indentation only at branch points, current at the nearest visible entry', () => {
  const rows = buildTreeRows(entries, 'marker');
  assert.deepEqual(rows.map(r => [r.id, r.depth, r.active]), [['u1', 0, true], ['a1', 0, true], ['u2b', 1, true], ['a2b', 1, true], ['u2', 1, false], ['a2', 1, false]]);
  assert.deepEqual(rows.filter(r => r.current).map(r => r.id), ['a2b']);
  assert.equal(rows.some(r => r.leaf), false, 'the leaf itself is the hidden marker');
  assert.deepEqual(buildTreeRows(entries, 'a2').filter(r => r.active).map(r => r.id), ['u1', 'a1', 'u2', 'a2']);
  assert.deepEqual(buildTreeRows(entries, null).filter(r => r.active), []);
});
test('chat items resolve to user entries on the active branch only', () => {
  const timestamp = (id: string) => session.find(e => e.id === id).message.timestamp;
  assert.equal(findUserEntry(entries, 'marker', timestamp('u2b'))?.id, 'u2b');
  assert.equal(findUserEntry(entries, 'marker', timestamp('u2')), undefined);
});
test('session files are split on LF only and Pi is asked just for newer entries and the in-memory leaf', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'pi-tree-'));
  try {
    const file = path.join(directory, 'session.jsonl');
    const lines = [{ type: 'session', version: 3, id: 'header', cwd: directory }, ...session.slice(0, 6)].map(e => JSON.stringify(e));
    lines[2] = lines[2].replace('Explain the project', 'Explain\u2028the project');
    await fs.writeFile(file, `${lines.join('\r\n')}\n`);
    assert.deepEqual((await readSessionEntries(file)).map(e => e.id), ['sys', 'u1', 'call1', 'result1', 'a1', 'u2']);
    const calls: unknown[] = [];
    const tree = await loadSessionTree(async (type, fields) => { calls.push([type, fields]); return { entries: session.slice(6), leafId: 'marker' }; }, file);
    assert.deepEqual(calls, [['get_entries', { since: 'u2' }]]); assert.equal(tree.entries.length, session.length); assert.equal(tree.leafId, 'marker');
    const fallback: unknown[] = [];
    const rebuilt = await loadSessionTree(async (_type, fields) => { fallback.push(fields); if (fields?.since) throw new Error('Entry not found'); return { entries: session, leafId: null }; }, file);
    assert.deepEqual(fallback, [{ since: 'u2' }, undefined]); assert.equal(rebuilt.entries.length, session.length); assert.equal(rebuilt.leafId, null);
  } finally { await fs.rm(directory, { recursive: true, force: true }); }
});
