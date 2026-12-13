import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ChatItem, Checkpoint } from './protocol';
import { t } from '../shared/i18n';

/** Reads the reference guard.ts attaches to edit/write results. */
export function checkpointOf(details: unknown): Checkpoint | undefined {
  const value = (details as { piVscodeCheckpoint?: any } | null | undefined)?.piVscodeCheckpoint;
  return value && typeof value.file === 'string' && (value.blob === null || /^[0-9a-f]{64}$/.test(value.blob)) ? { file: value.file, blob: value.blob } : undefined;
}

/** Each file's content before its first tracked edit after the chat item at `index`. */
export function restorePlan(items: ChatItem[], index: number) {
  const plan = new Map<string, Checkpoint>();
  for (const item of items.slice(index + 1)) if (item.checkpoint && !plan.has(item.checkpoint.file)) plan.set(item.checkpoint.file, item.checkpoint);
  return [...plan.values()];
}

export type RestoreTarget = { file: string; label: string; data: Buffer | null };
/** Reads and verifies every snapshot without touching the workspace, so callers can fail before changing anything. */
export async function prepareRestore(root: string, store: string, plan: Checkpoint[]): Promise<RestoreTarget[]> {
  return Promise.all(plan.map(async checkpoint => {
    const file = path.resolve(root, checkpoint.file); const relative = path.relative(root, file);
    if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error(t('快照中的路径不在工作区内：{file}', { file: checkpoint.file }));
    if (checkpoint.blob === null) return { file, label: checkpoint.file, data: null };
    const data = await fs.readFile(path.join(store, checkpoint.blob)).catch(() => { throw new Error(t('回退所需的快照已不存在：{file}', { file: checkpoint.file })); });
    if (createHash('sha256').update(data).digest('hex') !== checkpoint.blob) throw new Error(t('回退所需的快照已损坏：{file}', { file: checkpoint.file }));
    return { file, label: checkpoint.file, data };
  }));
}
/** Writes prepared snapshots back. Files that did not exist before the edit are deleted. */
export async function applyRestore(targets: RestoreTarget[]) {
  for (const target of targets) {
    if (target.data === null) await fs.rm(target.file, { force: true });
    else { await fs.mkdir(path.dirname(target.file), { recursive: true }); await fs.writeFile(target.file, target.data); }
  }
}

/** Snapshots are content-addressed and shared by sessions; drop those no edit has used for `maxAge`. */
export async function pruneCheckpoints(store: string, maxAge: number) {
  for (const name of await fs.readdir(store).catch(() => [] as string[])) {
    const file = path.join(store, name); const stat = await fs.stat(file).catch(() => undefined);
    if (stat?.isFile() && Date.now() - stat.mtimeMs > maxAge) await fs.rm(file, { force: true }).catch(() => {});
  }
}
