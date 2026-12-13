import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, LoaderCircle, MessageSquare, Search, Trash2 } from 'lucide-react';
import type { SessionInfo, Snapshot } from '../src/protocol';
import { onHost, post } from './bridge';
import { t } from '../shared/i18n';

export function ResumeView({ state, close }: { state: Snapshot; close: () => void }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<SessionInfo>();
  const [pending, setPending] = useState<string>();
  const pendingPath = useRef<string | undefined>(undefined);
  const [error, setError] = useState('');
  const [deleted, setDeleted] = useState(false);
  const sessions = state.sessions.filter(session => session.title.toLowerCase().includes(query.toLowerCase()));
  useEffect(() => onHost(message => {
    if (message.type === 'sessionDeleted' && message.path === pendingPath.current) {
      pendingPath.current = undefined;
      setPending(undefined); setSelected(undefined); setDeleted(true); setError('');
    } else if (message.type === 'sessionDeleteFailed' && message.path === pendingPath.current) {
      pendingPath.current = undefined;
      setPending(undefined); setError(message.error);
    }
  }), []);
  useEffect(() => {
    if (selected && !pending && !state.sessions.some(session => session.path === selected.path && session.id === selected.id)) setSelected(undefined);
  }, [state.sessions, selected, pending]);
  const deleteSelected = () => {
    if (!selected || pending) return;
    pendingPath.current = selected.path; setPending(selected.path); setError(''); setDeleted(false);
    post({ type: 'deleteSession', id: selected.id, path: selected.path });
  };

  return <div className="history-view resume-view">
    <div className="history-heading"><button className="icon-button" aria-label={t('返回聊天')} title={t('返回聊天')} onClick={close}><ArrowLeft size={16} /></button><h2>Resume</h2><span>{state.sessions.length}</span></div>
    <div className="search-box"><Search size={14} /><input aria-label={t('搜索会话')} placeholder={t('搜索这个项目的会话')} value={query} onChange={event => setQuery(event.target.value)} autoFocus /></div>
    {deleted && <div className="session-delete-status" role="status">{t('会话已移入回收站。')}</div>}
    {error && <div className="session-delete-error" role="alert">{error}</div>}
    {!sessions.length && <div className="history-empty"><MessageSquare size={25} /><p>{query ? t('没有匹配的会话') : t('对话会自动保存在这里')}</p><span>{t('也可以恢复在 Pi 终端中创建的会话。')}</span></div>}
    {sessions.map(session => { const current = session.id === state.sessionId; const confirming = selected?.path === session.path; return <div className={`session-entry ${current ? 'active' : ''}`} key={session.path}>
      <div className="session-entry-row">
        <button className="session-row" disabled={state.running || !!pending} onClick={() => { post({ type: 'switchSession', path: session.path }); close(); }}><MessageSquare size={15} /><div><strong>{session.title}</strong><span>{new Date(session.modified).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>{current && <span className="session-current">{t('当前')}</span>}<ChevronRight size={13} /></button>
        <button className="icon-button session-delete" aria-label={t('删除会话：{title}', { title: session.title })} title={current && state.running ? t('请先停止当前任务，再删除当前会话') : t('移入回收站')} disabled={!!pending || (current && state.running)} onClick={() => { setSelected(confirming ? undefined : session); setError(''); setDeleted(false); }}><Trash2 size={14} /></button>
      </div>
      {confirming && <div className="session-delete-confirm" role="group" aria-label={t('删除确认：{title}', { title: session.title })}>
        <p>{t('将“{title}”移入回收站？', { title: session.title })}</p><small>{current ? t('当前对话会切到新会话，可从系统回收站恢复此记录。') : t('可从系统回收站恢复此记录。')}</small>
        <div className="approval-actions"><button className="subtle-button" disabled={!!pending} onClick={() => { setSelected(undefined); setError(''); }}>{t('取消')}</button><button className="trash-confirm-button" disabled={!!pending || (current && state.running)} onClick={deleteSelected}>{pending === session.path && <LoaderCircle className="spin" size={12} />}{t('移入回收站')}</button></div>
      </div>}
    </div>; })}
  </div>;
}
