'use client';

import { Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectionItem, ProfileResponse } from '@notonlyhere/contracts';
import { cachedGet } from '@/design/api/cached-fetch';
import { DesignLink } from '@/design/navigation';
import type { CircleHighlight } from '@/design/data/mock';
import { images } from '@/design/data/mock';

const STORY_BACKDROPS = [images.story1, images.story2, images.story3, images.story4, images.story5];
const AVATAR_FALLBACKS = [images.avatar1, images.avatar2, images.avatar3, images.avatar4, images.avatar5];
const PAGE_SIZE = 8;

function StoryCard({ item }: { item: CircleHighlight }) {
  const href = item.username ? `/app/profile/${item.username}` : item.circleId ? `/app/circles/${item.circleId}` : '/app/circles';

  if (item.isYours) {
    return (
      <DesignLink href="/app/composer" className="relative shrink-0 w-[100px] h-[160px] rounded-lg overflow-hidden group border-2 border-dashed border-[#d0d3d9] bg-[#f5f6f8] block">
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2">
          <div className="w-9 h-9 rounded-full bg-[#0f6fec] flex items-center justify-center shadow-md">
            <Plus size={18} className="text-white" />
          </div>
          <span className="text-[11px] font-semibold text-[#676a79] text-center leading-tight">Share moment</span>
        </div>
      </DesignLink>
    );
  }

  return (
    <DesignLink href={href} className="relative shrink-0 w-[100px] h-[160px] rounded-lg overflow-hidden group ring-2 ring-[#0f6fec]/40 ring-offset-1">
      <img src={item.storyImage} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
      <div className="absolute top-2 left-2">
        <img src={item.thumb} alt="" className="w-7 h-7 rounded-full border-2 border-white object-cover shadow-sm" loading="lazy" />
      </div>
      <div className="absolute bottom-0 inset-x-0 p-2 pointer-events-none">
        <span className="text-white text-[11px] font-semibold block truncate drop-shadow-sm">{item.name}</span>
      </div>
      {item.hasNew && (
        <div className="absolute top-2 right-2 w-2.5 h-2.5 bg-[#0f6fec] rounded-full border-2 border-white" />
      )}
    </DesignLink>
  );
}

type FriendMoment = {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export function CircleMomentsRail() {
  const [friends, setFriends] = useState<FriendMoment[]>([]);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loaded, setLoaded] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadFriends() {
      const [connections, me] = await Promise.all([
        cachedGet<ConnectionItem[]>('/api/connections', { fallback: [] }),
        cachedGet<ProfileResponse>('/api/profile/me'),
      ]);
      if (cancelled) return;

      const myId = me?.userId;
      const peers = (connections ?? [])
        .filter((c) => c.status === 'ACCEPTED')
        .map((c) => {
          const other = myId && c.requester.id === myId ? c.addressee : c.requester;
          if (myId && other.id === myId) return null;
          return {
            userId: other.id,
            username: other.username,
            displayName: other.displayName,
            avatarUrl: other.avatar?.url ?? null,
          } satisfies FriendMoment;
        })
        .filter((p): p is FriendMoment => Boolean(p));

      setFriends(peers);
      setLoaded(true);
    }

    void loadFriends();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMore = useCallback(() => {
    setVisibleCount((count) => Math.min(count + PAGE_SIZE, friends.length));
  }, [friends.length]);

  useEffect(() => {
    const root = scrollerRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || !loaded) return;
    if (visibleCount >= friends.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMore();
      },
      { root, rootMargin: '80px', threshold: 0.1 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [friends.length, loadMore, loaded, visibleCount]);

  const createCard: CircleHighlight = { id: 'yours', name: 'Share', thumb: images.avatar1, hasNew: false, isYours: true };
  const visibleFriends = friends.slice(0, visibleCount);
  const highlights: CircleHighlight[] = [
    createCard,
    ...visibleFriends.map((friend, index) => ({
      id: friend.userId,
      name: friend.displayName.split(' ')[0] || friend.displayName,
      username: friend.username,
      thumb: friend.avatarUrl || AVATAR_FALLBACKS[index % AVATAR_FALLBACKS.length],
      storyImage: friend.avatarUrl || STORY_BACKDROPS[index % STORY_BACKDROPS.length],
      hasNew: index < 3,
    })),
  ];

  return (
    <div className="mb-4">
      <div ref={scrollerRef} className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-hide">
        {highlights.map((item) => (
          <StoryCard key={item.id} item={item} />
        ))}
        {loaded && friends.length === 0 ? (
          <DesignLink
            href="/app/connections"
            className="relative shrink-0 w-[100px] h-[160px] rounded-lg overflow-hidden bg-[#f5f6f8] border border-[#e8eaed] flex items-center justify-center p-3 text-center"
          >
            <span className="text-[11px] font-semibold text-[#676a79] leading-tight">Find friends to see moments</span>
          </DesignLink>
        ) : null}
        {visibleCount < friends.length ? <div ref={sentinelRef} className="shrink-0 w-4 h-[160px]" aria-hidden /> : null}
      </div>
    </div>
  );
}
