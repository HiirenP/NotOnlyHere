'use client';

import { useEffect, useState } from 'react';
import { HeartHandshake, Sparkles, Users } from 'lucide-react';
import type {
  CircleDirectoryResponse,
  EventSummary,
  ResourceSummary,
} from '@notonlyhere/contracts';
import { cachedGet, invalidateApiCache } from '@/design/api/cached-fetch';
import { TCard } from '@/design/components/template';
import { images } from '@/design/data/mock';
import { AvaPromptCard, EncouragementPromptCard } from './FeedPrompts';
import { FoundingMemberBadge } from './FoundingMemberBadge';
import { DesignLink } from '@/design/navigation';
import { sendConnectionRequest } from '@/design/api/post-actions';

type WelcomePerson = {
  userId: string;
  name: string;
  username: string;
  avatar: string;
  sharedCircle: string;
  foundingMember: boolean;
};

type CommunityItem = {
  id: string;
  title: string;
  meta: string;
  href: string;
  icon: 'people' | 'heart' | 'sparkle';
};

type WelcomeApiPerson = {
  userId: string;
  username: string;
  displayName: string;
  avatar?: { url?: string } | null;
  sharedCircle: string;
  foundingMember?: boolean;
};

function scheduleIdle(task: () => void) {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    const id = window.requestIdleCallback(() => task(), { timeout: 1200 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(task, 180);
  return () => window.clearTimeout(id);
}

export function FeedRightRail() {
  const [people, setPeople] = useState<WelcomePerson[]>([]);
  const [community, setCommunity] = useState<CommunityItem[]>([]);
  const [welcoming, setWelcoming] = useState<string | null>(null);
  const [welcomed, setWelcomed] = useState<Set<string>>(new Set());
  const [peopleLoaded, setPeopleLoaded] = useState(false);
  const [communityLoaded, setCommunityLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadWelcomePeople() {
      const data = await cachedGet<WelcomeApiPerson[] | { items?: WelcomeApiPerson[] }>('/api/connections/welcome');
      if (cancelled) return;
      const items: WelcomeApiPerson[] = Array.isArray(data)
        ? data
        : Array.isArray(data?.items)
          ? data.items
          : [];
      const fallbacks = [images.avatar1, images.avatar2, images.avatar3, images.avatar4];
      setPeople(
        items.map((person, index) => ({
          userId: person.userId,
          name: person.displayName,
          username: person.username,
          avatar: person.avatar?.url || fallbacks[index % fallbacks.length],
          sharedCircle: person.sharedCircle || 'Community',
          foundingMember: Boolean(person.foundingMember),
        })),
      );
      setPeopleLoaded(true);
    }

    async function loadCommunity() {
      const [eventsData, resourcesData, circlesData, wellnessData] = await Promise.all([
        cachedGet<{ items?: EventSummary[] }>('/api/events?view=list&limit=5'),
        cachedGet<{ items?: ResourceSummary[] }>('/api/resources?limit=3'),
        cachedGet<CircleDirectoryResponse>('/api/circles'),
        cachedGet<{ items?: unknown[]; count?: number }>('/api/wellness/checkins'),
      ]);
      if (cancelled) return;

      const items: CommunityItem[] = [];
      const checkinCount = Array.isArray(wellnessData?.items)
        ? wellnessData.items.length
        : typeof wellnessData?.count === 'number'
          ? wellnessData.count
          : null;
      if (checkinCount && checkinCount > 0) {
        items.push({
          id: 'checkins',
          title: `${checkinCount} people checked in today`,
          meta: 'Today',
          href: '/app/mood',
          icon: 'people',
        });
      } else {
        const memberTotal = (circlesData?.items ?? []).reduce((sum, c) => sum + (c.memberCount ?? 0), 0);
        if (memberTotal > 0) {
          items.push({
            id: 'members',
            title: `${Math.min(memberTotal, 999).toLocaleString()} people active in Circles`,
            meta: 'Today',
            href: '/app/circles',
            icon: 'people',
          });
        }
      }

      const resources = Array.isArray(resourcesData?.items) ? resourcesData.items : [];
      if (resources[0]) {
        items.push({
          id: `resource-${resources[0].id}`,
          title: resources[0].title,
          meta: 'Shared in community',
          href: '/app/resources',
          icon: 'heart',
        });
      }

      const events = Array.isArray(eventsData?.items) ? eventsData.items : [];
      for (const event of events.slice(0, 1)) {
        const when = new Date(event.startsAt);
        const isToday = when.toDateString() === new Date().toDateString();
        const time = when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
        items.push({
          id: `event-${event.id}`,
          title: event.title,
          meta: isToday
            ? `Tonight · ${time}`
            : when.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }),
          href: '/app/events',
          icon: 'sparkle',
        });
      }

      const discover = (circlesData?.items ?? []).find((c) => !c.viewer.isMember);
      if (discover) {
        items.push({
          id: `discover-${discover.id}`,
          title: `Explore ${discover.name}`,
          meta: 'Community',
          href: `/app/circles/${discover.id}`,
          icon: 'people',
        });
      }

      setCommunity(items.slice(0, 4));
      setCommunityLoaded(true);
    }

    void loadWelcomePeople();
    const cancelIdle = scheduleIdle(() => {
      if (!cancelled) void loadCommunity();
    });

    return () => {
      cancelled = true;
      cancelIdle();
    };
  }, []);

  async function welcomePerson(person: WelcomePerson) {
    if (welcoming || welcomed.has(person.userId)) return;
    setWelcoming(person.userId);
    try {
      const res = await sendConnectionRequest(person.username);
      if (res.ok || res.status === 409) {
        setWelcomed((current) => new Set(current).add(person.userId));
        invalidateApiCache('/api/connections');
      }
    } finally {
      setWelcoming(null);
    }
  }

  function communityIcon(kind: CommunityItem['icon']) {
    if (kind === 'heart') return <HeartHandshake size={16} />;
    if (kind === 'sparkle') return <Sparkles size={16} />;
    return <Users size={16} />;
  }

  return (
    <aside className="hidden xl:block w-[300px] shrink-0 space-y-4 self-start">
      <AvaPromptCard />
      <EncouragementPromptCard />

      <TCard className="!rounded-lg">
        <h3 className="text-sm font-bold text-[#14191e] mb-4">People to welcome</h3>
        <div className="space-y-4">
          {people.map((p) => (
            <div key={p.userId} className="flex items-center gap-3">
              <DesignLink href={`/app/profile/${p.username}`}>
                <img src={p.avatar} alt="" className="w-10 h-10 rounded-full object-cover" />
              </DesignLink>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 min-w-0">
                  <DesignLink
                    href={`/app/profile/${p.username}`}
                    className="text-sm font-semibold text-[#14191e] truncate hover:text-[#0f6fec]"
                  >
                    {p.name}
                  </DesignLink>
                  {p.foundingMember ? <FoundingMemberBadge compact /> : null}
                </div>
                <p className="text-xs text-[#676a79] truncate">Also in {p.sharedCircle}</p>
              </div>
              <button
                type="button"
                disabled={welcoming === p.userId || welcomed.has(p.userId)}
                onClick={() => void welcomePerson(p)}
                className="text-xs font-semibold px-3 py-1.5 rounded-md bg-[#6610f2]/10 hover:bg-[#6610f2] text-[#6610f2] hover:text-white transition-colors shrink-0 disabled:opacity-60"
              >
                {welcomed.has(p.userId) ? 'Sent' : welcoming === p.userId ? '…' : 'Welcome'}
              </button>
            </div>
          ))}
          {peopleLoaded && !people.length ? (
            <p className="text-sm text-[#676a79]">No new members to welcome right now.</p>
          ) : null}
          {!peopleLoaded ? <p className="text-sm text-[#676a79]">Loading…</p> : null}
        </div>
        <DesignLink
          href="/app/search"
          className="block w-full mt-4 py-2 text-sm font-semibold text-center text-[#676a79] hover:text-[#0f6fec] border border-[#e8eaed] rounded-md hover:border-[#0f6fec]/30 transition-colors"
        >
          View more
        </DesignLink>
      </TCard>

      <TCard className="!rounded-lg">
        <h3 className="text-sm font-bold text-[#14191e] mb-4">Today&apos;s Community</h3>
        <div className="space-y-3">
          {community.map((item) => (
            <DesignLink key={item.id} href={item.href} className="flex items-start gap-3 group">
              <span className="w-9 h-9 rounded-lg bg-[#0f6fec]/10 text-[#0f6fec] flex items-center justify-center shrink-0">
                {communityIcon(item.icon)}
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#14191e] group-hover:text-[#0f6fec] transition-colors leading-snug">
                  {item.title}
                </span>
                <span className="block text-xs text-[#676a79] mt-0.5">{item.meta}</span>
              </span>
            </DesignLink>
          ))}
          {communityLoaded && !community.length ? (
            <p className="text-sm text-[#676a79]">Community highlights will appear as activity grows.</p>
          ) : null}
          {!communityLoaded ? <p className="text-sm text-[#676a79]">Loading…</p> : null}
        </div>
        <DesignLink href="/app/circles" className="block mt-4 text-sm font-semibold text-[#0f6fec] hover:underline">
          Explore Circles
        </DesignLink>
      </TCard>
    </aside>
  );
}

export { GroupCard } from './GroupCard';
