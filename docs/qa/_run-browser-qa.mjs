/**
 * Local browser QA against http://localhost:3000. Seeded accounts only.
 */
import { chromium } from 'playwright';

const BASE = process.env.WEB_URL ?? 'http://localhost:3000';
const PASSWORD = 'Demo1234!';
const results = [];

function rec(id, name, status, detail) {
  results.push({ id, name, status, detail: String(detail ?? '') });
  console.log(`${status}: ${id} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function login(page, email) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.getByLabel(/email or username/i).fill(email);
  await page.getByLabel(/^password$/i).fill(PASSWORD);
  await Promise.all([
    page.waitForURL(/\/(app|admin)/, { timeout: 20000 }),
    page.getByRole('button', { name: /sign in|log in/i }).click(),
  ]);
}

async function pageCheck(page, id, path, { mustStayAuthed = true, expectText } = {}) {
  const started = Date.now();
  const response = await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle', timeout: 30000 });
  const status = response?.status() ?? 0;
  const url = page.url();
  const body = await page.locator('body').innerText().catch(() => '');
  const ms = Date.now() - started;
  if (mustStayAuthed && url.includes('/login')) {
    rec(id, `Load ${path}`, 'FAIL', `bounced to login ${ms}ms`);
    return { status, url, body, ms };
  }
  if (status >= 500) {
    rec(id, `Load ${path}`, 'FAIL', `HTTP ${status} ${ms}ms`);
    return { status, url, body, ms };
  }
  if (expectText && !expectText.test(body)) {
    rec(id, `Load ${path}`, 'FAIL', `missing ${expectText} HTTP ${status} ${ms}ms url=${url}`);
    return { status, url, body, ms };
  }
  rec(id, `Load ${path}`, 'PASS', `HTTP ${status} ${ms}ms url=${url}`);
  return { status, url, body, ms };
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  try {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    rec('UI-001', 'Marketing home', 'PASS', page.url());

    await page.goto(`${BASE}/blog`, { waitUntil: 'networkidle' });
    rec('UI-002', 'Public blog', page.url().includes('/login') ? 'FAIL' : 'PASS', page.url());

    await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
    rec('UI-003', 'Register page', (await page.getByText(/Join NotOnlyHere/i).count()) ? 'PASS' : 'FAIL', page.url());

    await login(page, 'demo@notonlyhere.local');
    rec('UI-004', 'Member form login', /\/app/.test(page.url()) ? 'PASS' : 'FAIL', page.url());

    const memberRoutes = [
      ['UI-010', '/app', /feed|home|welcome|share|circle/i],
      ['UI-011', '/app/feed', /share your thoughts|feed/i],
      ['UI-012', '/app/composer', /publish|post/i],
      ['UI-013', '/app/search', /search/i],
      ['UI-014', '/app/saved', /saved|bookmark/i],
      ['UI-015', '/app/circles', /circle|anxiety/i],
      ['UI-016', '/app/connections', /connection/i],
      ['UI-017', '/app/messages', /message/i],
      ['UI-018', '/app/notifications', /notification/i],
      ['UI-019', '/app/invite', /invite/i],
      ['UI-020', '/app/ava', /ava/i],
      ['UI-021', '/app/mood', /feeling|mood/i],
      ['UI-022', '/app/wellness', /wellness|trend|mood/i],
      ['UI-023', '/app/events', /event/i],
      ['UI-024', '/app/resources', /resource/i],
      ['UI-025', '/app/explore', /explore|circle/i],
      ['UI-026', '/app/stories/new', /story|moment/i],
      ['UI-027', '/app/profile', /profile|alex|morgan/i],
      ['UI-028', '/app/profile/edit', /profile|display/i],
      ['UI-029', '/app/settings', /settings|profile/i],
      ['UI-030', '/app/settings/profile', /profile/i],
      ['UI-031', '/app/settings/security', /password|security/i],
      ['UI-032', '/app/settings/sessions', /session/i],
      ['UI-033', '/app/settings/connections', /connection/i],
      ['UI-034', '/app/settings/blocked', /block/i],
      ['UI-035', '/app/settings/reports', /report/i],
      ['UI-036', '/app/settings/ava', /ava/i],
      ['UI-037', '/app/settings/data', /export|data/i],
      ['UI-038', '/app/settings/delete', /delete/i],
    ];

    for (const [id, path, expectText] of memberRoutes) {
      await pageCheck(page, id, path, { expectText });
    }

    // XSS render check: stored script/img payload should appear as text, not execute
    await page.goto(`${BASE}/app/feed`, { waitUntil: 'networkidle' });
    const feedText = await page.locator('body').innerText();
    const xssExecuted = await page.evaluate(() => Boolean(window.__xss));
    rec(
      'UI-040',
      'Feed does not execute stored XSS',
      xssExecuted ? 'FAIL' : 'PASS',
      feedText.includes('<script>alert(1)</script>') || feedText.includes('<img src=x')
        ? 'payload visible as text'
        : 'payload not on first feed page',
    );

    const adminDenied = await page.goto(`${BASE}/admin`, { waitUntil: 'networkidle' });
    rec(
      'UI-041',
      'Member cannot open /admin',
      page.url().includes('/admin') ? 'FAIL' : 'PASS',
      `${adminDenied?.status()} ${page.url()}`,
    );

    await context.clearCookies();
    await login(page, 'admin@notonlyhere.local');
    rec('UI-050', 'Admin form login', /\/(app|admin)/.test(page.url()) ? 'PASS' : 'FAIL', page.url());

    const adminRoutes = [
      ['UI-051', '/admin', /dashboard|member|safety|overview/i],
      ['UI-052', '/admin/analytics', /analytic/i],
      ['UI-053', '/admin/users', /user|member/i],
      ['UI-054', '/admin/users/detail', /user|detail|select/i],
      ['UI-055', '/admin/roles', /role/i],
      ['UI-056', '/admin/circles', /circle/i],
      ['UI-057', '/admin/safety', /safety|flag|report/i],
      ['UI-058', '/admin/content', /content|blog|event|resource/i],
      ['UI-059', '/admin/donations', /donation/i],
      ['UI-060', '/admin/broadcasts', /broadcast/i],
      ['UI-061', '/admin/migration', /migration|redirect/i],
      ['UI-062', '/admin/audit', /audit/i],
    ];
    for (const [id, path, expectText] of adminRoutes) {
      await pageCheck(page, id, path, { expectText });
    }

    // Responsive member feed
    await context.clearCookies();
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, 'demo@notonlyhere.local');
    const mobile = await pageCheck(page, 'UI-070', '/app/feed', { expectText: /share your thoughts|feed|home/i });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
    rec('UI-071', 'Mobile feed no horizontal overflow', overflow ? 'FAIL' : 'PASS', `scrollWidth check after ${mobile.ms}ms`);

    rec(
      'UI-080',
      'Browser console/page errors during QA crawl',
      consoleErrors.length ? 'INFO' : 'PASS',
      consoleErrors.slice(0, 8).join(' | ') || 'none',
    );
  } catch (err) {
    rec('UI-999', 'Browser QA aborted', 'FAIL', err instanceof Error ? err.message : String(err));
  } finally {
    await browser.close();
  }

  const summary = {
    total: results.length,
    pass: results.filter((r) => r.status === 'PASS').length,
    fail: results.filter((r) => r.status === 'FAIL').length,
    info: results.filter((r) => r.status === 'INFO').length,
    results,
  };
  console.log(JSON.stringify({ total: summary.total, pass: summary.pass, fail: summary.fail, info: summary.info }));
}

run();
