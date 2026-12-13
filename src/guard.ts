import { treeCommand, type PermissionMode } from './protocol';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { t, setLang, langFromLocale } from '../shared/i18n';

const readTools = new Set(['read', 'grep', 'find', 'ls']);
export function toolPolicy(mode: PermissionMode, name: string): 'allow' | 'confirm' | 'block' {
  if (readTools.has(name)) return 'allow';
  return mode === 'plan' ? 'block' : mode === 'auto' ? 'allow' : 'confirm';
}

/** Loaded explicitly into the Pi child. Approval happens before a tool executes. */
export default function guard(pi: any) {
  setLang(langFromLocale(process.env.PI_VSCODE_LOCALE));
  const requestedMode = process.env.PI_VSCODE_PERMISSION_MODE;
  const mode: PermissionMode = requestedMode === 'auto' || requestedMode === 'plan' ? requestedMode : 'ask';
  const snapshots = new Map<string, { file: string; bytes: Buffer | null }>();
  pi.on('tool_call', async (event: any, ctx: any) => {
    const policy = toolPolicy(mode, event.toolName);
    if (policy === 'block') return { block: true, reason: 'Plan 模式只允许读取和搜索。请给出方案，不要执行修改或命令。', terminate: true };
    if (policy === 'confirm') {
      const approved = await ctx.ui.confirm(t('允许执行 {tool}？', { tool: event.toolName }), JSON.stringify(event.input, null, 2));
      if (!approved) return { block: true, reason: '用户拒绝了这次工具调用。请调整方案。', terminate: true };
    }
    // Capture inside the agent before returning from tool_call. Reading in the
    // extension host after tool_execution_start can race a fast disk write.
    if (['write', 'edit'].includes(event.toolName) && typeof event.input.path === 'string') {
      const file = path.resolve(process.cwd(), event.input.path);
      const relative = path.relative(process.cwd(), file);
      if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return;
      let bytes: Buffer | null;
      try {
        if ((await fs.stat(file)).size > 2 * 1024 * 1024) return;
        bytes = await fs.readFile(file);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') return;
        bytes = null;
      }
      snapshots.set(event.toolCallId, { file: relative.split(path.sep).join('/'), bytes });
      if (snapshots.size > 64) snapshots.delete(snapshots.keys().next().value!);
      ctx.ui.notify(JSON.stringify({ tag: 'pi-vscode:file-before', toolCallId: event.toolCallId, file, before: bytes?.toString('utf8') ?? '' }), 'info');
    }
  });
  // Keep what an edit replaced so VS Code can rewind code to an earlier message. The reference rides in
  // the tool result's details, which follow the session through forks and clones but never reach the model.
  pi.on('tool_result', async (event: any) => {
    const snapshot = snapshots.get(event.toolCallId); snapshots.delete(event.toolCallId);
    const store = process.env.PI_VSCODE_CHECKPOINT_DIR;
    const details = event.details ?? {};
    if (!snapshot || !store || typeof details !== 'object' || Array.isArray(details)) return;
    try {
      const after = await fs.readFile(path.resolve(process.cwd(), snapshot.file)).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
      if (after === null ? snapshot.bytes === null : snapshot.bytes?.equals(after)) return;
      let blob: string | null = null;
      if (snapshot.bytes) {
        blob = createHash('sha256').update(snapshot.bytes).digest('hex');
        const target = path.join(store, blob), now = new Date();
        // Content-addressed: an existing blob is identical, so only refresh its age for pruning.
        await fs.utimes(target, now, now).catch(async () => {
          await fs.mkdir(store, { recursive: true });
          const temporary = `${target}.${process.pid}.${Date.now()}.tmp`;
          await fs.writeFile(temporary, snapshot.bytes!); await fs.rename(temporary, target);
        });
      }
      return { details: { ...details, piVscodeCheckpoint: { file: snapshot.file, blob } } };
    } catch { return undefined; } // A throwing tool_result handler would turn a successful edit into an error.
  });
  pi.on('before_agent_start', (event: any) => mode === 'plan' ? {
    systemPrompt: `${event.systemPrompt}\n\nYou are in Plan mode inside VS Code. Inspect and search, then present a concrete implementation plan. Do not edit files, execute commands, or claim changes were made.`
  } : undefined);
  // RPC can fork and clone, but moving within a session is only available to extension commands.
  pi.registerCommand(treeCommand, {
    description: t('VS Code 会话树跳转（扩展内部使用）'),
    handler: async (args: string, ctx: any) => {
      const [targetId, option] = args.trim().split(/\s+/);
      const report = (result: Record<string, unknown>) => ctx.ui.notify(JSON.stringify({ tag: 'pi-vscode:tree', ...result }), 'info');
      try {
        const before = ctx.sessionManager.getLeafId();
        const result = await ctx.navigateTree(targetId, { summarize: option === 'summarize' });
        // Pi reopens a session file at its last entry. Unless navigation appended a summary there,
        // mark the new position so restarting Pi (for example, to change mode) keeps this branch.
        // Plain custom entries never enter model context.
        const leaf = ctx.sessionManager.getLeafId();
        if (!result.cancelled && leaf !== before && ctx.sessionManager.getEntries().at(-1)?.id !== leaf) pi.appendEntry('pi-vscode-leaf', {});
        report({ cancelled: result.cancelled });
      } catch (error) { report({ error: (error as Error).message }); }
    }
  });
}
