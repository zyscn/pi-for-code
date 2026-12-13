import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyRestore, checkpointOf, prepareRestore, pruneCheckpoints, restorePlan } from '../src/checkpoints';
import type { ChatItem } from '../src/protocol';
import { setLang } from '../shared/i18n';

// These cases assert the Chinese copy, so pin it instead of inheriting the host locale.
setLang('zh');

const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');

test('references are validated and the plan keeps each file as it was before its first later edit', () => {
  assert.deepEqual(checkpointOf({ diff: 'x', piVscodeCheckpoint: { file: 'a.ts', blob: sha('a') } }), { file: 'a.ts', blob: sha('a') });
  for (const bad of [undefined, null, {}, { piVscodeCheckpoint: { file: 'a.ts', blob: '../../secret' } }, { piVscodeCheckpoint: { file: 1, blob: null } }]) assert.equal(checkpointOf(bad), undefined);
  const tool = (id: string, file: string, blob: string | null): ChatItem => ({ id, role: 'tool', text: '', checkpoint: { file, blob } });
  const items: ChatItem[] = [tool('t0', 'a.ts', sha('zero')), { id: 'u1', role: 'user', text: 'go' }, tool('t1', 'a.ts', sha('one')), tool('t2', 'b.ts', null), tool('t3', 'a.ts', sha('two'))];
  assert.deepEqual(restorePlan(items, 1), [{ file: 'a.ts', blob: sha('one') }, { file: 'b.ts', blob: null }]);
  assert.deepEqual(restorePlan(items, 4), []);
});
test('restores exact bytes, deletes created files and refuses bad snapshots before writing anything', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'pi-restore-'));
  const store = path.join(root, 'store'), workspace = path.join(root, 'workspace');
  try {
    await fs.mkdir(store); await fs.mkdir(path.join(workspace, 'src'), { recursive: true });
    const original = Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('const a = 1;\r\n')]); const blob = sha(original);
    await fs.writeFile(path.join(store, blob), original);
    await fs.writeFile(path.join(workspace, 'src', 'a.ts'), 'edited\n'); await fs.writeFile(path.join(workspace, 'new.ts'), 'created\n');
    const plan = [{ file: 'src/a.ts', blob }, { file: 'new.ts', blob: null }];
    await applyRestore(await prepareRestore(workspace, store, plan));
    assert.deepEqual(await fs.readFile(path.join(workspace, 'src', 'a.ts')), original, 'BOM and CRLF survive byte for byte');
    await assert.rejects(fs.stat(path.join(workspace, 'new.ts')), /ENOENT/);
    await fs.writeFile(path.join(workspace, 'src', 'a.ts'), 'edited again\n');
    await assert.rejects(prepareRestore(workspace, store, [{ file: '../outside.ts', blob }]), /不在工作区内/);
    await assert.rejects(prepareRestore(workspace, store, [{ file: 'src/a.ts', blob: 'f'.repeat(64) }]), /已不存在/);
    await fs.writeFile(path.join(store, blob), 'tampered');
    await assert.rejects(prepareRestore(workspace, store, plan), /已损坏/);
    assert.equal(await fs.readFile(path.join(workspace, 'src', 'a.ts'), 'utf8'), 'edited again\n', 'nothing is written when a snapshot fails');
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
test('pruning removes only snapshots unused for the retention period', async () => {
  const store = await fs.mkdtemp(path.join(os.tmpdir(), 'pi-prune-'));
  try {
    await fs.writeFile(path.join(store, 'old'), 'x'); await fs.writeFile(path.join(store, 'fresh'), 'y');
    const past = new Date(Date.now() - 40 * 24 * 3600 * 1000); await fs.utimes(path.join(store, 'old'), past, past);
    await pruneCheckpoints(store, 30 * 24 * 3600 * 1000);
    assert.deepEqual(await fs.readdir(store), ['fresh']);
    await pruneCheckpoints(path.join(store, 'missing'), 1);
  } finally { await fs.rm(store, { recursive: true, force: true }); }
});
