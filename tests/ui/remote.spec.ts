import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });
test.use({ isMobile: true, hasTouch: true });
async function connect(page: Page, width = 390) {
  const { url } = JSON.parse(await readFile('.test-host/remote-preview.json', 'utf8'));
  await page.setViewportSize({ width, height: 860 }); await page.goto(url);
  await expect(page.locator('.transport-banner')).toHaveCount(0);
  await expect(page.locator('.model-button')).not.toHaveText('选择模型');
}
async function send(page: Page, text: string) { await page.getByRole('textbox', { name: '发送消息给 Pi' }).fill(text); await page.getByRole('button', { name: '发送消息', exact: true }).click(); }
async function action(page: Page, name: string) { await page.getByRole('button', { name: '更多操作' }).click(); await page.getByRole('button', { name, exact: true }).click(); }
test.beforeEach(async ({ page }) => {
  await connect(page);
  if (await page.getByRole('button', { name: '停止当前任务' }).count()) await page.getByRole('button', { name: '停止当前任务' }).click();
  await page.getByRole('button', { name: '新建会话' }).click();
  await expect(page.locator('.user-message')).toHaveCount(0);
});

test('desktop and phone load the same UI, share messages and keep the other composer intact', async ({ page, context }) => {
  const desktop = await context.newPage(); await connect(desktop, 900);
  await desktop.getByRole('textbox', { name: '发送消息给 Pi' }).fill('电脑尚未发送的草稿');
  await send(page, '手机发来的消息');
  for (const client of [page, desktop]) { await expect(client.locator('.user-text').filter({ hasText: '手机发来的消息' })).toBeVisible(); await expect(client.getByText('已同步电脑和手机。', { exact: true })).toBeVisible(); }
  await expect(desktop.getByRole('textbox', { name: '发送消息给 Pi' })).toHaveValue('电脑尚未发送的草稿');
  await desktop.getByRole('button', { name: '发送消息', exact: true }).click();
  await expect(page.locator('.user-text').filter({ hasText: '电脑尚未发送的草稿' })).toBeVisible();
  for (const client of [page, desktop]) { await expect(client.locator('.assistant-message')).toHaveCount(2); await expect(client.getByRole('button', { name: '停止当前任务' })).toHaveCount(0); }
  const colors = await Promise.all([page, desktop].map(client => client.locator('body').evaluate(node => getComputedStyle(node).backgroundColor)));
  expect(colors[0]).toBe(colors[1]);
  expect(await page.evaluate(() => location.hash)).toBe('');
  await page.screenshot({ path: 'test-results/remote-phone-chat.png' }); await desktop.screenshot({ path: 'test-results/remote-desktop-chat.png' });
});
test('approval and cancellation work from either device and update both immediately', async ({ page, context }) => {
  const desktop = await context.newPage(); await connect(desktop, 900);
  await send(desktop, 'APPROVAL');
  for (const client of [page, desktop]) await expect(client.getByRole('button', { name: '允许这一次' })).toBeVisible();
  await page.getByRole('button', { name: '允许这一次' }).click();
  for (const client of [page, desktop]) await expect(client.getByRole('button', { name: '允许这一次' })).toHaveCount(0);
  await send(desktop, 'WAIT'); await expect(page.getByRole('button', { name: '停止当前任务' })).toBeVisible();
  await page.getByRole('button', { name: '停止当前任务' }).click();
  for (const client of [page, desktop]) await expect(client.getByRole('button', { name: '停止当前任务' })).toHaveCount(0);
});
test('models, permissions, file context and previews work through the shared controller', async ({ page, context }) => {
  const desktop = await context.newPage(); await connect(desktop, 900);
  await page.getByRole('button', { name: '询问权限', exact: true }).click(); await page.getByRole('button', { name: /自动执行\s+允许 Pi/ }).click();
  await expect(desktop.getByRole('button', { name: '自动执行', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Test Model', exact: true }).click(); await page.getByRole('button', { name: 'Other Model test' }).click();
  await expect(desktop.getByRole('button', { name: 'Other Model', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '添加文件或图片' }).click(); await page.getByRole('textbox', { name: '搜索工作区文件' }).fill('example'); await page.locator('.attach-list').getByRole('button', { name: 'example.ts', exact: true }).click();
  await expect(desktop.getByRole('button', { name: '移除 example.ts' })).toBeVisible();
  await page.locator('.attachment > button').first().click();
  await expect(page.getByRole('dialog', { name: 'example.ts' }).getByText('const value = 1;', { exact: true })).toBeVisible();
  await expect(desktop.getByRole('dialog')).toHaveCount(0); await page.getByRole('button', { name: '关闭面板' }).click();
  await desktop.getByRole('button', { name: '移除 example.ts' }).click(); await expect(page.getByRole('button', { name: '移除 example.ts' })).toHaveCount(0);
});
test('Resume and tree navigation synchronize the session but only open the requester’s view', async ({ page, context }) => {
  const desktop = await context.newPage(); await connect(desktop, 900);
  await page.getByRole('button', { name: 'Resume', exact: true }).click(); await page.locator('.session-row').filter({ hasText: '已有会话' }).click();
  await expect(desktop.locator('.user-text').filter({ hasText: '历史消息' })).toBeVisible();
  await send(desktop, '/tree'); await expect(desktop.getByRole('heading', { name: '会话树', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: '会话树', exact: true })).toHaveCount(0);
  await desktop.getByRole('button', { name: /历史消息/ }).click(); await desktop.getByRole('button', { name: /回到这条消息之前/ }).click();
  await expect(desktop.getByRole('textbox', { name: '发送消息给 Pi' })).toHaveValue('历史消息');
  await expect(page.locator('.user-message')).toHaveCount(0);
});
test('the phone reconnects after a network interruption and preserves an unsent draft', async ({ page, context }) => {
  await page.getByRole('textbox', { name: '发送消息给 Pi' }).fill('网络恢复后发送');
  await context.setOffline(true); await expect(page.locator('.transport-banner')).toBeVisible(); await expect(page.getByRole('button', { name: '发送消息', exact: true })).toBeDisabled();
  await context.setOffline(false); await expect(page.locator('.transport-banner')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: '发送消息给 Pi' })).toHaveValue('网络恢复后发送');
  await page.getByRole('button', { name: '发送消息', exact: true }).click(); await expect(page.locator('.user-text').filter({ hasText: '网络恢复后发送' })).toBeVisible();
});
test('QR entry, logs, shared settings and session download are usable on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 700 });
  await action(page, '手机远程'); await expect(page.getByRole('img', { name: '手机连接二维码' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: '手机连接链接' })).toHaveValue(/http:\/\/.+\/#.{64}/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/remote-qr-narrow.png' }); await page.getByRole('button', { name: '关闭面板' }).click();
  await action(page, '查看运行日志'); await expect(page.getByText('Remote connected.', { exact: true })).toBeVisible(); await page.getByRole('button', { name: '关闭面板' }).click();
  await action(page, '扩展设置'); await page.getByLabel('默认执行方式').selectOption('auto'); await page.getByRole('button', { name: '保存设置', exact: true }).click(); await expect(page.getByText('设置已保存。', { exact: true })).toBeVisible(); await page.getByRole('button', { name: '关闭面板' }).click();
  const download = page.waitForEvent('download'); await action(page, '导出会话'); expect((await download).suggestedFilename()).toBe('session.jsonl');
  const chooser = page.waitForEvent('filechooser'); await action(page, '导入会话'); await (await chooser).setFiles({ name: 'import.jsonl', mimeType: 'application/x-ndjson', buffer: Buffer.from(JSON.stringify({ type: 'session', cwd: 'C:/workspace/pi', id: 'imported' }) + '\n') });
  await expect(page.locator('.user-text').filter({ hasText: '导入的消息' })).toBeVisible();
});
