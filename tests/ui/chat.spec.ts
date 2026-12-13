import { expect, test } from '@playwright/test';
declare global { interface Window { __snapshot: (patch: Record<string, unknown>) => void; __messages: any[]; __state: any } }

test('dark/light/narrow layouts fit the sidebar and composer remains visible', async ({ page }) => {
  for (const [width, theme] of [[390, 'dark'], [390, 'light'], [280, 'dark']] as const) {
    await page.setViewportSize({ width, height: 860 }); await page.goto(`/?theme=${theme}`);
    await expect(page.getByRole('heading', { name: /今天想一起\s*构建什么？/ })).toBeVisible();
    await expect(page.getByRole('textbox', { name: '发送消息给 Pi' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.getByRole('button', { name: '发送消息', exact: true }).boundingBox()).toMatchObject({ width: 29, height: 29 });
    await page.screenshot({ path: `test-results/welcome-${theme}-${width}.png` });
  }
});
test('supports IME-safe Enter, multiline drafts, and streaming cancellation controls', async ({ page }) => {
  await page.goto('/'); const composer = page.getByRole('textbox', { name: '发送消息给 Pi' });
  await composer.fill('请解释这个项目'); await composer.press('Shift+Enter'); await composer.press('x');
  expect(await composer.inputValue()).toBe('请解释这个项目\nx');
  await composer.press('Enter');
  await expect(page.getByText('请解释这个项目\nx', { exact: true })).toBeVisible();
  await expect(composer).toHaveValue(''); await expect(page.getByRole('button', { name: '停止当前任务' })).toBeVisible();
  await page.getByRole('button', { name: '停止当前任务' }).click();
  expect(await page.evaluate(() => window.__messages.some(m => m.type === 'stop'))).toBe(true);
});
test('file mentions and model/mode pickers send structured extension messages', async ({ page }) => {
  await page.goto('/'); const composer = page.getByRole('textbox', { name: '发送消息给 Pi' });
  await composer.fill('@rpc'); await expect(page.getByRole('option', { name: 'src/rpc.ts' })).toBeVisible();
  await composer.press('Tab'); await expect(page.getByRole('button', { name: '移除 src/extension.ts' })).toBeVisible();
  expect(await page.evaluate(() => window.__messages.find(m => m.type === 'attach').path)).toBe('C:/workspace/pi/src/rpc.ts');
  await page.getByRole('button', { name: '询问权限', exact: true }).click();
  await page.getByRole('button', { name: /规划模式\s+只读和搜索/ }).click();
  await expect(page.getByRole('button', { name: '规划模式', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pi Test Model', exact: true }).click();
  await page.getByRole('button', { name: 'Other Model other' }).click();
  await expect(page.getByRole('button', { name: 'Other Model', exact: true })).toBeVisible();
});
test('typed slash commands still execute and the permission menu fits without a slash button', async ({ page }) => {
  await page.goto('/'); const composer = page.getByRole('textbox', { name: '发送消息给 Pi' });
  await expect(page.getByRole('button', { name: '快捷命令', exact: true })).toHaveCount(0);
  await composer.fill('保留接口设计'); await expect(page.getByRole('listbox')).toHaveCount(0);
  await composer.fill('/compact'); await page.getByRole('option', { name: '/compact' }).click();
  expect(await page.evaluate(() => window.__messages.find(message => message.type === 'send'))).toMatchObject({ type: 'send', text: '/compact' });
  await expect(composer).toHaveValue('');
  await composer.fill('/comp'); await composer.press('Tab'); await expect(composer).toHaveValue('/compact ');
  await composer.fill('另一段说明'); await expect(page.getByRole('listbox')).toHaveCount(0);
  await page.setViewportSize({ width: 280, height: 860 }); await page.getByRole('button', { name: '询问权限', exact: true }).click();
  const menu = (await page.locator('.mode-menu').boundingBox())!; expect(menu.x).toBeGreaterThanOrEqual(0); expect(menu.x + menu.width).toBeLessThanOrEqual(280);
});

test('messages and the session tree expose Pi tree navigation, fork and clone', async ({ page }) => {
  await page.goto('/'); const composer = page.getByRole('textbox', { name: '发送消息给 Pi' });
  await page.evaluate(() => window.__snapshot({ items: [
    { id: 'u1', role: 'user', text: '解释这个项目', timestamp: 1 }, { id: 'a1', role: 'assistant', text: '这是一个 VS Code 扩展。', status: 'done' },
    { id: 'u2', role: 'user', text: '添加一个测试', timestamp: 2 }, { id: 'a2', role: 'assistant', text: '已添加。', status: 'done' }
  ] }));
  await page.locator('.user-message').nth(1).hover(); await page.getByRole('button', { name: '分叉或回到这里' }).nth(1).click();
  await expect(page.getByRole('button', { name: /分叉到新会话/ })).toBeVisible(); await page.screenshot({ path: 'test-results/branch-menu.png' });
  await page.getByRole('button', { name: /回到这里重新编辑/ }).click();
  expect(await page.evaluate(() => window.__messages.find(m => m.type === 'navigate'))).toMatchObject({ id: 'u2' });
  await expect(composer).toHaveValue('添加一个测试'); await expect(page.locator('.user-message')).toHaveCount(1);
  await page.evaluate(() => { (window as any).__tree = [
    { id: 'u1', kind: 'user', text: '解释这个项目', time: 0, depth: 0, active: true, current: false, leaf: false },
    { id: 'a1', kind: 'assistant', text: '这是一个 VS Code 扩展。', time: 0, depth: 0, active: true, current: false, leaf: false },
    { id: 'u3', kind: 'user', text: '添加两个测试', time: 0, depth: 1, active: true, current: false, leaf: false },
    { id: 'a3', kind: 'assistant', text: '已添加两个测试。', time: 0, depth: 1, active: true, current: true, leaf: true },
    { id: 'u2', kind: 'user', text: '添加一个测试', time: 0, depth: 1, active: false, current: false, leaf: false }
  ]; });
  await page.getByRole('button', { name: '会话树' }).click(); await expect(page.getByRole('heading', { name: '会话树' })).toBeVisible();
  expect(await page.evaluate(() => window.__messages.at(-1).type)).toBe('tree');
  await expect(page.locator('.tree-node.active')).toHaveCount(4); await expect(page.locator('.tree-row').nth(4)).toHaveCSS('padding-left', '22px');
  await page.getByRole('button', { name: /已添加两个测试/ }).click();
  await expect(page.getByRole('button', { name: '回到这里继续' })).toBeDisabled();
  await page.getByRole('button', { name: /添加一个测试/ }).click(); await page.screenshot({ path: 'test-results/session-tree.png' });
  await page.getByRole('button', { name: '从这里分叉到新会话' }).click();
  expect(await page.evaluate(() => window.__messages.find(m => m.type === 'fork'))).toMatchObject({ entryId: 'u2' });
  await expect(page.getByRole('heading', { name: '会话树' })).toHaveCount(0);
  await composer.fill('/tree'); await composer.press('Enter'); await composer.press('Enter');
  await expect(page.getByRole('heading', { name: '会话树' })).toBeVisible();
  await page.getByRole('button', { name: '克隆当前分支' }).click();
  expect(await page.evaluate(() => window.__messages.some(m => m.type === 'clone'))).toBe(true);
  await page.setViewportSize({ width: 280, height: 700 }); await page.getByRole('button', { name: '分叉或回到这里' }).first().click();
  const branchMenu = (await page.locator('.branch-menu').boundingBox())!;
  expect(branchMenu.x).toBeGreaterThanOrEqual(0); expect(branchMenu.x + branchMenu.width).toBeLessThanOrEqual(280);
});
test('renders real tool details, approval, changes and sanitized Markdown', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__snapshot({ running: true, tokens: 18000, items: [
    { id: 'u', role: 'user', text: '添加取消逻辑，并说明如何使用。' },
    { id: 'a', role: 'assistant', text: '我会在 **RPC 客户端** 中处理取消。\n\n```typescript\nawait agent.stop();\n```\n\n<img src=x onerror="window.hacked=true"><script>window.hacked=true</script>\n\n[危险链接](javascript:alert(1))', thinking: '先检查会话生命周期，再确保取消时清空队列。', status: 'done' },
    { id: 't', role: 'tool', toolName: 'edit', args: { path: 'src/rpc.ts', oldText: 'old', newText: 'new' }, text: 'Successfully replaced text.', status: 'done', durationMs: 42 }
  ], dialog: { type: 'extension_ui_request', id: 'confirm-1', method: 'confirm', title: '允许执行 powershell？', message: '{"command":"npm test"}' }, changes: [{ path: 'C:/workspace/pi/src/rpc.ts', additions: 12, deletions: 2 }] }));
  await expect(page.getByRole('button', { name: '允许这一次' })).toBeVisible();
  await page.getByRole('button', { name: /编辑\s+src\/rpc.ts/ }).click();
  await expect(page.getByText('Successfully replaced text.')).toBeVisible();
  await expect(page.locator('.markdown img,.markdown script')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).hacked)).toBeUndefined();
  await page.getByRole('button', { name: '复制代码' }).click();
  expect(await page.evaluate(() => window.__messages.find(m => m.type === 'copy').text)).toBe('await agent.stop();');
  await page.screenshot({ path: 'test-results/conversation-approval.png' });
  await page.getByRole('button', { name: '允许这一次' }).click();
  expect(await page.evaluate(() => window.__messages.find(m => m.type === 'dialog'))).toMatchObject({ id: 'confirm-1', confirmed: true });
  await page.getByRole('button', { name: /1 个文件已修改/ }).click();
  await page.locator('.changes-list button').click();
  expect(await page.evaluate(() => window.__messages.find(m => m.type === 'diff').path)).toBe('C:/workspace/pi/src/rpc.ts');
});
test('session history and unsent drafts survive view reload', async ({ page }) => {
  await page.goto('/'); const composer = page.getByRole('textbox', { name: '发送消息给 Pi' });
  await composer.fill('未发送的草稿'); await page.reload(); await expect(composer).toHaveValue('未发送的草稿');
  await page.evaluate(() => window.__snapshot({ sessions: [{ id: 'session-a', title: '实现取消逻辑', path: '/sessions/a.jsonl', modified: Date.now() }] }));
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByText('实现取消逻辑')).toBeVisible();
  await page.locator('.session-row').filter({ hasText: '实现取消逻辑' }).click();
  expect(await page.evaluate(() => window.__messages.find(m => m.type === 'switchSession').path)).toBe('/sessions/a.jsonl');
});
test('clicked commands, history, model, fork and the + picker stay inside the extension', async ({ page }) => {
  await page.goto('/'); const composer = page.getByRole('textbox', { name: '发送消息给 Pi' });
  await page.evaluate(() => window.__snapshot({ items: [{ id: 'u1', role: 'user', text: '解释这个项目', timestamp: 1 }, { id: 'a1', role: 'assistant', text: '好的。', status: 'done' }] }));
  await composer.fill('/res'); await page.getByRole('option', { name: '/resume' }).click();
  await expect(page.getByRole('heading', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: '返回聊天' }).click(); await expect(composer).toHaveValue('');
  await composer.fill('/model'); await page.getByRole('option', { name: '/model' }).click();
  await expect(page.getByRole('textbox', { name: '搜索模型' })).toBeVisible(); await page.keyboard.press('Escape');
  await composer.fill('/fork'); await page.getByRole('option', { name: '/fork' }).click();
  await expect(page.getByRole('heading', { name: '从消息分叉' })).toBeVisible(); await expect(page.locator('.tree-row')).toHaveCount(1);
  await page.getByRole('button', { name: /解释这个项目/ }).click();
  expect(await page.evaluate(() => window.__messages.at(-1))).toMatchObject({ type: 'fork', entryId: 'u1' });
  await page.getByRole('button', { name: '添加文件或图片' }).click();
  const search = page.getByRole('textbox', { name: '搜索工作区文件' }); await expect(search).toBeFocused();
  await expect(page.getByRole('button', { name: /src\/extension.ts\s*编辑器中的当前文件/ })).toBeVisible();
  await search.fill('rpc'); await page.getByRole('button', { name: 'src/rpc.ts', exact: true }).click();
  expect(await page.evaluate(() => window.__messages.find(m => m.type === 'attach'))).toMatchObject({ path: 'C:/workspace/pi/src/rpc.ts' });
  await expect(search).toHaveCount(0);
});
test('the branch menu rewinds code only after showing the exact files', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__snapshot({ items: [
    { id: 'u1', role: 'user', text: '重构 RPC', timestamp: 1 },
    { id: 't1', role: 'tool', toolName: 'edit', args: { path: 'src/rpc.ts' }, text: '', status: 'done', checkpoint: { file: 'src/rpc.ts', blob: 'a'.repeat(64) } },
    { id: 't2', role: 'tool', toolName: 'write', args: { path: 'src/new.ts' }, text: '', status: 'done', checkpoint: { file: 'src/new.ts', blob: null } },
    { id: 't3', role: 'tool', toolName: 'edit', args: { path: 'src/rpc.ts' }, text: '', status: 'done', checkpoint: { file: 'src/rpc.ts', blob: 'b'.repeat(64) } },
    { id: 'a1', role: 'assistant', text: '完成。', status: 'done' }, { id: 'u2', role: 'user', text: '再解释一下', timestamp: 2 }, { id: 'a2', role: 'assistant', text: '好的。', status: 'done' }
  ] }));
  const branchButton = page.getByRole('button', { name: '分叉或回到这里' });
  await branchButton.nth(1).click(); await expect(page.getByText('这条消息之后 Pi 没有修改过文件。')).toBeVisible(); await page.keyboard.press('Escape');
  await branchButton.first().click(); await expect(page.getByText('之后 Pi 改了 2 个文件')).toBeVisible();
  await page.getByRole('button', { name: /回退代码到这里/ }).click();
  await expect(page.locator('.restore-confirm li')).toHaveText(['src/rpc.ts', 'src/new.ts删除']); await page.screenshot({ path: 'test-results/restore-confirm.png' });
  await page.getByRole('button', { name: '回退代码', exact: true }).click();
  expect(await page.evaluate(() => window.__messages.at(-1))).toEqual({ type: 'rewindCode', id: 'u1' });
  await branchButton.first().click(); await page.getByRole('button', { name: /回退代码并分叉/ }).click();
  await page.getByRole('button', { name: '返回', exact: true }).click(); await page.getByRole('button', { name: /回退代码并分叉/ }).click();
  await page.getByRole('button', { name: '回退并分叉', exact: true }).click();
  expect(await page.evaluate(() => window.__messages.at(-1))).toEqual({ type: 'fork', restore: true, id: 'u1' });
});
