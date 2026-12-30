'use client';

import { Plus } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { StoryRailGroup, StoryRailResponse } from '@notonlyhere/contracts';
import { DesignLink } from '@/design/navigation';
import { StoryViewer } from '@/design/components/social/StoryViewer';

function initialsFrom(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

function StoryCard({
  item,
  onOpen,
}: {
  item: StoryRailGroup;
  onOpen: (userId: string) => void;
}) {
  const ringClass = item.hasUnseen
    ? 'ring-2 ring-[#0f6fec] ring-offset-1 ring-offset-[#eff2f6]'
    : 'ring-2 ring-[#c5c8ce] ring-offset-1 ring-offset-[#eff2f6]';
  const label = item.isSelf ? 'Your story' : item.displayName.split(' ')[0] || item.displayName;

  return (
    <button
      type="button"
      onClick={() => onOpen(item.userId)}
      className={`relative shrink-0 w-[100px] h-[160px] rounded-lg overflow-hidden group text-left ${ringClass}`}
    >
      <img
        src={item.previewUrl}
        alt=""
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        loading="lazy"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
      <div className="absolute top-2 left-2">
        {item.avatarUrl ? (
          <img
            src={item.avatarUrl}
            alt=""
            className="w-7 h-7 rounded-full border-2 border-white object-cover shadow-sm bg-[#eff2f6]"
            loading="lazy"
          />
        ) : (
          <span className="w-7 h-7 rounded-full border-2 border-white shadow-sm bg-[#0f6fec] text-white text-[10px] font-bold inline-flex items-center justify-center">
            {initialsFrom(item.displayName)}
          </span>
        )}
      </div>
      <div className="absolute bottom-0 inset-x-0 p-2 pointer-events-none">
        <span className="text-white text-[11px] font-semibold block truncate drop-shadow-sm">{label}</span>
      </div>
      {item.hasUnseen ? (
        <div className="absolute top-2 right-2 w-2.5 h-2.5 bg-[#0f6fec] rounded-full border-2 border-white" />
      ) : null}
    </button>
  );
}

export function CircleMomentsRail() {
  const [items, setItems] = useState<StoryRailGroup[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [viewerUserId, setViewerUserId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const res = await fetch('/api/stories/rail');
    if (!res.ok) {
      setItems([]);
      setLoaded(true);
      return;
    }
    const data = (await res.json()) as StoryRailResponse;
    setItems(data.items ?? []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  function markGroupSeenLocally(userId: string) {
    setItems((current) => {
      const next = current.map((item) =>
        item.userId === userId ? { ...item, hasUnseen: false } : item,
      );
      const self = next.filter((i) => i.isSelf);
      const unseen = next.filter((i) => !i.isSelf && i.hasUnseen);
      const seen = next.filter((i) => !i.isSelf && !i.hasUnseen);
      return [...self, ...unseen, ...seen];
    });
  }

  return (
    <div className="mb-4">
      {/* Extra padding so blue/grey rings are not clipped by the scroller edges */}
      <div className="flex gap-3 overflow-x-auto pt-3 pb-3.5 px-2 -mx-1 scrollbar-hide">
        <DesignLink
          href="/app/stories/new"
          className="relative shrink-0 w-[100px] h-[160px] rounded-lg overflow-hidden group border-2 border-dashed border-[#d0d3d9] bg-[#f5f6f8] block"
        >
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2">
            <div className="w-9 h-9 rounded-full bg-[#0f6fec] flex items-center justify-center shadow-md">
              <Plus size={18} className="text-white" />
            </div>
            <span className="text-[11px] font-semibold text-[#676a79] text-center leading-tight">Share moment</span>
          </div>
        </DesignLink>

        {items.map((item) => (
          <StoryCard key={item.userId} item={item} onOpen={setViewerUserId} />
        ))}

        {loaded && items.length === 0 ? (
          <DesignLink
            href="/app/connections"
            className="relative shrink-0 w-[100px] h-[160px] rounded-lg overflow-hidden bg-[#f5f6f8] border border-[#e8eaed] flex items-center justify-center p-3 text-center"
          >
            <span className="text-[11px] font-semibold text-[#676a79] leading-tight">
              Share a moment or connect with friends
            </span>
          </DesignLink>
        ) : null}
      </div>

      {viewerUserId ? (
        <StoryViewer
          groups={items}
          startUserId={viewerUserId}
          onGroupFullyViewed={markGroupSeenLocally}
          onClose={() => {
            setViewerUserId(null);
            void reload();
          }}
        />
      ) : null}
    </div>
  );
}
