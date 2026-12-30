'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/* ---------- Response shapes (mirror apps/api admin controllers) ---------- */

export type AdminFlagItem = {
  id: string;
  category: string;
  confidence: number | null;
  status: 'OPEN' | 'REVIEWED' | 'DISMISSED' | 'ACTIONED';
  rationaleCode: string | null;
  resolutionNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  target: { type: 'POST' | 'COMMENT'; id: string; body: string; status: string } | null;
};

export type AdminMemberReportItem = {
  id: string;
  targetType: 'post' | 'comment' | 'user' | string;
  targetId: string;
  reason: string;
  details: string | null;
  status: 'OPEN' | 'REVIEWED' | 'DISMISSED' | 'ACTIONED' | string;
  createdAt: string;
  reviewedAt: string | null;
  resolutionNote: string | null;
  reporter: { id: string; username: string; displayName: string };
  target:
    | { type: 'post'; id: string; body: string; status: string; authorUserId: string | null }
    | { type: 'comment'; id: string; body: string; status: string; postId: string; authorUserId: string | null }
    | { type: 'user'; id: string; username: string; displayName: string; status: string }
    | null;
};

export type AdminBlogItem = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  status: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ARCHIVED' | string;
  version: number;
  publishedAt: string | null;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminDonationItem = {
  id: string;
  publicId: string;
  donorName: string | null;
  donorEmail: string | null;
  status: string;
  frequency: string;
  amountMinor: number;
  currency: string;
  createdAt: string;
};

export type AdminUserItem = {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
  status: 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'PENDING_VERIFICATION' | 'DELETION_PENDING' | 'ANONYMIZED';
  role: string;
  roleKeys: string[];
  postCount: number;
  joinedAt: string;
  lastLoginAt: string | null;
};

export type AdminUserDetail = AdminUserItem & {
  history: { id: string; occurredAt: string; action: string; actor: string; reason: string | null }[];
};

export type AdminAuditItem = {
  id: string;
  occurredAt: string;
  actor: string;
  actorUserId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  result: string;
  metadata: Record<string, unknown>;
};

export type Page<T> = { items: T[]; nextCursor: string | null };

export type AnalyticsUsers = {
  range: { from: string; to: string };
  registrations: number;
  latestDaily: { metricDate: string; metricKey: string; value: number } | null;
};
export type AnalyticsEngagement = { range: { from: string; to: string }; totals: { eventKey: string; count: number }[] };
export type AnalyticsFunnel = { name: string; steps: { key: string; label: string; count: number }[] };

/** GET /admin/analytics/dashboard (AnalyticsService.getDashboardOverview) */
export type DashboardPoint = { metricDate: string; value: number };
export type DashboardBreakdownRow = { value: string; total: number; percent: number };
export type AdminDashboardOverview = {
  range: { from: string; to: string };
  /** Keys: engagement, profile_views, impressions, reach, dau, mau, signups, organic_signups, paid_signups, churned */
  totals: Record<string, number>;
  latest: Record<string, DashboardPoint>;
  series: Record<string, DashboardPoint[]>;
  dimensions: {
    device_share: DashboardBreakdownRow[];
    location_share: DashboardBreakdownRow[];
    age_share: DashboardBreakdownRow[];
  };
};

/** Builds `from=&to=` query params for an N-day window ending now. */
export function rangeQuery(days: number | string) {
  const to = new Date();
  const from = new Date(to.getTime() - Number(days) * 24 * 60 * 60 * 1000);
  return `from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`;
}

/** GET /admin/donations/:id (DonationsService.getForAdmin) */
export type AdminDonationDetail = {
  id: string;
  publicId: string;
  status: string;
  frequency: string;
  amountMinor: number;
  currency: string;
  donor: { id: string; email: string; displayName: string | null; username: string | null } | null;
  stripeCustomerId: string | null;
  stripeCheckoutSessionId: string | null;
  stripePaymentIntentId: string | null;
  stripeSubscriptionId: string | null;
  startedAt: string | null;
  succeededAt: string | null;
  cancelledAt: string | null;
  refundedAt: string | null;
  createdAt: string;
  payments: {
    id: string;
    stripeInvoiceId: string | null;
    stripePaymentIntentId: string | null;
    amountMinor: number;
    currency: string;
    status: string;
    periodStart: string | null;
    periodEnd: string | null;
    paidAt: string | null;
    refundedAt: string | null;
    createdAt: string;
  }[];
};

/** GET /events (EventsService.serializeEvent) */
export type AdminEventItem = {
  id: string;
  slug: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  locationName: string | null;
  status: string;
  version: number;
  createdAt: string;
  counts: { going: number };
};

/** GET /resources (ResourcesService.serializeSummary) */
export type AdminResourceItem = {
  id: string;
  slug: string;
  kind: 'ARTICLE' | 'VIDEO' | 'WORKSHEET' | string;
  access: 'MEMBER' | 'PAID_ONCE' | 'PUBLIC_FREE' | string;
  title: string;
  summary: string;
  publishedAt: string | null;
  viewer: { canAccess: boolean; progressPercent: number };
};

/** GET /admin/broadcasts (BroadcastsService.serializeSummary) */
export type AdminBroadcastItem = {
  id: string;
  title: string;
  body: string;
  status: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  createdAt: string;
  completedAt: string | null;
};

/** Migration admin endpoints */
export type AdminMigrationRun = {
  id: string;
  sourceSystem: string;
  dryRun: boolean;
  status: string;
  counts: unknown;
  errorCode: string | null;
  startedByUserId: string | null;
  startedAt: string;
  completedAt: string | null;
};
export type AdminMigrationReconciliation = {
  latestRun: { id: string; sourceSystem: string; status: string; dryRun: boolean; startedAt: string; completedAt: string | null } | null;
  totals: Record<string, Record<string, number>>;
  pendingClaims: number;
  reconciled?: boolean;
};
export type AdminReleaseReadiness = {
  ready: boolean;
  checks: { key: string; ok: boolean; detail: string }[];
  migration: AdminMigrationReconciliation;
};
export type AdminLegacyRedirect = { id: string; sourcePath: string; targetPath: string; statusCode: number };

/** POST /admin/anonymous-authors/:type/:id/reveal */
export type AdminRevealedAuthor = {
  type: 'post' | 'comment';
  targetId: string;
  userId: string;
  email: string;
  username: string | null;
  displayName: string | null;
};

/* ---------- Fetch helpers ---------- */

export class AdminApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

function describeError(status: number, body: unknown) {
  const detail = (body as { message?: string; detail?: string } | null) ?? null;
  const message = detail?.message ?? detail?.detail;
  if (status === 401) return 'Your session has expired. Please sign in again.';
  if (status === 403) return message ?? 'You do not have permission to view this section.';
  return message ?? `Request failed (${status}).`;
}

export async function adminRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    throw new AdminApiError(describeError(res.status, body), res.status, (body as { code?: string } | null)?.code);
  }
  return body as T;
}

export function adminPost<T = unknown>(url: string, payload?: unknown) {
  return adminRequest<T>(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload ?? {}),
  });
}

export function adminDelete<T = unknown>(url: string) {
  return adminRequest<T>(url, { method: 'DELETE' });
}

/** Loads `url` on mount / when it changes. Pass null to skip. */
export function useAdminResource<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(Boolean(url));
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const id = ++seq.current;
    setLoading(true);
    try {
      const next = await adminRequest<T>(url);
      if (id !== seq.current) return;
      setData(next);
      setError(null);
    } catch (err) {
      if (id !== seq.current) return;
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [url]);

  useEffect(() => {
    load();
  }, [load]);

  return { data, loading, error, reload: load, setData };
}

/** Cursor-paginated list loader with "load more". */
export function useAdminPage<T>(baseUrl: string) {
  const [items, setItems] = useState<T[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const fetchPage = useCallback(
    async (cursor: string | null, append: boolean) => {
      const id = ++seq.current;
      setLoading(true);
      try {
        const sep = baseUrl.includes('?') ? '&' : '?';
        const page = await adminRequest<Page<T>>(`${baseUrl}${cursor ? `${sep}cursor=${encodeURIComponent(cursor)}` : ''}`);
        if (id !== seq.current) return;
        setItems((current) => (append ? [...current, ...page.items] : page.items));
        setNextCursor(page.nextCursor);
        setError(null);
      } catch (err) {
        if (id !== seq.current) return;
        setError(err instanceof Error ? err.message : 'Request failed.');
      } finally {
        if (id === seq.current) setLoading(false);
      }
    },
    [baseUrl],
  );

  useEffect(() => {
    fetchPage(null, false);
  }, [fetchPage]);

  return {
    items,
    setItems,
    nextCursor,
    loading,
    error,
    reload: () => fetchPage(null, false),
    loadMore: () => (nextCursor ? fetchPage(nextCursor, true) : Promise.resolve()),
  };
}

export function formatMoney(amountMinor: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amountMinor / 100);
  } catch {
    return `${(amountMinor / 100).toFixed(2)} ${currency}`;
  }
}

export function formatDateTime(iso: string | null | undefined) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
