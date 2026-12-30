'use client';

import { useState } from 'react';
import { AppLink } from '@/components/AppLink';
import { AuthPageShell } from '@/components/auth/AuthPageShell';

const fieldClass =
  'w-full text-sm px-4 py-3 bg-[#f5f6f8] border border-[#e8eaed] rounded-xl text-[#14191e] placeholder:text-[#a1a5b3] focus:outline-none focus:border-[#0f6fec] focus:ring-2 focus:ring-[#0f6fec]/10';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    setSent(true);
  }

  return (
    <AuthPageShell>
      <div className="w-full max-w-md bg-white border border-[#e8eaed] rounded-2xl shadow-[0_8px_30px_rgba(20,25,30,0.08)] p-8 sm:p-10">
        <h1 className="text-2xl sm:text-[28px] font-bold text-[#14191e] tracking-tight mb-2">Reset password</h1>
        {sent ? (
          <p className="text-sm text-[#676a79] mb-6 leading-relaxed">
            If an account exists for that email, we sent a password reset link.
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <p className="text-sm text-[#676a79]">Enter your email and we&apos;ll send a reset link.</p>
            <div>
              <label htmlFor="forgot-email" className="block text-sm font-semibold text-[#14191e] mb-2">
                Email
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                className={fieldClass}
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button
              type="submit"
              className="w-full py-3 px-4 rounded-xl text-sm font-bold bg-[#0f6fec] hover:bg-[#0d5ed4] text-white transition-colors"
            >
              Send reset link
            </button>
          </form>
        )}
        <p className="text-sm text-center mt-7">
          <AppLink href="/login" className="font-semibold text-[#0f6fec] hover:underline">
            Back to sign in
          </AppLink>
        </p>
      </div>
    </AuthPageShell>
  );
}
