// End-to-end test of the full demo story in a real browser.
// Usage: BASE=http://127.0.0.1:4173 CHROME=/usr/bin/google-chrome node e2e/run.mjs
import { chromium } from 'playwright';
const base = process.env.BASE || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const problems = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
page.on('pageerror', (e) => problems.push(`pageerror ${e.message}`));
let pass = 0; const fails = [];
const ok = (cond, name) => { if (cond) { pass++; console.log('  ok  ', name); } else { fails.push(name); console.log('  FAIL', name); } };
const go = async (hash) => { await page.goto(`${base}/#${hash}`); await page.waitForTimeout(400); };
const text = (sel) => page.locator(sel).first().innerText();

// reset first
await go('/clinic');
await page.getByTestId('demo-tools').click();
await page.getByTestId('reset-demo').click();
await page.getByRole('button', { name: 'Reset demo data' }).last().click();
await page.waitForTimeout(500);
ok(await page.getByText('Demo data reset').count() > 0, 'Reset demo data shows confirmation');

console.log('Landing');
await go('/');
ok((await text('h1')).includes('Less waiting. Better care.'), 'tagline');
for (const n of ['Join a queue', 'Open clinic dashboard', 'Try SMS/USSD simulator']) ok(await page.getByRole('link', { name: n }).first().isVisible(), `button ${n}`);

console.log('Patient joins (validation, then success)');
await go('/join');
await page.getByRole('button', { name: 'Get my ticket' }).click();
ok(await page.locator('#error-summary').isVisible(), 'validation summary shown');
ok((await text('#error-summary')).includes('Choose a service'), 'service error text');
await page.locator('label.choice', { hasText: 'General consultation' }).click();
await page.getByLabel('First name or nickname').fill('Tola');
await page.getByLabel('Phone number').fill('123');
await page.getByRole('button', { name: 'Get my ticket' }).click();
ok((await text('#error-summary')).includes('7 to 15 digits'), 'phone error text');
await page.getByLabel('Phone number').fill('0803 111 2222');
await page.locator('label.choice', { hasText: 'Pregnant patient' }).click();
ok(await page.getByText('Is this an emergency?').isVisible(), 'urgent notice visible');
await page.getByRole('button', { name: 'Get my ticket' }).click();
await page.waitForURL(/#\/ticket\//);
ok((await text('.t-number')).match(/^G-\d{3}$/) !== null, 'ticket number generated');
ok((await text('.ticket')).includes('Estimated wait'), 'ticket shows estimate');
ok((await text('main')).includes('What to do next'), 'what to do next shown');
const ticketUrl = page.url();
const ticketNo = (await text('.t-number')).trim();
await page.getByTestId('check-status').click(); await page.waitForTimeout(400);
ok(await page.getByText('Status updated').count() > 0, 'check status confirms');
await page.reload(); await page.waitForTimeout(500);
ok((await text('.t-number')).trim() === ticketNo, 'ticket survives refresh');

console.log('Staff dashboard');
await go('/clinic');
ok(await page.getByTestId(`row-${ticketNo}`).isVisible(), 'new patient visible to staff');
ok(await page.getByTestId('next-hint').innerText().then((t) => t.includes('Wanjiru')), 'urgent patient is next');
await page.getByTestId('call-next').click(); await page.waitForTimeout(400);
ok(await page.getByText('Called G-016 (Wanjiru)').count() > 0, 'call next calls the urgent patient');
// complete flow via drawer
await page.getByTestId('row-G-016').click();
await page.getByTestId('drawer-start').click();
await page.waitForTimeout(200);
await page.getByTestId('drawer-complete').click();
await page.waitForTimeout(200);
ok((await text('[data-testid="audit"]')).includes('Marked completed'), 'audit shows completed');
await page.keyboard.press('Escape');
// priority change with confirmation
await page.getByTestId(`row-${ticketNo}`).click();
await page.getByTestId('drawer-priority').click();
const confirmBtn = page.getByRole('button', { name: 'Change priority' }).last();
ok(await confirmBtn.isDisabled(), 'priority change needs a reason');
await page.locator('#pri-to').selectOption('urgent');
await page.locator('#pri-reason').selectOption('Staff assessment at the front desk');
ok(await page.getByText('The queue is recalculated').isVisible(), 'priority preview shown');
await confirmBtn.click();
await page.waitForTimeout(300);
ok((await text('[data-testid="audit"]')).includes('Pregnant patient to Urgent concern'), 'priority change in audit with reason');
ok((await text('[data-testid="audit"]')).includes('Staff assessment'), 'audit includes reason');
await page.keyboard.press('Escape');
// skip with confirmation
await page.getByTestId('row-G-014').click();
await page.getByTestId('drawer-skip').click();
await page.getByRole('button', { name: 'Skip patient' }).last().click();
await page.waitForTimeout(300);
ok(await page.getByText('Skipped or absent (2)').count() > 0, 'skip moves patient to skipped list');
// search + filters
await page.getByLabel('Search by queue number').fill('Obi'); await page.waitForTimeout(250);
ok(await page.getByTestId('row-P-005').isVisible() && await page.getByTestId('row-G-015').count() === 0, 'search filters list');
await page.getByLabel('Search by queue number').fill('zzzz'); await page.waitForTimeout(250);
ok(await page.getByTestId('empty').isVisible(), 'empty state shown');
await page.getByRole('button', { name: 'Clear filters' }).click();
await page.getByRole('button', { name: 'Pharmacy', exact: true }).click();
ok(await page.getByTestId('row-G-015').count() === 0 && await page.getByTestId('row-P-005').isVisible(), 'service filter');
await page.getByRole('button', { name: 'All services' }).click();

console.log('Offline mode');
const before = Number(await text('[data-testid="stat-waiting"]'));
await ctx.setOffline(true);
await page.waitForTimeout(300);
ok((await text('[data-testid="connection-pill"]')).includes('Offline'), 'pill says Offline');
ok(await page.getByTestId('offline-banner').isVisible(), 'offline banner visible');
await page.getByTestId('add-walkin').click();
await page.getByLabel('First name or nickname').fill('Offlina');
await page.getByTestId('walkin-submit').click();
await page.waitForTimeout(300);
ok(await page.getByText('Saved on this device. Waiting to sync.').count() > 0, 'toast: saved on this device');
ok((await text('[data-testid="connection-pill"]')).includes('waiting to sync'), 'pill shows waiting to sync');
ok(await page.getByText('Awaiting sync').first().isVisible(), 'row marked awaiting sync');
await page.getByTestId('call-next').click(); // keep operating
await page.reload().catch(() => {}); // refresh while offline: service worker serves the app
await page.waitForTimeout(800);
ok(await page.getByText('Offlina').first().isVisible(), 'offline change persists after refresh');
await ctx.setOffline(false);
await page.waitForTimeout(4500);
ok((await text('[data-testid="connection-pill"]')).includes('All changes synced'), 'pill says all changes synced');
ok(await page.getByText('Awaiting sync').count() === 0, 'awaiting sync badges cleared');
ok(Number(await text('[data-testid="stat-waiting"]')) >= before, 'queue counts preserved after sync');

console.log('Simulate offline switch');
await page.getByTestId('demo-tools').click();
await page.getByTestId('simulate-offline').check({ force: true });
await page.getByRole('button', { name: 'Done' }).click();
ok((await text('[data-testid="connection-pill"]')).includes('Offline'), 'simulated offline works');
await page.getByTestId('demo-tools').click();
await page.getByTestId('simulate-offline').uncheck({ force: true });
await page.getByRole('button', { name: 'Done' }).click();
await page.waitForTimeout(500);

console.log('SMS/USSD simulator');
await go('/simulator');
ok(await page.getByText('Demo SMS/USSD Simulator').first().isVisible(), 'honest simulator label');
await page.getByTestId('dial').click();
const send = async (v) => { await page.getByTestId('ussd-input').fill(v); await page.getByTestId('ussd-send').click(); await page.waitForTimeout(150); };
await send('1'); await send('1'); await send('1'); await send('1'); await send('Amina'); await send('1');
await page.waitForTimeout(500);
ok((await text('[data-testid="ussd-screen"]')).includes('created'), 'USSD join creates ticket');
await page.getByTestId('tab-sms').click();
ok((await text('[data-testid="sms-msg"]')).includes('estimate'), 'SMS confirmation received (labelled estimate)');
await page.getByRole('tab', { name: /USSD/ }).click();
await page.getByTestId('dial-again').click();
await send('2');
ok((await text('[data-testid="ussd-screen"]')).match(/Position|next/) !== null, 'check position by USSD');
// approaching notice
for (let i = 0; i < 12; i++) {
  const n = await page.getByTestId('sms-msg').count().catch(() => 0);
  await page.getByTestId('advance').click(); await page.waitForTimeout(450);
  await page.getByTestId('tab-sms').click();
  const msgs = await page.getByTestId('sms-msg').allInnerTexts();
  if (msgs.some((m) => m.includes('turn is near'))) break;
}
ok((await page.getByTestId('sms-msg').allInnerTexts()).some((m) => m.includes('turn is near')), 'approaching-turn SMS arrives');
// dashboard sees the SMS patient
await go('/clinic');
ok(await page.getByText('Amina').first().isVisible(), 'SMS patient visible on dashboard');

console.log('Analytics and help');
await go('/clinic/analytics');
ok(Number(await text('[data-testid="an-served"]')) > 5, 'analytics shows served count');
ok(await page.locator('svg.fig').isVisible(), 'trend chart renders');
await page.getByRole('button', { name: 'View as table' }).click();
ok(await page.getByTestId('trend-table').isVisible(), 'table view works');
await go('/help');
ok((await text('main')).includes('does not diagnose'), 'help says no diagnosis');
await go('/nope');
ok((await text('main')).includes('does not exist'), '404 page');
await go('/ticket/missing');
ok((await text('main')).includes('could not find that ticket'), 'missing ticket error state');

console.log('Responsive');
for (const [w, h, name] of [[375, 780, 'mobile'], [820, 1100, 'tablet']]) {
  await page.setViewportSize({ width: w, height: h });
  for (const p of ['/', '/join', '/clinic', '/clinic/analytics', '/simulator', '/help']) {
    await go(p);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(overflow <= 1, `${name} ${p} no horizontal overflow (${overflow})`);
  }
  await go('/clinic'); await page.screenshot({ path: `shots/${name}-dashboard.png`, fullPage: true });
  await go('/simulator'); await page.screenshot({ path: `shots/${name}-sim.png`, fullPage: true });
  await go('/join'); await page.screenshot({ path: `shots/${name}-join.png`, fullPage: true });
}
await page.setViewportSize({ width: 375, height: 780 });
await go('/clinic');
ok(await page.locator('.qcard').first().isVisible(), 'mobile uses cards');

console.log('Keyboard');
await page.setViewportSize({ width: 1280, height: 900 });
await go('/clinic');
await page.locator('tr.row').first().focus();
await page.keyboard.press('Enter');
ok(await page.locator('dialog.drawer[open]').count() === 1, 'Enter opens patient drawer');
await page.keyboard.press('Escape');
ok(await page.locator('dialog.drawer[open]').count() === 0, 'Escape closes drawer');

console.log('Reset');
await page.getByTestId('demo-tools').click();
await page.getByTestId('reset-demo').click();
await page.getByRole('button', { name: 'Reset demo data' }).last().click();
await page.waitForTimeout(600);
ok(await page.getByText('Amina').count() === 0, 'reset removes added patients');

console.log(`\nconsole problems: ${problems.length ? '\n' + [...new Set(problems)].join('\n') : 'none'}`);
console.log(`${pass} passed, ${fails.length} failed`, fails);
await browser.close();
process.exit(fails.length || problems.length ? 1 : 0);
