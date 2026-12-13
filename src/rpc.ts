import spawn from 'cross-spawn';
import { ChildProcessWithoutNullStreams } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { StringDecoder } from 'node:string_decoder';
import { randomUUID } from 'node:crypto';
import { t } from '../shared/i18n';

export class JsonlDecoder {
  private decoder = new StringDecoder('utf8');
  private buffer = '';
  constructor(private emit: (value: Record<string, any>) => void, private invalid: (line: string) => void = () => {}) {}
  push(chunk: Buffer) {
    this.buffer += this.decoder.write(chunk);
    let end: number;
    while ((end = this.buffer.indexOf('\n')) !== -1) {
      const line = this.buffer.slice(0, end).replace(/\r$/, ''); this.buffer = this.buffer.slice(end + 1);
      if (!line.trim()) continue;
      try { const value = JSON.parse(line); if (value && typeof value.type === 'string') this.emit(value); else this.invalid(line); }
      catch { this.invalid(line); }
    }
    if (this.buffer.length > 32 * 1024 * 1024) throw new Error('Pi RPC record exceeds 32 MB.');
  }
}

export interface LaunchOptions { executable: string; args: string[]; cwd: string; env?: NodeJS.ProcessEnv }
export class PiRpc extends EventEmitter {
  private child?: ChildProcessWithoutNullStreams;
  private pending = new Map<string, { resolve: (data: any) => void; reject: (error: Error) => void; timer: NodeJS.Timeout }>();
  private writes: Promise<void> = Promise.resolve();
  private closing = false;
  private stderr = '';
  get alive() { return !!this.child && this.child.exitCode === null && !this.closing; }

  async start(options: LaunchOptions) {
    if (this.child) throw new Error('Pi is already started.');
    this.closing = false;
    const child = spawn(options.executable, options.args, { cwd: options.cwd, env: options.env ?? process.env, stdio: 'pipe', windowsHide: true }) as ChildProcessWithoutNullStreams;
    this.child = child;
    const decoder = new JsonlDecoder(record => {
      if (record.type === 'response' && record.id && this.pending.has(record.id)) {
        const request = this.pending.get(record.id)!; clearTimeout(request.timer); this.pending.delete(record.id);
        if (record.success) request.resolve(record.data); else request.reject(new Error(record.error ?? `Pi rejected ${record.command}`));
      } else this.emit('event', record);
    }, line => this.emit('log', `Ignored non-RPC stdout: ${line.slice(0, 500)}`));
    child.stdout.on('data', chunk => { try { decoder.push(chunk); } catch (error) { this.fail(error as Error); child.kill(); } });
    child.stderr.on('data', chunk => { const line = chunk.toString(); this.stderr = (this.stderr + line).slice(-4000); this.emit('log', line); });
    child.on('error', error => { this.fail(new Error(t('无法启动 Pi：{message}。请安装 Pi 或设置 pi.executable。', { message: error.message }))); });
    child.on('close', (code, signal) => {
      const expected = this.closing;
      this.child = undefined;
      const error = new Error(t('Pi 进程已退出 ({code}){stderr}', { code: signal ?? code ?? '', stderr: this.stderr ? `\n${this.stderr}` : '' }));
      this.fail(error); this.emit('exit', { expected, error });
    });
    child.stdin.on('error', error => this.fail(error));
    return this.request('get_state', {}, 60000);
  }
  request(type: string, fields: Record<string, unknown> = {}, timeout = 30000): Promise<any> {
    if (!this.alive) return Promise.reject(new Error(t('Pi 尚未连接。')));
    const id = randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(t('Pi {type} 请求超时。可查看日志或重启 Agent。', { type }))); }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.write({ ...fields, id, type }).catch(error => { const p = this.pending.get(id); if (p) { clearTimeout(p.timer); this.pending.delete(id); p.reject(error); } });
    });
  }
  write(record: Record<string, unknown>): Promise<void> {
    const child = this.child;
    const write = this.writes.catch(() => {}).then(() => new Promise<void>((resolve, reject) => {
      if (!child || child !== this.child || child.stdin.destroyed || this.closing) { reject(new Error(t('Pi 连接已关闭。'))); return; }
      child.stdin.write(`${JSON.stringify(record)}\n`, 'utf8', error => error ? reject(error) : resolve());
    }));
    this.writes = write; return write;
  }
  private fail(error: Error) {
    for (const request of this.pending.values()) { clearTimeout(request.timer); request.reject(error); }
    this.pending.clear();
  }
  async stop() {
    const child = this.child; if (!child) return;
    this.closing = true; this.fail(new Error(t('Pi 正在重启或关闭。')));
    await new Promise<void>(resolve => {
      const timer = setTimeout(() => { child.kill(); resolve(); }, 2500);
      child.once('close', () => { clearTimeout(timer); resolve(); }); child.stdin.end();
    });
    if (this.child === child) this.child = undefined;
  }
}
