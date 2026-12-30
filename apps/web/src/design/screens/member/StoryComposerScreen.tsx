'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { AccountResponse } from '@notonlyhere/contracts';
import { ImagePlus, X } from 'lucide-react';
import { createStory, uploadStoryImage } from '@/design/api/post-actions';
import { DesignLink } from '@/design/navigation';
import { MemberShell } from '@/design/layouts/Shells';
import { PageHeader, TBtn, TCard } from '@/design/components/template';

export function StoryComposerScreen({ account }: { account: AccountResponse }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function onPick(next: File | null) {
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : null);
    setError('');
  }

  async function publish() {
    if (!file) {
      setError('Choose a photo for your moment.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const mediaId = await uploadStoryImage(file);
      const res = await createStory(mediaId, caption.trim() || null);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail ?? data.message ?? 'Could not share moment.');
      }
      router.push('/app/feed');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share moment.');
      setSaving(false);
    }
  }

  return (
    <MemberShell account={account}>
      <PageHeader
        title="Share a moment"
        subtitle="Moments disappear after 24 hours and stay separate from your feed posts"
        action={
          <DesignLink href="/app/feed" className="text-sm font-semibold text-[#676a79] hover:text-[#0f6fec]">
            Cancel
          </DesignLink>
        }
      />

      <TCard className="p-5 max-w-xl">
        <div className="space-y-4">
          {preview ? (
            <div className="relative rounded-xl overflow-hidden bg-black aspect-[9/16] max-h-[420px]">
              <img src={preview} alt="" className="w-full h-full object-contain" />
              <button
                type="button"
                onClick={() => onPick(null)}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center"
                aria-label="Remove photo"
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="w-full aspect-[9/16] max-h-[420px] rounded-xl border-2 border-dashed border-[#d0d3d9] bg-[#f5f6f8] flex flex-col items-center justify-center gap-3 text-[#676a79] hover:border-[#0f6fec]/40"
            >
              <span className="w-12 h-12 rounded-full bg-[#0f6fec]/10 text-[#0f6fec] flex items-center justify-center">
                <ImagePlus size={22} />
              </span>
              <span className="text-sm font-semibold">Add a photo</span>
              <span className="text-xs">JPEG, PNG or WebP up to 5MB</span>
            </button>
          )}

          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => onPick(e.target.files?.[0] ?? null)}
          />

          <div>
            <label htmlFor="story-caption" className="block text-sm font-semibold text-[#14191e] mb-2">
              Caption (optional)
            </label>
            <textarea
              id="story-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value.slice(0, 200))}
              rows={3}
              placeholder="Say something kind…"
              className="w-full text-sm px-4 py-3 bg-[#f5f6f8] border border-[#e8eaed] rounded-xl text-[#14191e] placeholder:text-[#a1a5b3] focus:outline-none focus:border-[#0f6fec] focus:ring-2 focus:ring-[#0f6fec]/10 resize-none"
            />
            <p className="mt-1 text-[11px] text-[#a1a5b3]">{caption.length}/200</p>
          </div>

          {error ? (
            <p className="text-xs text-[#d6293e]" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex items-center justify-end gap-3">
            {!preview ? (
              <TBtn variant="outline" onClick={() => inputRef.current?.click()}>
                Choose photo
              </TBtn>
            ) : (
              <TBtn variant="outline" onClick={() => inputRef.current?.click()} disabled={saving}>
                Change photo
              </TBtn>
            )}
            <TBtn onClick={() => void publish()} disabled={saving || !file}>
              {saving ? 'Sharing…' : 'Share moment'}
            </TBtn>
          </div>
        </div>
      </TCard>
    </MemberShell>
  );
}
