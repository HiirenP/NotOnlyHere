'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppLink } from '@/components/AppLink';
import { AuthPageShell } from '@/components/auth/AuthPageShell';

const fieldClass =
  'w-full text-sm px-4 py-3 bg-[#f5f6f8] border border-[#e8eaed] rounded-xl text-[#14191e] placeholder:text-[#a1a5b3] focus:outline-none focus:border-[#0f6fec] focus:ring-2 focus:ring-[#0f6fec]/10';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const response = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data.detail ?? data.message ?? 'Reset failed.');
      return;
    }
    setDone(true);
  }

  if (!token) {
    return <p className="text-sm text-[#676a79]">This reset link is invalid.</p>;
  }

  if (done) {
    return (
      <div>
        <p className="text-sm text-[#676a79] mb-6 leading-relaxed">
          Your password was updated. Sign in with your new password.
        </p>
        <AppLink
          href="/login"
          className="inline-flex w-full items-center justify-center py-3 px-4 rounded-xl text-sm font-bold bg-[#0f6fec] hover:bg-[#0d5ed4] text-white transition-colors"
        >
          Sign in
        </AppLink>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label htmlFor="reset-password" className="block text-sm font-semibold text-[#14191e] mb-2">
          New password
        </label>
        <input
          id="reset-password"
          type="password"
          required
          className={fieldClass}
          placeholder="Min. 8 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      {error ? (
        <p className="text-xs text-[#d6293e]" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        className="w-full py-3 px-4 rounded-xl text-sm font-bold bg-[#0f6fec] hover:bg-[#0d5ed4] text-white transition-colors"
      >
        Update password
      </button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthPageShell>
      <div className="w-full max-w-md bg-white border border-[#e8eaed] rounded-2xl shadow-[0_8px_30px_rgba(20,25,30,0.08)] p-8 sm:p-10">
        <h1 className="text-2xl sm:text-[28px] font-bold text-[#14191e] tracking-tight mb-2">Choose a new password</h1>
        <p className="text-sm text-[#676a79] mb-6">Pick something strong that only you know.</p>
        <Suspense fallback={<div className="text-sm text-[#676a79]">Loading…</div>}>
          <ResetPasswordForm />
        </Suspense>
      </div>
    </AuthPageShell>
  );
}
