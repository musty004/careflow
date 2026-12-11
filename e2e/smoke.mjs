import { chromium } from 'playwright';
const base = process.env.BASE || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.goto(base + '/#/');
await page.waitForSelector('h1');
await page.screenshot({ path: 'shots/landing.png', fullPage: true });
for (const [path, name] of [['/clinic', 'dashboard'], ['/join', 'join'], ['/clinic/analytics', 'analytics'], ['/simulator', 'sim'], ['/help', 'help']]) {
  await page.goto(`${base}/#${path}`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `shots/${name}.png`, fullPage: true });
}
console.log('console problems:', errors.length ? errors : 'none');
await browser.close();
