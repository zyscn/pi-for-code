import React from 'react';
import type { ChatItem } from '../src/protocol';
import { t } from '../shared/i18n';

export interface ConversationTurn { id: string; prompt?: ChatItem; items: ChatItem[] }

/** Keep each prompt and its steps together so its sticky header ends at the next turn. */
export function conversationTurns(items: ChatItem[]): ConversationTurn[] {
  const turns: ConversationTurn[] = [];
  let current: ConversationTurn | undefined;
  for (const item of items) {
    if (item.role === 'user') {
      current = { id: item.id, prompt: item, items: [] };
      turns.push(current);
    } else {
      if (!current) { current = { id: `leading-${item.id}`, items: [] }; turns.push(current); }
      current.items.push(item);
    }
  }
  return turns;
}

const stepLabels = { done: '已完成', running: '进行中', error: '失败', stopped: '已停止', neutral: '记录' } as const;
export function TimelineStep({ status = 'neutral', children }: { status?: keyof typeof stepLabels; children: React.ReactNode }) {
  return <div className="timeline-step" data-status={status} role="listitem"><span className="timeline-marker" role="img" aria-label={t(stepLabels[status])} /><div className="timeline-content">{children}</div></div>;
}
