import React, { useEffect, useId, useRef, useState } from 'react';
import type { ChatItem } from '../src/protocol';
import { t } from '../shared/i18n';

interface NavigationProps {
  items: ChatItem[];
  transcript: React.RefObject<HTMLDivElement | null>;
  onNavigate: () => void;
}

/** Reading bookmarks only: jumping to a turn never changes the Pi session or branch. */
export function ConversationNavigation({ items, transcript, onNavigate }: NavigationProps) {
  const turns = items.filter(item => item.role === 'user');
  const turnIds = JSON.stringify(turns.map(item => item.id));
  const [active, setActive] = useState('');
  const [preview, setPreview] = useState<{ id: string; top: number }>();
  const list = useRef<HTMLDivElement>(null);
  const tooltipId = useId();

  useEffect(() => {
    const root = transcript.current;
    if (!root) return;
    const anchors = (JSON.parse(turnIds) as string[]).map(id => root.ownerDocument.getElementById(`turn-${id}`)).filter((node): node is HTMLElement => !!node && root.contains(node));
    let frame = 0;
    const update = () => {
      frame = 0;
      let current: HTMLElement | undefined = anchors[0];
      const readingLine = root.getBoundingClientRect().top + 40;
      for (const anchor of anchors) {
        if (anchor.getBoundingClientRect().top > readingLine) break;
        current = anchor;
      }
      if (root.scrollHeight - root.scrollTop - root.clientHeight <= 2) current = anchors.at(-1);
      setActive(current?.id ?? '');
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const resized = new ResizeObserver(schedule);
    resized.observe(root);
    if (root.firstElementChild) resized.observe(root.firstElementChild);
    root.addEventListener('scroll', schedule, { passive: true });
    setPreview(undefined);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      resized.disconnect();
      root.removeEventListener('scroll', schedule);
    };
  }, [transcript, turnIds]);

  useEffect(() => {
    const container = list.current;
    const button = container?.querySelector<HTMLButtonElement>('[aria-current="location"]');
    if (!container || !button) return;
    const top = button.offsetTop;
    if (top < container.scrollTop) container.scrollTop = top;
    else if (top + button.offsetHeight > container.scrollTop + container.clientHeight) container.scrollTop = top + button.offsetHeight - container.clientHeight;
  }, [active]);

  const showPreview = (item: ChatItem, button: HTMLButtonElement) => {
    const root = transcript.current;
    if (!root) return;
    const bounds = root.getBoundingClientRect();
    setPreview({ id: item.id, top: Math.max(8, Math.min(button.getBoundingClientRect().top - bounds.top - 12, bounds.height - 156)) });
  };
  const jump = (item: ChatItem) => {
    const root = transcript.current;
    const anchor = root?.ownerDocument.getElementById(`turn-${item.id}`);
    if (!root || !anchor || !root.contains(anchor)) return;
    onNavigate();
    // A synchronous jump stops following the live reply before its next streamed update.
    root.scrollTo({ top: root.scrollTop + anchor.getBoundingClientRect().top - root.getBoundingClientRect().top - 16, behavior: 'instant' });
    setActive(anchor.id);
    setPreview(undefined);
  };
  const keydown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'Escape') { setPreview(undefined); event.stopPropagation(); return; }
    const buttons = list.current?.querySelectorAll<HTMLButtonElement>('button');
    if (!buttons?.length) return;
    const next = event.key === 'ArrowDown' ? Math.min(index + 1, buttons.length - 1) : event.key === 'ArrowUp' ? Math.max(index - 1, 0) : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : undefined;
    if (next === undefined) return;
    event.preventDefault();
    buttons[next].focus({ preventScroll: true });
    buttons[next].scrollIntoView({ block: 'nearest' });
  };
  const previewIndex = turns.findIndex(item => item.id === preview?.id);
  const previewItem = turns[previewIndex];

  if (!turns.length) return null;
  return <>
    <nav className="conversation-navigation" aria-label={t('对话导航')}>
      <div className="conversation-navigation-list" ref={list} onScroll={() => setPreview(undefined)}>
        {turns.map((item, index) => <button key={item.id} className="conversation-navigation-point" aria-label={t('第 {n} 轮：{text}', { n: index + 1, text: item.text.replace(/\s+/g, ' ').trim().slice(0, 100) || t('图片或附件') })} aria-controls={`turn-${item.id}`} aria-current={active === `turn-${item.id}` ? 'location' : undefined} aria-describedby={preview?.id === item.id ? tooltipId : undefined}
          onClick={() => jump(item)} onMouseEnter={event => showPreview(item, event.currentTarget)} onMouseLeave={() => setPreview(undefined)} onFocus={event => showPreview(item, event.currentTarget)} onBlur={() => setPreview(undefined)} onKeyDown={event => keydown(event, index)}><span aria-hidden="true" /></button>)}
      </div>
    </nav>
    {preview && previewItem && <div className="conversation-navigation-preview" role="tooltip" id={tooltipId} style={{ top: preview.top }}><span>{t('第 {n} 轮', { n: previewIndex + 1 })}</span><p>{previewItem.text.trim().slice(0, 500) || t('图片或附件')}</p></div>}
  </>;
}
