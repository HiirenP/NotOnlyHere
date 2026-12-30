'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

export function AnalyticsBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) return;
    const dedupId = crypto.randomUUID();
    const storageKey = 'noh_anon_id';
    let anonymousId = window.localStorage.getItem(storageKey);
    if (!anonymousId) {
      anonymousId = crypto.randomUUID();
      window.localStorage.setItem(storageKey, anonymousId);
    }
    void fetch('/api/analytics/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        dedupId,
        eventKey: 'page.view',
        eventVersion: 1,
        occurredAt: new Date().toISOString(),
        properties: { path: pathname },
        source: 'web',
        anonymousId,
      }),
    }).catch(() => null);
  }, [pathname]);

  return null;
}
