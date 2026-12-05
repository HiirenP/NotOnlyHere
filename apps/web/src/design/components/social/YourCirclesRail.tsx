'use client';

import { useEffect, useState } from 'react';
import type { CircleDirectoryResponse } from '@notonlyhere/contracts';
import { cachedGet } from '@/design/api/cached-fetch';
import { circleSummaryToGroup } from '@/design/api/mappers';
import { DesignLink } from '@/design/navigation';
import type { CircleGroup } from '@/design/data/mock';

export function YourCirclesRail() {
  const [circles, setCircles] = useState<CircleGroup[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void cachedGet<CircleDirectoryResponse>('/api/circles').then((data) => {
      if (cancelled) return;
      const preferred = (data?.items ?? [])
        .filter((c) => c.viewer.isMember)
        .filter((c) => !/phase|notif|test|smoke|quiet haven|wellness circle|mindful/i.test(c.name))
        .sort((a, b) => b.memberCount - a.memberCount)
        .slice(0, 3)
        .map((c) => circleSummaryToGroup(c));
      const fallback =
        preferred.length > 0
          ? preferred
          : (data?.items ?? [])
              .filter((c) => c.viewer.isMember)
              .sort((a, b) => b.memberCount - a.memberCount)
              .slice(0, 3)
              .map((c) => circleSummaryToGroup(c));
      setCircles(fallback);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loaded && !circles.length) return null;

  return (
    <div className="bg-white border border-[#e8eaed] rounded-xl shadow-[0_1px_3px_rgba(0,0,0,0.06)] p-4 mb-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-[#14191e]">Your Circles</h3>
          <p className="text-xs text-[#676a79] mt-0.5">Where belonging starts</p>
        </div>
        <DesignLink href="/app/circles" className="text-xs font-semibold text-[#0f6fec] hover:underline shrink-0 pt-0.5">
          Browse all
        </DesignLink>
      </div>
      {!loaded ? <p className="text-sm text-[#676a79]">Loading circles…</p> : null}
      <div className="flex gap-3 overflow-x-auto pb-0.5 scrollbar-hide">
        {circles.map((circle) => (
          <DesignLink
            key={circle.id}
            href={`/app/circles/${circle.id}`}
            className="shrink-0 flex items-center gap-3 min-w-[200px] max-w-[240px] flex-1 bg-[#f5f6f8] hover:bg-[#eef0f3] rounded-xl px-3 py-2.5 transition-colors"
          >
            <img
              src={circle.thumb}
              alt=""
              className="w-10 h-10 rounded-lg object-cover shrink-0"
              loading="lazy"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#14191e] truncate">{circle.name}</p>
              <p className="text-xs text-[#676a79] mt-0.5">{circle.posts24h} active today</p>
            </div>
          </DesignLink>
        ))}
      </div>
    </div>
  );
}
