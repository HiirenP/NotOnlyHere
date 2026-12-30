'use client';

import {
  Activity,
  AlertTriangle,
  Bell,
  Clock,
  Compass,
  Download,
  Edit,
  Eye,
  FileText,
  KeyRound,
  LockKeyhole,
  Plus,
  ShieldCheck,
  Trash2,
  TrendingUp,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { DesignLink } from '@/design/navigation';
import {
  AdminApiError,
  adminDelete,
  adminPost,
  adminRequest,
  formatDateTime,
  formatMoney,
  rangeQuery,
  useAdminPage,
  useAdminResource,
  type AdminAuditItem,
  type AdminBlogItem,
  type AdminBroadcastItem,
  type AdminDashboardOverview,
  type AdminDonationDetail,
  type AdminDonationItem,
  type AdminEventItem,
  type AdminFlagItem,
  type AdminLegacyRedirect,
  type AdminMemberReportItem,
  type AdminMigrationReconciliation,
  type AdminMigrationRun,
  type AdminReleaseReadiness,
  type AdminResourceItem,
  type AdminRevealedAuthor,
  type AdminUserDetail,
  type AdminUserItem,
  type AnalyticsEngagement,
  type AnalyticsFunnel,
  type AnalyticsUsers,
  type Page,
} from '@/design/api/admin-api';
import {
  AdminStatCard,
  AdminTabs,
  DataTable,
  HorizontalBar,
  type Column,
} from '@/design/components/admin';
import { TAvatar, TBadge, TBtn, TCard } from '@/design/components/template';
import { AdminShell } from '@/design/layouts/Shells';

type AdminCircleRow = {
  id: string;
  name: string;
  slug: string;
  visibility: string;
  joinPolicy: string;
  status: string;
  memberCount: number;
  adminFeatured: boolean;
  createdAt: string;
  createdBy: { username: string; displayName: string } | null;
};

/* ---------- Shared live-data UI helpers ---------- */

function ErrorBanner({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <div role="alert" className="mb-4 p-3 rounded-xl border border-[#d6293e]/20 bg-[#d6293e]/5 text-sm text-[#d6293e] flex items-center justify-between gap-3">
      <span>{message}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="text-xs font-bold underline shrink-0">Retry</button>
      ) : null}
    </div>
  );
}

function LoadMore({ visible, loading, onClick }: { visible: boolean; loading: boolean; onClick: () => void }) {
  if (!visible) return null;
  return (
    <div className="mt-3 flex justify-center">
      <TBtn variant="outline" size="sm" onClick={onClick} disabled={loading}>{loading ? 'Loading…' : 'Load more'}</TBtn>
    </div>
  );
}

/** Accessible confirm dialog; optionally collects a required reason (moderation actions are audited). */
function ConfirmDialog({
  title,
  description,
  confirmLabel,
  danger,
  requireReason,
  minReasonLength = 3,
  busy,
  error,
  onConfirm,
  onCancel,
  children,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  requireReason?: boolean;
  minReasonLength?: number;
  busy?: boolean;
  error?: string | null;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  const [reason, setReason] = useState('');
  const reasonOk = !requireReason || reason.trim().length >= minReasonLength;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" role="dialog" aria-modal="true" aria-label={title}>
      <TCard className="!rounded-2xl w-full max-w-md">
        <h3 className="text-base font-bold text-[#14191e]">{title}</h3>
        <p className="text-sm text-[#676a79] mt-2 leading-relaxed">{description}</p>
        {children}
        {requireReason ? (
          <label className="block mt-4 text-xs font-semibold text-[#14191e]">
            Reason (saved to the audit log)
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 min-h-20 font-normal"
              placeholder="Why is this action needed?"
            />
          </label>
        ) : null}
        {error ? <p className="mt-3 text-xs text-[#d6293e]">{error}</p> : null}
        <div className="flex justify-end gap-2 mt-5">
          <TBtn variant="outline" size="sm" onClick={onCancel} disabled={busy}>Cancel</TBtn>
          <TBtn variant={danger ? 'danger' : 'primary'} size="sm" disabled={busy || !reasonOk} onClick={() => onConfirm(reason.trim())}>
            {busy ? 'Working…' : confirmLabel}
          </TBtn>
        </div>
      </TCard>
    </div>
  );
}

const STATUS_LABEL: Record<AdminUserItem['status'], string> = {
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  BANNED: 'Banned',
  PENDING_VERIFICATION: 'Pending',
  DELETION_PENDING: 'Deleting',
  ANONYMIZED: 'Anonymized',
};

function userStatusColor(status: AdminUserItem['status']) {
  if (status === 'ACTIVE') return 'success' as const;
  if (status === 'SUSPENDED' || status === 'BANNED') return 'danger' as const;
  return 'warning' as const;
}

function actionMessage(err: unknown) {
  return err instanceof AdminApiError || err instanceof Error ? err.message : 'Action failed.';
}

function downloadJson(filename: string, payload: unknown) {
  if (typeof window === 'undefined') return;
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function newIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function SuccessNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return <div className="mb-4 p-3 rounded-xl bg-[#0cbc87]/10 text-sm text-[#087f60]">{message}</div>;
}

/** Generic modal shell used by the simple create/detail dialogs. */
function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" role="dialog" aria-modal="true" aria-label={title}>
      <TCard className={`!rounded-2xl w-full ${wide ? 'max-w-xl' : 'max-w-md'} max-h-[90vh] overflow-y-auto`}>
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-[#14191e]">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-xs font-bold text-[#676a79] hover:text-[#14191e]">Close</button>
        </div>
        {children}
      </TCard>
    </div>
  );
}

const INPUT_CLASS = 'mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 font-normal bg-white';

/** Prompts for a reason, calls the reveal endpoint, then shows the revealed author (audited server-side). */
function RevealAuthorDialog({
  targetType,
  targetId,
  onClose,
}: {
  targetType: 'post' | 'comment';
  targetId: string;
  onClose: () => void;
}) {
  const [revealed, setRevealed] = useState<AdminRevealedAuthor | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reveal(reason: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await adminPost<AdminRevealedAuthor>(
        `/api/admin/anonymous-authors/${targetType}/${encodeURIComponent(targetId)}/reveal`,
        { reason },
      );
      setRevealed(result);
    } catch (err) {
      setError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (revealed) {
    return (
      <Modal title="Author revealed" onClose={onClose}>
        <p className="text-xs text-[#676a79] mt-2">This reveal was written to the audit log. Handle this information with care.</p>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-3"><dt className="text-[#676a79]">Display name</dt><dd className="font-semibold text-[#14191e]">{revealed.displayName ?? '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[#676a79]">Username</dt><dd className="font-semibold text-[#14191e]">{revealed.username ? `@${revealed.username}` : '—'}</dd></div>
          <div className="flex justify-between gap-3"><dt className="text-[#676a79]">Email</dt><dd className="font-semibold text-[#14191e]">{revealed.email}</dd></div>
        </dl>
        <div className="flex justify-end gap-2 mt-5">
          <DesignLink href={`/admin/users/detail?id=${encodeURIComponent(revealed.userId)}`}><TBtn variant="outline" size="sm">Open member</TBtn></DesignLink>
          <TBtn size="sm" onClick={onClose}>Done</TBtn>
        </div>
      </Modal>
    );
  }

  return (
    <ConfirmDialog
      title="Reveal anonymous author"
      description={`Reveal who wrote this anonymous ${targetType}. A reason of at least 8 characters is required and the reveal is recorded in the audit log.`}
      confirmLabel="Reveal author"
      requireReason
      minReasonLength={8}
      busy={busy}
      error={error}
      onConfirm={reveal}
      onCancel={onClose}
    />
  );
}

const DASH_COLORS = ['#0f6fec', '#6610f2', '#0cbc87', '#e91e8c', '#f7c32e'];

function formatMetricValue(value: number | undefined) {
  return Math.round(value ?? 0).toLocaleString();
}

function BreakdownBars({ rows, empty }: { rows: { value: string; total: number; percent: number }[]; empty: string }) {
  if (rows.length === 0) return <p className="text-xs text-[#676a79]">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.total), 1);
  return (
    <div className="space-y-3">
      {rows.slice(0, 8).map((row, i) => (
        <HorizontalBar
          key={row.value}
          label={`${titleCase(row.value)} · ${row.percent}%`}
          value={row.total}
          max={max}
          color={DASH_COLORS[i % DASH_COLORS.length]}
        />
      ))}
    </div>
  );
}

function SeriesBars({ points, color }: { points: { metricDate: string; value: number }[]; color: string }) {
  if (points.length === 0) return <p className="text-xs text-[#676a79]">No daily data in this range.</p>;
  const max = Math.max(...points.map((p) => p.value), 1);
  return (
    <div>
      <div className="h-40 flex items-end gap-1">
        {points.map((p) => (
          <div
            key={p.metricDate}
            title={`${p.metricDate}: ${Math.round(p.value).toLocaleString()}`}
            className="flex-1 rounded-t min-w-[2px]"
            style={{ height: `${Math.max((p.value / max) * 100, 2)}%`, backgroundColor: color }}
          />
        ))}
      </div>
      <div className="flex justify-between mt-2 text-[10px] text-[#a1a5b3]">
        <span>{points[0].metricDate}</span>
        <span>{points[points.length - 1].metricDate}</span>
      </div>
    </div>
  );
}

export function AdminDashboardScreen() {
  const [tab, setTab] = useState('overview');
  const [days, setDays] = useState('30');
  const range = useMemo(() => rangeQuery(days), [days]);
  const dashboard = useAdminResource<AdminDashboardOverview>(`/api/admin/analytics/dashboard?${range}`);
  const engagement = useAdminResource<AnalyticsEngagement>(`/api/admin/analytics/engagement?${range}`);
  const flags = useAdminResource<Page<AdminFlagItem>>('/api/admin/ai/flags?status=OPEN&limit=50');
  const reports = useAdminResource<Page<AdminMemberReportItem>>('/api/admin/reports?status=OPEN&limit=50');

  const totals = dashboard.data?.totals ?? {};
  const latest = dashboard.data?.latest ?? {};
  const series = dashboard.data?.series ?? {};
  const dimensions = dashboard.data?.dimensions;
  const openFlags = flags.data?.items ?? [];
  const openReports = reports.data?.items ?? [];
  const eventTotals = useMemo(
    () => [...(engagement.data?.totals ?? [])].sort((a, b) => b.count - a.count),
    [engagement.data],
  );
  const dash = (loading: boolean, value: string) => (loading ? '…' : value);
  const rangeLabel = RANGE_OPTIONS.find((o) => o.value === days)?.label ?? `Last ${days} days`;
  const error = dashboard.error ?? engagement.error ?? flags.error ?? reports.error;

  function reloadAll() {
    void dashboard.reload();
    void engagement.reload();
    void flags.reload();
    void reports.reload();
  }

  function exportDashboard() {
    if (!dashboard.data) return;
    downloadJson(`dashboard-${days}d.json`, {
      generatedAt: new Date().toISOString(),
      openFlags: openFlags.length,
      openReports: openReports.length,
      dashboard: dashboard.data,
    });
  }

  const kpis = [
    { key: 'engagement', label: 'Engagement', icon: Activity, iconBg: 'bg-[#0f6fec]/10 text-[#0f6fec]' },
    { key: 'profile_views', label: 'Profile views', icon: Eye, iconBg: 'bg-[#0cbc87]/10 text-[#0cbc87]' },
    { key: 'impressions', label: 'Impressions', icon: TrendingUp, iconBg: 'bg-[#6610f2]/10 text-[#6610f2]' },
    { key: 'reach', label: 'Reach', icon: Users, iconBg: 'bg-[#e91e8c]/10 text-[#e91e8c]' },
  ] as const;

  const safetyQueue = (
    <TCard className="!rounded-2xl">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold text-[#14191e]">Safety queue</h3>
        <DesignLink href="/admin/safety" className="text-xs font-semibold text-[#0f6fec]">View all</DesignLink>
      </div>
      {openFlags.slice(0, 4).map((flag) => (
        <div key={flag.id} className="p-3 rounded-xl bg-[#f5f6f8] mb-2 last:mb-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#14191e]">{flagCategoryLabel(flag.category)}</p>
            <TBadge color={flagPriority(flag) === 'Critical' ? 'danger' : 'warning'}>{flagPriority(flag)}</TBadge>
          </div>
          <p className="text-[10px] text-[#676a79] mt-1 line-clamp-1">{flag.target?.body ?? 'Content unavailable'}</p>
        </div>
      ))}
      {!flags.loading && openFlags.length === 0 ? <p className="text-xs text-[#676a79]">No open flags.</p> : null}
      <p className="text-[10px] text-[#a1a5b3] mt-3">
        {dash(reports.loading, openReports.length.toLocaleString())} open member report{openReports.length === 1 ? '' : 's'}
      </p>
    </TCard>
  );

  return (
    <AdminShell
      title="Community Dashboard"
      subtitle="Monitor growth, engagement, and platform health"
      action={
        <div className="flex gap-2">
          <select
            aria-label="Date range"
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="text-sm bg-white border border-[#e8eaed] rounded-xl px-3 py-2 text-[#676a79]"
          >
            {RANGE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          <TBtn variant="outline" size="sm" onClick={exportDashboard} disabled={!dashboard.data}>
            <Download size={14} className="inline mr-1" />Export
          </TBtn>
        </div>
      }
    >
      <AdminTabs
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'engagement', label: 'Engagement' },
          { id: 'audiences', label: 'Audiences' },
          { id: 'safety', label: 'Safety' },
          { id: 'network', label: 'Network' },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="mt-6">
        <ErrorBanner message={error} onRetry={reloadAll} />
      </div>

      {tab === 'overview' ? (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {kpis.map((kpi) => (
              <AdminStatCard
                key={kpi.key}
                label={kpi.label}
                value={dash(dashboard.loading, formatMetricValue(totals[kpi.key]))}
                compareText={rangeLabel}
                icon={kpi.icon}
                iconBg={kpi.iconBg}
              />
            ))}
          </div>
          <div className="grid lg:grid-cols-3 gap-4 mt-4">
            <div className="lg:col-span-2 space-y-4">
              <TCard className="!rounded-2xl">
                <h3 className="text-sm font-bold text-[#14191e] mb-1">Device share</h3>
                <p className="text-xs text-[#676a79] mb-4">Where members are using the platform</p>
                <BreakdownBars rows={dimensions?.device_share ?? []} empty={dashboard.loading ? 'Loading…' : 'No device data aggregated for this range yet.'} />
              </TCard>
              <TCard className="!rounded-2xl">
                <h3 className="text-sm font-bold text-[#14191e] mb-1">Engagement trend</h3>
                <p className="text-xs text-[#676a79] mb-4">Daily engagement aggregate</p>
                <SeriesBars points={series.engagement ?? []} color="#0f6fec" />
              </TCard>
            </div>
            <div className="space-y-4">
              <TCard className="!rounded-2xl">
                <h3 className="text-sm font-bold text-[#14191e] mb-1">Platform pulse</h3>
                <p className="text-xs text-[#676a79] mb-4">Latest daily aggregates</p>
                <div className="space-y-3">
                  {[
                    { label: 'Daily active', value: latest.dau },
                    { label: 'Monthly active', value: latest.mau },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <span className="text-sm text-[#676a79]">{row.label}</span>
                      <span className="text-sm font-bold text-[#14191e]">{row.value ? formatMetricValue(row.value.value) : '—'}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm text-[#676a79]">Open flags</span>
                    <span className="text-sm font-bold text-[#14191e]">{dash(flags.loading, openFlags.length.toLocaleString())}</span>
                  </div>
                </div>
              </TCard>
              {safetyQueue}
            </div>
          </div>
        </>
      ) : null}

      {tab === 'engagement' ? (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 space-y-4">
            <TCard className="!rounded-2xl">
              <h3 className="text-sm font-bold text-[#14191e] mb-1">Engagement series</h3>
              <p className="text-xs text-[#676a79] mb-4">
                {dash(dashboard.loading, formatMetricValue(totals.engagement))} total · {rangeLabel}
              </p>
              <SeriesBars points={series.engagement ?? []} color="#0f6fec" />
            </TCard>
            <TCard className="!rounded-2xl">
              <h3 className="text-sm font-bold text-[#14191e] mb-1">Impressions &amp; reach</h3>
              <p className="text-xs text-[#676a79] mb-4">Daily impressions</p>
              <SeriesBars points={series.impressions ?? []} color="#6610f2" />
            </TCard>
          </div>
          <TCard className="!rounded-2xl">
            <h3 className="text-sm font-bold text-[#14191e] mb-1">Event totals</h3>
            <p className="text-xs text-[#676a79] mb-4">Most frequent tracked events</p>
            {eventTotals.length === 0 ? (
              <p className="text-xs text-[#676a79]">{engagement.loading ? 'Loading…' : 'No events recorded in this range.'}</p>
            ) : (
              <div className="space-y-3">
                {eventTotals.slice(0, 8).map((row, i) => (
                  <HorizontalBar
                    key={row.eventKey}
                    label={`${row.eventKey} · ${row.count.toLocaleString()}`}
                    value={row.count}
                    max={eventTotals[0].count || 1}
                    color={DASH_COLORS[i % DASH_COLORS.length]}
                  />
                ))}
              </div>
            )}
          </TCard>
        </div>
      ) : null}

      {tab === 'audiences' ? (
        <div className="grid md:grid-cols-2 gap-4">
          <TCard className="!rounded-2xl">
            <h3 className="text-sm font-bold text-[#14191e] mb-1">Age</h3>
            <p className="text-xs text-[#676a79] mb-4">Share of audience by age group</p>
            <BreakdownBars rows={dimensions?.age_share ?? []} empty={dashboard.loading ? 'Loading…' : 'No age data aggregated for this range yet.'} />
          </TCard>
          <TCard className="!rounded-2xl">
            <h3 className="text-sm font-bold text-[#14191e] mb-1">Location</h3>
            <p className="text-xs text-[#676a79] mb-4">Share of audience by location</p>
            <BreakdownBars rows={dimensions?.location_share ?? []} empty={dashboard.loading ? 'Loading…' : 'No location data aggregated for this range yet.'} />
          </TCard>
        </div>
      ) : null}

      {tab === 'safety' ? (
        <TCard className="!rounded-2xl">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-[#14191e]">Open flags</h3>
              <p className="text-xs text-[#676a79] mt-0.5">
                {dash(flags.loading, openFlags.length.toLocaleString())} AI flags and {dash(reports.loading, openReports.length.toLocaleString())} member reports awaiting review
              </p>
            </div>
            <DesignLink href="/admin/safety"><TBtn variant="outline" size="sm">Open safety</TBtn></DesignLink>
          </div>
          {openFlags.length === 0 ? (
            <p className="text-sm text-[#676a79]">{flags.loading ? 'Loading…' : 'No open flags.'}</p>
          ) : (
            <div className="space-y-2">
              {openFlags.map((flag) => (
                <div key={flag.id} className="p-3 rounded-xl bg-[#f5f6f8]">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#14191e]">{flagCategoryLabel(flag.category)}</p>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-[#a1a5b3]">{formatDateTime(flag.createdAt)}</span>
                      <TBadge color={flagPriority(flag) === 'Critical' ? 'danger' : flagPriority(flag) === 'High' ? 'warning' : 'muted'}>{flagPriority(flag)}</TBadge>
                    </div>
                  </div>
                  <p className="text-xs text-[#676a79] mt-1 line-clamp-2">{flag.target?.body ?? 'Content unavailable'}</p>
                </div>
              ))}
            </div>
          )}
        </TCard>
      ) : null}

      {tab === 'network' ? (
        <>
          <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <AdminStatCard label="Organic signups" value={dash(dashboard.loading, formatMetricValue(totals.organic_signups))} compareText={rangeLabel} icon={UserPlus} iconBg="bg-[#0cbc87]/10 text-[#0cbc87]" />
            <AdminStatCard label="Paid signups" value={dash(dashboard.loading, formatMetricValue(totals.paid_signups))} compareText={rangeLabel} icon={TrendingUp} iconBg="bg-[#0f6fec]/10 text-[#0f6fec]" />
            <AdminStatCard label="Churned" value={dash(dashboard.loading, formatMetricValue(totals.churned))} compareText={rangeLabel} icon={Clock} iconBg="bg-[#d6293e]/10 text-[#d6293e]" />
            <AdminStatCard label="Total signups" value={dash(dashboard.loading, formatMetricValue(totals.signups))} compareText={rangeLabel} icon={Users} iconBg="bg-[#6610f2]/10 text-[#6610f2]" />
          </div>
          <div className="grid md:grid-cols-2 gap-4 mt-4">
            <TCard className="!rounded-2xl">
              <h3 className="text-sm font-bold text-[#14191e] mb-1">Daily active (DAU)</h3>
              <p className="text-xs text-[#676a79] mb-3">
                Latest: {latest.dau ? `${formatMetricValue(latest.dau.value)} on ${latest.dau.metricDate}` : 'no aggregate yet'}
              </p>
              <SeriesBars points={series.dau ?? []} color="#0cbc87" />
            </TCard>
            <TCard className="!rounded-2xl">
              <h3 className="text-sm font-bold text-[#14191e] mb-1">Monthly active (MAU)</h3>
              <p className="text-xs text-[#676a79] mb-3">
                Latest: {latest.mau ? `${formatMetricValue(latest.mau.value)} on ${latest.mau.metricDate}` : 'no aggregate yet'}
              </p>
              <SeriesBars points={series.mau ?? []} color="#6610f2" />
            </TCard>
          </div>
        </>
      ) : null}
    </AdminShell>
  );
}

const USER_SEARCH_KEYS: (keyof AdminUserItem)[] = ['displayName', 'email', 'username', 'role'];
const USER_ACTION_COPY = {
  suspend: { title: 'Suspend member', confirm: 'Suspend', danger: true, past: 'suspended' },
  ban: { title: 'Ban member', confirm: 'Ban member', danger: true, past: 'banned' },
  restore: { title: 'Restore access', confirm: 'Restore access', danger: false, past: 'restored' },
} as const;
type UserAction = keyof typeof USER_ACTION_COPY;

export function AdminUsersScreen() {
  const page = useAdminPage<AdminUserItem>('/api/admin/users?limit=100');
  const [pending, setPending] = useState<{ user: AdminUserItem; action: UserAction } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function applyAction(reason: string) {
    if (!pending) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await adminPost<{ status: AdminUserItem['status'] }>(
        `/api/admin/users/${encodeURIComponent(pending.user.id)}/${pending.action}`,
        { reason },
      );
      page.setItems((current) => current.map((u) => (u.id === pending.user.id ? { ...u, status: res.status } : u)));
      setNotice(`${pending.user.displayName ?? pending.user.email} was ${USER_ACTION_COPY[pending.action].past}.`);
      setPending(null);
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const columns: Column<AdminUserItem>[] = [
    {
      key: 'name',
      label: 'Member',
      sortable: true,
      sortValue: (r) => r.displayName ?? r.email,
      render: (r) => (
        <div className="flex items-center gap-3">
          <TAvatar name={r.displayName ?? r.email} size="sm" />
          <div>
            <p className="font-semibold text-[#14191e]">{r.displayName ?? 'Unnamed member'}</p>
            <p className="text-xs text-[#a1a5b3]">{r.username ? `@${r.username}` : '—'}</p>
          </div>
        </div>
      ),
    },
    { key: 'email', label: 'Email', sortable: true, sortValue: (r) => r.email, render: (r) => <span className="text-[#676a79]">{r.email}</span> },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <TBadge color={userStatusColor(r.status)}>{STATUS_LABEL[r.status]}</TBadge>,
    },
    { key: 'role', label: 'Role', sortable: true, sortValue: (r) => r.role, render: (r) => <span className="text-[#676a79]">{r.role}</span> },
    { key: 'posts', label: 'Posts', sortable: true, sortValue: (r) => r.postCount, render: (r) => <span className="font-semibold text-[#14191e]">{r.postCount}</span> },
    {
      key: 'lastActive',
      label: 'Last active',
      sortable: true,
      sortValue: (r) => r.lastLoginAt ?? '',
      render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.lastLoginAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex gap-1">
          <DesignLink href={`/admin/users/detail?id=${encodeURIComponent(r.id)}`}><TBtn variant="soft" size="sm"><Eye size={12} /></TBtn></DesignLink>
          {r.status === 'ACTIVE' ? (
            <TBtn variant="outline" size="sm" onClick={() => { setActionError(null); setPending({ user: r, action: 'suspend' }); }}>Suspend</TBtn>
          ) : r.status === 'SUSPENDED' || r.status === 'BANNED' ? (
            <TBtn variant="outline" size="sm" onClick={() => { setActionError(null); setPending({ user: r, action: 'restore' }); }}>Restore</TBtn>
          ) : null}
          {r.status === 'ACTIVE' || r.status === 'SUSPENDED' ? (
            <TBtn variant="danger" size="sm" onClick={() => { setActionError(null); setPending({ user: r, action: 'ban' }); }}>Ban</TBtn>
          ) : null}
        </div>
      ),
    },
  ];

  const roleOptions = useMemo(
    () => Array.from(new Set(page.items.map((u) => u.role).filter(Boolean))).sort().map((role) => ({ value: role, label: role })),
    [page.items],
  );

  return (
    <AdminShell
      title="Users"
      subtitle="Search, filter, sort, and manage member accounts"
      action={
        <TBtn variant="outline" size="sm" onClick={() => downloadCsv('users.csv', page.items.map((u) => ({ name: u.displayName, username: u.username, email: u.email, status: u.status, role: u.role, posts: u.postCount, joined: u.joinedAt, lastLogin: u.lastLoginAt })))}>
          <Download size={14} className="inline mr-1" />Export
        </TBtn>
      }
    >
      <ErrorBanner message={page.error} onRetry={page.reload} />
      {notice ? <div className="mb-4 p-3 rounded-xl bg-[#0cbc87]/10 text-sm text-[#087f60]">{notice}</div> : null}
      <DataTable
        columns={columns}
        data={page.items}
        rowKey={(r) => r.id}
        searchKeys={USER_SEARCH_KEYS}
        searchPlaceholder="Search by name, email, username, role..."
        emptyTitle={page.loading ? 'Loading members…' : 'No members found'}
        selectable={false}
        filters={[
          {
            id: 'status',
            label: 'Status',
            options: [
              { value: 'ACTIVE', label: 'Active' },
              { value: 'SUSPENDED', label: 'Suspended' },
              { value: 'BANNED', label: 'Banned' },
              { value: 'PENDING_VERIFICATION', label: 'Pending' },
            ],
            filterFn: (r, v) => r.status === v,
          },
          {
            id: 'role',
            label: 'Role',
            options: roleOptions,
            filterFn: (r, v) => r.role === v,
          },
        ]}
        pageSize={8}
      />
      <LoadMore visible={Boolean(page.nextCursor)} loading={page.loading} onClick={page.loadMore} />
      {pending ? (
        <ConfirmDialog
          title={USER_ACTION_COPY[pending.action].title}
          description={`${pending.user.displayName ?? pending.user.email} (${pending.user.email}). ${pending.action === 'restore' ? 'They will regain access immediately.' : 'Their active sessions will be signed out.'}`}
          confirmLabel={USER_ACTION_COPY[pending.action].confirm}
          danger={USER_ACTION_COPY[pending.action].danger}
          requireReason
          busy={busy}
          error={actionError}
          onConfirm={applyAction}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </AdminShell>
  );
}

const fallbackRoleDefinitions = [
  {
    name: 'Member',
    count: 0,
    description: 'Participate in Circles, post, respond, invite, report, and block.',
    color: 'bg-[#f5f6f8] text-[#676a79]',
  },
  {
    name: 'Community Guide',
    count: 0,
    description: 'Welcome members and guide conversations in assigned Circles.',
    color: 'bg-[#0cbc87]/10 text-[#087f60]',
  },
  {
    name: 'Moderator',
    count: 0,
    description: 'Review reports, remove content, warn, restrict, suspend, and ban.',
    color: 'bg-[#f7c32e]/15 text-[#9b7900]',
  },
  {
    name: 'Admin',
    count: 0,
    description: 'Manage members, roles, Circles, moderation, content, and reports.',
    color: 'bg-[#6610f2]/10 text-[#6610f2]',
  },
  {
    name: 'Owner',
    count: 0,
    description: 'Full platform control, including owners and security settings.',
    color: 'bg-[#0f6fec]/10 text-[#0f6fec]',
  },
];

const fallbackPermissionRows = [
  { label: 'Post, respond, invite & block', values: [true, true, true, true, true] },
  { label: 'Guide assigned Circles', values: [false, true, true, true, true] },
  { label: 'Review member reports', values: [false, false, true, true, true] },
  { label: 'Remove posts and comments', values: [false, false, true, true, true] },
  { label: 'Warn or restrict members', values: [false, false, true, true, true] },
  { label: 'Suspend or ban members', values: [false, false, true, true, true] },
  { label: 'Assign roles', values: [false, false, false, true, true] },
  { label: 'Manage admins and security', values: [false, false, false, false, true] },
];

type RoleDefinition = { name: string; count: number; description: string; color: string; primaryKey?: string | null };
type TeamMember = { id: string; name: string; email: string; username: string; role: string; roleKey?: string };
type RolesApiResponse = {
  roles: RoleDefinition[];
  permissions: { label: string; values: boolean[] }[];
  team: TeamMember[];
};

type RoleChange =
  | { kind: 'change'; member: TeamMember; toRole: RoleDefinition }
  | { kind: 'remove'; member: TeamMember }
  | { kind: 'assign'; email: string; role: RoleDefinition };

export function AdminRolesScreen() {
  const [tab, setTab] = useState('roles');
  const [roleDefinitions, setRoleDefinitions] = useState<RoleDefinition[]>(fallbackRoleDefinitions);
  const [permissionRows, setPermissionRows] = useState(fallbackPermissionRows);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pending, setPending] = useState<RoleChange | null>(null);
  const [assigning, setAssigning] = useState(false);
  const [assignEmail, setAssignEmail] = useState('');
  const [assignRoleName, setAssignRoleName] = useState('Moderator');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminRequest<RolesApiResponse>('/api/admin/roles');
      if (data.roles?.length) setRoleDefinitions(data.roles);
      if (data.permissions?.length) setPermissionRows(data.permissions);
      if (data.team) setTeam(data.team);
      setLoadError(null);
    } catch (err) {
      setLoadError(actionMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const assignable = roleDefinitions.filter((role) => role.primaryKey);

  async function confirmChange() {
    if (!pending) return;
    setBusy(true);
    setActionError(null);
    try {
      if (pending.kind === 'remove') {
        if (!pending.member.roleKey) throw new Error('Role key unavailable for this assignment.');
        await adminDelete(`/api/admin/roles/assign/${encodeURIComponent(pending.member.id)}/${encodeURIComponent(pending.member.roleKey)}`);
        setNotice(`Removed ${pending.member.role} from ${pending.member.name}.`);
      } else if (pending.kind === 'change') {
        const { member, toRole } = pending;
        if (!toRole.primaryKey) {
          if (!member.roleKey) throw new Error('Role key unavailable for this assignment.');
          await adminDelete(`/api/admin/roles/assign/${encodeURIComponent(member.id)}/${encodeURIComponent(member.roleKey)}`);
          setNotice(`${member.name} is now a Member.`);
        } else {
          await adminPost('/api/admin/roles/assign', {
            userId: member.id,
            roleKey: toRole.primaryKey,
            replaceRoleKey: member.roleKey ?? null,
          });
          setNotice(`${member.name} is now ${toRole.name}.`);
        }
      } else {
        await adminPost('/api/admin/roles/assign', { email: pending.email, roleKey: pending.role.primaryKey });
        setNotice(`Assigned ${pending.role.name} to ${pending.email}.`);
        setAssigning(false);
        setAssignEmail('');
      }
      setPending(null);
      await load();
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function describePending(change: RoleChange) {
    if (change.kind === 'remove') return `Remove ${change.member.role} access from ${change.member.name} (${change.member.email})? They keep their member account.`;
    if (change.kind === 'change') return `Change ${change.member.name} from ${change.member.role} to ${change.toRole.name}? This takes effect immediately and is written to the audit log.`;
    return `Give ${change.email} the ${change.role.name} role? This takes effect immediately and is written to the audit log.`;
  }

  const startAssign = () => {
    const role = assignable.find((r) => r.name === assignRoleName);
    if (!role || !assignEmail.trim()) return;
    setActionError(null);
    setPending({ kind: 'assign', email: assignEmail.trim(), role });
  };

  return (
    <AdminShell
      title="Roles & permissions"
      subtitle="Give trusted people only the access they need"
      action={<TBtn size="sm" onClick={() => { setActionError(null); setAssigning(true); }}><UserCog size={14} className="inline mr-1" />Assign role</TBtn>}
    >
      <div className="mb-5 p-4 rounded-xl border border-[#0f6fec]/20 bg-[#0f6fec]/5 flex items-start gap-3">
        <LockKeyhole size={18} className="text-[#0f6fec] shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold text-[#14191e]">Permissions are enforced by role</p>
          <p className="text-xs text-[#676a79] mt-1 leading-relaxed">
            Moderation actions always require a reason and are written to the audit log. Members can block others without removing them from the platform.
          </p>
        </div>
      </div>

      <ErrorBanner message={loadError} onRetry={load} />
      {notice ? <div className="mb-4 p-3 rounded-xl bg-[#0cbc87]/10 text-sm text-[#087f60]">{notice}</div> : null}

      <AdminTabs
        tabs={[
          { id: 'roles', label: 'Role overview' },
          { id: 'permissions', label: 'Permission matrix' },
          { id: 'team', label: 'Trusted team' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {loading && <p className="mt-5 text-sm text-[#676a79]">Loading live role data…</p>}

      {tab === 'roles' && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 mt-5">
          {roleDefinitions.map((role, index) => (
            <TCard key={role.name} className="!rounded-xl">
              <div className="flex items-center justify-between gap-3">
                <span className={`w-10 h-10 rounded-lg flex items-center justify-center ${role.color}`}>
                  {index < 2 ? <Users size={18} /> : index === 2 ? <ShieldCheck size={18} /> : <KeyRound size={18} />}
                </span>
                <TBadge color="muted">{role.count.toLocaleString()} people</TBadge>
              </div>
              <h3 className="text-base font-bold text-[#14191e] mt-4">{role.name}</h3>
              <p className="text-xs text-[#676a79] mt-2 leading-relaxed min-h-10">{role.description}</p>
              <button type="button" onClick={() => setTab('permissions')} className="mt-4 text-xs font-bold text-[#0f6fec] hover:underline">
                View permissions
              </button>
            </TCard>
          ))}
        </div>
      )}

      {tab === 'permissions' && (
        <TCard className="p-0 overflow-x-auto !rounded-xl mt-5">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="border-b border-[#e8eaed] bg-[#f8f9fb]">
                <th className="text-left px-4 py-3 text-xs font-bold text-[#676a79]">Permission</th>
                {roleDefinitions.map((role) => (
                  <th key={role.name} className="px-3 py-3 text-center text-xs font-bold text-[#676a79]">{role.name}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e8eaed]">
              {permissionRows.map((permission) => (
                <tr key={permission.label}>
                  <td className="px-4 py-3 text-xs font-semibold text-[#14191e]">{permission.label}</td>
                  {permission.values.map((allowed, index) => (
                    <td key={`${permission.label}-${roleDefinitions[index]?.name ?? index}`} className="px-3 py-3 text-center">
                      {allowed ? (
                        <span className="inline-flex w-6 h-6 rounded-full bg-[#0cbc87]/10 text-[#0cbc87] items-center justify-center">✓</span>
                      ) : (
                        <span className="text-[#c8cbd2]">—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TCard>
      )}

      {tab === 'team' && (
        <div className="grid lg:grid-cols-2 gap-4 mt-5">
          {!loading && team.length === 0 ? (
            <TCard className="!rounded-xl text-sm text-[#676a79] lg:col-span-2">No trusted team members yet.</TCard>
          ) : null}
          {team.map((member) => (
            <TCard key={`${member.id}-${member.roleKey ?? member.role}`} className="!rounded-xl flex items-center gap-3">
              <TAvatar name={member.name} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[#14191e]">{member.name}</p>
                <p className="text-xs text-[#676a79] truncate">{member.email}</p>
              </div>
              <select
                aria-label={`Role for ${member.name}`}
                value={member.role}
                onChange={(e) => {
                  const toRole = roleDefinitions.find((r) => r.name === e.target.value);
                  if (!toRole || toRole.name === member.role) return;
                  setActionError(null);
                  setPending({ kind: 'change', member, toRole });
                }}
                className="text-xs font-semibold border border-[#e8eaed] rounded-lg px-2 py-2 text-[#676a79] bg-white"
              >
                {roleDefinitions.map((role) => (
                  <option key={role.name} value={role.name}>{role.name}</option>
                ))}
              </select>
              <TBtn variant="danger" size="sm" aria-label={`Remove role from ${member.name}`} onClick={() => { setActionError(null); setPending({ kind: 'remove', member }); }}>
                <Trash2 size={12} />
              </TBtn>
            </TCard>
          ))}
        </div>
      )}

      {assigning && !pending ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" role="dialog" aria-modal="true" aria-label="Assign role">
          <TCard className="!rounded-2xl w-full max-w-md">
            <h3 className="text-base font-bold text-[#14191e]">Assign role</h3>
            <p className="text-xs text-[#676a79] mt-1">Enter the email of an active member, then choose a role.</p>
            <label className="block mt-4 text-xs font-semibold text-[#14191e]">Member email
              <input type="email" value={assignEmail} onChange={(e) => setAssignEmail(e.target.value)} className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 font-normal" placeholder="name@example.com" />
            </label>
            <label className="block mt-3 text-xs font-semibold text-[#14191e]">Role
              <select value={assignRoleName} onChange={(e) => setAssignRoleName(e.target.value)} className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 bg-white font-normal">
                {assignable.map((role) => (
                  <option key={role.name} value={role.name}>{role.name}</option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-2 mt-5">
              <TBtn variant="outline" size="sm" onClick={() => setAssigning(false)}>Cancel</TBtn>
              <TBtn size="sm" disabled={!assignEmail.trim() || assignable.length === 0} onClick={startAssign}>Continue</TBtn>
            </div>
          </TCard>
        </div>
      ) : null}

      {pending ? (
        <ConfirmDialog
          title={pending.kind === 'remove' ? 'Remove role' : pending.kind === 'change' ? 'Change role' : 'Confirm role assignment'}
          description={describePending(pending)}
          confirmLabel={pending.kind === 'remove' ? 'Remove role' : 'Confirm'}
          danger={pending.kind === 'remove'}
          busy={busy}
          error={actionError}
          onConfirm={confirmChange}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </AdminShell>
  );
}

export function AdminUserDetailScreen() {
  const searchParams = useSearchParams();
  const userId = searchParams.get('id');
  const { data: user, loading, error, reload } = useAdminResource<AdminUserDetail>(
    userId ? `/api/admin/users/${encodeURIComponent(userId)}` : null,
  );
  const [pending, setPending] = useState<UserAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function applyAction(reason: string) {
    if (!user || !pending) return;
    setBusy(true);
    setActionError(null);
    try {
      await adminPost(`/api/admin/users/${encodeURIComponent(user.id)}/${pending}`, { reason });
      setNotice(`Member ${USER_ACTION_COPY[pending].past}.`);
      setPending(null);
      await reload();
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const canRestore = user?.status === 'SUSPENDED' || user?.status === 'BANNED';

  return (
    <AdminShell
      title="User detail"
      subtitle={user ? `${user.username ? `@${user.username} · ` : ''}${user.email}` : 'Member account'}
      action={
        <DesignLink href="/admin/users"><TBtn variant="outline" size="sm">Back to users</TBtn></DesignLink>
      }
    >
      {!userId ? <ErrorBanner message="No member selected. Open a member from the Users list." /> : null}
      <ErrorBanner message={error} onRetry={reload} />
      {notice ? <div className="mb-4 p-3 rounded-xl bg-[#0cbc87]/10 text-sm text-[#087f60]">{notice}</div> : null}
      {loading && !user ? <TCard className="text-sm text-[#676a79]">Loading member…</TCard> : null}
      {user ? (
        <div className="grid lg:grid-cols-[2fr_1fr] gap-4">
          <TCard className="!rounded-2xl">
            <div className="flex flex-col sm:flex-row sm:items-start gap-4 mb-6">
              <TAvatar name={user.displayName ?? user.email} size="lg" />
              <div className="flex-1">
                <h2 className="text-xl font-bold text-[#14191e]">{user.displayName ?? 'Unnamed member'}</h2>
                <p className="text-sm text-[#676a79]">{user.username ? `@${user.username} · ` : ''}{user.email}</p>
                <div className="flex flex-wrap gap-2 mt-3">
                  <TBadge color={userStatusColor(user.status)}>{STATUS_LABEL[user.status]}</TBadge>
                  <TBadge color="muted">{user.role}</TBadge>
                </div>
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-3 mb-6">
              {[
                { label: 'Posts', value: String(user.postCount) },
                { label: 'Joined', value: new Date(user.joinedAt).toLocaleDateString() },
                { label: 'Last active', value: formatDateTime(user.lastLoginAt) },
              ].map((item) => (
                <div key={item.label} className="p-3 rounded-xl bg-[#f5f6f8] text-center">
                  <p className="text-sm font-bold text-[#14191e]">{item.value}</p>
                  <p className="text-[10px] text-[#676a79] font-semibold uppercase mt-1">{item.label}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              {canRestore ? (
                <TBtn variant="soft" onClick={() => { setActionError(null); setPending('restore'); }}>Restore access</TBtn>
              ) : null}
              {user.status === 'ACTIVE' ? (
                <>
                  <TBtn variant="outline" onClick={() => { setActionError(null); setPending('suspend'); }}>Suspend</TBtn>
                  <TBtn variant="danger" onClick={() => { setActionError(null); setPending('ban'); }}>Ban member</TBtn>
                </>
              ) : null}
              {user.status === 'SUSPENDED' ? (
                <TBtn variant="danger" onClick={() => { setActionError(null); setPending('ban'); }}>Ban member</TBtn>
              ) : null}
            </div>
          </TCard>
          <div className="space-y-4">
            <TCard className="!rounded-2xl">
              <h3 className="text-sm font-bold text-[#14191e] mb-3">Enforcement history</h3>
              {user.history.length === 0 ? (
                <p className="text-xs text-[#676a79]">No admin actions recorded for this member.</p>
              ) : (
                <div className="space-y-3">
                  {user.history.map((entry) => (
                    <div key={entry.id} className="flex gap-3">
                      <div className="w-8 h-8 rounded-full bg-[#d6293e]/10 flex items-center justify-center shrink-0">
                        <AlertTriangle size={14} className="text-[#d6293e]" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#14191e]">{auditActionLabel(entry.action)}</p>
                        <p className="text-xs text-[#676a79] mt-1">
                          {formatDateTime(entry.occurredAt)} · {entry.actor}{entry.reason ? ` — ${entry.reason}` : ''}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </TCard>
            <TCard className="!rounded-2xl">
              <h3 className="text-sm font-bold text-[#14191e] mb-3">Quick actions</h3>
              <div className="space-y-2">
                <DesignLink href="/admin/roles" className="block px-3 py-2 text-sm font-semibold text-[#676a79] hover:text-[#0f6fec] rounded-lg hover:bg-[#f5f6f8] transition-colors">
                  Change role
                </DesignLink>
                <DesignLink href="/admin/audit" className="block px-3 py-2 text-sm font-semibold text-[#676a79] hover:text-[#0f6fec] rounded-lg hover:bg-[#f5f6f8] transition-colors">
                  View audit log
                </DesignLink>
              </div>
            </TCard>
          </div>
        </div>
      ) : null}
      {pending && user ? (
        <ConfirmDialog
          title={USER_ACTION_COPY[pending].title}
          description={`${user.displayName ?? user.email} (${user.email}).`}
          confirmLabel={USER_ACTION_COPY[pending].confirm}
          danger={USER_ACTION_COPY[pending].danger}
          requireReason
          busy={busy}
          error={actionError}
          onConfirm={applyAction}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </AdminShell>
  );
}

export function AdminCirclesScreen() {
  const { data, loading, error, reload } = useAdminResource<{ items: AdminCircleRow[] }>('/api/admin/circles?limit=100');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const rows = data?.items ?? [];

  async function setStatus(id: string, action: 'activate' | 'archive' | 'feature' | 'unfeature') {
    setBusyId(id);
    setActionError(null);
    try {
      await adminPost(`/api/admin/circles/${encodeURIComponent(id)}/${action}`, {});
      await reload();
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  const columns: Column<AdminCircleRow>[] = [
    {
      key: 'name',
      label: 'Circle',
      sortable: true,
      sortValue: (r) => r.name,
      render: (r) => (
        <div>
          <p className="font-semibold text-[#14191e]">{r.name}</p>
          <p className="text-xs text-[#a1a5b3]">/{r.slug}</p>
        </div>
      ),
    },
    {
      key: 'members',
      label: 'Members',
      sortable: true,
      sortValue: (r) => r.memberCount,
      render: (r) => <span>{r.memberCount.toLocaleString()}</span>,
    },
    {
      key: 'access',
      label: 'Access',
      sortable: true,
      sortValue: (r) => r.visibility,
      render: (r) => <TBadge color="muted">{r.visibility} · {r.joinPolicy}</TBadge>,
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => (
        <div className="flex flex-wrap items-center gap-1">
          <TBadge color={r.status === 'ACTIVE' ? 'success' : r.status === 'PENDING' ? 'warning' : 'muted'}>{r.status}</TBadge>
          {r.adminFeatured ? <TBadge color="primary">Featured</TBadge> : null}
        </div>
      ),
    },
    {
      key: 'created',
      label: 'Created',
      sortable: true,
      sortValue: (r) => r.createdAt,
      render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.createdAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex gap-1">
          <DesignLink href={`/app/circles/${r.id}`}>
            <TBtn variant="soft" size="sm" aria-label="View circle">
              <Eye size={12} />
            </TBtn>
          </DesignLink>
          {r.status !== 'ACTIVE' ? (
            <TBtn size="sm" disabled={busyId === r.id} onClick={() => void setStatus(r.id, 'activate')}>
              Activate
            </TBtn>
          ) : null}
          {r.adminFeatured ? (
            <TBtn variant="soft" size="sm" disabled={busyId === r.id} onClick={() => void setStatus(r.id, 'unfeature')}>
              Unfeature
            </TBtn>
          ) : r.status === 'ACTIVE' ? (
            <TBtn variant="soft" size="sm" disabled={busyId === r.id} onClick={() => void setStatus(r.id, 'feature')}>
              Feature
            </TBtn>
          ) : null}
          {r.status !== 'ARCHIVED' ? (
            <TBtn variant="outline" size="sm" disabled={busyId === r.id} onClick={() => void setStatus(r.id, 'archive')}>
              Archive
            </TBtn>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <AdminShell title="Circles" subtitle="Review and manage peer-support communities">
      <ErrorBanner message={error ?? actionError} onRetry={() => void reload()} />
      {loading && !rows.length ? <p className="text-sm text-[#676a79] mb-3">Loading circles…</p> : null}
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        searchKeys={['name', 'slug', 'status', 'visibility']}
        searchPlaceholder="Search circles..."
        filters={[
          {
            id: 'status',
            label: 'Status',
            options: [
              { value: 'ACTIVE', label: 'Active' },
              { value: 'PENDING', label: 'Pending' },
              { value: 'ARCHIVED', label: 'Archived' },
            ],
            filterFn: (r, v) => r.status === v,
          },
        ]}
        pageSize={10}
      />
    </AdminShell>
  );
}

/* ---------- Helpers shared by the live admin screens ---------- */

function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  if (typeof window === 'undefined' || rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = [headers.join(','), ...rows.map((row) => headers.map((h) => escape(row[h])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function titleCase(value: string) {
  return value
    .toLowerCase()
    .split(/[_\s.]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');
}

function flagCategoryLabel(category: string) {
  return titleCase(category);
}

type FlagPriority = 'Critical' | 'High' | 'Medium';
function flagPriority(flag: Pick<AdminFlagItem, 'category' | 'confidence'>): FlagPriority {
  const confidence = flag.confidence ?? 0;
  if (flag.category === 'THREATS' || confidence >= 0.8) return 'Critical';
  if (confidence >= 0.6) return 'High';
  return 'Medium';
}

const FLAG_STATUS_LABEL: Record<AdminFlagItem['status'], string> = {
  OPEN: 'New',
  REVIEWED: 'Reviewed',
  DISMISSED: 'Dismissed',
  ACTIONED: 'Actioned',
};

/** `admin.user.suspend` -> `User suspend` style labels; categories come from the second segment. */
function auditActionLabel(action: string) {
  const parts = action.split('.');
  return titleCase(parts.slice(parts[0] === 'admin' ? 1 : 0).join(' '));
}

function auditCategory(action: string) {
  const parts = action.split('.');
  return titleCase(parts[0] === 'admin' ? parts[1] ?? 'admin' : parts[0]);
}

/* ---------- Safety (live: /admin/ai/flags) ---------- */

const FLAG_SEARCH_KEYS: (keyof AdminFlagItem)[] = ['category', 'status'];

export function AdminSafetyScreen() {
  const [tab, setTab] = useState<'ai' | 'reports'>('ai');
  const page = useAdminPage<AdminFlagItem>('/api/admin/ai/flags?limit=50');
  const reportsPage = useAdminPage<AdminMemberReportItem>('/api/admin/reports?limit=50');
  const [pending, setPending] = useState<{ flag: AdminFlagItem; status: 'REVIEWED' | 'DISMISSED' | 'ACTIONED' } | null>(null);
  const [pendingReport, setPendingReport] = useState<{ report: AdminMemberReportItem; status: 'REVIEWED' | 'DISMISSED' | 'ACTIONED' } | null>(null);
  const [reveal, setReveal] = useState<{ type: 'post' | 'comment'; id: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function disposition(reason: string) {
    if (!pending) return;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await adminRequest<AdminFlagItem>(`/api/admin/ai/flags/${encodeURIComponent(pending.flag.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: pending.status, resolutionNote: reason }),
      });
      page.setItems((current) => current.map((f) => (f.id === updated.id ? updated : f)));
      setNotice(`Flag marked ${FLAG_STATUS_LABEL[pending.status].toLowerCase()}.`);
      setPending(null);
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function dispositionReport(reason: string) {
    if (!pendingReport) return;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await adminRequest<AdminMemberReportItem>(`/api/admin/reports/${encodeURIComponent(pendingReport.report.id)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: pendingReport.status, resolutionNote: reason }),
      });
      reportsPage.setItems((current) => current.map((r) => (r.id === updated.id ? updated : r)));
      setNotice(`Member report marked ${pendingReport.status.toLowerCase()}.`);
      setPendingReport(null);
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const reportColumns: Column<AdminMemberReportItem>[] = [
    {
      key: 'type',
      label: 'Target',
      sortable: true,
      sortValue: (r) => r.targetType,
      render: (r) => <span className="font-semibold text-[#14191e] capitalize">{r.targetType}</span>,
    },
    {
      key: 'reason',
      label: 'Reason',
      sortable: true,
      sortValue: (r) => r.reason,
      render: (r) => (
        <div className="max-w-xs">
          <p className="text-sm font-semibold text-[#14191e]">{r.reason}</p>
          <p className="text-xs text-[#676a79] line-clamp-2 mt-0.5">
            {r.target && 'body' in r.target
              ? r.target.body
              : r.target && 'displayName' in r.target
                ? `@${r.target.username} · ${r.target.displayName}`
                : r.details ?? '—'}
          </p>
        </div>
      ),
    },
    {
      key: 'reporter',
      label: 'Reporter',
      sortable: true,
      sortValue: (r) => r.reporter.username,
      render: (r) => <span className="text-xs text-[#676a79]">@{r.reporter.username}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <TBadge color={r.status === 'OPEN' ? 'warning' : r.status === 'REVIEWED' ? 'primary' : 'muted'}>{r.status}</TBadge>,
    },
    {
      key: 'created',
      label: 'Filed',
      sortable: true,
      sortValue: (r) => r.createdAt,
      render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.createdAt)}</span>,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex gap-1">
          {r.status === 'OPEN' ? (
            <>
              <TBtn size="sm" onClick={() => { setActionError(null); setPendingReport({ report: r, status: 'REVIEWED' }); }}>Review</TBtn>
              <TBtn variant="outline" size="sm" onClick={() => { setActionError(null); setPendingReport({ report: r, status: 'DISMISSED' }); }}>Dismiss</TBtn>
            </>
          ) : r.status === 'REVIEWED' ? (
            <TBtn variant="soft" size="sm" onClick={() => { setActionError(null); setPendingReport({ report: r, status: 'ACTIONED' }); }}>Mark actioned</TBtn>
          ) : null}
          {r.targetType === 'post' || r.targetType === 'comment' ? (
            <TBtn variant="outline" size="sm" onClick={() => setReveal({ type: r.targetType as 'post' | 'comment', id: r.targetId })}>
              <KeyRound size={12} className="inline mr-1" />Reveal author
            </TBtn>
          ) : null}
        </div>
      ),
    },
  ];

  const columns: Column<AdminFlagItem>[] = [
    { key: 'type', label: 'Type', sortable: true, sortValue: (r) => r.category, render: (r) => <span className="font-semibold text-[#14191e]">{flagCategoryLabel(r.category)}</span> },
    {
      key: 'excerpt',
      label: 'Summary',
      render: (r) => (
        <span className="text-xs text-[#676a79] line-clamp-1 max-w-xs">
          {r.target ? `${r.target.type === 'POST' ? 'Post' : 'Comment'}: ${r.target.body}` : 'Content unavailable'}
        </span>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      sortable: true,
      sortValue: (r) => flagPriority(r),
      render: (r) => {
        const priority = flagPriority(r);
        return <TBadge color={priority === 'Critical' ? 'danger' : priority === 'High' ? 'warning' : 'muted'}>{priority}</TBadge>;
      },
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <TBadge color={r.status === 'OPEN' ? 'warning' : r.status === 'REVIEWED' ? 'primary' : 'muted'}>{FLAG_STATUS_LABEL[r.status]}</TBadge>,
    },
    {
      key: 'confidence',
      label: 'Confidence',
      sortable: true,
      sortValue: (r) => r.confidence ?? 0,
      render: (r) => <span className="text-[#676a79]">{r.confidence === null ? '—' : `${Math.round(r.confidence * 100)}%`}</span>,
    },
    { key: 'reported', label: 'Flagged', sortable: true, sortValue: (r) => r.createdAt, render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.createdAt)}</span> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex gap-1">
          {r.status === 'OPEN' ? (
            <>
              <TBtn size="sm" onClick={() => { setActionError(null); setPending({ flag: r, status: 'REVIEWED' }); }}>Review</TBtn>
              <TBtn variant="outline" size="sm" onClick={() => { setActionError(null); setPending({ flag: r, status: 'DISMISSED' }); }}>Dismiss</TBtn>
            </>
          ) : r.status === 'REVIEWED' ? (
            <TBtn variant="soft" size="sm" onClick={() => { setActionError(null); setPending({ flag: r, status: 'ACTIONED' }); }}>Mark actioned</TBtn>
          ) : null}
          {r.target ? (
            <TBtn variant="outline" size="sm" onClick={() => setReveal({ type: r.target!.type === 'POST' ? 'post' : 'comment', id: r.target!.id })}>
              <KeyRound size={12} className="inline mr-1" />Reveal author
            </TBtn>
          ) : null}
        </div>
      ),
    },
  ];

  const count = (predicate: (f: AdminFlagItem) => boolean) => page.items.filter(predicate).length;

  const reportCount = (predicate: (r: AdminMemberReportItem) => boolean) => reportsPage.items.filter(predicate).length;

  return (
    <AdminShell
      title="Safety alerts"
      subtitle="AI flags and member reports — all actions require human review"
      action={
        <TBtn
          variant="outline"
          size="sm"
          onClick={() => {
            if (tab === 'ai') {
              downloadCsv('safety-flags.csv', page.items.map((f) => ({ id: f.id, category: f.category, status: f.status, confidence: f.confidence, createdAt: f.createdAt, excerpt: f.target?.body ?? '' })));
            } else {
              downloadCsv('member-reports.csv', reportsPage.items.map((r) => ({ id: r.id, targetType: r.targetType, reason: r.reason, status: r.status, reporter: r.reporter.username, createdAt: r.createdAt })));
            }
          }}
        >
          <Download size={14} className="inline mr-1" />Export
        </TBtn>
      }
    >
      <div className="flex gap-2 mb-4">
        <TBtn size="sm" variant={tab === 'ai' ? 'soft' : 'outline'} onClick={() => setTab('ai')}>AI flags</TBtn>
        <TBtn size="sm" variant={tab === 'reports' ? 'soft' : 'outline'} onClick={() => setTab('reports')}>
          Member reports{reportsPage.items.some((r) => r.status === 'OPEN') ? ` (${reportCount((r) => r.status === 'OPEN')} open)` : ''}
        </TBtn>
      </div>
      {notice ? <div className="mb-4 p-3 rounded-xl bg-[#0cbc87]/10 text-sm text-[#087f60]">{notice}</div> : null}

      {tab === 'ai' ? (
        <>
          <ErrorBanner message={page.error} onRetry={page.reload} />
          <p className="text-xs text-[#676a79] mb-4">
            AI flags are advisory until a human chooses Actioned — then matching posts/comments are removed.
          </p>
          <div className="grid sm:grid-cols-4 gap-4 mb-4">
            {[
              { label: 'New', value: count((f) => f.status === 'OPEN'), color: 'text-[#f7c32e]' },
              { label: 'Reviewed', value: count((f) => f.status === 'REVIEWED'), color: 'text-[#0f6fec]' },
              { label: 'Critical (open)', value: count((f) => f.status === 'OPEN' && flagPriority(f) === 'Critical'), color: 'text-[#d6293e]' },
              { label: 'Dismissed', value: count((f) => f.status === 'DISMISSED'), color: 'text-[#676a79]' },
            ].map((kpi) => (
              <TCard key={kpi.label} className="!rounded-2xl text-center">
                <p className={`text-2xl font-bold ${kpi.color}`}>{kpi.value}</p>
                <p className="text-xs text-[#676a79] mt-1">{kpi.label}</p>
              </TCard>
            ))}
          </div>
          <DataTable
            columns={columns}
            data={page.items}
            rowKey={(r) => r.id}
            searchKeys={FLAG_SEARCH_KEYS}
            searchPlaceholder="Search alerts..."
            emptyTitle={page.loading ? 'Loading alerts…' : 'No safety alerts'}
            selectable={false}
            filters={[
              { id: 'status', label: 'Status', options: [{ value: 'OPEN', label: 'New' }, { value: 'REVIEWED', label: 'Reviewed' }, { value: 'DISMISSED', label: 'Dismissed' }, { value: 'ACTIONED', label: 'Actioned' }], filterFn: (r, v) => r.status === v },
              { id: 'priority', label: 'Priority', options: [{ value: 'Critical', label: 'Critical' }, { value: 'High', label: 'High' }, { value: 'Medium', label: 'Medium' }], filterFn: (r, v) => flagPriority(r) === v },
            ]}
            pageSize={8}
          />
          <LoadMore visible={Boolean(page.nextCursor)} loading={page.loading} onClick={page.loadMore} />
        </>
      ) : (
        <>
          <ErrorBanner message={reportsPage.error} onRetry={reportsPage.reload} />
          <p className="text-xs text-[#676a79] mb-4">
            Member-submitted reports for posts, comments, and profiles. Review, dismiss, or mark actioned after handling.
          </p>
          <div className="grid sm:grid-cols-4 gap-4 mb-4">
            {[
              { label: 'Open', value: reportCount((r) => r.status === 'OPEN'), color: 'text-[#f7c32e]' },
              { label: 'Reviewed', value: reportCount((r) => r.status === 'REVIEWED'), color: 'text-[#0f6fec]' },
              { label: 'Actioned', value: reportCount((r) => r.status === 'ACTIONED'), color: 'text-[#0cbc87]' },
              { label: 'Dismissed', value: reportCount((r) => r.status === 'DISMISSED'), color: 'text-[#676a79]' },
            ].map((kpi) => (
              <TCard key={kpi.label} className="!rounded-2xl text-center">
                <p className={`text-2xl font-bold ${kpi.color}`}>{kpi.value}</p>
                <p className="text-xs text-[#676a79] mt-1">{kpi.label}</p>
              </TCard>
            ))}
          </div>
          <DataTable
            columns={reportColumns}
            data={reportsPage.items}
            rowKey={(r) => r.id}
            searchKeys={['reason', 'targetType']}
            searchPlaceholder="Search member reports..."
            emptyTitle={reportsPage.loading ? 'Loading reports…' : 'No member reports'}
            selectable={false}
            filters={[
              { id: 'status', label: 'Status', options: [{ value: 'OPEN', label: 'Open' }, { value: 'REVIEWED', label: 'Reviewed' }, { value: 'DISMISSED', label: 'Dismissed' }, { value: 'ACTIONED', label: 'Actioned' }], filterFn: (r, v) => r.status === v },
              { id: 'type', label: 'Type', options: [{ value: 'post', label: 'Post' }, { value: 'comment', label: 'Comment' }, { value: 'user', label: 'User' }], filterFn: (r, v) => r.targetType === v },
            ]}
            pageSize={8}
          />
          <LoadMore visible={Boolean(reportsPage.nextCursor)} loading={reportsPage.loading} onClick={reportsPage.loadMore} />
        </>
      )}

      {pending ? (
        <ConfirmDialog
          title={pending.status === 'DISMISSED' ? 'Dismiss flag' : pending.status === 'ACTIONED' ? 'Mark flag actioned' : 'Mark flag reviewed'}
          description={`${pending.status === 'ACTIONED' ? 'Marking this flag actioned also takes the content down. ' : ''}${pending.flag.target ? `“${pending.flag.target.body.slice(0, 160)}${pending.flag.target.body.length > 160 ? '…' : ''}”` : 'Content is no longer available.'}`}
          confirmLabel={pending.status === 'DISMISSED' ? 'Dismiss' : 'Confirm'}
          requireReason
          busy={busy}
          error={actionError}
          onConfirm={disposition}
          onCancel={() => setPending(null)}
        />
      ) : null}
      {pendingReport ? (
        <ConfirmDialog
          title={pendingReport.status === 'DISMISSED' ? 'Dismiss report' : pendingReport.status === 'ACTIONED' ? 'Mark report actioned' : 'Mark report reviewed'}
          description={`${pendingReport.report.reason}${pendingReport.report.details ? ` — ${pendingReport.report.details.slice(0, 120)}` : ''}`}
          confirmLabel={pendingReport.status === 'DISMISSED' ? 'Dismiss' : 'Confirm'}
          requireReason
          busy={busy}
          error={actionError}
          onConfirm={dispositionReport}
          onCancel={() => setPendingReport(null)}
        />
      ) : null}
      {reveal ? <RevealAuthorDialog targetType={reveal.type} targetId={reveal.id} onClose={() => setReveal(null)} /> : null}
    </AdminShell>
  );
}

/* ---------- Content (live: /admin/blogs) ---------- */

const BLOG_STATUS_LABEL: Record<string, string> = { DRAFT: 'Draft', SCHEDULED: 'Scheduled', PUBLISHED: 'Published', ARCHIVED: 'Archived' };
const BLOG_SEARCH_KEYS: (keyof AdminBlogItem)[] = ['title', 'slug', 'status'];

type BlogDraft = { id: string | null; version: number; title: string; excerpt: string; bodyPlain: string };
type BlogPending = { post: AdminBlogItem; action: 'publish' | 'unpublish' | 'archive' };

function BlogPanel() {
  const page = useAdminPage<AdminBlogItem>('/api/admin/blogs?limit=50');
  const [scheduling, setScheduling] = useState<{ post: AdminBlogItem; value: string } | null>(null);
  const [draft, setDraft] = useState<BlogDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<BlogPending | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function openEditor(post: AdminBlogItem | null) {
    setActionError(null);
    if (!post) {
      setDraft({ id: null, version: 1, title: '', excerpt: '', bodyPlain: '' });
      return;
    }
    try {
      const detail = await adminRequest<AdminBlogItem & { bodyPlain: string }>(`/api/admin/blogs/${encodeURIComponent(post.id)}`);
      setDraft({ id: detail.id, version: detail.version, title: detail.title, excerpt: detail.excerpt, bodyPlain: detail.bodyPlain ?? '' });
    } catch (err) {
      setNotice(null);
      setActionError(actionMessage(err));
    }
  }

  async function saveDraft() {
    if (!draft) return;
    setSaving(true);
    setActionError(null);
    try {
      if (draft.id) {
        const updated = await adminRequest<AdminBlogItem>(`/api/admin/blogs/${encodeURIComponent(draft.id)}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ title: draft.title, excerpt: draft.excerpt, bodyPlain: draft.bodyPlain, version: draft.version }),
        });
        page.setItems((current) => current.map((p) => (p.id === updated.id ? updated : p)));
        setNotice('Changes saved.');
      } else {
        const created = await adminPost<AdminBlogItem>('/api/admin/blogs', {
          title: draft.title,
          excerpt: draft.excerpt,
          bodyPlain: draft.bodyPlain,
        });
        page.setItems((current) => [created, ...current]);
        setNotice('Draft created.');
      }
      setDraft(null);
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function applyPending() {
    if (!pending) return;
    setBusy(true);
    setActionError(null);
    try {
      const base = `/api/admin/blogs/${encodeURIComponent(pending.post.id)}`;
      const updated =
        pending.action === 'publish'
          ? await adminPost<AdminBlogItem>(`${base}/publish`)
          : pending.action === 'unpublish'
            ? await adminPost<AdminBlogItem>(`${base}/unpublish`)
            : await adminDelete<AdminBlogItem>(base);
      page.setItems((current) => current.map((p) => (p.id === updated.id ? updated : p)));
      setNotice(`“${pending.post.title}” ${pending.action === 'publish' ? 'published' : pending.action === 'unpublish' ? 'moved to draft' : 'archived'}.`);
      setPending(null);
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function applySchedule() {
    if (!scheduling) return;
    const when = new Date(scheduling.value);
    if (Number.isNaN(when.getTime())) {
      setActionError('Enter a valid date and time.');
      return;
    }
    if (when.getTime() <= Date.now()) {
      setActionError('Schedule time must be in the future.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const updated = await adminPost<AdminBlogItem>(`/api/admin/blogs/${encodeURIComponent(scheduling.post.id)}/schedule`, {
        scheduledAt: when.toISOString(),
      });
      page.setItems((current) => current.map((p) => (p.id === updated.id ? updated : p)));
      setNotice(`“${scheduling.post.title}” scheduled for ${formatDateTime(when.toISOString())}.`);
      setScheduling(null);
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const columns: Column<AdminBlogItem>[] = [
    { key: 'title', label: 'Title', sortable: true, sortValue: (r) => r.title, render: (r) => <span className="font-semibold text-[#14191e]">{r.title}</span> },
    { key: 'slug', label: 'Slug', render: (r) => <span className="text-xs text-[#676a79]">{r.slug}</span> },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <TBadge color={r.status === 'PUBLISHED' ? 'success' : r.status === 'DRAFT' ? 'warning' : r.status === 'SCHEDULED' ? 'primary' : 'muted'}>{BLOG_STATUS_LABEL[r.status] ?? r.status}</TBadge>,
    },
    {
      key: 'updated',
      label: 'Updated',
      sortable: true,
      sortValue: (r) => r.updatedAt,
      render: (r) => (
        <div>
          <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.updatedAt)}</span>
          {r.status === 'SCHEDULED' && r.scheduledAt ? <p className="text-[10px] text-[#0f6fec] mt-0.5">Goes live {formatDateTime(r.scheduledAt)}</p> : null}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div className="flex gap-1 flex-wrap">
          {r.status === 'PUBLISHED' ? (
            <a href={`/blog/${r.slug}`} target="_blank" rel="noreferrer"><TBtn variant="soft" size="sm" aria-label="View post"><Eye size={12} /></TBtn></a>
          ) : null}
          {r.status !== 'ARCHIVED' ? (
            <TBtn variant="outline" size="sm" aria-label="Edit post" onClick={() => openEditor(r)}><Edit size={12} /></TBtn>
          ) : null}
          {r.status === 'DRAFT' || r.status === 'SCHEDULED' ? (
            <TBtn size="sm" onClick={() => { setActionError(null); setPending({ post: r, action: 'publish' }); }}>Publish</TBtn>
          ) : null}
          {r.status === 'DRAFT' || r.status === 'SCHEDULED' ? (
            <TBtn variant="outline" size="sm" onClick={() => { setActionError(null); setScheduling({ post: r, value: '' }); }}>
              <Clock size={12} className="inline mr-1" />Schedule
            </TBtn>
          ) : null}
          {r.status === 'PUBLISHED' ? (
            <TBtn variant="outline" size="sm" onClick={() => { setActionError(null); setPending({ post: r, action: 'unpublish' }); }}>Unpublish</TBtn>
          ) : null}
          {r.status !== 'ARCHIVED' ? (
            <TBtn variant="danger" size="sm" aria-label="Archive post" onClick={() => { setActionError(null); setPending({ post: r, action: 'archive' }); }}><Trash2 size={12} /></TBtn>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <div className="flex justify-end mb-3">
        <TBtn size="sm" onClick={() => openEditor(null)}><Plus size={14} className="inline mr-1" />New post</TBtn>
      </div>
      <ErrorBanner message={page.error ?? (!draft && !pending && !scheduling ? actionError : null)} onRetry={page.reload} />
      {notice ? <div className="mb-4 p-3 rounded-xl bg-[#0cbc87]/10 text-sm text-[#087f60]">{notice}</div> : null}
      <DataTable
        columns={columns}
        data={page.items}
        rowKey={(r) => r.id}
        searchKeys={BLOG_SEARCH_KEYS}
        searchPlaceholder="Search content..."
        emptyTitle={page.loading ? 'Loading content…' : 'No content yet'}
        selectable={false}
        filters={[
          { id: 'status', label: 'Status', options: [{ value: 'PUBLISHED', label: 'Published' }, { value: 'DRAFT', label: 'Draft' }, { value: 'SCHEDULED', label: 'Scheduled' }, { value: 'ARCHIVED', label: 'Archived' }], filterFn: (r, v) => r.status === v },
        ]}
        pageSize={8}
      />
      <LoadMore visible={Boolean(page.nextCursor)} loading={page.loading} onClick={page.loadMore} />

      {draft ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" role="dialog" aria-modal="true" aria-label={draft.id ? 'Edit post' : 'New post'}>
          <TCard className="!rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-bold text-[#14191e]">{draft.id ? 'Edit post' : 'New draft'}</h3>
            <label className="block mt-4 text-xs font-semibold text-[#14191e]">Title
              <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 font-normal" />
            </label>
            <label className="block mt-3 text-xs font-semibold text-[#14191e]">Excerpt
              <textarea value={draft.excerpt} onChange={(e) => setDraft({ ...draft, excerpt: e.target.value })} className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 min-h-16 font-normal" />
            </label>
            <label className="block mt-3 text-xs font-semibold text-[#14191e]">Body
              <textarea value={draft.bodyPlain} onChange={(e) => setDraft({ ...draft, bodyPlain: e.target.value })} className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 min-h-40 font-normal" />
            </label>
            {actionError ? <p className="mt-3 text-xs text-[#d6293e]">{actionError}</p> : null}
            <div className="flex justify-end gap-2 mt-5">
              <TBtn variant="outline" size="sm" onClick={() => setDraft(null)} disabled={saving}>Cancel</TBtn>
              <TBtn size="sm" onClick={saveDraft} disabled={saving || !draft.title.trim() || !draft.excerpt.trim() || !draft.bodyPlain.trim()}>
                {saving ? 'Saving…' : draft.id ? 'Save changes' : 'Create draft'}
              </TBtn>
            </div>
          </TCard>
        </div>
      ) : null}

      {pending ? (
        <ConfirmDialog
          title={pending.action === 'publish' ? 'Publish post' : pending.action === 'unpublish' ? 'Unpublish post' : 'Archive post'}
          description={
            pending.action === 'publish'
              ? `“${pending.post.title}” will be visible on the public blog.`
              : pending.action === 'unpublish'
                ? `“${pending.post.title}” will be removed from the public blog and returned to draft.`
                : `“${pending.post.title}” will be archived and hidden from the public blog.`
          }
          confirmLabel={pending.action === 'publish' ? 'Publish' : pending.action === 'unpublish' ? 'Unpublish' : 'Archive'}
          danger={pending.action === 'archive'}
          busy={busy}
          error={actionError}
          onConfirm={applyPending}
          onCancel={() => setPending(null)}
        />
      ) : null}

      {scheduling ? (
        <Modal title="Schedule post" onClose={() => setScheduling(null)}>
          <p className="text-sm text-[#676a79] mt-2">“{scheduling.post.title}” will be published automatically at the chosen time (your local time zone).</p>
          <label className="block mt-4 text-xs font-semibold text-[#14191e]">Publish at
            <input
              type="datetime-local"
              value={scheduling.value}
              onChange={(e) => setScheduling({ ...scheduling, value: e.target.value })}
              className={INPUT_CLASS}
            />
          </label>
          {actionError ? <p className="mt-3 text-xs text-[#d6293e]">{actionError}</p> : null}
          <div className="flex justify-end gap-2 mt-5">
            <TBtn variant="outline" size="sm" onClick={() => setScheduling(null)} disabled={busy}>Cancel</TBtn>
            <TBtn size="sm" onClick={applySchedule} disabled={busy || !scheduling.value}>{busy ? 'Scheduling…' : 'Schedule'}</TBtn>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

/* ---------- Events (live: /events) ---------- */

type EventDraft = { title: string; description: string; startsAt: string; endsAt: string; locationName: string };

function toLocalInput(date: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function EventsPanel() {
  // Events list defaults to "from now"; widen the window so recent events stay visible to admins.
  const url = useMemo(() => {
    const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const to = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    return `/api/admin/events?limit=50&from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`;
  }, []);
  const page = useAdminPage<AdminEventItem>(url);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function openCreate() {
    const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
    start.setMinutes(0, 0, 0);
    setError(null);
    setDraft({ title: '', description: '', startsAt: toLocalInput(start), endsAt: toLocalInput(new Date(start.getTime() + 60 * 60 * 1000)), locationName: '' });
  }

  async function create() {
    if (!draft) return;
    const startsAt = new Date(draft.startsAt);
    const endsAt = new Date(draft.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      setError('Enter valid start and end times.');
      return;
    }
    if (endsAt <= startsAt) {
      setError('End time must be after the start time.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await adminPost<AdminEventItem>('/api/admin/events', {
        title: draft.title.trim(),
        description: draft.description.trim(),
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        locationName: draft.locationName.trim() || null,
      });
      page.setItems((current) => [...current, created].sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
      setNotice(`Event “${created.title}” created.`);
      setDraft(null);
    } catch (err) {
      setError(actionMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const columns: Column<AdminEventItem>[] = [
    { key: 'title', label: 'Title', sortable: true, sortValue: (r) => r.title, render: (r) => <span className="font-semibold text-[#14191e]">{r.title}</span> },
    { key: 'slug', label: 'Slug', render: (r) => <span className="text-xs text-[#676a79]">{r.slug}</span> },
    { key: 'starts', label: 'Starts', sortable: true, sortValue: (r) => r.startsAt, render: (r) => <span className="text-xs text-[#676a79]">{formatDateTime(r.startsAt)}</span> },
    { key: 'location', label: 'Location', render: (r) => <span className="text-xs text-[#676a79]">{r.locationName ?? '—'}</span> },
    { key: 'going', label: 'Going', sortable: true, sortValue: (r) => r.counts.going, render: (r) => <span className="font-semibold text-[#14191e]">{r.counts.going}</span> },
    { key: 'status', label: 'Status', sortable: true, sortValue: (r) => r.status, render: (r) => <TBadge color={r.status === 'PUBLISHED' ? 'success' : r.status === 'CANCELLED' ? 'danger' : 'warning'}>{titleCase(r.status)}</TBadge> },
  ];

  return (
    <>
      <div className="flex justify-end mb-3">
        <TBtn size="sm" onClick={openCreate}><Plus size={14} className="inline mr-1" />New event</TBtn>
      </div>
      <ErrorBanner message={page.error} onRetry={page.reload} />
      <SuccessNotice message={notice} />
      <DataTable
        columns={columns}
        data={page.items}
        rowKey={(r) => r.id}
        searchKeys={['title', 'slug', 'status']}
        searchPlaceholder="Search events..."
        emptyTitle={page.loading ? 'Loading events…' : 'No events yet'}
        selectable={false}
        pageSize={8}
      />
      <LoadMore visible={Boolean(page.nextCursor)} loading={page.loading} onClick={page.loadMore} />
      {draft ? (
        <Modal title="New event" onClose={() => setDraft(null)} wide>
          <label className="block mt-4 text-xs font-semibold text-[#14191e]">Title
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={INPUT_CLASS} />
          </label>
          <p className="text-[10px] text-[#a1a5b3] mt-1">The URL slug is generated from the title.</p>
          <label className="block mt-3 text-xs font-semibold text-[#14191e]">Description
            <textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className={`${INPUT_CLASS} min-h-20`} />
          </label>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <label className="block text-xs font-semibold text-[#14191e]">Starts at
              <input type="datetime-local" value={draft.startsAt} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })} className={INPUT_CLASS} />
            </label>
            <label className="block text-xs font-semibold text-[#14191e]">Ends at
              <input type="datetime-local" value={draft.endsAt} onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })} className={INPUT_CLASS} />
            </label>
          </div>
          <label className="block mt-3 text-xs font-semibold text-[#14191e]">Location (optional)
            <input value={draft.locationName} onChange={(e) => setDraft({ ...draft, locationName: e.target.value })} className={INPUT_CLASS} />
          </label>
          {error ? <p className="mt-3 text-xs text-[#d6293e]">{error}</p> : null}
          <div className="flex justify-end gap-2 mt-5">
            <TBtn variant="outline" size="sm" onClick={() => setDraft(null)} disabled={saving}>Cancel</TBtn>
            <TBtn size="sm" onClick={create} disabled={saving || !draft.title.trim() || !draft.description.trim() || !draft.startsAt || !draft.endsAt}>
              {saving ? 'Creating…' : 'Create event'}
            </TBtn>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

/* ---------- Resources (live: /resources) ---------- */

type ResourceDraft = {
  title: string;
  summary: string;
  kind: 'ARTICLE' | 'VIDEO' | 'WORKSHEET';
  access: 'MEMBER' | 'PAID_ONCE';
  bodyPlain: string;
  externalVideoUrl: string;
  price: string;
  currency: string;
  publish: boolean;
};

const EMPTY_RESOURCE_DRAFT: ResourceDraft = {
  title: '',
  summary: '',
  kind: 'ARTICLE',
  access: 'MEMBER',
  bodyPlain: '',
  externalVideoUrl: '',
  price: '',
  currency: 'USD',
  publish: true,
};

function ResourcesPanel() {
  const page = useAdminPage<AdminResourceItem>('/api/admin/resources?limit=50');
  const [draft, setDraft] = useState<ResourceDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const draftValid = draft
    ? Boolean(draft.title.trim() && draft.summary.trim()) &&
      (draft.kind === 'VIDEO' ? Boolean(draft.externalVideoUrl.trim()) : Boolean(draft.bodyPlain.trim())) &&
      (draft.access !== 'PAID_ONCE' || (Number(draft.price) > 0 && Boolean(draft.currency.trim())))
    : false;

  async function create() {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      await adminPost('/api/admin/resources', {
        title: draft.title.trim(),
        summary: draft.summary.trim(),
        kind: draft.kind,
        access: draft.access,
        bodyPlain: draft.kind === 'VIDEO' ? null : draft.bodyPlain.trim(),
        externalVideoUrl: draft.kind === 'VIDEO' ? draft.externalVideoUrl.trim() : null,
        priceMinor: draft.access === 'PAID_ONCE' ? Math.round(Number(draft.price) * 100) : null,
        currency: draft.access === 'PAID_ONCE' ? draft.currency.trim().toUpperCase() : null,
        status: draft.publish ? 'PUBLISHED' : 'DRAFT',
      });
      setNotice(draft.publish ? `Resource “${draft.title.trim()}” published.` : `Resource “${draft.title.trim()}” saved as draft (the member list only shows published resources).`);
      setDraft(null);
      await page.reload();
    } catch (err) {
      setError(actionMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const columns: Column<AdminResourceItem>[] = [
    { key: 'title', label: 'Title', sortable: true, sortValue: (r) => r.title, render: (r) => (
      <div className="max-w-xs">
        <p className="font-semibold text-[#14191e]">{r.title}</p>
        <p className="text-xs text-[#676a79] line-clamp-1">{r.summary}</p>
      </div>
    ) },
    { key: 'kind', label: 'Kind', sortable: true, sortValue: (r) => r.kind, render: (r) => <TBadge color="muted">{titleCase(r.kind)}</TBadge> },
    { key: 'access', label: 'Access', sortable: true, sortValue: (r) => r.access, render: (r) => <TBadge color={r.access === 'PAID_ONCE' ? 'warning' : 'primary'}>{r.access === 'PAID_ONCE' ? 'Paid' : titleCase(r.access)}</TBadge> },
    { key: 'published', label: 'Published', sortable: true, sortValue: (r) => r.publishedAt ?? '', render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.publishedAt)}</span> },
    { key: 'slug', label: 'Slug', render: (r) => <span className="text-xs text-[#676a79]">{r.slug}</span> },
  ];

  return (
    <>
      <div className="flex justify-end mb-3">
        <TBtn size="sm" onClick={() => { setError(null); setDraft({ ...EMPTY_RESOURCE_DRAFT }); }}><Plus size={14} className="inline mr-1" />New resource</TBtn>
      </div>
      <ErrorBanner message={page.error} onRetry={page.reload} />
      <SuccessNotice message={notice} />
      <DataTable
        columns={columns}
        data={page.items}
        rowKey={(r) => r.id}
        searchKeys={['title', 'summary', 'slug', 'kind']}
        searchPlaceholder="Search resources..."
        emptyTitle={page.loading ? 'Loading resources…' : 'No published resources yet'}
        selectable={false}
        filters={[
          { id: 'kind', label: 'Kind', options: [{ value: 'ARTICLE', label: 'Article' }, { value: 'VIDEO', label: 'Video' }, { value: 'WORKSHEET', label: 'Worksheet' }], filterFn: (r, v) => r.kind === v },
        ]}
        pageSize={8}
      />
      <LoadMore visible={Boolean(page.nextCursor)} loading={page.loading} onClick={page.loadMore} />
      {draft ? (
        <Modal title="New resource" onClose={() => setDraft(null)} wide>
          <label className="block mt-4 text-xs font-semibold text-[#14191e]">Title
            <input value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} className={INPUT_CLASS} />
          </label>
          <label className="block mt-3 text-xs font-semibold text-[#14191e]">Summary
            <textarea value={draft.summary} onChange={(e) => setDraft({ ...draft, summary: e.target.value })} className={`${INPUT_CLASS} min-h-16`} />
          </label>
          <div className="grid sm:grid-cols-2 gap-3 mt-3">
            <label className="block text-xs font-semibold text-[#14191e]">Kind
              <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as ResourceDraft['kind'] })} className={INPUT_CLASS}>
                <option value="ARTICLE">Article</option>
                <option value="VIDEO">Video</option>
                <option value="WORKSHEET">Worksheet</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#14191e]">Access
              <select value={draft.access} onChange={(e) => setDraft({ ...draft, access: e.target.value as ResourceDraft['access'] })} className={INPUT_CLASS}>
                <option value="MEMBER">Members</option>
                <option value="PAID_ONCE">Paid (one-time)</option>
              </select>
            </label>
          </div>
          {draft.kind === 'VIDEO' ? (
            <label className="block mt-3 text-xs font-semibold text-[#14191e]">Video URL
              <input value={draft.externalVideoUrl} onChange={(e) => setDraft({ ...draft, externalVideoUrl: e.target.value })} className={INPUT_CLASS} placeholder="https://" />
            </label>
          ) : (
            <label className="block mt-3 text-xs font-semibold text-[#14191e]">Body
              <textarea value={draft.bodyPlain} onChange={(e) => setDraft({ ...draft, bodyPlain: e.target.value })} className={`${INPUT_CLASS} min-h-32`} />
            </label>
          )}
          {draft.access === 'PAID_ONCE' ? (
            <div className="grid sm:grid-cols-2 gap-3 mt-3">
              <label className="block text-xs font-semibold text-[#14191e]">Price
                <input type="number" min="0" step="0.01" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} className={INPUT_CLASS} />
              </label>
              <label className="block text-xs font-semibold text-[#14191e]">Currency
                <input value={draft.currency} maxLength={3} onChange={(e) => setDraft({ ...draft, currency: e.target.value })} className={INPUT_CLASS} />
              </label>
            </div>
          ) : null}
          <label className="flex items-center gap-2 mt-4 text-xs font-semibold text-[#14191e]">
            <input type="checkbox" checked={draft.publish} onChange={(e) => setDraft({ ...draft, publish: e.target.checked })} />
            Publish immediately
          </label>
          {error ? <p className="mt-3 text-xs text-[#d6293e]">{error}</p> : null}
          <div className="flex justify-end gap-2 mt-5">
            <TBtn variant="outline" size="sm" onClick={() => setDraft(null)} disabled={saving}>Cancel</TBtn>
            <TBtn size="sm" onClick={create} disabled={saving || !draftValid}>{saving ? 'Creating…' : 'Create resource'}</TBtn>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

export function AdminContentScreen() {
  const [tab, setTab] = useState('blog');
  return (
    <AdminShell title="Content management" subtitle="Create, edit, publish, and schedule blog posts, events, and resources">
      <AdminTabs
        tabs={[
          { id: 'blog', label: 'Blog' },
          { id: 'events', label: 'Events' },
          { id: 'resources', label: 'Resources' },
        ]}
        active={tab}
        onChange={setTab}
      />
      <div className="mt-4">
        {tab === 'blog' ? <BlogPanel /> : null}
        {tab === 'events' ? <EventsPanel /> : null}
        {tab === 'resources' ? <ResourcesPanel /> : null}
      </div>
    </AdminShell>
  );
}

/* ---------- Donations (live: /admin/donations) ---------- */

const DONATION_STATUS_LABEL: Record<string, string> = {
  SUCCEEDED: 'Succeeded',
  ACTIVE: 'Active',
  PENDING: 'Pending',
  PAST_DUE: 'Past due',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
};
const DONATION_SEARCH_KEYS: (keyof AdminDonationItem)[] = ['donorName', 'donorEmail', 'status'];

function DonationDrawer({ donationId, onClose, onChanged }: { donationId: string; onClose: () => void; onChanged: () => void }) {
  const { data, loading, error, reload } = useAdminResource<AdminDonationDetail>(`/api/admin/donations/${encodeURIComponent(donationId)}`);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function refund() {
    setBusy(true);
    setRefundError(null);
    try {
      await adminPost(`/api/admin/donations/${encodeURIComponent(donationId)}/refund`, {});
      setConfirming(false);
      setNotice('Donation refunded.');
      await reload();
      onChanged();
    } catch (err) {
      if (err instanceof AdminApiError && err.code === 'STRIPE_NOT_CONFIGURED') {
        setRefundError('Stripe is not configured on this environment, so refunds cannot be processed yet. Set STRIPE_SECRET_KEY on the API to enable refunds.');
      } else {
        setRefundError(actionMessage(err));
      }
    } finally {
      setBusy(false);
    }
  }

  const refundable = data ? ['SUCCEEDED', 'ACTIVE', 'PAST_DUE'].includes(data.status) : false;
  const rows: [string, string][] = data
    ? [
        ['Reference', data.publicId],
        ['Donor', data.donor ? `${data.donor.displayName ?? data.donor.username ?? 'Member'} · ${data.donor.email}` : 'Anonymous donor'],
        ['Amount', formatMoney(data.amountMinor, data.currency)],
        ['Cadence', data.frequency === 'MONTHLY' ? 'Monthly' : 'One-time'],
        ['Created', formatDateTime(data.createdAt)],
        ['Succeeded', formatDateTime(data.succeededAt)],
        ['Cancelled', formatDateTime(data.cancelledAt)],
        ['Refunded', formatDateTime(data.refundedAt)],
        ['Payment intent', data.stripePaymentIntentId ?? '—'],
        ['Subscription', data.stripeSubscriptionId ?? '—'],
        ['Customer', data.stripeCustomerId ?? '—'],
      ]
    : [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-label="Donation details">
      <div className="w-full max-w-md h-full bg-white shadow-xl overflow-y-auto p-6">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-base font-bold text-[#14191e]">Donation details</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="text-xs font-bold text-[#676a79] hover:text-[#14191e]">Close</button>
        </div>
        <div className="mt-4">
          <ErrorBanner message={error} onRetry={() => void reload()} />
          <SuccessNotice message={notice} />
        </div>
        {loading && !data ? <p className="text-sm text-[#676a79]">Loading donation…</p> : null}
        {data ? (
          <>
            <div className="flex items-center gap-2 mb-4">
              <TBadge color={data.status === 'SUCCEEDED' || data.status === 'ACTIVE' ? 'success' : data.status === 'PENDING' ? 'warning' : 'danger'}>{DONATION_STATUS_LABEL[data.status] ?? data.status}</TBadge>
            </div>
            <dl className="space-y-2 text-sm">
              {rows.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3">
                  <dt className="text-[#676a79] shrink-0">{label}</dt>
                  <dd className="font-semibold text-[#14191e] text-right break-all">{value}</dd>
                </div>
              ))}
            </dl>
            <h4 className="text-sm font-bold text-[#14191e] mt-6 mb-2">Payments</h4>
            {data.payments.length === 0 ? (
              <p className="text-xs text-[#676a79]">No payment records yet.</p>
            ) : (
              <div className="space-y-2">
                {data.payments.map((payment) => (
                  <div key={payment.id} className="p-3 rounded-xl bg-[#f5f6f8] text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold text-[#14191e]">{formatMoney(payment.amountMinor, payment.currency)}</span>
                      <TBadge color={payment.status === 'PAID' ? 'success' : payment.status === 'REFUNDED' ? 'muted' : 'warning'}>{titleCase(payment.status)}</TBadge>
                    </div>
                    <p className="text-[#676a79] mt-1">{formatDateTime(payment.paidAt ?? payment.createdAt)}</p>
                  </div>
                ))}
              </div>
            )}
            {refundError && !confirming ? <p className="mt-4 text-xs text-[#d6293e]">{refundError}</p> : null}
            <div className="mt-6 flex gap-2">
              {refundable ? (
                <TBtn variant="danger" size="sm" onClick={() => { setRefundError(null); setConfirming(true); }}>Refund</TBtn>
              ) : null}
              <TBtn variant="outline" size="sm" onClick={onClose}>Close</TBtn>
            </div>
          </>
        ) : null}
      </div>
      {confirming && data ? (
        <ConfirmDialog
          title="Refund donation"
          description={`Refund ${formatMoney(data.amountMinor, data.currency)} to the donor via Stripe? This cannot be undone.`}
          confirmLabel="Refund"
          danger
          busy={busy}
          error={refundError}
          onConfirm={() => void refund()}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </div>
  );
}

export function AdminDonationsScreen() {
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const page = useAdminPage<AdminDonationItem>(`/api/admin/donations?limit=50${statusFilter ? `&status=${encodeURIComponent(statusFilter)}` : ''}`);

  const stats = useMemo(() => {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const paid = page.items.filter((d) => (d.status === 'SUCCEEDED' || d.status === 'ACTIVE') && new Date(d.createdAt) >= monthStart);
    const currency = page.items[0]?.currency ?? 'USD';
    return {
      monthTotal: formatMoney(paid.reduce((sum, d) => sum + d.amountMinor, 0), currency),
      recurring: page.items.filter((d) => d.frequency === 'MONTHLY' && d.status === 'ACTIVE').length,
      failed: page.items.filter((d) => d.status === 'FAILED' || d.status === 'PAST_DUE').length,
    };
  }, [page.items]);

  const columns: Column<AdminDonationItem>[] = [
    { key: 'donor', label: 'Donor', sortable: true, sortValue: (r) => r.donorName ?? r.donorEmail ?? '', render: (r) => <span className="font-semibold text-[#14191e]">{r.donorName ?? 'Anonymous donor'}</span> },
    { key: 'email', label: 'Email', render: (r) => <span className="text-xs text-[#676a79]">{r.donorEmail ?? '—'}</span> },
    { key: 'amount', label: 'Amount', sortable: true, sortValue: (r) => r.amountMinor, render: (r) => <span className="font-bold text-[#14191e]">{formatMoney(r.amountMinor, r.currency)}</span> },
    { key: 'cadence', label: 'Cadence', sortable: true, sortValue: (r) => r.frequency, render: (r) => <span className="text-[#676a79]">{r.frequency === 'MONTHLY' ? 'Monthly' : 'One-time'}</span> },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => <TBadge color={r.status === 'SUCCEEDED' || r.status === 'ACTIVE' ? 'success' : r.status === 'PENDING' ? 'warning' : 'danger'}>{DONATION_STATUS_LABEL[r.status] ?? r.status}</TBadge>,
    },
    { key: 'date', label: 'Date', sortable: true, sortValue: (r) => r.createdAt, render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.createdAt)}</span> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <TBtn variant="soft" size="sm" aria-label="View donation details" onClick={() => setSelectedId(r.id)}>
          <Eye size={12} className="inline mr-1" />Details
        </TBtn>
      ),
    },
  ];

  return (
    <AdminShell
      title="Donations"
      subtitle="Stripe payment records and recurring subscriptions"
      action={
        <TBtn
          variant="outline"
          size="sm"
          onClick={() => downloadCsv('donations.csv', page.items.map((d) => ({ publicId: d.publicId, donor: d.donorName, email: d.donorEmail, amount: (d.amountMinor / 100).toFixed(2), currency: d.currency, frequency: d.frequency, status: d.status, createdAt: d.createdAt })))}
        >
          <Download size={14} className="inline mr-1" />Export CSV
        </TBtn>
      }
    >
      <ErrorBanner message={page.error} onRetry={page.reload} />
      <div className="grid sm:grid-cols-3 gap-4 mb-4">
        <AdminStatCard label="Total this month" value={page.loading ? '…' : stats.monthTotal} compareText="loaded records" icon={TrendingUp} iconBg="bg-[#0cbc87]/10 text-[#0cbc87]" />
        <AdminStatCard label="Recurring donors" value={page.loading ? '…' : String(stats.recurring)} compareText="active monthly" icon={Users} iconBg="bg-[#0f6fec]/10 text-[#0f6fec]" />
        <AdminStatCard label="Failed payments" value={page.loading ? '…' : String(stats.failed)} compareText="failed or past due" icon={Clock} iconBg="bg-[#d6293e]/10 text-[#d6293e]" />
      </div>
      <div className="flex items-center gap-2 mb-3">
        <label className="text-xs font-semibold text-[#676a79]" htmlFor="donation-status-filter">Status</label>
        <select
          id="donation-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-sm bg-white border border-[#e8eaed] rounded-xl px-3 py-2 text-[#676a79]"
        >
          <option value="">All statuses</option>
          {Object.entries(DONATION_STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>
      <DataTable
        columns={columns}
        data={page.items}
        rowKey={(r) => r.id}
        searchKeys={DONATION_SEARCH_KEYS}
        searchPlaceholder="Search donations..."
        emptyTitle={page.loading ? 'Loading donations…' : 'No donations found'}
        selectable={false}
        filters={[
          { id: 'cadence', label: 'Cadence', options: [{ value: 'MONTHLY', label: 'Monthly' }, { value: 'ONE_TIME', label: 'One-time' }], filterFn: (r, v) => r.frequency === v },
        ]}
        pageSize={8}
      />
      <LoadMore visible={Boolean(page.nextCursor)} loading={page.loading} onClick={page.loadMore} />
      {selectedId ? <DonationDrawer donationId={selectedId} onClose={() => setSelectedId(null)} onChanged={() => void page.reload()} /> : null}
    </AdminShell>
  );
}

/* ---------- Analytics (live: /admin/analytics/*) ---------- */

const RANGE_OPTIONS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
];

export function AdminAnalyticsScreen() {
  const [tab, setTab] = useState('growth');
  const [days, setDays] = useState('30');
  const [exportMessage, setExportMessage] = useState<string | null>(null);

  const range = useMemo(() => rangeQuery(days), [days]);

  const dashboard = useAdminResource<AdminDashboardOverview>(`/api/admin/analytics/dashboard?${range}`);
  const users = useAdminResource<AnalyticsUsers>(`/api/admin/analytics/users?${range}`);
  const engagement = useAdminResource<AnalyticsEngagement>(`/api/admin/analytics/engagement?${range}`);
  const funnel = useAdminResource<AnalyticsFunnel>(`/api/admin/analytics/funnel?${range}`);

  const totals = useMemo(
    () => [...(engagement.data?.totals ?? [])].sort((a, b) => b.count - a.count),
    [engagement.data],
  );
  const totalEvents = totals.reduce((sum, row) => sum + row.count, 0);
  const steps = funnel.data?.steps ?? [];
  const funnelTop = Math.max(steps[0]?.count ?? 0, 1);
  const lastStep = steps[steps.length - 1];
  const conversion = steps.length > 1 && steps[0].count > 0 ? Math.round(((lastStep?.count ?? 0) / steps[0].count) * 100) : null;
  const error = users.error ?? engagement.error ?? funnel.error ?? dashboard.error;

  async function exportOverview() {
    setExportMessage(null);
    try {
      const fromTo = Object.fromEntries(new URLSearchParams(range));
      const result = await adminPost<{ id: string; status: string; filters?: { payload?: unknown } }>('/api/admin/analytics/exports', {
        reportType: 'overview',
        filters: fromTo,
        idempotencyKey: `web-${Date.now()}`,
      });
      const payload = result.filters?.payload;
      if (payload && typeof window !== 'undefined') {
        const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `analytics-overview-${result.id}.json`;
        link.click();
        URL.revokeObjectURL(url);
      }
      setExportMessage(`Export ${result.status.toLowerCase()}.`);
    } catch (err) {
      setExportMessage(actionMessage(err));
    }
  }

  return (
    <AdminShell
      title="Analytics"
      subtitle="Growth funnel, retention, and engagement metrics"
      action={
        <select
          aria-label="Date range"
          value={days}
          onChange={(e) => setDays(e.target.value)}
          className="text-sm bg-white border border-[#e8eaed] rounded-xl px-3 py-2 text-[#676a79]"
        >
          {RANGE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      }
    >
      <AdminTabs
        tabs={[
          { id: 'growth', label: 'Growth' },
          { id: 'engagement', label: 'Engagement' },
        ]}
        active={tab}
        onChange={setTab}
        rightAction={<TBtn variant="outline" size="sm" onClick={exportOverview}><Download size={14} className="inline mr-1" />Export report</TBtn>}
      />
      <div className="mt-4">
        <ErrorBanner message={error} onRetry={() => { users.reload(); engagement.reload(); funnel.reload(); dashboard.reload(); }} />
        {exportMessage ? <div className="mb-4 p-3 rounded-xl bg-[#0f6fec]/5 text-sm text-[#676a79]">{exportMessage}</div> : null}
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <AdminStatCard label="New registrations" value={users.loading ? '…' : (users.data?.registrations ?? 0).toLocaleString()} compareText={RANGE_OPTIONS.find((o) => o.value === days)?.label} icon={UserPlus} iconBg="bg-[#0f6fec]/10 text-[#0f6fec]" />
        <AdminStatCard
          label={users.data?.latestDaily?.metricKey === 'mau' ? 'Monthly active' : 'Daily active'}
          value={users.loading ? '…' : users.data?.latestDaily ? Math.round(users.data.latestDaily.value).toLocaleString() : '—'}
          compareText={users.data?.latestDaily?.metricDate ?? 'no aggregate yet'}
          icon={Users}
          iconBg="bg-[#0cbc87]/10 text-[#0cbc87]"
        />
        <AdminStatCard label="Tracked events" value={engagement.loading ? '…' : totalEvents.toLocaleString()} compareText={`${totals.length} event types`} icon={FileText} iconBg="bg-[#6610f2]/10 text-[#6610f2]" />
        <AdminStatCard label="Funnel conversion" value={funnel.loading ? '…' : conversion === null ? '—' : `${conversion}%`} compareText={steps.length ? `${steps[0].label} → ${lastStep?.label}` : 'no data'} icon={Activity} iconBg="bg-[#e91e8c]/10 text-[#e91e8c]" />
      </div>

      {tab === 'growth' ? (
        <div className="grid lg:grid-cols-2 gap-4 mt-4">
          <TCard className="!rounded-2xl">
            <h3 className="text-sm font-bold text-[#14191e] mb-4">Activation funnel</h3>
            {steps.length === 0 ? (
              <p className="text-sm text-[#676a79]">{funnel.loading ? 'Loading…' : 'No funnel activity in this range.'}</p>
            ) : (
              <div className="h-48 flex items-end gap-4">
                {steps.map((step) => {
                  const pct = Math.round((step.count / funnelTop) * 100);
                  return (
                    <div key={step.key} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                      <span className="text-xs font-bold text-[#0f6fec]">{step.count.toLocaleString()}</span>
                      <div className="w-full bg-[#0f6fec]/15 rounded-t-xl" style={{ height: `${Math.max(pct, 4)}%` }}>
                        <div className="w-full h-full bg-[#0f6fec] rounded-t-xl opacity-80" />
                      </div>
                      <span className="text-[10px] font-semibold text-[#676a79] text-center">{step.label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </TCard>
          <TCard className="!rounded-2xl">
            <h3 className="text-sm font-bold text-[#14191e] mb-4">Top events</h3>
            <div className="space-y-3">
              {totals.slice(0, 5).map((row, i) => (
                <HorizontalBar key={row.eventKey} label={`${row.eventKey} · ${row.count.toLocaleString()}`} value={row.count} max={totals[0].count || 1} color={['#0f6fec', '#6610f2', '#e91e8c', '#0cbc87', '#f7c32e'][i % 5]} />
              ))}
              {totals.length === 0 ? <p className="text-sm text-[#676a79]">{engagement.loading ? 'Loading…' : 'No events recorded.'}</p> : null}
            </div>
          </TCard>
          <TCard className="!rounded-2xl lg:col-span-2">
            <h3 className="text-sm font-bold text-[#14191e] mb-1">Daily signups</h3>
            <p className="text-xs text-[#676a79] mb-4">
              {dashboard.loading ? 'Loading…' : `${formatMetricValue(dashboard.data?.totals.signups)} signups · ${formatMetricValue(dashboard.data?.totals.organic_signups)} organic · ${formatMetricValue(dashboard.data?.totals.paid_signups)} paid`}
            </p>
            <SeriesBars points={dashboard.data?.series.signups ?? []} color="#0f6fec" />
          </TCard>
        </div>
      ) : (
        <TCard className="!rounded-2xl mt-4 p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-[#f5f6f8] text-left text-[#676a79]">
                <th className="py-3 px-4 font-semibold">Event</th>
                <th className="py-3 px-4 font-semibold text-right">Count</th>
                <th className="py-3 px-4 font-semibold text-right">Share</th>
              </tr>
            </thead>
            <tbody>
              {totals.map((row) => (
                <tr key={row.eventKey} className="border-t border-[#e8eaed]">
                  <td className="py-3 px-4 font-semibold text-[#14191e]">{row.eventKey}</td>
                  <td className="py-3 px-4 text-right">{row.count.toLocaleString()}</td>
                  <td className="py-3 px-4 text-right text-[#676a79]">{totalEvents ? `${Math.round((row.count / totalEvents) * 100)}%` : '—'}</td>
                </tr>
              ))}
              {totals.length === 0 ? (
                <tr><td colSpan={3} className="py-12 text-center text-sm text-[#676a79]">{engagement.loading ? 'Loading…' : 'No events recorded in this range.'}</td></tr>
              ) : null}
            </tbody>
          </table>
        </TCard>
      )}
    </AdminShell>
  );
}

/* ---------- Audit log (live: /admin/audit-logs) ---------- */

type AuditRow = AdminAuditItem & { category: string; targetLabel: string };
const AUDIT_SEARCH_KEYS: (keyof AuditRow)[] = ['actor', 'action', 'targetLabel', 'category'];

export function AdminAuditScreen() {
  const page = useAdminPage<AdminAuditItem>('/api/admin/audit-logs?limit=100');
  const rows: AuditRow[] = useMemo(
    () =>
      page.items.map((item) => ({
        ...item,
        category: auditCategory(item.action),
        targetLabel: `${titleCase(item.targetType)}${item.targetId ? ` · ${item.targetId.slice(0, 8)}` : ''}`,
      })),
    [page.items],
  );
  const categories = useMemo(() => Array.from(new Set(rows.map((r) => r.category))).sort(), [rows]);

  const columns: Column<AuditRow>[] = [
    { key: 'actor', label: 'Actor', sortable: true, sortValue: (r) => r.actor, render: (r) => <span className="font-semibold text-[#14191e]">{r.actor}</span> },
    {
      key: 'action',
      label: 'Action',
      sortable: true,
      sortValue: (r) => r.action,
      render: (r) => (
        <div>
          <span className="text-[#676a79]">{auditActionLabel(r.action)}</span>
          {typeof r.metadata?.reason === 'string' ? <p className="text-[10px] text-[#a1a5b3] mt-0.5 line-clamp-1">{r.metadata.reason}</p> : null}
        </div>
      ),
    },
    { key: 'target', label: 'Target', render: (r) => <span className="text-sm text-[#14191e]">{r.targetLabel}</span> },
    { key: 'category', label: 'Category', sortable: true, sortValue: (r) => r.category, render: (r) => <TBadge color="muted">{r.category}</TBadge> },
    { key: 'result', label: 'Result', render: (r) => <TBadge color={r.result === 'SUCCESS' ? 'success' : 'danger'}>{titleCase(r.result)}</TBadge> },
    { key: 'time', label: 'Timestamp', sortable: true, sortValue: (r) => r.occurredAt, render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.occurredAt)}</span> },
  ];

  return (
    <AdminShell
      title="Audit log"
      subtitle="Immutable record of all admin actions"
      action={
        <TBtn
          variant="outline"
          size="sm"
          disabled={rows.length === 0}
          onClick={() =>
            downloadCsv(
              'audit-log.csv',
              rows.map((r) => ({
                id: r.id,
                occurredAt: r.occurredAt,
                actor: r.actor,
                action: r.action,
                category: r.category,
                targetType: r.targetType,
                targetId: r.targetId,
                result: r.result,
                reason: typeof r.metadata?.reason === 'string' ? r.metadata.reason : '',
              })),
            )
          }
        >
          <Download size={14} className="inline mr-1" />Export CSV
        </TBtn>
      }
    >
      <ErrorBanner message={page.error} onRetry={page.reload} />
      <DataTable
        columns={columns}
        data={rows}
        rowKey={(r) => r.id}
        searchKeys={AUDIT_SEARCH_KEYS}
        searchPlaceholder="Filter by actor, action, target..."
        emptyTitle={page.loading ? 'Loading audit log…' : 'No audit entries'}
        filters={[
          {
            id: 'category',
            label: 'Category',
            options: categories.map((c) => ({ value: c, label: c })),
            filterFn: (r, v) => r.category === v,
          },
        ]}
        pageSize={10}
        selectable={false}
      />
      <LoadMore visible={Boolean(page.nextCursor)} loading={page.loading} onClick={page.loadMore} />
    </AdminShell>
  );
}

/* ---------- Broadcasts (live: /admin/broadcasts) ---------- */

const BROADCAST_STATUS_COLOR: Record<string, 'success' | 'warning' | 'danger' | 'muted'> = {
  COMPLETED: 'success',
  PROCESSING: 'warning',
  FAILED: 'danger',
};

export function AdminBroadcastsScreen() {
  const { data, loading, error, reload } = useAdminResource<{ items: AdminBroadcastItem[] }>('/api/admin/broadcasts?limit=50');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const rows = data?.items ?? [];

  // Generated client-side after mount to keep server and client markup identical.
  useEffect(() => {
    setIdempotencyKey(newIdempotencyKey());
  }, []);

  const canSend = title.trim().length > 0 && body.trim().length > 0 && idempotencyKey.trim().length > 0;

  async function send() {
    setBusy(true);
    setActionError(null);
    try {
      const created = await adminPost<AdminBroadcastItem>('/api/admin/broadcasts', {
        title: title.trim(),
        body: body.trim(),
        audienceType: 'ALL_ACTIVE',
        idempotencyKey: idempotencyKey.trim(),
      });
      setNotice(`Broadcast “${created.title}” ${created.status.toLowerCase()} — ${created.sentCount.toLocaleString()} of ${created.recipientCount.toLocaleString()} recipients notified.`);
      setTitle('');
      setBody('');
      setIdempotencyKey(newIdempotencyKey());
      setConfirming(false);
      await reload();
    } catch (err) {
      setActionError(actionMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const columns: Column<AdminBroadcastItem>[] = [
    {
      key: 'title',
      label: 'Broadcast',
      sortable: true,
      sortValue: (r) => r.title,
      render: (r) => (
        <div className="max-w-sm">
          <p className="font-semibold text-[#14191e]">{r.title}</p>
          <p className="text-xs text-[#676a79] line-clamp-2 mt-0.5">{r.body}</p>
        </div>
      ),
    },
    { key: 'status', label: 'Status', sortable: true, sortValue: (r) => r.status, render: (r) => <TBadge color={BROADCAST_STATUS_COLOR[r.status] ?? 'muted'}>{titleCase(r.status)}</TBadge> },
    { key: 'recipients', label: 'Recipients', sortable: true, sortValue: (r) => r.recipientCount, render: (r) => <span className="text-[#676a79]">{r.recipientCount.toLocaleString()}</span> },
    {
      key: 'sent',
      label: 'Sent',
      sortable: true,
      sortValue: (r) => r.sentCount,
      render: (r) => (
        <span className="font-semibold text-[#14191e]">
          {r.sentCount.toLocaleString()}
          {r.failedCount > 0 ? <span className="text-[#d6293e] font-normal"> · {r.failedCount.toLocaleString()} failed</span> : null}
        </span>
      ),
    },
    { key: 'created', label: 'Created', sortable: true, sortValue: (r) => r.createdAt, render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.createdAt)}</span> },
  ];

  return (
    <AdminShell title="Broadcasts" subtitle="Send an in-app announcement to all active members">
      <ErrorBanner message={error} onRetry={() => void reload()} />
      <SuccessNotice message={notice} />
      <div className="grid lg:grid-cols-[1fr_2fr] gap-4 items-start">
        <TCard className="!rounded-2xl">
          <div className="flex items-center gap-2 mb-1">
            <Bell size={16} className="text-[#0f6fec]" />
            <h3 className="text-sm font-bold text-[#14191e]">New broadcast</h3>
          </div>
          <p className="text-xs text-[#676a79] mb-4">Delivered as an in-app notification to every active member. This cannot be recalled.</p>
          <label className="block text-xs font-semibold text-[#14191e]">Title
            <input value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className={INPUT_CLASS} />
          </label>
          <label className="block mt-3 text-xs font-semibold text-[#14191e]">Message
            <textarea value={body} onChange={(e) => setBody(e.target.value)} className={`${INPUT_CLASS} min-h-28`} />
          </label>
          <label className="block mt-3 text-xs font-semibold text-[#14191e]">Audience
            <select value="ALL_ACTIVE" disabled className={INPUT_CLASS}>
              <option value="ALL_ACTIVE">All active members</option>
            </select>
          </label>
          <label className="block mt-3 text-xs font-semibold text-[#14191e]">Idempotency key
            <div className="flex gap-2">
              <input value={idempotencyKey} onChange={(e) => setIdempotencyKey(e.target.value)} className={`${INPUT_CLASS} font-mono text-xs`} />
              <TBtn variant="outline" size="sm" onClick={() => setIdempotencyKey(newIdempotencyKey())}>New</TBtn>
            </div>
          </label>
          <p className="text-[10px] text-[#a1a5b3] mt-1">Re-sending with the same key will not notify members twice.</p>
          <div className="flex justify-end mt-5">
            <TBtn size="sm" disabled={!canSend} onClick={() => { setActionError(null); setConfirming(true); }}>Send broadcast</TBtn>
          </div>
        </TCard>
        <div>
          <DataTable
            columns={columns}
            data={rows}
            rowKey={(r) => r.id}
            searchKeys={['title', 'body', 'status']}
            searchPlaceholder="Search broadcasts..."
            emptyTitle={loading ? 'Loading broadcasts…' : 'No broadcasts sent yet'}
            selectable={false}
            pageSize={8}
          />
        </div>
      </div>
      {confirming ? (
        <ConfirmDialog
          title="Send broadcast"
          description={`“${title.trim()}” will be sent to all active members right now.`}
          confirmLabel="Send to everyone"
          busy={busy}
          error={actionError}
          onConfirm={() => void send()}
          onCancel={() => setConfirming(false)}
        />
      ) : null}
    </AdminShell>
  );
}

/* ---------- Migration (live: /admin/migration/*) ---------- */

type RedirectDraft = { sourcePath: string; targetPath: string; statusCode: string };

function summarizeCounts(counts: unknown) {
  if (!counts || typeof counts !== 'object') return '—';
  const entries = Object.entries(counts as Record<string, unknown>).filter(([, v]) => typeof v === 'number' || typeof v === 'string');
  if (entries.length === 0) return '—';
  return entries.map(([k, v]) => `${k}: ${String(v)}`).join(' · ');
}

export function AdminMigrationScreen() {
  const reconciliation = useAdminResource<AdminMigrationReconciliation>('/api/admin/migration/reconciliation');
  const readiness = useAdminResource<AdminReleaseReadiness>('/api/admin/migration/release-readiness');
  const runs = useAdminResource<{ items: AdminMigrationRun[] }>('/api/admin/migration/runs?limit=20');
  const redirects = useAdminResource<{ items: AdminLegacyRedirect[] }>('/api/admin/migration/redirects');
  const [draft, setDraft] = useState<RedirectDraft>({ sourcePath: '', targetPath: '', statusCode: '301' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const summary = reconciliation.data;
  const entityRows = Object.entries(summary?.totals ?? {});
  const statusKeys = Array.from(new Set(entityRows.flatMap(([, counts]) => Object.keys(counts)))).sort();
  const error = reconciliation.error ?? readiness.error ?? runs.error ?? redirects.error;

  function reloadAll() {
    void reconciliation.reload();
    void readiness.reload();
    void runs.reload();
    void redirects.reload();
  }

  async function saveRedirect() {
    const sourcePath = draft.sourcePath.trim();
    const targetPath = draft.targetPath.trim();
    if (!sourcePath.startsWith('/') || !targetPath.startsWith('/')) {
      setFormError('Source and target paths must start with “/”.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await adminPost('/api/admin/migration/redirects', { sourcePath, targetPath, statusCode: Number(draft.statusCode) });
      setNotice(`Redirect ${sourcePath} → ${targetPath} saved.`);
      setDraft({ sourcePath: '', targetPath: '', statusCode: draft.statusCode });
      await redirects.reload();
    } catch (err) {
      setFormError(actionMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const runColumns: Column<AdminMigrationRun>[] = [
    { key: 'source', label: 'Source', sortable: true, sortValue: (r) => r.sourceSystem, render: (r) => <span className="font-semibold text-[#14191e]">{r.sourceSystem}</span> },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      sortValue: (r) => r.status,
      render: (r) => (
        <div className="flex items-center gap-1">
          <TBadge color={r.status === 'COMPLETED' ? 'success' : r.status === 'FAILED' ? 'danger' : 'warning'}>{titleCase(r.status)}</TBadge>
          {r.dryRun ? <TBadge color="muted">Dry run</TBadge> : null}
        </div>
      ),
    },
    { key: 'counts', label: 'Counts', render: (r) => <span className="text-xs text-[#676a79]">{r.errorCode ? `Error: ${r.errorCode}` : summarizeCounts(r.counts)}</span> },
    { key: 'started', label: 'Started', sortable: true, sortValue: (r) => r.startedAt, render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.startedAt)}</span> },
    { key: 'completed', label: 'Completed', render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.completedAt)}</span> },
  ];

  const redirectColumns: Column<AdminLegacyRedirect>[] = [
    { key: 'source', label: 'Legacy path', sortable: true, sortValue: (r) => r.sourcePath, render: (r) => <span className="font-mono text-xs text-[#14191e]">{r.sourcePath}</span> },
    { key: 'target', label: 'Target', sortable: true, sortValue: (r) => r.targetPath, render: (r) => <span className="font-mono text-xs text-[#676a79]">{r.targetPath}</span> },
    { key: 'status', label: 'Code', sortable: true, sortValue: (r) => r.statusCode, render: (r) => <TBadge color="muted">{r.statusCode}</TBadge> },
  ];

  return (
    <AdminShell
      title="Migration"
      subtitle="Legacy import reconciliation, release readiness, and redirects"
      action={<TBtn variant="outline" size="sm" onClick={reloadAll}><Compass size={14} className="inline mr-1" />Refresh</TBtn>}
    >
      <ErrorBanner message={error} onRetry={reloadAll} />
      <SuccessNotice message={notice} />

      <div className="grid lg:grid-cols-2 gap-4">
        <TCard className="!rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#14191e]">Release readiness</h3>
            {readiness.data ? <TBadge color={readiness.data.ready ? 'success' : 'warning'}>{readiness.data.ready ? 'Ready' : 'Not ready'}</TBadge> : null}
          </div>
          {readiness.loading && !readiness.data ? <p className="text-sm text-[#676a79]">Loading…</p> : null}
          <div className="space-y-2">
            {(readiness.data?.checks ?? []).map((check) => (
              <div key={check.key} className="flex items-start gap-3 p-3 rounded-xl bg-[#f5f6f8]">
                <span className={`mt-0.5 inline-flex w-5 h-5 rounded-full items-center justify-center text-[11px] font-bold shrink-0 ${check.ok ? 'bg-[#0cbc87]/10 text-[#0cbc87]' : 'bg-[#d6293e]/10 text-[#d6293e]'}`}>
                  {check.ok ? '✓' : '!'}
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#14191e]">{check.key}</p>
                  <p className="text-xs text-[#676a79] mt-0.5">{check.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </TCard>

        <TCard className="!rounded-2xl">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#14191e]">Reconciliation</h3>
            {summary ? <TBadge color={summary.reconciled ? 'success' : 'warning'}>{summary.reconciled ? 'Reconciled' : 'Open items'}</TBadge> : null}
          </div>
          {reconciliation.loading && !summary ? <p className="text-sm text-[#676a79]">Loading…</p> : null}
          {summary && !summary.latestRun ? <p className="text-sm text-[#676a79]">No migration run has been recorded yet.</p> : null}
          {summary?.latestRun ? (
            <>
              <div className="grid grid-cols-3 gap-3 mb-4">
                {[
                  { label: 'Latest run', value: titleCase(summary.latestRun.status) },
                  { label: 'Source', value: summary.latestRun.sourceSystem },
                  { label: 'Pending claims', value: summary.pendingClaims.toLocaleString() },
                ].map((item) => (
                  <div key={item.label} className="p-3 rounded-xl bg-[#f5f6f8] text-center">
                    <p className="text-sm font-bold text-[#14191e] break-words">{item.value}</p>
                    <p className="text-[10px] text-[#676a79] font-semibold uppercase mt-1">{item.label}</p>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-[#676a79]">
                      <th className="py-2 pr-3 font-semibold">Entity</th>
                      {statusKeys.map((key) => (
                        <th key={key} className="py-2 px-2 font-semibold text-right">{titleCase(key)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {entityRows.map(([entity, counts]) => (
                      <tr key={entity} className="border-t border-[#e8eaed]">
                        <td className="py-2 pr-3 font-semibold text-[#14191e]">{titleCase(entity)}</td>
                        {statusKeys.map((key) => (
                          <td key={key} className={`py-2 px-2 text-right ${key === 'FAILED' && (counts[key] ?? 0) > 0 ? 'text-[#d6293e] font-bold' : 'text-[#676a79]'}`}>
                            {(counts[key] ?? 0).toLocaleString()}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </TCard>
      </div>

      <h3 className="text-sm font-bold text-[#14191e] mt-6 mb-3">Import runs</h3>
      <DataTable
        columns={runColumns}
        data={runs.data?.items ?? []}
        rowKey={(r) => r.id}
        searchKeys={['sourceSystem', 'status']}
        searchPlaceholder="Search runs..."
        emptyTitle={runs.loading ? 'Loading runs…' : 'No import runs yet'}
        selectable={false}
        pageSize={5}
      />

      <h3 className="text-sm font-bold text-[#14191e] mt-6 mb-3">Legacy redirects</h3>
      <div className="grid lg:grid-cols-[2fr_1fr] gap-4 items-start">
        <DataTable
          columns={redirectColumns}
          data={redirects.data?.items ?? []}
          rowKey={(r) => r.id}
          searchKeys={['sourcePath', 'targetPath']}
          searchPlaceholder="Search redirects..."
          emptyTitle={redirects.loading ? 'Loading redirects…' : 'No redirects configured'}
          selectable={false}
          pageSize={8}
        />
        <TCard className="!rounded-2xl">
          <h3 className="text-sm font-bold text-[#14191e] mb-1">Add or update redirect</h3>
          <p className="text-xs text-[#676a79] mb-3">Saving an existing legacy path updates its target.</p>
          <label className="block text-xs font-semibold text-[#14191e]">Legacy path
            <input value={draft.sourcePath} onChange={(e) => setDraft({ ...draft, sourcePath: e.target.value })} className={`${INPUT_CLASS} font-mono text-xs`} placeholder="/old/page" />
          </label>
          <label className="block mt-3 text-xs font-semibold text-[#14191e]">Target path
            <input value={draft.targetPath} onChange={(e) => setDraft({ ...draft, targetPath: e.target.value })} className={`${INPUT_CLASS} font-mono text-xs`} placeholder="/new/page" />
          </label>
          <label className="block mt-3 text-xs font-semibold text-[#14191e]">Status code
            <select value={draft.statusCode} onChange={(e) => setDraft({ ...draft, statusCode: e.target.value })} className={INPUT_CLASS}>
              <option value="301">301 — Permanent</option>
              <option value="302">302 — Temporary</option>
              <option value="307">307 — Temporary (preserve method)</option>
              <option value="308">308 — Permanent (preserve method)</option>
            </select>
          </label>
          {formError ? <p className="mt-3 text-xs text-[#d6293e]">{formError}</p> : null}
          <div className="flex justify-end mt-4">
            <TBtn size="sm" disabled={saving || !draft.sourcePath.trim() || !draft.targetPath.trim()} onClick={() => void saveRedirect()}>
              {saving ? 'Saving…' : 'Save redirect'}
            </TBtn>
          </div>
        </TCard>
      </div>
    </AdminShell>
  );
}
