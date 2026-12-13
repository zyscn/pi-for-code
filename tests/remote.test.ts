import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import http from 'node:http';
import { RemoteServer, type RemotePeer } from '../src/remote-server';
import type { HostMessage, HostSink } from '../src/protocol';

function fixture() {
  const sinks = new Set<HostSink>(); const handled: string[] = [];
  const peer: RemotePeer = {
    subscribe(sink) { sinks.add(sink); sink({ type: 'sent' }); return { dispose() { sinks.delete(sink); } }; },
    async handle(message, reply) { handled.push(message.type); for (const sink of sinks) sink({ type: 'draft', text: 'shared update' }); reply({ type: 'sent' }); }
  };
  return { server: new RemoteServer(peer, path.resolve('dist')), sinks, handled };
}
async function pair(base: string, token: string) {
  const response = await fetch(`${base}/api/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: base }, body: JSON.stringify({ token }) });
  assert.equal(response.status, 200); assert.match(response.headers.get('set-cookie')!, /HttpOnly; SameSite=Strict/);
  return response.headers.get('set-cookie')!.split(';')[0];
}
async function stream(base: string, cookie: string, id: string) {
  const response = await fetch(`${base}/api/events?client=${id}`, { headers: { Cookie: cookie } }); assert.equal(response.status, 200);
  const reader = response.body!.getReader(); const decoder = new TextDecoder(); let buffer = '';
  return {
    async next(): Promise<HostMessage> {
      for (;;) {
        const separator = buffer.indexOf('\n\n');
        if (separator >= 0) { const record = buffer.slice(0, separator); buffer = buffer.slice(separator + 2); if (record.startsWith('data: ')) return JSON.parse(record.slice(6)); continue; }
        const { value, done } = await reader.read(); if (done) throw new Error('stream ended'); buffer += decoder.decode(value, { stream: true });
      }
    }, close: () => reader.cancel()
  };
}
test('LAN transport requires pairing, rejects cross-site requests and never serves arbitrary files', async () => {
  const { server, handled } = fixture(); const info = await server.start(0, '127.0.0.1'); const base = `http://127.0.0.1:${info.port}`; const token = new URL(info.urls[0]).hash.slice(1);
  try {
    assert.equal((await fetch(`${base}/api/status`)).status, 401);
    assert.equal((await fetch(`${base}/api/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'f'.repeat(64) }) })).status, 401);
    assert.equal((await fetch(`${base}/api/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'http://evil.test' }, body: JSON.stringify({ token }) })).status, 403);
    const forbiddenHost = await new Promise<number>(resolve => http.get(base, { headers: { Host: `evil.test:${info.port}` } }, response => { response.resume(); resolve(response.statusCode!); }));
    assert.equal(forbiddenHost, 403);
    const cookie = await pair(base, token);
    assert.equal((await fetch(`${base}/api/status`, { headers: { Cookie: cookie } })).status, 200);
    assert.equal((await fetch(`${base}/src/controller.ts`, { headers: { Cookie: cookie } })).status, 404);
    assert.equal((await fetch(base)).headers.get('content-security-policy')?.includes("frame-ancestors 'none'"), true);
    assert.equal(handled.length, 0);
  } finally { await server.stop(); }
});
test('two clients share updates, receive their own acknowledgements and cannot use each other’s stream', async () => {
  const { server, sinks, handled } = fixture(); const info = await server.start(0, '127.0.0.1'); const base = `http://127.0.0.1:${info.port}`; const token = new URL(info.urls[0]).hash.slice(1);
  const cookieA = await pair(base, token), cookieB = await pair(base, token); const idA = 'a'.repeat(32), idB = 'b'.repeat(32);
  const a = await stream(base, cookieA, idA), b = await stream(base, cookieB, idB);
  try {
    await a.next(); await b.next(); assert.equal(server.info().clients, 2);
    const command = (cookie: string, clientId: string, message: unknown) => fetch(`${base}/api/command`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ clientId, message }) });
    assert.equal((await command(cookieA, idB, { type: 'send', text: 'wrong owner' })).status, 409);
    assert.equal((await command(cookieA, idA, { type: 'arbitrary-command' })).status, 400);
    assert.equal((await command(cookieA, idA, { type: 'send', text: 'hello' })).status, 200);
    assert.deepEqual(await a.next(), { type: 'draft', text: 'shared update' }); assert.equal((await a.next()).type, 'sent');
    assert.deepEqual(await b.next(), { type: 'draft', text: 'shared update' }); assert.deepEqual(handled, ['send']);
  } finally { await a.close(); await b.close(); await server.stop(); assert.equal(sinks.size, 0); assert.equal(server.info().clients, 0); }
});
test('stopping LAN access closes clients and revokes pairing links and cookies on restart', async () => {
  const { server } = fixture(); const first = await server.start(0, '127.0.0.1'); const base = `http://127.0.0.1:${first.port}`; const token = new URL(first.urls[0]).hash.slice(1); const cookie = await pair(base, token);
  await server.stop(); const second = await server.start(0, '127.0.0.1'); const next = `http://127.0.0.1:${second.port}`;
  try {
    assert.equal((await fetch(`${next}/api/status`, { headers: { Cookie: cookie } })).status, 401);
    assert.equal((await fetch(`${next}/api/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })).status, 401);
    assert.notEqual(second.urls[0], first.urls[0]);
  } finally { await server.stop(); }
});
