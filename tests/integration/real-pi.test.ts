import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import http from 'node:http';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyRestore, prepareRestore, restorePlan } from '../../src/checkpoints';
import { Conversation } from '../../src/conversation';
import { PiRpc } from '../../src/rpc';
import { treeCommand } from '../../src/protocol';
import { activeBranch, buildTreeRows, loadSessionTree } from '../../src/tree';

test('real Pi RPC loads the guard, gates writes, persists sessions, and enforces Plan tools', { timeout: 90000 }, async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'pi-vscode-integration-'));
  const agentDir = path.join(directory, 'agent'); const workspace = path.join(directory, 'workspace'); const checkpoints = path.join(directory, 'checkpoints');
  await fs.mkdir(agentDir); await fs.mkdir(workspace);
  const requests: any[] = [];
  const server = http.createServer(async (request, response) => {
    const chunks: Buffer[] = []; for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString()); requests.push(body);
    const last = body.messages.at(-1);
    const plan = !body.tools?.some((tool: any) => tool.function?.name === 'write');
    const finish = last.role === 'tool' || plan;
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const emit = (delta: any, reason: string | null = null) => response.write(`data: ${JSON.stringify({ id: 'completion-1', object: 'chat.completion.chunk', created: 1, model: 'mock', choices: [{ index: 0, delta, finish_reason: reason }] })}\n\n`);
    emit({ role: 'assistant' });
    if (finish) { emit({ content: plan ? 'PLAN_OK' : 'DONE_OK' }); emit({}, 'stop'); }
    else { emit({ tool_calls: [{ index: 0, id: 'call-write-1', type: 'function', function: { name: 'write', arguments: JSON.stringify({ path: 'result.txt', content: 'PI_TOOL_OK\n' }) } }] }); emit({}, 'tool_calls'); }
    response.end('data: [DONE]\n\n');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as import('node:net').AddressInfo).port;
  await fs.writeFile(path.join(agentDir, 'models.json'), JSON.stringify({ providers: { integration: { baseUrl: `http://127.0.0.1:${port}/v1`, api: 'openai-completions', apiKey: 'dummy-test-key', models: [{ id: 'mock', name: 'Mock integration model', reasoning: false, input: ['text'], contextWindow: 200000, maxTokens: 4096, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } }] } } }));
  await fs.writeFile(path.join(agentDir, 'settings.json'), JSON.stringify({ lastChangelogVersion: '1.4.0' }));
  let rpc: PiRpc | undefined;
  const create = async (mode: string, session?: string) => {
    const client = new PiRpc(); rpc = client;
    const args = ['--mode', 'rpc', '--model', 'integration/mock', '--offline', '--approve', '--no-mcp', '--no-extensions', '--no-skills', '--no-context-files', '--extension', path.resolve('dist/guard.mjs')];
    if (session) args.push('--session', session);
    if (mode === 'plan') args.push('--tools', 'read,grep,find,ls');
    const state = await client.start({ executable: process.env.PI_TEST_EXECUTABLE ?? 'pi', args, cwd: workspace, env: { ...process.env, PI_CODING_AGENT_DIR: agentDir, PI_VSCODE_PERMISSION_MODE: mode, PI_VSCODE_CHECKPOINT_DIR: checkpoints, PI_TELEMETRY: '0', PI_OFFLINE: '1' } });
    assert.equal(state.model.provider, 'integration'); return client;
  };
  const run = async (client: PiRpc, approve?: boolean) => {
    const events: any[] = [];
    let timer: NodeJS.Timeout;
    const settled = new Promise<void>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error(`Pi did not settle. Events: ${events.map(e => e.type).join(',')}`)), 20000);
      client.on('event', event => {
        events.push(event);
        if (event.type === 'extension_ui_request' && event.method === 'confirm') {
          void (async () => {
            assert.equal(await fs.readFile(path.join(workspace, 'result.txt'), 'utf8').catch(() => undefined), undefined, 'write must wait for approval');
            await client.write({ type: 'extension_ui_response', id: event.id, confirmed: approve === true });
          })().catch(reject);
        }
        if (event.type === 'agent_settled') { clearTimeout(timer); resolve(); }
      });
    });
    try { const accepted = await client.request('prompt', { message: 'Write result.txt with PI_TOOL_OK, then reply DONE_OK.' }); assert.equal(accepted.disposition, 'started'); await settled; }
    finally { clearTimeout(timer!); }
    return events;
  };
  try {
    const denied = await create('ask'); const deniedEvents = await run(denied, false);
    assert.ok(deniedEvents.some(e => e.type === 'extension_ui_request' && e.method === 'confirm'));
    assert.ok(deniedEvents.some(e => e.type === 'tool_execution_end' && e.isError));
    assert.equal(await fs.readFile(path.join(workspace, 'result.txt'), 'utf8').catch(() => undefined), undefined);
    await denied.stop();
    const allowed = await create('ask'); const allowedEvents = await run(allowed, true);
    assert.equal(await fs.readFile(path.join(workspace, 'result.txt'), 'utf8'), 'PI_TOOL_OK\n');
    assert.ok(allowedEvents.some(e => e.type === 'tool_execution_end' && !e.isError));
    assert.deepEqual(allowedEvents.find(e => e.type === 'tool_execution_end').result.details.piVscodeCheckpoint, { file: 'result.txt', blob: null }, 'a created file is checkpointed as absent');
    const snapshot = allowedEvents.find(e => e.type === 'extension_ui_request' && e.method === 'notify' && e.message?.includes('pi-vscode:file-before'));
    assert.ok(snapshot, 'the agent must send the authoritative before-write snapshot');
    assert.equal(JSON.parse(snapshot.message).before, '');
    const state = await allowed.request('get_state'); assert.ok(state.sessionFile);
    await allowed.stop();
    const resumed = await create('ask', state.sessionFile); const history = await resumed.request('get_messages');
    assert.ok(history.messages.some((message: any) => message.role === 'user')); assert.ok(history.messages.some((message: any) => message.role === 'toolResult')); await resumed.stop();
    await fs.unlink(path.join(workspace, 'result.txt'));
    const planned = await create('plan'); const planEvents = await run(planned);
    assert.ok(planEvents.some(e => e.type === 'message_end' && e.message.role === 'assistant' && e.message.content.some((b: any) => b.text === 'PLAN_OK')));
    assert.equal(await fs.readFile(path.join(workspace, 'result.txt'), 'utf8').catch(() => undefined), undefined); await planned.stop();
    const automatic = await create('auto'); const autoEvents = await run(automatic);
    assert.equal(await fs.readFile(path.join(workspace, 'result.txt'), 'utf8'), 'PI_TOOL_OK\n');
    assert.equal(autoEvents.some(e => e.type === 'extension_ui_request' && e.method === 'confirm'), false);
    // Code rewind: the overwritten bytes reach the store and the persisted tool result.
    await fs.writeFile(path.join(workspace, 'result.txt'), 'OLD\n');
    const overwrite = (await run(automatic)).find(e => e.type === 'tool_execution_end').result.details.piVscodeCheckpoint;
    assert.deepEqual(overwrite, { file: 'result.txt', blob: createHash('sha256').update('OLD\n').digest('hex') });
    assert.equal(await fs.readFile(path.join(checkpoints, overwrite.blob), 'utf8'), 'OLD\n');
    const rebuilt = new Conversation(); rebuilt.reset((await automatic.request('get_messages')).messages);
    const plan = restorePlan(rebuilt.items, rebuilt.items.map(item => item.role).lastIndexOf('user'));
    assert.deepEqual(plan, [overwrite], 'get_messages keeps the reference for resumed sessions');
    await applyRestore(await prepareRestore(workspace, checkpoints, plan));
    assert.equal(await fs.readFile(path.join(workspace, 'result.txt'), 'utf8'), 'OLD\n');
    // /tree, /clone and /fork on the real session file.
    const session = (await automatic.request('get_state')).sessionFile;
    const users = (client: PiRpc) => client.request('get_messages').then(data => data.messages.filter((m: any) => m.role === 'user').length);
    const loaded = await loadSessionTree((type, fields) => automatic.request(type, fields), session);
    const prompts = activeBranch(loaded.entries, loaded.leafId).filter(entry => entry.kind === 'user'); assert.equal(prompts.length, 2);
    assert.ok((await automatic.request('get_commands')).commands.some((c: any) => c.name === treeCommand), 'explicit --extension loads despite --no-extensions');
    const reports: any[] = []; automatic.on('event', event => { if (event.type === 'extension_ui_request' && event.message?.includes('pi-vscode:tree')) reports.push(JSON.parse(event.message)); });
    assert.equal((await automatic.request('prompt', { message: `/${treeCommand} ${prompts[1].id}` })).disposition, 'handled');
    assert.deepEqual(reports, [{ tag: 'pi-vscode:tree', cancelled: false }], 'the report precedes the prompt response');
    assert.equal(await users(automatic), 1, 'navigation leaves the second turn out of context');
    const tree = await loadSessionTree((type, fields) => automatic.request(type, fields), session);
    assert.ok(buildTreeRows(tree.entries, tree.leafId).some(row => row.id === prompts[1].id && !row.active), 'the abandoned turn stays in the tree');
    assert.match((await fs.readFile(session, 'utf8')).trim().split('\n').at(-1)!, /"customType":"pi-vscode-leaf"/);
    await automatic.stop();
    const reopened = await create('auto', session);
    assert.equal(await users(reopened), 1, 'the marker keeps the chosen branch after Pi restarts');
    assert.equal((await reopened.request('clone')).cancelled, false);
    const cloned = (await reopened.request('get_state')).sessionFile; assert.notEqual(cloned, session); assert.equal(await users(reopened), 1);
    const forked = await reopened.request('fork', { entryId: prompts[0].id });
    assert.equal(forked.cancelled, false); assert.match(forked.text, /^Write result\.txt/);
    assert.notEqual((await reopened.request('get_state')).sessionFile, cloned); assert.equal(await users(reopened), 0);
    assert.ok(requests.length >= 6);
  } finally { await rpc?.stop(); await new Promise<void>(resolve => server.close(() => resolve())); await fs.rm(directory, { recursive: true, force: true }); }
});
