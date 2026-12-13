import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import type { HostSink, RemoteInfo, WebviewMessage } from './protocol';
import { t, getLang } from '../shared/i18n';

export interface RemotePeer {
  subscribe(sink: HostSink, remote?: boolean): { dispose(): unknown };
  handle(message: WebviewMessage, reply: HostSink, remote: boolean): Promise<void>;
}
const allowedCommands = new Set(['ready', 'send', 'stop', 'restart', 'newSession', 'history', 'resume', 'deleteSession', 'importSessionData', 'exportSession', 'compact', 'switchSession', 'tree', 'fork', 'clone', 'navigate', 'rewindCode', 'setMode', 'setModel', 'setThinking', 'attach', 'attachActive', 'removeAttachment', 'files', 'dialog', 'openFile', 'diff', 'settings', 'saveSettings', 'permissionSettings', 'logs', 'openEditor', 'openFileInEditor', 'diffInEditor', 'remote']);
export function lanAddresses(): string[] {
  return [...new Set(Object.values(networkInterfaces()).flatMap(entries => (entries ?? []).filter(entry => entry.family === 'IPv4' && !entry.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address)).map(entry => entry.address)))];
}
const equalSecret = (left: string, right: string) => left.length === right.length && timingSafeEqual(Buffer.from(left), Buffer.from(right));

/** One opt-in HTTP transport for the existing controller, never a second Pi process. */
export class RemoteServer {
  private server?: http.Server;
  private token = '';
  private port?: number;
  private addresses: string[] = [];
  private sessions = new Set<string>();
  private streams = new Map<string, { session: string; response: ServerResponse; dispose(): void }>();
  constructor(private peer: RemotePeer, private assetDirectory: string, private onChange: () => void = () => {}) {}
  info(): RemoteInfo {
    return { enabled: !!this.server?.listening, port: this.port, clients: this.streams.size, urls: this.server?.listening ? (this.addresses.length ? this.addresses : ['127.0.0.1']).map(address => `http://${address}:${this.port}/#${this.token}`) : [] };
  }
  async start(port = 7681, host = '0.0.0.0'): Promise<RemoteInfo> {
    if (this.server?.listening) return this.info();
    if (this.server) throw new Error(t('局域网服务正在启动，请稍后再试。'));
    this.addresses = lanAddresses(); this.token = randomBytes(32).toString('hex');
    const server = http.createServer((request, response) => { void this.route(request, response).catch(() => { if (!response.headersSent) this.json(response, 500, { error: t('局域网请求失败。') }); else response.end(); }); });
    this.server = server;
    try {
      await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => { server.removeListener('error', reject); resolve(); }); });
      server.on('error', () => {});
      this.port = (server.address() as { port: number }).port; this.onChange(); return this.info();
    } catch (error) { this.server = undefined; this.port = undefined; this.token = ''; throw new Error((error as NodeJS.ErrnoException).code === 'EADDRINUSE' ? t('端口 {port} 已被占用，请在 Pi 设置中修改局域网端口。', { port }) : (error as Error).message); }
  }
  async stop() {
    const server = this.server; this.server = undefined;
    for (const stream of [...this.streams.values()]) { stream.response.end(); stream.dispose(); }
    this.sessions.clear(); this.token = ''; this.port = undefined;
    if (server) await new Promise<void>(resolve => { server.close(() => resolve()); server.closeAllConnections(); });
    this.onChange();
  }
  private json(response: ServerResponse, status: number, body: unknown) { response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); response.end(JSON.stringify(body)); }
  private session(request: IncomingMessage) {
    const value = /(?:^|;\s*)pi_remote=([a-f0-9]{64})(?:;|$)/.exec(request.headers.cookie ?? '')?.[1];
    return value && this.sessions.has(value) ? value : undefined;
  }
  private async body(request: IncomingMessage) {
    if (!request.headers['content-type']?.startsWith('application/json')) throw new Error(t('请发送 JSON。'));
    const chunks: Buffer[] = []; let size = 0;
    for await (const chunk of request) { size += chunk.length; if (size > 16 * 1024 * 1024) throw new Error(t('请求超过 16 MB。')); chunks.push(Buffer.from(chunk)); }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }
  private async route(request: IncomingMessage, response: ServerResponse) {
    response.setHeader('Cache-Control', 'no-store'); response.setHeader('X-Content-Type-Options', 'nosniff'); response.setHeader('Referrer-Policy', 'no-referrer');
    const host = request.headers.host ?? '';
    if (!new Set(['localhost', '127.0.0.1', ...this.addresses].map(address => `${address}:${this.port}`)).has(host)) { this.json(response, 403, { error: t('访问地址不受支持。') }); return; }
    if (request.headers.origin && request.headers.origin !== `http://${host}` || request.headers['sec-fetch-site'] === 'cross-site') { this.json(response, 403, { error: t('拒绝跨站请求。') }); return; }
    const url = new URL(request.url ?? '/', `http://${host}`);
    if (request.method === 'POST' && url.pathname === '/api/pair') {
      let body: any; try { body = await this.body(request); } catch { this.json(response, 400, { error: t('无效的连接请求。') }); return; }
      if (!this.token || typeof body.token !== 'string' || !/^[a-f0-9]{64}$/.test(body.token) || !equalSecret(body.token, this.token)) { this.json(response, 401, { error: t('连接链接已失效，请重新扫描电脑上的二维码。') }); return; }
      if (this.session(request)) { this.json(response, 200, { ok: true }); return; }
      if (this.sessions.size >= 64) { this.json(response, 429, { error: t('连接数量已达上限，请重新开启局域网访问。') }); return; }
      const session = randomBytes(32).toString('hex'); this.sessions.add(session);
      response.setHeader('Set-Cookie', `pi_remote=${session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400`); this.json(response, 200, { ok: true }); return;
    }
    if (url.pathname.startsWith('/api/')) {
      const session = this.session(request); if (!session) { this.json(response, 401, { error: t('请从电脑上的手机远程入口扫描二维码连接。') }); return; }
      if (request.method === 'GET' && url.pathname === '/api/status') { this.json(response, 200, { enabled: true }); return; }
      if (request.method === 'GET' && url.pathname === '/api/events') {
        const id = url.searchParams.get('client') ?? '';
        if (!/^[a-f0-9]{32}$/.test(id)) { this.json(response, 400, { error: t('无效的客户端。') }); return; }
        const old = this.streams.get(id);
        if (old && old.session !== session) { this.json(response, 403, { error: t('客户端不属于此连接。') }); return; }
        if (old) { old.response.end(); old.dispose(); }
        if (this.streams.size >= 16) { this.json(response, 429, { error: t('最多同时连接 16 个页面。') }); return; }
        response.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' }); response.flushHeaders(); response.write('retry: 1500\n\n');
        const write: HostSink = message => { if (response.writableLength > 4 * 1024 * 1024) { response.end(); return; } if (!response.destroyed && !response.writableEnded) response.write(`data: ${JSON.stringify(message)}\n\n`); };
        const subscription = this.peer.subscribe(write, true);
        const heartbeat = setInterval(() => { if (!response.destroyed && !response.writableEnded) response.write(': heartbeat\n\n'); }, 15000);
        const stream = { session, response, dispose: () => { clearInterval(heartbeat); subscription.dispose(); if (this.streams.get(id) === stream) { this.streams.delete(id); this.onChange(); } } };
        this.streams.set(id, stream); response.on('close', stream.dispose); this.onChange(); return;
      }
      if (request.method === 'POST' && url.pathname === '/api/command') {
        let body: any; try { body = await this.body(request); } catch { this.json(response, 400, { error: t('无效或过大的请求。') }); return; }
        if (!body || typeof body !== 'object' || typeof body.clientId !== 'string') { this.json(response, 400, { error: t('无效的客户端请求。') }); return; }
        const stream = this.streams.get(body.clientId);
        if (!stream || stream.session !== session) { this.json(response, 409, { error: t('连接已断开，请等待重新连接后再操作。') }); return; }
        const message = body.message;
        if (!message || !allowedCommands.has(message.type) || Object.entries(message).some(([key, value]) => !['settings'].includes(key) && typeof value === 'object' && value !== null)) { this.json(response, 400, { error: t('不支持此操作。') }); return; }
        const reply: HostSink = result => { if (!stream.response.destroyed && !stream.response.writableEnded) stream.response.write(`data: ${JSON.stringify(result)}\n\n`); };
        await this.peer.handle(message, reply, true); this.json(response, 200, { ok: true }); return;
      }
      this.json(response, 404, { error: t('接口不存在。') }); return;
    }
    if (request.method !== 'GET') { this.json(response, 405, { error: t('请求方法不受支持。') }); return; }
    response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; font-src 'self' data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    if (url.pathname === '/') {
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end('<!doctype html><html lang="' + (getLang() === 'zh' ? 'zh-CN' : 'en') + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/webview.css"><title>Pi</title></head><body class="vscode-dark"><div id="root"></div><script src="/remote.js" defer></script><script src="/webview.js" defer></script></body></html>'); return;
    }
    const assets: Record<string, string> = { '/remote.js': 'application/javascript', '/webview.js': 'application/javascript', '/webview.css': 'text/css' };
    if (!assets[url.pathname]) { response.writeHead(404); response.end(); return; }
    response.setHeader('Content-Type', `${assets[url.pathname]}; charset=utf-8`); response.end(await readFile(path.join(this.assetDirectory, url.pathname.slice(1))));
  }
}
