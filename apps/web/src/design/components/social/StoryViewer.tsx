'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { StoryRailGroup, UserStoriesResponse } from '@notonlyhere/contracts';
import { markStoryViewed } from '@/design/api/post-actions';

const SLIDE_MS = 5000;

type Props = {
  groups: StoryRailGroup[];
  startUserId: string;
  onClose: () => void;
  onGroupFullyViewed: (userId: string) => void;
};

function initialsFrom(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function ProfileAvatar({
  url,
  name,
  sizeClass = 'w-8 h-8',
  textClass = 'text-[11px]',
}: {
  url: string | null | undefined;
  name: string;
  sizeClass?: string;
  textClass?: string;
}) {
  if (url) {
    return (
      <img
        src={url}
        alt=""
        className={`${sizeClass} rounded-full object-cover border border-white/50 shadow-sm bg-[#2a2d34]`}
      />
    );
  }
  return (
    <span
      className={`${sizeClass} rounded-full border border-white/50 shadow-sm bg-[#0f6fec] text-white ${textClass} font-bold inline-flex items-center justify-center`}
      aria-hidden
    >
      {initialsFrom(name)}
    </span>
  );
}

export function StoryViewer({ groups, startUserId, onClose, onGroupFullyViewed }: Props) {
  // Freeze the open-order so rail reordering (viewed → end) cannot jump the viewer backwards.
  const [queue] = useState(() => {
    const startIndex = Math.max(0, groups.findIndex((g) => g.userId === startUserId));
    if (startIndex <= 0) return groups;
    return [...groups.slice(startIndex), ...groups.slice(0, startIndex)];
  });
  const [groupIndex, setGroupIndex] = useState(0);
  const [storyIndex, setStoryIndex] = useState(0);
  const [bundle, setBundle] = useState<UserStoriesResponse | null>(null);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const markedRef = useRef<Set<string>>(new Set());
  const group = queue[groupIndex];

  const goNextRef = useRef<() => void>(() => undefined);
  const goPrevRef = useRef<() => void>(() => undefined);

  const avatarUrl = useMemo(
    () => bundle?.avatarUrl || group?.avatarUrl || null,
    [bundle?.avatarUrl, group?.avatarUrl],
  );

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    if (!group) {
      onClose();
      return;
    }
    let cancelled = false;
    setLoading(true);
    setBundle(null);
    setStoryIndex(0);
    setProgress(0);
    fetch(`/api/stories/users/${encodeURIComponent(group.userId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: UserStoriesResponse | null) => {
        if (cancelled) return;
        if (!data?.stories?.length) {
          onClose();
          return;
        }
        const firstUnseen = data.stories.findIndex((s) => !s.viewed);
        setStoryIndex(firstUnseen >= 0 ? firstUnseen : 0);
        setBundle(data);
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) onClose();
      });
    return () => {
      cancelled = true;
    };
  }, [group, onClose]);

  const current = bundle?.stories[storyIndex] ?? null;

  useEffect(() => {
    if (!current || markedRef.current.has(current.id)) return;
    markedRef.current.add(current.id);
    void markStoryViewed(current.id);
  }, [current]);

  const goNext = useCallback(() => {
    if (!bundle) return;
    if (storyIndex < bundle.stories.length - 1) {
      setStoryIndex((i) => i + 1);
      setProgress(0);
      return;
    }
    onGroupFullyViewed(bundle.userId);
    if (groupIndex < queue.length - 1) {
      setGroupIndex((i) => i + 1);
      return;
    }
    onClose();
  }, [bundle, groupIndex, queue.length, onClose, onGroupFullyViewed, storyIndex]);

  const goPrev = useCallback(() => {
    if (storyIndex > 0) {
      setStoryIndex((i) => i - 1);
      setProgress(0);
      return;
    }
    if (groupIndex > 0) {
      setGroupIndex((i) => i - 1);
    }
  }, [groupIndex, storyIndex]);

  goNextRef.current = goNext;
  goPrevRef.current = goPrev;

  useEffect(() => {
    if (!current || paused || loading) return;
    const started = Date.now();
    const tick = window.setInterval(() => {
      const pct = Math.min(1, (Date.now() - started) / SLIDE_MS);
      setProgress(pct);
      if (pct >= 1) {
        window.clearInterval(tick);
        goNextRef.current();
      }
    }, 50);
    return () => window.clearInterval(tick);
  }, [current?.id, paused, loading]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNextRef.current();
      if (e.key === 'ArrowLeft') goPrevRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!group || !mounted) return null;

  const displayName = bundle?.displayName || group.displayName;
  const username = bundle?.username || group.username;

  // Portal to body — page-enter transform on <main> otherwise traps position:fixed and clips the viewer.
  return createPortal(
    <div className="fixed inset-0 z-[80] bg-black sm:bg-black/95 flex items-stretch sm:items-center justify-center font-ui overflow-hidden overscroll-none p-0 sm:p-6 box-border">
      <div
        className="relative w-full h-[100dvh] max-h-[100dvh] sm:h-[min(calc(100dvh-3rem),780px)] sm:max-h-[calc(100dvh-3rem)] sm:w-[min(100%,400px)] sm:rounded-2xl overflow-hidden bg-black flex flex-col shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={`${displayName}'s story`}
      >
        {/* Absolute chrome — profile avatar (never story media) + progress, inset so top isn't clipped */}
        <div className="absolute top-0 inset-x-0 z-20 px-3.5 pt-[max(1rem,env(safe-area-inset-top))] pb-3 pointer-events-none">
          <div className="flex gap-1.5 mb-3.5">
            {(bundle?.stories ?? [null]).map((story, index) => (
              <div key={story?.id ?? `bar-${index}`} className="h-[3px] flex-1 rounded-full bg-white/35 overflow-hidden">
                <div
                  className="h-full bg-white transition-[width] duration-75 ease-linear"
                  style={{
                    width:
                      index < storyIndex
                        ? '100%'
                        : index === storyIndex
                          ? `${Math.round(progress * 100)}%`
                          : '0%',
                  }}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 pointer-events-auto">
            <ProfileAvatar url={avatarUrl} name={displayName} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white truncate leading-tight drop-shadow">{displayName}</p>
              <p className="text-[10px] text-white/80 truncate leading-tight mt-0.5 drop-shadow">@{username}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-black/35 text-white flex items-center justify-center hover:bg-black/50 shrink-0 backdrop-blur-sm"
              aria-label="Close stories"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="relative flex-1 min-h-0 w-full bg-black flex items-center justify-center overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-28 z-[5] bg-gradient-to-b from-black/55 to-transparent pointer-events-none" />
          {loading || !current ? (
            <div className="text-white/70 text-sm">Loading…</div>
          ) : (
            <>
              <img
                src={current.mediaUrl}
                alt=""
                className="block max-w-full max-h-full w-auto h-auto object-contain select-none"
                draggable={false}
              />
              {current.caption ? (
                <div className="absolute bottom-0 inset-x-0 z-10 px-4 pt-10 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none">
                  <p className="text-sm text-white leading-relaxed">{current.caption}</p>
                </div>
              ) : null}
            </>
          )}

          <button
            type="button"
            className="absolute inset-y-0 left-0 w-1/3 z-10"
            aria-label="Previous story"
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => {
              setPaused(false);
              goPrev();
            }}
            onPointerCancel={() => setPaused(false)}
          />
          <button
            type="button"
            className="absolute inset-y-0 right-0 w-2/3 z-10"
            aria-label="Next story"
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => {
              setPaused(false);
              goNext();
            }}
            onPointerCancel={() => setPaused(false)}
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
