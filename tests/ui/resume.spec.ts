import { expect, test } from '@playwright/test';

test('Resume confirms recycling in the list without resuming the deleted session', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__snapshot({ sessions: [
    { id: 'old', title: '旧会话', path: '/sessions/old.jsonl', modified: Date.now() },
    { id: 'keep', title: '保留会话', path: '/sessions/keep.jsonl', modified: Date.now() }
  ] }));
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Resume', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '删除会话：旧会话', exact: true }).click();
  await expect(page.getByRole('group', { name: '删除确认：旧会话' })).toBeVisible();
  expect(await page.evaluate(() => window.__messages.some(message => message.type === 'deleteSession'))).toBe(false);
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await expect(page.getByRole('group', { name: '删除确认：旧会话' })).toHaveCount(0);
  await page.getByRole('button', { name: '删除会话：旧会话', exact: true }).click();
  await page.getByRole('button', { name: '移入回收站', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('会话已移入回收站。');
  await expect(page.getByRole('button', { name: '删除会话：旧会话', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '删除会话：保留会话', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.__messages.find(message => message.type === 'deleteSession'))).toEqual({ type: 'deleteSession', id: 'old', path: '/sessions/old.jsonl' });
  expect(await page.evaluate(() => window.__messages.some(message => message.type === 'switchSession'))).toBe(false);
});

test('Resume protects a running current session and clears it after recycling when idle', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__snapshot({ sessionId: 'active', running: true, items: [{ id: 'question', role: 'user', text: '当前任务', timestamp: 1 }], sessions: [
    { id: 'active', title: '当前任务', path: '/sessions/active.jsonl', modified: Date.now() },
    { id: 'other', title: '其他会话', path: '/sessions/other.jsonl', modified: Date.now() }
  ] }));
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.getByRole('button', { name: '删除会话：当前任务', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '删除会话：其他会话', exact: true })).toBeEnabled();
  await page.evaluate(() => window.__snapshot({ running: false }));
  await page.getByRole('button', { name: '删除会话：当前任务', exact: true }).click();
  await expect(page.getByText('当前对话会切到新会话，可从系统回收站恢复此记录。', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '移入回收站', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('会话已移入回收站。');
  await page.getByRole('button', { name: '返回聊天', exact: true }).click();
  await expect(page.getByRole('heading', { name: /今天想一起/ })).toBeVisible();
});

test('a recycle error stays in Resume and can be retried', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    window.__snapshot({ sessions: [{ id: 'error', title: '删除失败测试', path: '/sessions/error.jsonl', modified: Date.now() }] });
    const original = window.__snapshot;
    window.__snapshot = patch => {
      if (Array.isArray(patch.sessions) && !patch.sessions.length) {
        (window as any).__dispatch({ type: 'sessionDeleteFailed', path: '/sessions/error.jsonl', error: '回收站不可用' });
        return;
      }
      original(patch);
    };
  });
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page.getByRole('button', { name: '删除会话：删除失败测试', exact: true }).click();
  await page.getByRole('button', { name: '移入回收站', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('回收站不可用');
  await expect(page.getByRole('button', { name: '移入回收站', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: '删除会话：删除失败测试', exact: true })).toBeVisible();
});
