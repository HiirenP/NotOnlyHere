'use client';

import { useSearchParams } from 'next/navigation';
import { AppLink } from '@/components/AppLink';
import { usePrefixedPath } from '@/components/PathPrefixProvider';

const DEMO_EMAIL = 'demo@notonlyhere.local';
const DEMO_PASSWORD = 'Demo1234!';

const fieldClass =
  'w-full text-sm px-4 py-3 bg-[#f5f6f8] border border-[#e8eaed] rounded-xl text-[#14191e] placeholder:text-[#a1a5b3] focus:outline-none focus:border-[#0f6fec] focus:ring-2 focus:ring-[#0f6fec]/10';
const outlineBtnClass =
  'w-full py-3 px-4 rounded-xl text-sm font-semibold bg-white border border-[#e8eaed] text-[#14191e] hover:bg-[#f5f6f8] transition-colors';

export function LoginForm({ demoLoginEnabled = false }: { demoLoginEnabled?: boolean }) {
  const searchParams = useSearchParams();
  const returnTo = searchParams.get('returnTo') ?? '/app';
  const errorCode = searchParams.get('error');
  const error =
    errorCode === 'invalid'
      ? 'Invalid email or password.'
      : errorCode === 'oauth_not_configured'
        ? 'Google or Apple sign-in is not configured yet.'
        : errorCode === 'oauth_failed'
          ? 'Social sign-in failed. Try again or use email.'
          : errorCode === 'oauth_state_invalid'
            ? 'Social sign-in expired. Please try again.'
            : errorCode === 'oauth_apple_keys_required'
              ? 'Apple sign-in needs Apple team and key credentials.'
              : '';
  const loginAction = usePrefixedPath('/api/auth/login');
  const googleOAuthHref = usePrefixedPath('/api/auth/oauth/google');
  const appleOAuthHref = usePrefixedPath('/api/auth/oauth/apple');
  const memberDevLogin = usePrefixedPath('/api/dev-login');
  const adminDevLogin = usePrefixedPath('/api/dev-login?role=admin');

  return (
    <div className="w-full max-w-md bg-white border border-[#e8eaed] rounded-2xl shadow-[0_8px_30px_rgba(20,25,30,0.08)] p-8 sm:p-10">
      <div className="mb-7">
        <h1 className="text-2xl sm:text-[28px] font-bold text-[#14191e] tracking-tight">Welcome back</h1>
        <p className="text-sm text-[#676a79] mt-2">Sign in to your community account</p>
      </div>

      {demoLoginEnabled ? (
        <div className="mb-5 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <form action={memberDevLogin} method="POST">
              <button type="submit" className={outlineBtnClass}>
                Demo member
              </button>
            </form>
            <form action={adminDevLogin} method="POST">
              <button type="submit" className={outlineBtnClass}>
                Demo admin
              </button>
            </form>
          </div>
          <p className="text-[11px] text-center text-[#a1a5b3]">Local one-click login</p>
        </div>
      ) : null}

      <form action={loginAction} method="POST" className="space-y-4">
        <input type="hidden" name="returnTo" value={returnTo} />

        <div>
          <label htmlFor="login-email" className="block text-sm font-semibold text-[#14191e] mb-2">
            Email or username
          </label>
          <input
            id="login-email"
            name="email"
            autoComplete="username"
            required
            defaultValue={demoLoginEnabled ? DEMO_EMAIL : undefined}
            placeholder="you@example.com"
            className={fieldClass}
          />
        </div>

        <div>
          <label htmlFor="login-password" className="block text-sm font-semibold text-[#14191e] mb-2">
            Password
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            defaultValue={demoLoginEnabled ? DEMO_PASSWORD : undefined}
            placeholder="••••••••"
            className={fieldClass}
          />
        </div>

        {error ? (
          <p className="text-xs text-[#d6293e]" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end">
          <AppLink href="/forgot-password" className="text-sm font-semibold text-[#0f6fec] hover:underline">
            Forgot password?
          </AppLink>
        </div>

        <button
          type="submit"
          className="w-full py-3 px-4 rounded-xl text-sm font-bold bg-[#0f6fec] hover:bg-[#0d5ed4] text-white transition-colors"
        >
          Sign In
        </button>
      </form>

      <div className="flex items-center gap-3 my-6">
        <div className="flex-1 h-px bg-[#e8eaed]" />
        <span className="text-xs text-[#a1a5b3]">or</span>
        <div className="flex-1 h-px bg-[#e8eaed]" />
      </div>

      <div className="space-y-3">
        <a href={googleOAuthHref} className="block">
          <span className={`${outlineBtnClass} inline-flex items-center justify-center gap-2`}>
            <GoogleIcon />
            Continue with Google
          </span>
        </a>
        <a href={appleOAuthHref} className="block">
          <span className={`${outlineBtnClass} inline-flex items-center justify-center gap-2`}>
            <AppleIcon />
            Continue with Apple
          </span>
        </a>
      </div>

      <p className="text-sm text-center text-[#676a79] mt-7">
        New here?{' '}
        <AppLink href="/register" className="font-semibold text-[#0f6fec] hover:underline">
          Create account
        </AppLink>
      </p>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.6h5.1c-.2 1.2-1.5 3.6-5.1 3.6-3.1 0-5.6-2.5-5.6-5.6S8.9 6.2 12 6.2c1.8 0 3 .7 3.7 1.4l2.5-2.4C16.7 3.7 14.6 2.8 12 2.8 6.9 2.8 2.8 6.9 2.8 12S6.9 21.2 12 21.2c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.7H12z"
      />
    </svg>
  );
}

function AppleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M16.4 12.7c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.1.8-.7 0-1.7-.7-2.8-.7-1.4 0-2.8.9-3.5 2.2-1.5 2.6-.4 6.5 1.1 8.6.7 1 1.6 2.2 2.7 2.1 1.1 0 1.5-.7 2.8-.7s1.7.7 2.8.7c1.2 0 1.9-1 2.6-2 .8-1.2 1.1-2.3 1.1-2.4-.02-.01-2.2-.8-2.2-3.5zM14.3 6.5c.6-.7 1-1.7.9-2.7-1 .1-2.1.6-2.7 1.4-.6.7-1.1 1.7-.9 2.7 1.1.1 2.1-.5 2.7-1.4z" />
    </svg>
  );
}
