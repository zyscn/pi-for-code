import { chromium } from '@playwright/test';
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 128, height: 128 }, deviceScaleFactor: 1 });
  await page.setContent('<style>html,body{margin:0;background:transparent}svg{display:block}</style><svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128"><rect x="4" y="4" width="120" height="120" rx="30" fill="#d08a70"/><path d="M32 43h68M48 43v44c0 11-5 15-11 15M84 43v47c0 11 9 11 14 4" fill="none" stroke="#27211e" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  await page.screenshot({ path: 'media/icon.png', omitBackground: true });
} finally { await browser.close(); }
