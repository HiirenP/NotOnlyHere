'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Button, Input } from '@notonlyhere/ui';

function passwordStrength(password: string) {
  const checks = {
    length: password.length >= 8,
    number: /[0-9]/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password),
    upper: /[A-Z]/.test(password),
  };
  const score = Object.values(checks).filter(Boolean).length;
  const label =
    score <= 1 ? 'Weak' : score === 2 ? 'Fair' : score === 3 ? 'Good' : 'Strong';
  const color =
    score <= 1 ? 'bg-[#d6293e]' : score === 2 ? 'bg-[#f7c32e]' : score === 3 ? 'bg-[#0f6fec]' : 'bg-[#0cbc87]';
  return { checks, score, label, color };
}

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const refCode = searchParams.get('ref');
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

    setLoading(true);
    setError('');

    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        ...form,
        ...(refCode ? { referralCode: refCode } : {}),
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
    <div className="w-full max-w-lg surface-card p-8 md:p-10 animate-fade-up">
      <div className="text-center mb-8">
        <h1 className="font-display text-3xl uppercase mb-3">
          Join <span className="gradient-text">NotOnlyHere</span>
        </h1>
        <p className="font-mono text-sm text-foreground-600">A peer-support community for people 16 and older.</p>
      </div>

      {refCode && (
        <div className="mb-4 p-3 rounded-xl bg-[#0cbc87]/10 border border-[#0cbc87]/20">
          <p className="font-mono text-xs font-bold text-[#087f60] uppercase tracking-wide">You were invited</p>
          <p className="font-mono text-sm text-foreground-600 mt-1">
            <strong>@{refCode}</strong> invited you to find your Circle here.
          </p>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <Input label="Display name" value={form.displayName} onChange={(e) => update('displayName', e.target.value)} />
        <div>
          <Input
            label="Username"
            value={form.username}
            onChange={(e) => update('username', e.target.value)}
            placeholder="yourname"
            hint={usernameHint}
          />
          {usernameStatus === 'available' ? (
            <p className="mt-1 font-mono text-[11px] text-[#0cbc87]">Available</p>
          ) : null}
          {usernameStatus === 'taken' ? (
            <p className="mt-1 font-mono text-[11px] text-[#d6293e]">Taken</p>
          ) : null}
        </div>
        <Input label="Email" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} />
        <div>
          <Input
            label="Password"
            type="password"
            value={form.password}
            onChange={(e) => update('password', e.target.value)}
            hint="At least 8 characters with a number and symbol"
          />
          {form.password ? (
            <div className="mt-2 space-y-1.5">
              <div className="h-1.5 rounded-full bg-[#e8eaed] overflow-hidden">
                <div
                  className={`h-full transition-all ${strength.color}`}
                  style={{ width: `${(strength.score / 4) * 100}%` }}
                />
              </div>
              <p className="font-mono text-[11px] text-foreground-600">
                Strength: <span className="font-semibold">{strength.label}</span>
              </p>
              <ul className="font-mono text-[11px] text-foreground-500 space-y-0.5">
                <li className={strength.checks.length ? 'text-[#0cbc87]' : ''}>8+ characters</li>
                <li className={strength.checks.number ? 'text-[#0cbc87]' : ''}>Contains a number</li>
                <li className={strength.checks.symbol ? 'text-[#0cbc87]' : ''}>Contains a symbol</li>
              </ul>
            </div>
          ) : null}
        </div>

        <label className="flex items-start gap-3 font-mono text-xs text-foreground-600">
          <input type="checkbox" checked={form.ageConfirmed} onChange={(e) => update('ageConfirmed', e.target.checked)} className="mt-1" />
          I confirm I am 16 or older
        </label>
        <label className="flex items-start gap-3 font-mono text-xs text-foreground-600">
          <input type="checkbox" checked={form.termsAccepted && form.privacyAccepted && form.guidelinesAccepted} onChange={(e) => {
            update('termsAccepted', e.target.checked);
            update('privacyAccepted', e.target.checked);
            update('guidelinesAccepted', e.target.checked);
          }} className="mt-1" />
          I accept the Terms, Privacy Policy, and Community Guidelines
        </label>

        {error && <p className="font-mono text-xs text-red-600" role="alert">{error}</p>}
        <Button fullWidth size="lg" type="submit" disabled={loading || usernameStatus === 'taken' || usernameStatus === 'invalid'}>
          {loading ? 'Creating account...' : 'Create account'}
        </Button>
      </form>

      <p className="font-mono text-xs text-center text-foreground-600 mt-6">
        Already have an account? <Link href="/login" className="gradient-text">Sign in</Link>
      </p>
    </div>
  );
}
