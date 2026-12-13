import { ChatItem, PiMessage, plainText, cleanPrompt } from './protocol';
import { checkpointOf } from './checkpoints';
import { t } from '../shared/i18n';

/** Reconstructs both Pi 1.4 delta-only events and older cumulative snapshots. */
export class Conversation {
  items: ChatItem[] = [];
  running = false;
  activity = '';
  queue: string[] = [];
  private current?: ChatItem;
  private blocks = new Map<number, { type: string; text: string }>();
  private sequence = 0;

  reset(messages: PiMessage[] = []) {
    this.items = []; this.current = undefined; this.blocks.clear(); this.queue = []; this.running = false;
    for (const message of messages) {
      if (message.role === 'assistant') {
        this.addMessage(message);
        if (Array.isArray(message.content)) for (const block of message.content) {
          if (block.type === 'toolCall' && block.id) this.items.push({ id: `${block.id}#${this.sequence++}`, toolCallId: block.id, role: 'tool', text: '', toolName: block.name, args: block.arguments, status: 'done' });
        }
      } else if (message.role === 'toolResult') {
        const tool = this.tool(message.toolCallId);
        if (tool) { tool.text = plainText(message.content).slice(0, 24000); tool.status = message.isError ? 'error' : 'done'; tool.checkpoint = checkpointOf(message.details); }
      } else this.addMessage(message);
    }
  }
  /** Some providers reuse tool call ids across turns (for example "call_0"); a result belongs to the latest call. */
  private tool(toolCallId?: string) {
    for (let i = this.items.length - 1; i >= 0; i--) if (this.items[i].toolCallId === toolCallId) return this.items[i];
  }
  private addMessage(message: PiMessage) {
    const id = `msg-${message.timestamp ?? Date.now()}-${this.sequence++}`;
    if (message.role === 'user') this.items.push({ id, role: 'user', text: cleanPrompt(plainText(message.content)), timestamp: message.timestamp });
    else if (message.role === 'assistant') {
      const thinking = Array.isArray(message.content) ? message.content.filter(b => b.type === 'thinking').map(b => b.thinking ?? '').join('\n\n') : '';
      const item: ChatItem = { id, role: 'assistant', text: plainText(message.content), thinking, status: message.stopReason === 'error' ? 'error' : message.stopReason === 'aborted' ? 'stopped' : 'done', error: message.errorMessage };
      this.items.push(item); return item;
    } else if ((message.role === 'custom' && message.display) || message.role === 'compactionSummary') {
      this.items.push({ id, role: 'notice', text: message.summary ?? plainText(message.content) });
    }
  }
  handle(event: Record<string, any>) {
    switch (event.type) {
      case 'agent_start': this.running = true; this.activity = t('正在思考'); break;
      case 'agent_settled':
        this.running = false; this.activity = event.aborted ? t('已停止') : '';
        for (const item of this.items) if (item.status === 'running') item.status = event.aborted ? 'stopped' : 'done';
        break;
      case 'message_start':
        if (event.message.role === 'assistant') {
          this.current = this.addMessage(event.message); if (this.current) this.current.status = 'running'; this.blocks.clear();
        } else if (event.message.role !== 'toolResult') this.addMessage(event.message);
        break;
      case 'message_update': {
        if (!this.current) break;
        const delta = event.assistantMessageEvent;
        if (!delta) break;
        if (delta.type === 'text_delta' || delta.type === 'thinking_delta' || delta.type === 'text_end' || delta.type === 'thinking_end') {
          const kind = delta.type.startsWith('thinking') ? 'thinking' : 'text';
          const block = this.blocks.get(delta.contentIndex) ?? { type: kind, text: '' };
          block.text = delta.type.endsWith('_end') ? delta.content : block.text + delta.delta;
          this.blocks.set(delta.contentIndex, block);
          const ordered = [...this.blocks.entries()].sort(([a], [b]) => a - b).map(([, b]) => b);
          this.current.text = ordered.filter(b => b.type === 'text').map(b => b.text).join('\n\n');
          this.current.thinking = ordered.filter(b => b.type === 'thinking').map(b => b.text).join('\n\n');
          this.activity = kind === 'thinking' ? t('正在思考') : t('正在回复');
        } else if (delta.type === 'toolcall_start') this.activity = t('准备执行 {tool}', { tool: delta.toolName ?? t('工具') });
        break;
      }
      case 'message_end':
        if (event.message.role === 'assistant' && this.current) {
          this.current.text = plainText(event.message.content);
          this.current.thinking = event.message.content?.filter?.((b: any) => b.type === 'thinking').map((b: any) => b.thinking ?? '').join('\n\n');
          this.current.status = event.message.stopReason === 'error' ? 'error' : event.message.stopReason === 'aborted' ? 'stopped' : 'done'; this.current.error = event.message.errorMessage;
          this.current = undefined;
        }
        break;
      case 'tool_execution_start':
        this.items.push({ id: `${event.toolCallId}#${this.sequence++}`, toolCallId: event.toolCallId, role: 'tool', toolName: event.toolName, args: event.args, text: '', status: 'running' });
        this.activity = t('正在执行 {tool}', { tool: event.toolName }); break;
      case 'tool_execution_update': case 'tool_execution_end': {
        const item = this.tool(event.toolCallId);
        if (item) {
          item.text = plainText((event.result ?? event.partialResult)?.content).slice(0, 24000);
          if (event.type === 'tool_execution_end') { item.status = event.isError ? 'error' : 'done'; item.durationMs = event.durationMs; item.checkpoint = checkpointOf(event.result?.details); }
        }
        break;
      }
      case 'queue_update': this.queue = [...event.steering ?? [], ...event.followUp ?? []].map((q: any) => typeof q === 'string' ? cleanPrompt(q) : cleanPrompt(q.text ?? q.message ?? '')); break;
      case 'auto_compaction_start': this.activity = t('正在压缩上下文'); break;
      case 'auto_retry_start': this.activity = t('正在重试 ({n})', { n: event.attempt ?? 1 }); break;
    }
  }
}
