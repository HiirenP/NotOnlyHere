'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { AppLink } from '@/components/AppLink';

function passwordStrength(password: string) {
  const checks = {
    length: password.length >= 8,
    number: /[0-9]/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
    upper: /[A-Z]/.test(password),
  };
  const score = Object.values(checks).filter(Boolean).length;
  const label = score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong';
  const color =
    score <= 1 ? 'bg-[#d6293e]' : score === 2 ? 'bg-[#f7c32e]' : score === 3 ? 'bg-[#0f6fec]' : 'bg-[#0cbc87]';
  return { checks, score, label, color };
}

const fieldClass =
  'w-full text-sm px-4 py-3 bg-[#f5f6f8] border border-[#e8eaed] rounded-xl text-[#14191e] placeholder:text-[#a1a5b3] focus:outline-none focus:border-[#0f6fec] focus:ring-2 focus:ring-[#0f6fec]/10';

const MARKETING_URL = process.env.NEXT_PUBLIC_MARKETING_URL ?? 'https://notonlyhere.com';

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const refFromQuery = (searchParams.get('ref') ?? '').trim().replace(/^@/, '');
  const [inviteCode, setInviteCode] = useState(refFromQuery);
  const [form, setForm] = useState({
    displayName: '',
    username: '',
    email: '',
    password: '',
    ageConfirmed: false,
    termsAccepted: false,
    privacyAccepted: false,
    guidelinesAccepted: false,
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');

  useEffect(() => {
    if (refFromQuery) setInviteCode(refFromQuery);
  }, [refFromQuery]);

  const strength = useMemo(() => passwordStrength(form.password), [form.password]);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  useEffect(() => {
    const username = form.username.trim().toLowerCase();
    if (!username) {
      setUsernameStatus('idle');
      return;
    }
    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      setUsernameStatus('invalid');
      return;
    }

    setUsernameStatus('checking');
    const timer = setTimeout(() => {
      void fetch(`/api/auth/username-available?username=${encodeURIComponent(username)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data) {
            setUsernameStatus('idle');
            return;
          }
          if (data.available) setUsernameStatus('available');
          else if (data.reason === 'INVALID') setUsernameStatus('invalid');
          else setUsernameStatus('taken');
        })
        .catch(() => setUsernameStatus('idle'));
    }, 350);

    return () => clearTimeout(timer);
  }, [form.username]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (usernameStatus === 'taken' || usernameStatus === 'invalid') {
      setError('Choose an available username (3–30 lowercase letters, numbers, underscore).');
      return;
    }
    if (strength.score < 3 || !strength.checks.length || !strength.checks.number || !strength.checks.symbol) {
      setError('Password must be at least 8 characters with a number and symbol.');
      return;
    }
    if (!form.ageConfirmed) {
      setError('Please confirm you are 16 or older.');
      return;
    }
    if (!form.termsAccepted || !form.privacyAccepted || !form.guidelinesAccepted) {
      setError('Please accept the Terms, Privacy Policy, and Community Guidelines.');
      return;
    }

    setLoading(true);
    setError('');

    const referralCode = inviteCode.trim().replace(/^@/, '').toLowerCase();
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...form,
        ...(referralCode ? { referralCode } : {}),
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data.detail ?? data.message ?? 'Registration failed. Please check your details.');
      setLoading(false);
      return;
    }

    router.push(`/verify-email?email=${encodeURIComponent(form.email)}`);
  }

  const usernameHint =
    usernameStatus === 'checking'
      ? 'Checking availability…'
      : usernameStatus === 'available'
        ? 'Username is available'
        : usernameStatus === 'taken'
          ? 'Username is already taken'
          : usernameStatus === 'invalid'
            ? '3–30 chars: lowercase letters, numbers, underscore'
            : '3–30 chars: lowercase letters, numbers, underscore';

  return (
    <div className="w-full max-w-lg bg-white border border-[#e8eaed] rounded-2xl shadow-[0_8px_30px_rgba(20,25,30,0.08)] p-8 sm:p-10">
      <div className="mb-7">
        <h1 className="text-2xl sm:text-[28px] font-bold text-[#14191e] tracking-tight">Join NotOnlyHere</h1>
        <p className="text-sm text-[#676a79] mt-2">A peer-support community for people 16 and older</p>
      </div>

      {inviteCode.trim() ? (
        <div className="mb-5 p-3 rounded-xl bg-[#0cbc87]/10 border border-[#0cbc87]/20">
          <p className="text-xs font-bold text-[#087f60] uppercase tracking-wide">You were invited</p>
          <p className="text-sm text-[#14191e] mt-1">
            <strong>@{inviteCode.trim().replace(/^@/, '')}</strong> invited you to find your Circle here.
          </p>
        </div>
      ) : null}

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-display" className="block text-sm font-semibold text-[#14191e] mb-2">
              Display name
            </label>
            <input
              id="reg-display"
              className={fieldClass}
              placeholder="Your name"
              value={form.displayName}
              onChange={(e) => update('displayName', e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="reg-username" className="block text-sm font-semibold text-[#14191e] mb-2">
              Username
            </label>
            <input
              id="reg-username"
              className={fieldClass}
              placeholder="@username"
              value={form.username}
              onChange={(e) => update('username', e.target.value)}
              required
            />
            <p
              className={`mt-1.5 text-[11px] ${
                usernameStatus === 'available'
                  ? 'text-[#0cbc87]'
                  : usernameStatus === 'taken' || usernameStatus === 'invalid'
                    ? 'text-[#d6293e]'
                    : 'text-[#a1a5b3]'
              }`}
            >
              {usernameHint}
            </p>
          </div>
        </div>

        <div>
          <label htmlFor="reg-email" className="block text-sm font-semibold text-[#14191e] mb-2">
            Email
          </label>
          <input
            id="reg-email"
            type="email"
            className={fieldClass}
            placeholder="you@example.com"
            value={form.email}
            onChange={(e) => update('email', e.target.value)}
            required
          />
        </div>

        <div>
          <label htmlFor="reg-password" className="block text-sm font-semibold text-[#14191e] mb-2">
            Password
          </label>
          <input
            id="reg-password"
            type="password"
            className={fieldClass}
            placeholder="Min. 8 characters"
            value={form.password}
            onChange={(e) => update('password', e.target.value)}
            required
          />
          {form.password ? (
            <div className="mt-2 space-y-1.5">
              <div className="h-1.5 rounded-full bg-[#e8eaed] overflow-hidden">
                <div className={`h-full transition-all ${strength.color}`} style={{ width: `${(strength.score / 4) * 100}%` }} />
              </div>
              <p className="text-[11px] text-[#676a79]">
                Strength: <span className="font-semibold text-[#14191e]">{strength.label}</span>
              </p>
              <ul className="text-[11px] text-[#a1a5b3] space-y-0.5">
                <li className={strength.checks.length ? 'text-[#0cbc87]' : undefined}>8+ characters</li>
                <li className={strength.checks.number ? 'text-[#0cbc87]' : undefined}>Contains a number</li>
                <li className={strength.checks.symbol ? 'text-[#0cbc87]' : undefined}>Contains a symbol</li>
              </ul>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-[#a1a5b3]">At least 8 characters with a number and symbol</p>
          )}
        </div>

        <div>
          <label htmlFor="reg-invite" className="block text-sm font-semibold text-[#14191e] mb-2">
            Invite code (optional)
          </label>
          <input
            id="reg-invite"
            className={fieldClass}
            placeholder="Friend’s invite code"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            autoComplete="off"
          />
          <p className="mt-1.5 text-[11px] text-[#a1a5b3]">Use a friend’s username if they invited you.</p>
        </div>

        <label className="flex items-start gap-3 text-sm text-[#676a79]">
          <input
            type="checkbox"
            checked={form.ageConfirmed}
            onChange={(e) => update('ageConfirmed', e.target.checked)}
            className="mt-1 rounded border-[#e8eaed]"
          />
          I confirm I am 16 or older
        </label>
        <label className="flex items-start gap-3 text-sm text-[#676a79]">
          <input
            type="checkbox"
            checked={form.termsAccepted && form.privacyAccepted && form.guidelinesAccepted}
            onChange={(e) => {
              update('termsAccepted', e.target.checked);
              update('privacyAccepted', e.target.checked);
              update('guidelinesAccepted', e.target.checked);
            }}
            className="mt-1 rounded border-[#e8eaed]"
          />
          <span>
            I accept the{' '}
            <a href={`${MARKETING_URL}/terms`} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0f6fec] hover:underline">
              Terms
            </a>{' '}
            and{' '}
            <a href={`${MARKETING_URL}/guidelines`} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#0f6fec] hover:underline">
              Community Guidelines
            </a>
          </span>
        </label>

        {error ? (
          <p className="text-xs text-[#d6293e]" role="alert">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={loading || usernameStatus === 'taken' || usernameStatus === 'invalid'}
          className="w-full py-3 px-4 rounded-xl text-sm font-bold bg-[#0f6fec] hover:bg-[#0d5ed4] text-white transition-colors disabled:opacity-50"
        >
          {loading ? 'Creating account…' : 'Create account'}
        </button>
      </form>

      <p className="text-sm text-center text-[#676a79] mt-7">
        Already have an account?{' '}
        <AppLink href="/login" className="font-semibold text-[#0f6fec] hover:underline">
          Sign in
        </AppLink>
      </p>
    </div>
  );
}
