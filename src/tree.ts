import { createReadStream } from 'node:fs';
import { JsonlDecoder } from './rpc';
import { TreeRow, cleanPrompt, plainText } from './protocol';
import { t } from '../shared/i18n';

/** What the tree needs from a Pi session entry. Entries without `kind` are hidden but keep the tree connected. */
export interface SessionEntry { id: string; parentId: string | null; kind?: TreeRow['kind']; role?: string; text: string; timestamp?: number; time: number }

export function summarizeEntry(entry: any): SessionEntry | undefined {
  if (!entry || typeof entry.id !== 'string' || entry.type === 'session') return undefined;
  const base: SessionEntry = { id: entry.id, parentId: typeof entry.parentId === 'string' ? entry.parentId : null, text: '', time: Date.parse(entry.timestamp) || 0 };
  if (entry.type === 'branch_summary' || entry.type === 'compaction') return { ...base, kind: 'summary', text: entry.type === 'compaction' ? t('压缩摘要：{text}', { text: String(entry.summary ?? '').slice(0, 500) }) : t('分支摘要：{text}', { text: String(entry.summary ?? '').slice(0, 500) }) };
  if (entry.type !== 'message' || !entry.message) return base;
  const { role, content, timestamp, stopReason, errorMessage } = entry.message;
  const text = plainText(content);
  if (role === 'user') return { ...base, kind: 'user', role, text: cleanPrompt(text), timestamp };
  if (role !== 'assistant') return { ...base, role, timestamp };
  // Like Pi's /tree: skip tool-call-only steps, keep failed or interrupted replies.
  const failed = !!stopReason && stopReason !== 'stop' && stopReason !== 'toolUse';
  return { ...base, role, timestamp, kind: text.trim() || failed ? 'assistant' : undefined, text: text.trim() ? text.slice(0, 500) : errorMessage ?? t('回复已中断') };
}

export async function readSessionEntries(file: string) {
  const entries: SessionEntry[] = [];
  const decoder = new JsonlDecoder(record => { const entry = summarizeEntry(record); if (entry) entries.push(entry); });
  for await (const chunk of createReadStream(file)) decoder.push(chunk as Buffer);
  return entries;
}

/**
 * Reads persisted entries from disk and asks Pi only for newer ones plus the leaf, which lives in memory.
 * A full get_entries reply carries every tool result ever produced and can exceed the RPC record limit.
 */
export async function loadSessionTree(request: (type: string, fields?: Record<string, unknown>) => Promise<any>, file?: string) {
  const entries = file ? await readSessionEntries(file).catch(() => [] as SessionEntry[]) : [];
  const since = entries.at(-1)?.id;
  let data: any;
  try { data = await request('get_entries', since ? { since } : {}); }
  catch (error) { if (!since) throw error; entries.length = 0; data = await request('get_entries'); }
  for (const record of data?.entries ?? []) { const entry = summarizeEntry(record); if (entry) entries.push(entry); }
  return { entries, leafId: typeof data?.leafId === 'string' ? data.leafId as string : null };
}

/** Entries from the root to the leaf. */
export function activeBranch(entries: SessionEntry[], leafId: string | null) {
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const path: SessionEntry[] = []; const seen = new Set<string>();
  for (let entry = leafId ? byId.get(leafId) : undefined; entry && !seen.has(entry.id); entry = entry.parentId ? byId.get(entry.parentId) : undefined) { seen.add(entry.id); path.push(entry); }
  return path.reverse();
}

/** Chat items keep the message timestamp; it identifies the persisted user entry on the active branch. */
export function findUserEntry(entries: SessionEntry[], leafId: string | null, timestamp: number) {
  return activeBranch(entries, leafId).reverse().find(entry => entry.kind === 'user' && entry.timestamp === timestamp);
}

/** Flattens visible entries depth-first, active branch first, indenting only where the conversation branches. */
export function buildTreeRows(entries: SessionEntry[], leafId: string | null): TreeRow[] {
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const branch = activeBranch(entries, leafId);
  const active = new Set(branch.map(entry => entry.id));
  const current = [...branch].reverse().find(entry => entry.kind)?.id;
  const memo = new Map<string, string | undefined>();
  const visibleAt = (id: string | null) => {
    const hidden: string[] = []; let result: string | undefined;
    for (let cursor = id; cursor;) {
      if (memo.has(cursor)) { result = memo.get(cursor); break; }
      const entry = byId.get(cursor); if (!entry || hidden.includes(cursor)) break;
      if (entry.kind) { result = cursor; break; }
      hidden.push(cursor); cursor = entry.parentId;
    }
    for (const id of hidden) memo.set(id, result);
    return result;
  };
  const children = new Map<string | undefined, SessionEntry[]>();
  for (const entry of entries) {
    if (!entry.kind) continue;
    const parent = visibleAt(entry.parentId); const list = children.get(parent);
    if (list) list.push(entry); else children.set(parent, [entry]);
  }
  const ordered = (list: SessionEntry[] = []) => [...list].sort((a, b) => Number(active.has(b.id)) - Number(active.has(a.id)));
  const roots = ordered(children.get(undefined));
  const stack = roots.map(entry => ({ entry, depth: roots.length > 1 ? 1 : 0 })).reverse();
  const rows: TreeRow[] = [];
  while (stack.length) {
    const { entry, depth } = stack.pop()!;
    rows.push({ id: entry.id, kind: entry.kind!, text: entry.text.replace(/\s+/g, ' ').trim().slice(0, 160), time: entry.time, depth, active: active.has(entry.id), current: entry.id === current, leaf: entry.id === leafId });
    const next = ordered(children.get(entry.id));
    for (let i = next.length - 1; i >= 0; i--) stack.push({ entry: next[i], depth: next.length > 1 ? depth + 1 : depth });
  }
  return rows;
}
