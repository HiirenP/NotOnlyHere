'use client';

import { useState } from 'react';

export type ReportTargetType = 'post' | 'comment' | 'user';

const REASONS = [
  'Harassment or bullying',
  'Hate or discrimination',
  'Self-harm or crisis concern',
  'Spam or scam',
  'Sexual or inappropriate content',
  'Misinformation',
  'Other',
] as const;

type ReportFlowProps = {
  targetType: ReportTargetType;
  targetId: string;
  open: boolean;
  onClose: () => void;
  onSubmitted?: () => void;
  title?: string;
};

export function ReportFlow({
  targetType,
  targetId,
  open,
  onClose,
  onSubmitted,
  title = 'Report',
}: ReportFlowProps) {
  const [reason, setReason] = useState<string>(REASONS[0]);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  if (!open) return null;

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          targetType,
          targetId,
          reason,
          details: details.trim() || undefined,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.message ?? body.detail ?? 'Could not submit report.');
        return;
      }
      setDone(true);
      onSubmitted?.();
    } catch {
      setError('Could not submit report. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/40" role="dialog" aria-modal="true">
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#e8eaed] shadow-xl p-5 space-y-4">
        {done ? (
          <>
            <h2 className="text-lg font-bold text-[#14191e]">Thanks for reporting</h2>
            <p className="text-sm text-[#676a79]">
              Our safety team will review this. You can track status under Settings → My reports.
            </p>
            <button
              type="button"
              className="w-full py-2.5 rounded-xl bg-[#0f6fec] text-white text-sm font-semibold"
              onClick={onClose}
            >
              Done
            </button>
          </>
        ) : (
          <>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#14191e]">{title}</h2>
                <p className="text-xs text-[#676a79] mt-1">Reports are confidential. False reports may lead to action on your account.</p>
              </div>
              <button type="button" className="text-[#a1a5b3] text-sm font-semibold" onClick={onClose}>
                Close
              </button>
            </div>

            <label className="block text-sm font-semibold text-[#14191e]">
              Reason
              <select
                className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 bg-white"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={busy}
              >
                {REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-[#14191e]">
              Details (optional)
              <textarea
                className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 min-h-24"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                maxLength={2000}
                disabled={busy}
                placeholder="What happened? Include context that helps reviewers."
              />
            </label>

            {error ? <p className="text-xs text-[#d6293e]" role="alert">{error}</p> : null}

            <div className="flex gap-2 justify-end">
              <button
                type="button"
                className="px-4 py-2 rounded-xl text-sm font-semibold text-[#676a79] hover:bg-[#f5f6f8]"
                onClick={onClose}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-[#d6293e] text-white disabled:opacity-50"
                onClick={() => void submit()}
                disabled={busy}
              >
                {busy ? 'Submitting…' : 'Submit report'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export async function blockUser(input: { userId?: string; username?: string }) {
  const res = await fetch('/api/blocks', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message ?? body.detail ?? 'Could not block user.');
  }
  return res.json();
}
