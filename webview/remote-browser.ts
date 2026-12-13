import type { HostMessage, WebviewMessage } from '../src/protocol';
import { t, setLang } from '../shared/i18n';

const dispatch = (message: HostMessage) => window.dispatchEvent(new MessageEvent('message', { data: message }));
window.piRemote = true; document.body.dataset.remote = 'true';
const viewport = () => document.documentElement.style.setProperty('--app-height', `${window.visualViewport?.height ?? innerHeight}px`);
window.visualViewport?.addEventListener('resize', viewport); viewport();
const clientId = [...crypto.getRandomValues(new Uint8Array(16))].map(value => value.toString(16).padStart(2, '0')).join('');
const key = 'pi-remote-draft';
let connected = false;
let source: EventSource;
const token = location.hash.slice(1);
if (token) { sessionStorage.setItem('pi-pair-token', token); history.replaceState(null, '', location.pathname); }

async function check(response: Response) { if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || t('连接失败，请重试。')); }
const ready = new Promise<void>((resolve, reject) => {
  void (async () => {
    const pendingToken = sessionStorage.getItem('pi-pair-token');
    await check(await fetch(pendingToken ? '/api/pair' : '/api/status', pendingToken ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: pendingToken }) } : {}));
    sessionStorage.removeItem('pi-pair-token');
    source = new EventSource(`/api/events?client=${clientId}`);
    source.onopen = () => { connected = true; dispatch({ type: 'transport', connected: true }); resolve(); };
    source.onerror = () => { connected = false; dispatch({ type: 'transport', connected: false, error: source.readyState === EventSource.CLOSED ? t('连接已失效，请重新扫描电脑上的二维码。') : t('与电脑的连接已断开，正在重新连接…') }); };
    source.onmessage = event => {
      const message = JSON.parse(event.data) as HostMessage;
      if (message.type === 'snapshot') setLang(message.state.lang ?? 'en');
      if (message.type === 'snapshot' && message.state.theme) {
        const theme = message.state.theme; document.body.className = theme.className;
        for (const [name, value] of Object.entries(theme.variables)) document.documentElement.style.setProperty(name, value);
      }
      if (message.type === 'download') {
        const url = URL.createObjectURL(new Blob([message.text], { type: 'application/x-ndjson;charset=utf-8' }));
        const link = document.createElement('a'); link.href = url; link.download = message.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else dispatch(message);
    };
  })().catch(reject);
});
// A rejected pairing must remain handled until the React view subscribes and requests 'ready'.
void ready.catch(() => {});
const failure = (message: WebviewMessage, error: unknown) => {
  const text = error instanceof Error ? error.message : String(error);
  dispatch(message.type === 'send' ? { type: 'sendFailed', text: message.text ?? '', error: text } : { type: 'actionError', error: text });
  if (!connected) dispatch({ type: 'transport', connected: false, error: text });
};
window.acquireVsCodeApi = () => ({
  getState: () => { try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch { return {}; } },
  setState: state => { try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* Private browsing can disable persistence. */ } },
  postMessage: raw => {
    const message = raw as WebviewMessage;
    if (message.type === 'theme') return;
    if (message.type === 'copy') {
      const text = message.text ?? '';
      if (navigator.clipboard && window.isSecureContext) void navigator.clipboard.writeText(text).catch(error => failure(message, error));
      else { const field = document.createElement('textarea'); field.value = text; field.style.cssText = 'position:fixed;opacity:0'; document.body.append(field); field.select(); const copied = document.execCommand('copy'); field.remove(); if (!copied) failure(message, new Error(t('浏览器无法复制，请长按选择文本。'))); }
      return;
    }
    if (message.type === 'openLink') { if (/^https?:\/\//i.test(message.value ?? '')) window.open(message.value, '_blank', 'noopener,noreferrer'); return; }
    if (message.type === 'importSession') {
      const input = document.createElement('input'); input.type = 'file'; input.accept = '.jsonl';
      input.onchange = () => { const file = input.files?.[0]; if (!file) return; if (file.size > 8 * 1024 * 1024 - 65536) { failure(message, new Error(t('会话超过 8 MB。'))); return; } void file.text().then(text => window.acquireVsCodeApi().postMessage({ type: 'importSessionData', text, value: file.name })); }; input.click(); return;
    }
    void ready.then(async () => {
      if (!connected) throw new Error(t('与电脑的连接已断开，请等待重新连接后再操作。'));
      if (message.type === 'ready') dispatch({ type: 'transport', connected: true });
      await check(await fetch('/api/command', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clientId, message }) }));
    }).catch(error => failure(message, error));
  }
});
window.addEventListener('pagehide', () => source?.close());
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
window.addEventListener('offline', () => { connected = false; source?.close(); dispatch({ type: 'transport', connected: false, error: t('手机网络已断开，网络恢复后会自动连接电脑。') }); });
window.addEventListener('online', () => {
  if (!source || source.readyState !== EventSource.CLOSED) return;
  const previous = source; source = new EventSource(`/api/events?client=${clientId}`);
  source.onopen = previous.onopen; source.onerror = previous.onerror; source.onmessage = previous.onmessage;
});
