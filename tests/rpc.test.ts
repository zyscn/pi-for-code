import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { once } from 'node:events';
import { JsonlDecoder, PiRpc } from '../src/rpc';
import { setLang } from '../shared/i18n';

// These cases assert the Chinese copy, so pin it instead of inheriting the host locale.
setLang('zh');

test('JSONL handles arbitrary UTF-8 chunk boundaries, CRLF and Unicode separators', () => {
  const records: any[] = []; const invalid: string[] = [];
  const decoder = new JsonlDecoder(record => records.push(record), line => invalid.push(line));
  const bytes = Buffer.from('\r\n' + JSON.stringify({ type: 'event', text: '中文✅\u2028下一行\u2029段落' }) + '\r\nnot-json\n' + JSON.stringify({ type: 'done' }) + '\n');
  for (let i = 0; i < bytes.length; i += 2) decoder.push(bytes.subarray(i, i + 2));
  assert.equal(records.length, 2); assert.equal(records[0].text, '中文✅\u2028下一行\u2029段落'); assert.equal(records[1].type, 'done'); assert.deepEqual(invalid, ['not-json']);
});
async function startRpc() {
  const rpc = new PiRpc(); await rpc.start({ executable: process.execPath, args: [path.resolve('tests/fixtures/fake-pi.mjs')], cwd: process.cwd() }); return rpc;
}
test('correlates concurrent responses while consuming streaming events through agent_settled', async () => {
  const rpc = await startRpc();
  try {
    const events: any[] = []; const settled = new Promise<void>(resolve => rpc.on('event', event => { events.push(event); if (event.type === 'agent_settled') resolve(); }));
    const [accepted, models, state] = await Promise.all([rpc.request('prompt', { message: 'Hello' }), rpc.request('get_available_models'), rpc.request('get_state')]);
    assert.equal(accepted.disposition, 'started'); assert.equal(models.models[0].id, 'test-model'); assert.equal(state.isStreaming, true);
    await settled;
    assert.equal(events.at(-1).type, 'agent_settled'); assert.equal(events.find(e => e.type === 'message_update').assistantMessageEvent.delta, '你好\u2028Pi ✅');
  } finally { await rpc.stop(); }
});
test('reports command errors, deadlines and unexpected process exits', async () => {
  const rpc = await startRpc();
  try {
    await assert.rejects(rpc.request('unknown'), /Unknown test command/);
    await assert.rejects(rpc.request('hang', {}, 40), /超时/);
    const exited = once(rpc, 'exit');
    await assert.rejects(rpc.request('crash'), /已退出 \(7\)/); await exited;
  } finally { await rpc.stop(); }
});
test('startup failure rejects with an actionable error and closes pending requests', async () => {
  const rpc = new PiRpc();
  try { await assert.rejects(rpc.start({ executable: 'pi-definitely-missing-73928', args: [], cwd: process.cwd() }), /无法启动 Pi/); }
  finally { await rpc.stop(); }
});
test('orderly shutdown rejects commands still awaiting replies', async () => {
  const rpc = await startRpc(); const pending = assert.rejects(rpc.request('hang'), /关闭/);
  await rpc.stop(); await pending; assert.equal(rpc.alive, false);
});
