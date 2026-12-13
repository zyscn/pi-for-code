import React, { useEffect, useMemo, useState } from 'react';
import { diffLines } from 'diff';
import qrcode from 'qrcode-generator';
import { X, Copy, ExternalLink, Smartphone } from 'lucide-react';
import type { RemoteInfo, ResourceInfo, SettingsInfo } from '../src/protocol';
import { isRemote, post } from './bridge';
import { t } from '../shared/i18n';

export function Panel({ title, close, error, children }: { title: string; close(): void; error: string; children: React.ReactNode }) {
  return <div className="panel-shade"><section className="surface-panel" role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2><button className="icon-button" aria-label={t('关闭面板')} onClick={close} autoFocus><X size={17} /></button></header><div className="surface-panel-body">{error && <p className="panel-error" role="alert">{error}</p>}{children}</div></section></div>;
}
export function RemotePanel({ info, offline }: { info: RemoteInfo; offline: boolean }) {
  const [selected, setSelected] = useState('');
  const url = info.urls.includes(selected) ? selected : info.urls[0] ?? '';
  const image = useMemo(() => { if (!url) return ''; const code = qrcode(0, 'M'); code.addData(url); code.make(); return code.createDataURL(4, 16); }, [url]);
  return <div className="remote-panel"><p><Smartphone size={16} />{info.enabled ? t('局域网访问已开启 · {n} 个页面在线', { n: info.clients }) : t('手机与电脑连接同一 Wi-Fi 后，在这里开启访问。')}</p>
    {info.enabled && <><p>{t('扫码打开同一会话，可发送消息、审批工具和管理会话。电脑需保持 VS Code 运行。')}</p>{info.urls.length > 1 && <label>{t('电脑地址')}<select aria-label={t('选择局域网地址')} value={url} onChange={event => setSelected(event.target.value)}>{info.urls.map(link => <option key={link} value={link}>{new URL(link).host}</option>)}</select></label>}
      <img className="remote-qr" src={image} alt={t('手机连接二维码')} /><label>{t('连接链接')}<input aria-label={t('手机连接链接')} readOnly value={url} onFocus={event => event.target.select()} /></label><button className="subtle-button" onClick={() => post({ type: 'copy', text: url })}><Copy size={13} />{t('复制连接链接')}</button><p className="panel-hint">{t('链接包含访问令牌，持有链接的人可以操作此项目。关闭访问后，链接和所有连接立即失效。')}</p></>}
    {!isRemote && <button className={info.enabled ? 'subtle-button' : 'primary-button'} disabled={offline} onClick={() => post({ type: 'remote', action: info.enabled ? 'stop' : 'start' })}>{info.enabled ? t('关闭局域网访问') : t('开启局域网访问')}</button>}
    {isRemote && <p className="panel-hint">{t('在电脑的“手机远程”面板中关闭局域网访问。')}</p>}
  </div>;
}
export function ResourcePanel({ resource }: { resource: ResourceInfo }) {
  const parts = useMemo(() => resource.before === undefined ? undefined : diffLines(resource.before, resource.text), [resource.before, resource.text]);
  return <><div className="resource-actions"><button className="subtle-button" onClick={() => post({ type: 'copy', text: resource.text })}><Copy size={13} />{t('复制内容')}</button>{resource.path && <button className="subtle-button" onClick={() => post({ type: resource.before === undefined ? 'openFileInEditor' : 'diffInEditor', path: resource.path })}><ExternalLink size={13} />{t('在电脑编辑器中打开')}</button>}</div>
    {resource.image ? <img className="resource-image" src={resource.image} alt={resource.title} /> : <pre className="resource-text">{parts ? parts.map((part, index) => <span key={index} className={part.added ? 'diff-added' : part.removed ? 'diff-removed' : ''}>{part.value}</span>) : resource.text}</pre>}
  </>;
}
export function SettingsPanel({ settings, offline, saved }: { settings: SettingsInfo; offline: boolean; saved: boolean }) {
  const [form, setForm] = useState(settings);
  useEffect(() => setForm(settings), [settings]);
  const set = <K extends keyof SettingsInfo>(key: K, value: SettingsInfo[K]) => setForm(current => ({ ...current, [key]: value }));
  return <form className="shared-settings" onSubmit={event => { event.preventDefault(); post({ type: 'saveSettings', settings: form }); }}>
    <label>{t('Pi 可执行文件')}<input value={form.executable} required onChange={event => set('executable', event.target.value)} /></label>
    <label>{t('默认模型')}<input placeholder={t('provider/model-id，留空使用 Pi 默认值')} value={form.model} onChange={event => set('model', event.target.value)} /></label>
    <label>{t('默认执行方式')}<select value={form.permissionMode} onChange={event => set('permissionMode', event.target.value as SettingsInfo['permissionMode'])}><option value="ask">{t('询问权限')}</option><option value="auto">{t('自动执行')}</option><option value="plan">{t('规划模式')}</option></select></label>
    <label>{t('默认思考深度')}<select value={form.thinkingLevel} onChange={event => set('thinkingLevel', event.target.value as SettingsInfo['thinkingLevel'])}>{['off', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'].map(level => <option key={level}>{level}</option>)}</select></label>
    <label>{t('单个文本附件上限（字节）')}<input type="number" min={1024} max={1048576} value={form.contextMaxBytes} onChange={event => set('contextMaxBytes', Number(event.target.value))} required /></label>
    <label>{t('局域网端口')}<input type="number" min={1024} max={65535} value={form.remotePort} onChange={event => set('remotePort', Number(event.target.value))} required /></label>
    <label className="settings-checkbox"><input type="checkbox" checked={form.autoResume} onChange={event => set('autoResume', event.target.checked)} />{t('自动恢复上次会话')}</label>
    <p className="panel-hint">{t('默认执行方式用于新会话；可执行文件在重新连接 Pi 时生效，默认模型和思考深度在重新加载扩展后采用。端口在下次开启局域网访问时生效。')}</p>
    <button className="primary-button" disabled={offline} type="submit">{t('保存设置')}</button>{saved && <p role="status">{t('设置已保存。')}</p>}
  </form>;
}
