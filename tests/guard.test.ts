import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import guard, { toolPolicy } from '../src/guard';
import { treeCommand } from '../src/protocol';

test('Ask requires confirmation for every mutating or custom tool; Plan blocks them', () => {
  for (const tool of ['write', 'edit', 'bash', 'powershell', 'mcp__server__delete', 'custom_tool']) {
    assert.equal(toolPolicy('ask', tool), 'confirm'); assert.equal(toolPolicy('plan', tool), 'block'); assert.equal(toolPolicy('auto', tool), 'allow');
  }
  for (const mode of ['ask', 'plan', 'auto'] as const) for (const tool of ['read', 'grep', 'find', 'ls']) assert.equal(toolPolicy(mode, tool), 'allow');
});
test('a denied confirmation actually blocks the Pi tool before execution', async () => {
  const before = process.env.PI_VSCODE_PERMISSION_MODE; process.env.PI_VSCODE_PERMISSION_MODE = 'ask';
  try {
    const handlers = new Map<string, Function>(); guard({ on: (type: string, handler: Function) => handlers.set(type, handler), registerCommand: () => {} });
    let asked = false;
    const result = await handlers.get('tool_call')!({ toolName: 'write', input: { path: 'test.ts', content: 'new' } }, { ui: { confirm: async (_title: string, body: string) => { asked = true; assert.match(body, /test.ts/); return false; } } });
    assert.equal(asked, true); assert.equal(result.block, true); assert.equal(result.terminate, true);
  } finally { if (before === undefined) delete process.env.PI_VSCODE_PERMISSION_MODE; else process.env.PI_VSCODE_PERMISSION_MODE = before; }
});
test('the tree command navigates in place, keeps the new position across restarts and reports failures', async () => {
  const commands = new Map<string, any>(); const appended: string[] = []; const notes: any[] = [];
  guard({ on: () => {}, registerCommand: (name: string, options: any) => commands.set(name, options), appendEntry: (type: string) => appended.push(type) });
  let leaf = 'reply-2'; const entries = [{ id: 'user-1' }, { id: 'reply-1' }, { id: 'user-2' }, { id: 'reply-2' }];
  const run = (args: string, navigateTree: (id: string, options: any) => Promise<{ cancelled: boolean }>) => commands.get(treeCommand).handler(args, {
    ui: { notify: (message: string) => notes.push(JSON.parse(message)) }, sessionManager: { getLeafId: () => leaf, getEntries: () => entries }, navigateTree
  });
  await run('user-2', async (id, options) => { assert.equal(id, 'user-2'); assert.equal(options.summarize, false); leaf = 'reply-1'; return { cancelled: false }; });
  assert.deepEqual(appended, ['pi-vscode-leaf'], 'an in-memory leaf move must be persisted'); assert.deepEqual(notes.at(-1), { tag: 'pi-vscode:tree', cancelled: false });
  await run('user-1 summarize', async (_id, options) => { assert.equal(options.summarize, true); entries.push({ id: 'summary' }); leaf = 'summary'; return { cancelled: false }; });
  await run('reply-1', async () => ({ cancelled: true }));
  assert.equal(appended.length, 1, 'a summary entry or a cancelled move needs no marker');
  await run('missing', async () => { throw new Error('Entry missing not found'); });
  assert.deepEqual(notes.at(-1), { tag: 'pi-vscode:tree', error: 'Entry missing not found' });
});
test('edits keep the replaced bytes for code rewind and never fail the tool result', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pi-guard-')); const store = path.join(root, 'store');
  const cwd = process.cwd(); const saved = [process.env.PI_VSCODE_PERMISSION_MODE, process.env.PI_VSCODE_CHECKPOINT_DIR];
  process.chdir(root); process.env.PI_VSCODE_PERMISSION_MODE = 'auto'; process.env.PI_VSCODE_CHECKPOINT_DIR = store;
  try {
    const handlers = new Map<string, Function>(); guard({ on: (type: string, handler: Function) => handlers.set(type, handler), registerCommand: () => {} });
    const edit = async (id: string, file: string, change: () => Promise<unknown>, details?: unknown) => {
      await handlers.get('tool_call')!({ toolName: 'edit', toolCallId: id, input: { path: file } }, { ui: { notify: () => {} } });
      await change(); return handlers.get('tool_result')!({ toolName: 'edit', toolCallId: id, details });
    };
    await fs.writeFile('a.ts', 'before\r\n'); const blob = createHash('sha256').update('before\r\n').digest('hex');
    assert.deepEqual(await edit('c1', 'a.ts', () => fs.writeFile('a.ts', 'after\n'), { diff: '-before +after' }), { details: { diff: '-before +after', piVscodeCheckpoint: { file: 'a.ts', blob } } });
    assert.equal(await fs.readFile(path.join(store, blob), 'utf8'), 'before\r\n');
    assert.deepEqual(await edit('c2', 'new/b.ts', async () => { await fs.mkdir('new'); await fs.writeFile('new/b.ts', 'x'); }), { details: { piVscodeCheckpoint: { file: 'new/b.ts', blob: null } } });
    assert.equal(await edit('c3', 'a.ts', async () => {}), undefined, 'an edit that changed nothing needs no checkpoint');
    await fs.rm(store, { recursive: true }); await fs.writeFile(store, 'not a directory');
    assert.equal(await edit('c4', 'a.ts', () => fs.writeFile('a.ts', 'again\n')), undefined, 'a broken store must not turn a successful edit into an error');
  } finally {
    process.chdir(cwd); await fs.rm(root, { recursive: true, force: true });
    const [mode, store] = saved; if (mode === undefined) delete process.env.PI_VSCODE_PERMISSION_MODE; else process.env.PI_VSCODE_PERMISSION_MODE = mode;
    if (store === undefined) delete process.env.PI_VSCODE_CHECKPOINT_DIR; else process.env.PI_VSCODE_CHECKPOINT_DIR = store;
  }
});
