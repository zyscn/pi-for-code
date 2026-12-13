import { expect, test } from '@playwright/test';

test('conversation dots restore with history, jump without changing the session, and keep old turns visible during streaming', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: '对话导航' })).toHaveCount(0);
  await page.evaluate(() => window.__snapshot({ sessionId: 'restored-session', items: Array.from({ length: 6 }, (_, index) => [
    { id: `nav-u${index}`, role: 'user', text: `历史提问 ${index + 1}`, timestamp: index + 1 },
    { id: `nav-a${index}`, role: 'assistant', text: `第 ${index + 1} 轮回复。\n\n${'用于检查历史定位和实时阅读位置。\n\n'.repeat(12)}`, status: 'done' }
  ]).flat() }));
  const navigation = page.getByRole('navigation', { name: '对话导航' });
  const points = navigation.getByRole('button');
  await expect(points).toHaveCount(6);
  await expect(points.last()).toHaveAttribute('aria-current', 'location');
  await points.nth(1).hover();
  await expect(page.getByRole('tooltip')).toContainText('历史提问 2');
  const sentBeforeJump = await page.evaluate(() => window.__messages.length);
  await points.nth(1).click();
  await expect(points.nth(1)).toHaveAttribute('aria-current', 'location');
  expect(await page.evaluate(() => window.__messages.length)).toBe(sentBeforeJump);
  const at = await page.locator('.transcript').boundingBox();
  expect((await page.locator('[id="turn-nav-u1"]').boundingBox())!.y - at!.y).toBeCloseTo(16, 0);
  const readingTop = await page.locator('.transcript').evaluate(node => node.scrollTop);
  await page.evaluate(() => window.__snapshot({ running: true, items: [...window.__state.items, { id: 'nav-stream', role: 'assistant', text: '继续产生回复。\n\n'.repeat(30), status: 'running' }] }));
  await expect(page.locator('.activity')).toBeVisible();
  await expect.poll(() => page.locator('.transcript').evaluate(node => node.scrollTop)).toBe(readingTop);
  await points.nth(1).focus(); await points.nth(1).press('ArrowDown');
  await expect(points.nth(2)).toBeFocused(); await points.nth(2).press('Enter');
  await expect(points.nth(2)).toHaveAttribute('aria-current', 'location');
  await page.getByRole('button', { name: '滚动到最新消息' }).click();
  await expect(points.last()).toHaveAttribute('aria-current', 'location');
  await page.evaluate(() => window.__snapshot({ running: false }));
  await page.getByRole('button', { name: '新建会话', exact: true }).click();
  await expect(navigation).toHaveCount(0);
});

test('long conversation navigation stays inside narrow and light sidebars', async ({ page }) => {
  for (const [width, theme] of [[280, 'dark'], [390, 'light']] as const) {
    await page.setViewportSize({ width, height: 650 }); await page.goto(`/?theme=${theme}`);
    await page.evaluate(() => window.__snapshot({ items: Array.from({ length: 50 }, (_, index) => [
      { id: `long-u${index}`, role: 'user', text: `第 ${index + 1} 条历史问题，${'用于查看完整预览。'.repeat(60)}`, timestamp: index },
      { id: `long-a${index}`, role: 'assistant', text: '历史回复。', status: 'done' }
    ]).flat() }));
    const navigation = page.getByRole('navigation', { name: '对话导航' });
    await expect(navigation.getByRole('button')).toHaveCount(50);
    const last = navigation.getByRole('button').last(); await last.focus(); await last.press('Home');
    const first = navigation.getByRole('button').first(); await expect(first).toBeFocused(); await first.hover();
    const preview = page.getByRole('tooltip'); await expect(preview).toBeVisible();
    const bounds = (await preview.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0); expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.getByRole('textbox', { name: '发送消息给 Pi' })).toBeVisible();
    await page.screenshot({ path: `test-results/conversation-navigation-${theme}-${width}.png` });
  }
});
