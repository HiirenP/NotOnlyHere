/**
 * Auth + onboarding browser checks against the real Next app.
 * Run with web + API up: `node apps/web/test/auth-onboarding.browser.spec.mjs`
 * Full case list: apps/web/test/AUTH_ONBOARDING_TEST_PLAN.md
 */
import { chromium } from 'playwright';

const BASE = process.env.WEB_URL ?? 'http://localhost:3000';
const EMAIL = 'demo@notonlyhere.local';
const PASSWORD = 'Demo1234!';

const failures = [];
const passes = [];

function pass(msg) {
  passes.push(msg);
  console.log(`PASS: ${msg}`);
}

function fail(msg, err) {
  const detail = err instanceof Error ? err.message : String(err ?? '');
  failures.push({ msg, detail });
  console.error(`FAIL: ${msg}${detail ? ` — ${detail}` : ''}`);
}

async function expectText(page, pattern, label) {
  const body = await page.locator('body').innerText();
  if (pattern.test(body)) pass(label);
  else fail(label, `Pattern ${pattern} not found`);
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    // --- Register ---
    await page.goto(`${BASE}/register`, { waitUntil: 'networkidle' });
    await expectText(page, /Join NotOnlyHere/i, 'REG-001 title');
    await expectText(page, /Invite code \(optional\)/i, 'REG-001 invite field');
    await expectText(page, /I confirm I am 16 or older/i, 'REG-003 age checkbox');
    await expectText(page, /Community Guidelines/i, 'REG-003 guidelines');

    const username = page.getByLabel(/^Username$/i);
    const usernameCheck = page.waitForResponse(
      (res) => res.url().includes('/api/auth/username-available') && res.ok(),
      { timeout: 10000 },
    );
    await username.fill('demo');
    await usernameCheck.catch(() => null);
    await page.getByText(/Username is already taken/i).waitFor({ timeout: 5000 }).catch(() => null);
    await expectText(page, /already taken|Username is already taken/i, 'REG-012 taken username hint');

    await page.goto(`${BASE}/register?ref=demo`, { waitUntil: 'networkidle' });
    await expectText(page, /You were invited/i, 'REG-002 invited banner');
    await expectText(page, /@\s*demo/i, 'REG-002 shows @demo');
    const inviteValue = await page.locator('#reg-invite').inputValue();
    if (inviteValue === 'demo') pass('REG-002 invite prefilled from ?ref=');
    else fail('REG-002 invite prefilled from ?ref=', inviteValue);

    // --- Verify email (pending state) ---
    await page.goto(`${BASE}/verify-email?email=test@example.com`, { waitUntil: 'networkidle' });
    await expectText(page, /Check your email/i, 'VER-001 title');
    await expectText(page, /test@example\.com/i, 'VER-001 shows email');
    await expectText(page, /24 hours/i, 'VER-001 expiry copy');
    const resend = page.getByRole('button', { name: /Resend email/i });
    if (await resend.isEnabled()) pass('VER-001 resend enabled with email');
    else fail('VER-001 resend enabled with email');

    await page.goto(`${BASE}/verify-email`, { waitUntil: 'networkidle' });
    if (await page.getByRole('button', { name: /Resend email/i }).isDisabled()) {
      pass('VER-002 resend disabled without email');
    } else {
      fail('VER-002 resend disabled without email');
    }

    await page.goto(`${BASE}/verify-email?token=invalid-token-for-test`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await expectText(page, /invalid|expired|Verification failed/i, 'VER-005 invalid token');

    // --- Forgot password ---
    await page.goto(`${BASE}/forgot-password`, { waitUntil: 'networkidle' });
    await expectText(page, /Reset password/i, 'FPW-001 title');
    await page.locator('#forgot-email').fill('nobody-known@example.com');
    const forgotResponse = page.waitForResponse(
      (res) => res.url().includes('/api/auth/forgot-password') && res.request().method() === 'POST',
      { timeout: 15000 },
    );
    await page.getByRole('button', { name: /Send reset link/i }).click();
    await forgotResponse.catch(() => null);
    await page.waitForTimeout(300);
    await expectText(page, /If an account exists/i, 'FPW-003 anti-enumeration copy');

    await page.goto(`${BASE}/reset-password`, { waitUntil: 'networkidle' });
    await expectText(page, /invalid/i, 'RPW-001 missing token');

    // --- Login → onboarding gate behavior for demo ---
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.getByLabel(/email or username/i).fill(EMAIL);
    await page.getByLabel(/^password$/i).fill(PASSWORD);
    await Promise.all([
      page.waitForURL(/\/app(\/|$)/, { timeout: 20000 }),
      page.getByRole('button', { name: /sign in|log in/i }).click(),
    ]);
    pass(`Logged in → ${page.url()}`);

    // If demo already completed onboarding, GATE-003 should send feed visitors away from wizard.
    await page.goto(`${BASE}/app/onboarding`, { waitUntil: 'networkidle' });
    const onboardingUrl = page.url();
    if (/\/app\/onboarding/.test(onboardingUrl)) {
      await expectText(page, /You belong here|Welcome,/i, 'ONB-001 welcome content');
      await expectText(page, /Skip for now/i, 'ONB-010 skip control present');

      const begin = page.getByRole('button', { name: /Let’s begin|Let's begin/i });
      if (await begin.count()) {
        await begin.click();
        await expectText(page, /Choose three Circles/i, 'ONB-002 circles step');
        await expectText(page, /calm place when your mind|village you wish|doesn’t rush|Work Stress Circle/i, 'ONB-002 identity lines');

        const continueBtn = page.getByRole('button', { name: /^Continue$/i });
        if (await continueBtn.isDisabled()) pass('ONB-003 continue disabled before 3 selections');
        else fail('ONB-003 continue disabled before 3 selections');

        const circleButtons = page.locator('main button').filter({ hasText: /members/i });
        const count = await circleButtons.count();
        for (let i = 0; i < Math.min(3, count); i += 1) {
          await circleButtons.nth(i).click();
        }
        if (await continueBtn.isEnabled()) pass('ONB-004 continue enabled after 3 selections');
        else fail('ONB-004 continue enabled after 3 selections');

        await continueBtn.click();
        await expectText(page, /How are you feeling today/i, 'ONB-005 check-in step');
        await expectText(page, /private and never shown/i, 'ONB-005 privacy shield');

        const moodContinue = page.getByRole('button', { name: /^Continue$/i });
        if (await moodContinue.isDisabled()) pass('ONB-006 continue disabled without mood');
        else fail('ONB-006 continue disabled without mood');

        await page.getByRole('button', { name: /Hopeful/i }).click();
        await moodContinue.click();
        await expectText(page, /Supportive conversation|Meet Ava/i, 'ONB-007 Ava step');

        await page.getByRole('button', { name: /Finish setup/i }).click();
        await page.waitForTimeout(1200);
        await expectText(page, /Now you're ready|Now you’re ready/i, 'ONB-009 ready step');
        await page.getByRole('link', { name: /Enter your community/i }).click();
        await page.waitForURL(/\/app\/feed/, { timeout: 15000 });
        pass('ONB-012 entered feed after finish');
      } else {
        pass('Onboarding already past welcome (partial run)');
      }
    } else if (/\/app\/feed/.test(onboardingUrl)) {
      pass('GATE-003 completed user redirected from onboarding to feed');
    } else {
      fail('Unexpected onboarding gate redirect', onboardingUrl);
    }

    // Logged-out gate
    await context.clearCookies();
    await page.goto(`${BASE}/app/onboarding`, { waitUntil: 'networkidle' });
    if (page.url().includes('/login')) pass('GATE-004 logged-out onboarding → login');
    else fail('GATE-004 logged-out onboarding → login', page.url());
  } catch (err) {
    fail('Unhandled auth-onboarding suite error', err);
  } finally {
    await browser.close();
  }

  console.log(`\n${passes.length} passed, ${failures.length} failed`);
  if (failures.length) {
    for (const f of failures) console.error(` - ${f.msg}${f.detail ? `: ${f.detail}` : ''}`);
    process.exit(1);
  }
}

run();
