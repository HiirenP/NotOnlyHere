'use client';

import { Suspense, useEffect, useState } from 'react';
import { AppLink } from '@/components/AppLink';
import { AuthPageShell } from '@/components/auth/AuthPageShell';
import { useSearchParams } from 'next/navigation';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const email = searchParams.get('email');
  const [status, setStatus] = useState<'pending' | 'success' | 'error'>(token ? 'pending' : 'pending');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) return;
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          setStatus('success');
          setMessage('Your email is verified. Sign in to continue your welcome setup.');
        } else {
          setStatus('error');
          setMessage(data.detail ?? data.message ?? 'This link is invalid or expired.');
        }
      })
      .catch(() => {
        setStatus('error');
        setMessage('Verification failed. Please try again.');
      });
  }, [token]);

  async function resend() {
    if (!email) return;
    await fetch('/api/auth/resend-verification', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    setMessage('If your account is unverified, we sent a new email.');
  }

  return (
    <div className="w-full max-w-md bg-white border border-[#e8eaed] rounded-2xl shadow-[0_8px_30px_rgba(20,25,30,0.08)] p-8 sm:p-10 text-center">
      <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-[#0f6fec]/10 flex items-center justify-center text-3xl">
        {status === 'success' ? '✓' : '✉️'}
      </div>
      <h1 className="text-2xl sm:text-[28px] font-bold text-[#14191e] tracking-tight mb-2">
        {status === 'success' ? 'Email verified' : 'Check your email'}
      </h1>
      {token ? (
        <p className="text-sm text-[#676a79] mb-6 leading-relaxed">{message || 'Verifying your email…'}</p>
      ) : (
        <>
          <p className="text-sm text-[#676a79] mb-3 leading-relaxed">
            We sent a verification link{email ? <> to <strong className="text-[#14191e]">{email}</strong></> : ''}. The
            link expires in 24 hours.
          </p>
          <p className="text-xs text-[#a1a5b3] mb-6 leading-relaxed">
            Don&apos;t see it? Check spam or promotions, then use Resend below.
          </p>
        </>
      )}

      {status === 'success' ? (
        <AppLink
          href="/login?returnTo=/app/onboarding"
          className="inline-flex w-full items-center justify-center py-3 px-4 rounded-xl text-sm font-bold bg-[#0f6fec] hover:bg-[#0d5ed4] text-white transition-colors"
        >
          Continue to sign in
        </AppLink>
      ) : (
        <button
          type="button"
          onClick={() => void resend()}
          disabled={!email}
          className="w-full py-3 px-4 rounded-xl text-sm font-semibold bg-[#0f6fec]/10 hover:bg-[#0f6fec]/15 text-[#0f6fec] transition-colors disabled:opacity-50"
        >
          Resend email
        </button>
      )}

      <p className="text-sm text-center text-[#676a79] mt-7">
        <AppLink href="/login" className="font-semibold text-[#0f6fec] hover:underline">
          Back to sign in
        </AppLink>
      </p>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthPageShell>
      <Suspense fallback={<div className="font-ui text-sm text-[#676a79]">Loading…</div>}>
        <VerifyEmailContent />
      </Suspense>
    </AuthPageShell>
  );
}
