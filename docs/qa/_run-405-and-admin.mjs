import { chromium } from 'playwright';

const BASE = 'http://localhost:3000';

async function login(page, email) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.getByLabel(/email or username/i).fill(email);
  await page.getByLabel(/^password$/i).fill('Demo1234!');
  await Promise.all([
    page.waitForURL(/\/(app|admin)/, { timeout: 20000 }),
    page.getByRole('button', { name: /sign in|log in/i }).click(),
  ]);
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const bad = [];
page.on('response', (res) => {
  if (res.status() >= 400) bad.push(`${res.status()} ${res.request().method()} ${res.url()}`);
});

await login(page, 'demo@notonlyhere.local');
for (const path of ['/app', '/app/feed', '/app/messages', '/app/notifications', '/app/circles', '/app/ava', '/app/resources', '/app/events']) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
}

const resourceButtons = await page.goto(`${BASE}/app/resources`, { waitUntil: 'networkidle' });
const resourceText = await page.locator('body').innerText();

await page.goto(`${BASE}/app/composer`, { waitUntil: 'networkidle' });
const composerBody = `QA composer ${Date.now()}`;
await page.locator('textarea').first().fill(composerBody);
await page.getByRole('button', { name: /publish post/i }).click();
await page.waitForTimeout(1500);
await page.goto(`${BASE}/app/feed`, { waitUntil: 'networkidle' });
const feedAfter = await page.locator('body').innerText();

await page.goto(`${BASE}/app/search`, { waitUntil: 'networkidle' });
const searchBox = page.getByPlaceholder(/search/i).first();
if (await searchBox.count()) {
  await searchBox.fill('mental');
  await page.waitForTimeout(1000);
}
const searchText = await page.locator('body').innerText();

await page.context().clearCookies();
await login(page, 'admin@notonlyhere.local');
await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
const dash = await page.locator('body').innerText();
await page.goto(`${BASE}/admin/users`, { waitUntil: 'networkidle' });
const users = await page.locator('body').innerText();
await page.goto(`${BASE}/admin/safety`, { waitUntil: 'networkidle' });
const safety = await page.locator('body').innerText();

console.log(JSON.stringify({
  httpErrors: [...new Set(bad)],
  resourcesHasPaid: /deep dive|workbook|purchase|paid/i.test(resourceText),
  resourcesSnippet: resourceText.slice(0, 400),
  composerPublished: feedAfter.includes(composerBody),
  searchHasResults: /mental|result|post/i.test(searchText),
  dashboardHasDummy: /lorem|placeholder|dummy|coming soon/i.test(dash),
  dashboardSnippet: dash.slice(0, 500),
  usersHasDemo: /demo@|Demo Updated|member/i.test(users),
  usersSnippet: users.slice(0, 400),
  safetySnippet: safety.slice(0, 400),
}, null, 2));

await browser.close();
