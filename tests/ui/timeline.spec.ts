import { expect, test } from '@playwright/test';

test('the prompt sticks above a long reply and the next turn replaces it', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__snapshot({ items: [
    { id: 'sticky-u1', role: 'user', text: '第一条提问：探索这个项目。', timestamp: 1 },
    { id: 'sticky-a1', role: 'assistant', text: '第一轮长回复。\n\n'.repeat(50), status: 'done' },
    { id: 'sticky-u2', role: 'user', text: '第二条提问：开始实现。', timestamp: 2 },
    { id: 'sticky-a2', role: 'assistant', text: '第二轮长回复。\n\n'.repeat(50), status: 'done' }
  ] }));
  const transcript = page.locator('.transcript');
  const prompts = page.locator('.turn-prompt');
  const readingTop = (await transcript.boundingBox())!.y;
  const points = page.getByRole('navigation', { name: '对话导航' }).getByRole('button');
  await points.first().click();
  await transcript.evaluate(root => { root.scrollTop += 300; });
  await expect.poll(async () => Math.abs((await prompts.first().boundingBox())!.y - readingTop)).toBeLessThan(2);
  await expect(prompts.first().getByText('第一条提问：探索这个项目。')).toBeVisible();
  await points.last().click();
  await transcript.evaluate(root => { root.scrollTop += 300; });
  await expect.poll(async () => Math.abs((await prompts.last().boundingBox())!.y - readingTop)).toBeLessThan(2);
  await expect(points.last()).toHaveAttribute('aria-current', 'location');
  expect((await prompts.first().boundingBox())!.y).toBeLessThan(readingTop);
});

test('timeline joins thinking, replies and tools and distinguishes finished, running, failed and stopped steps', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__snapshot({ running: true, items: [
    { id: 'timeline-u', role: 'user', text: '检查项目并运行命令。', timestamp: 1 },
    { id: 'timeline-a', role: 'assistant', text: '先读取文件，再执行检查。', thinking: '检查入口和依赖。', status: 'done' },
    { id: 'timeline-read', role: 'tool', toolName: 'read', args: { path: 'package.json' }, text: '文件内容', status: 'done' },
    { id: 'timeline-stop', role: 'tool', toolName: 'bash', args: { command: 'stopped' }, text: '用户停止', status: 'stopped' },
    { id: 'timeline-error', role: 'tool', toolName: 'bash', args: { command: 'failed' }, text: '执行失败', status: 'error' },
    { id: 'timeline-run', role: 'tool', toolName: 'bash', args: { command: 'working' }, text: '正在执行', status: 'running' }
  ] }));
  const timeline = page.getByRole('list', { name: '执行过程' });
  await expect(timeline.locator('.timeline-step')).toHaveCount(6);
  await expect(timeline.getByRole('img', { name: '已完成', exact: true })).toHaveCount(3);
  await expect(timeline.getByRole('img', { name: '进行中', exact: true })).toHaveCount(1);
  const markerColor = (status: string) => timeline.locator(`.timeline-step[data-status="${status}"] > .timeline-marker`).first().evaluate(node => getComputedStyle(node).backgroundColor);
  expect(await markerColor('done')).not.toBe(await markerColor('running'));
  expect(await markerColor('done')).not.toBe(await markerColor('error'));
  expect(await markerColor('done')).not.toBe(await markerColor('stopped'));
  const line = await timeline.locator('.timeline-step').nth(1).evaluate(node => getComputedStyle(node, '::before').borderLeftWidth);
  expect(line).toBe('1px');
  await timeline.getByRole('button', { name: /读取\s+package.json/ }).click();
  await expect(timeline.getByText('文件内容', { exact: true })).toBeVisible();
  await page.evaluate(() => window.__snapshot({ running: false, items: window.__state.items.map((item: any) => item.id === 'timeline-run' ? { ...item, status: 'done' } : item) }));
  await expect(timeline.getByRole('img', { name: '已完成', exact: true })).toHaveCount(4);
  await expect(timeline.getByRole('img', { name: '进行中', exact: true })).toHaveCount(0);
});

test('the animated activity stays outside the timeline and disappears when the task stops', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => window.__snapshot({ running: true, activity: '正在思考', items: [
    { id: 'activity-u', role: 'user', text: '继续检查项目。', timestamp: 1 },
    { id: 'activity-a', role: 'assistant', text: '开始检查。', status: 'done' }
  ] }));
  const activity = page.getByRole('status');
  await expect(activity).toHaveText('正在思考');
  expect(await activity.evaluate(node => node.closest('.turn-timeline, .timeline-step'))).toBeNull();
  expect(await activity.evaluate(node => getComputedStyle(node, '::before').content)).toBe('none');
  const bars = activity.locator('.activity-wave > span');
  await expect(bars).toHaveCount(3);
  expect(await bars.first().evaluate(node => node.getAnimations().length)).toBeGreaterThan(0);
  for (const width of [390, 280, 800]) {
    await page.setViewportSize({ width, height: 860 });
    const animationLeft = (await activity.locator('.activity-wave').boundingBox())!.x;
    const markerLeft = (await page.locator('.timeline-marker').last().boundingBox())!.x;
    expect(Math.abs(animationLeft - markerLeft)).toBeLessThan(0.5);
  }
  await page.setViewportSize({ width: 390, height: 860 });
  await page.screenshot({ path: 'test-results/timeline-thinking-alignment.png' });
  const lastStep = page.locator('.timeline-step').last();
  const lineEnd = await lastStep.evaluate(node => {
    const rect = node.getBoundingClientRect();
    return rect.bottom - parseFloat(getComputedStyle(node, '::before').bottom);
  });
  expect(lineEnd).toBeLessThan((await activity.boundingBox())!.y);
  await page.evaluate(() => window.__snapshot({ dialog: { id: 'activity-confirm', method: 'confirm', title: '允许读取？' } }));
  await expect(activity).toHaveText('等待你的确认');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(bars.first()).toHaveCSS('animation-name', 'none');
  await expect(activity).toBeVisible();
  await page.getByRole('button', { name: '停止当前任务' }).click();
  await expect(activity).toHaveCount(0);
  await page.evaluate(() => window.__snapshot({ running: true, dialog: undefined, items: [
    { id: 'activity-new-u', role: 'user', text: '只有提问时也显示动画。', timestamp: 2 }
  ] }));
  await expect(activity).toBeVisible();
  await expect(page.locator('.timeline-marker')).toHaveCount(0);
});

test('errors use one red timeline marker each and no error border in dark, light and narrow layouts', async ({ page }) => {
  for (const [width, theme] of [[390, 'dark'], [390, 'light'], [280, 'dark'], [280, 'light'], [800, 'dark']] as const) {
    await page.setViewportSize({ width, height: 860 });
    await page.goto(`/?theme=${theme}`);
    await page.evaluate(() => window.__snapshot({ items: [
      { id: 'error-u', role: 'user', text: '检查连接错误。', timestamp: 1 },
      { id: 'error-only', role: 'assistant', text: '', error: 'Connection error.', status: 'error' },
      { id: 'error-with-text', role: 'assistant', thinking: '先确认连接。', text: '回复已开始。', error: 'Connection error.\n' + '长错误详情'.repeat(24), status: 'error' }
    ] }));
    const errors = page.locator('.inline-error');
    await expect(errors).toHaveCount(2);
    await expect(page.locator('.timeline-step[data-status="error"]')).toHaveCount(2);
    for (const error of await errors.all()) {
      await expect(error).toHaveCSS('border-left-width', '0px');
      await expect(error).toHaveCSS('padding-left', '0px');
      expect(await error.evaluate(node => node.closest('.timeline-step')!.getAttribute('data-status'))).toBe('error');
    }
    const gaps = await errors.evaluateAll(nodes => nodes.map(node => {
      const marker = node.closest('.timeline-step')!.querySelector('.timeline-marker')!;
      const markerEdge = marker.getBoundingClientRect().right + parseFloat(getComputedStyle(marker).outlineWidth);
      return node.getBoundingClientRect().left - markerEdge;
    }));
    for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(10);
    await expect(errors.first()).toHaveCSS('margin-top', '0px');
    expect(await errors.last().evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/timeline-error-${theme}-${width}.png` });
  }
});

test('timeline lines stay connected across code blocks, headings and expanded details', async ({ page }) => {
  for (const [width, theme] of [[390, 'dark'], [280, 'light']] as const) {
    await page.setViewportSize({ width, height: 860 });
    await page.goto(`/?theme=${theme}`);
    await page.evaluate(() => window.__snapshot({ items: [
      { id: 'line-u', role: 'user', text: '列出文件并解释结果。', timestamp: 1 },
      { id: 'line-tool', role: 'tool', toolName: 'bash', args: { command: 'ls -la' }, text: 'AGENTS.md\ndecompiled/\nfindings-thinkorswim-protocol.md\ntools/', status: 'done' },
      { id: 'line-code', role: 'assistant', text: '```text\nC:/Users/zyscn/Desktop/re\n├── AGENTS.md\n├── decompiled/\n└── tools/\n```', status: 'done' },
      { id: 'line-heading', role: 'assistant', thinking: '检查目录用途。', text: '## 文件说明\n\n> 这些是项目文件。', status: 'done' },
      { id: 'line-notice', role: 'notice', text: '```text\n检查完成。\n```' },
      { id: 'line-error', role: 'assistant', text: '', error: 'Connection error.', status: 'error' }
    ] }));
    const assertContinuous = async () => {
      const segments = await page.locator('.timeline-step').evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect();
        const line = getComputedStyle(node, '::before');
        const marker = node.querySelector('.timeline-marker')!;
        return {
          top: rect.top, bottom: rect.bottom,
          lineStart: rect.top + parseFloat(line.top),
          lineEnd: rect.bottom - parseFloat(line.bottom),
          lineX: rect.left + parseFloat(line.left),
          markerOutline: parseFloat(getComputedStyle(marker).outlineWidth)
        };
      }));
      for (let i = 1; i < segments.length; i++) {
        expect(Math.abs(segments[i].top - segments[i - 1].bottom)).toBeLessThan(0.5);
        expect(Math.abs(segments[i].lineStart - segments[i - 1].lineEnd)).toBeLessThan(0.5);
        expect(segments[i].lineX).toBe(segments[i - 1].lineX);
        expect(segments[i].markerOutline).toBe(0);
      }
    };
    await assertContinuous();
    await page.screenshot({ path: `test-results/timeline-continuous-collapsed-${theme}-${width}.png` });
    await page.getByRole('button', { name: /运行命令\s+ls -la/ }).click();
    await page.locator('.thinking > summary').click();
    await expect(page.getByText('检查目录用途。', { exact: true })).toBeVisible();
    await assertContinuous();
    await page.screenshot({ path: `test-results/timeline-continuous-${theme}-${width}.png` });
  }
});
