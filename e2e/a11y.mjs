import { chromium } from 'playwright';
import fs from 'node:fs';
const axe = fs.readFileSync('node_modules/axe-core/axe.min.js', 'utf8');
const base = process.env.BASE || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
let total = 0;
for (const p of ['/', '/join', '/clinic', '/clinic/analytics', '/simulator', '/help']) {
  await page.goto(`${base}/#${p}`); await page.waitForTimeout(700);
  await page.evaluate(axe);
  const r = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice'] }));
  console.log(p, r.violations.length ? r.violations.map((v) => `${v.id}(${v.nodes.length}): ${v.nodes[0].target}`) : 'no violations');
  total += r.violations.length;
}
await browser.close(); process.exit(total ? 1 : 0);
