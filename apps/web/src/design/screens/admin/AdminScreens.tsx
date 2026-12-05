'use client';

import {
  Activity,
  AlertTriangle,
  Clock,
  Download,
  Edit,
  Eye,
  FileText,
  Filter,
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
  useAdminPage,
  useAdminResource,
  type AdminAuditItem,
  type AdminBlogItem,
  type AdminDonationItem,
  type AdminFlagItem,
  type AdminMemberReportItem,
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
  busy?: boolean;
  error?: string | null;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
  children?: ReactNode;
}) {
  const [reason, setReason] = useState('');
  const reasonOk = !requireReason || reason.trim().length >= 3;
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

export function AdminDashboardScreen() {
  const [tab, setTab] = useState('overview');
  const users = useAdminResource<AnalyticsUsers>('/api/admin/analytics/users');
  const engagement = useAdminResource<AnalyticsEngagement>('/api/admin/analytics/engagement');
  const flags = useAdminResource<Page<AdminFlagItem>>('/api/admin/ai/flags?status=OPEN&limit=50');
  const topEvents = useMemo(
    () => [...(engagement.data?.totals ?? [])].sort((a, b) => b.count - a.count).slice(0, 5),
    [engagement.data],
  );
  const totalEvents = (engagement.data?.totals ?? []).reduce((sum, row) => sum + row.count, 0);
  const openFlags = flags.data?.items ?? [];
  const dash = (loading: boolean, value: string) => (loading ? '…' : value);

  return (
    <AdminShell
      title="Community Dashboard"
      subtitle="Monitor growth, engagement, and platform health"
      action={
        <div className="flex gap-2">
          <select className="text-sm bg-white border border-[#e8eaed] rounded-xl px-3 py-2 text-[#676a79]">
            <option>Last 30 days</option>
            <option>Last 7 days</option>
            <option>Last 90 days</option>
          </select>
          <TBtn variant="outline" size="sm"><Filter size={14} className="inline mr-1" />Filter</TBtn>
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
        <ErrorBanner message={users.error ?? engagement.error ?? flags.error} />
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <AdminStatCard label="Tracked events" value={dash(engagement.loading, totalEvents.toLocaleString())} compareText="selected range" icon={Activity} iconBg="bg-[#0f6fec]/10 text-[#0f6fec]" />
        <AdminStatCard label="New registrations" value={dash(users.loading, (users.data?.registrations ?? 0).toLocaleString())} compareText="selected range" icon={Users} iconBg="bg-[#0cbc87]/10 text-[#0cbc87]" />
        <AdminStatCard
          label={users.data?.latestDaily?.metricKey === 'mau' ? 'Monthly active' : 'Daily active'}
          value={dash(users.loading, users.data?.latestDaily ? Math.round(users.data.latestDaily.value).toLocaleString() : '—')}
          compareText={users.data?.latestDaily?.metricDate ?? 'no aggregate yet'}
          icon={Eye}
          iconBg="bg-[#6610f2]/10 text-[#6610f2]"
        />
        <AdminStatCard label="Open safety flags" value={dash(flags.loading, openFlags.length.toLocaleString())} compareText="awaiting review" icon={ShieldCheck} iconBg="bg-[#e91e8c]/10 text-[#e91e8c]" />
      </div>

      <div className="grid lg:grid-cols-3 gap-4 mt-4">
        {/* Left column */}
        <div className="lg:col-span-2 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <TCard className="!rounded-2xl">
              <h3 className="text-sm font-bold text-[#14191e] mb-1">Top events</h3>
              <p className="text-xs text-[#676a79] mb-4">Most frequent tracked events (live)</p>
              <div className="space-y-3">
                {topEvents.length === 0 ? (
                  <p className="text-xs text-[#676a79]">{engagement.loading ? 'Loading…' : 'No events recorded in this range.'}</p>
                ) : (
                  topEvents.map((row, i) => (
                    <HorizontalBar
                      key={row.eventKey}
                      label={`${row.eventKey} · ${row.count.toLocaleString()}`}
                      value={row.count}
                      max={topEvents[0].count || 1}
                      color={['#0f6fec', '#6610f2', '#0cbc87', '#e91e8c', '#f7c32e'][i % 5]}
                    />
                  ))
                )}
              </div>
            </TCard>
            <TCard className="!rounded-2xl">
              <h3 className="text-sm font-bold text-[#14191e] mb-1">Registrations</h3>
              <p className="text-xs text-[#676a79] mb-4">Completed signups in the selected range</p>
              <p className="text-3xl font-bold text-[#14191e]">{dash(users.loading, (users.data?.registrations ?? 0).toLocaleString())}</p>
              <p className="text-xs text-[#676a79] mt-2">
                Active metric: {users.data?.latestDaily ? `${users.data.latestDaily.metricKey.toUpperCase()} on ${users.data.latestDaily.metricDate}` : 'no daily aggregate yet'}
              </p>
            </TCard>
          </div>

          <TCard className="!rounded-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-[#14191e]">Engagement mix</h3>
                <p className="text-xs text-[#676a79] mt-0.5">Live event totals for this range</p>
              </div>
            </div>
            {(engagement.data?.totals ?? []).length === 0 ? (
              <p className="text-sm text-[#676a79]">{engagement.loading ? 'Loading…' : 'No tracked events yet — charts appear once analytics ingest data.'}</p>
            ) : (
              <div className="space-y-3">
                {[...(engagement.data?.totals ?? [])]
                  .sort((a, b) => b.count - a.count)
                  .slice(0, 8)
                  .map((row, i) => (
                    <HorizontalBar
                      key={row.eventKey}
                      label={`${row.eventKey} · ${row.count.toLocaleString()}`}
                      value={row.count}
                      max={Math.max(...(engagement.data?.totals ?? []).map((t) => t.count), 1)}
                      color={['#0f6fec', '#6610f2', '#0cbc87', '#e91e8c', '#f7c32e'][i % 5]}
                    />
                  ))}
              </div>
            )}
          </TCard>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <TCard className="!rounded-2xl">
            <h3 className="text-sm font-bold text-[#14191e] mb-1">Platform pulse</h3>
            <p className="text-xs text-[#676a79] mb-4">Live aggregates only — no placeholder demographics</p>
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-[#676a79]">Tracked events</span>
                <span className="text-sm font-bold text-[#14191e]">{dash(engagement.loading, totalEvents.toLocaleString())}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-[#676a79]">Registrations</span>
                <span className="text-sm font-bold text-[#14191e]">{dash(users.loading, (users.data?.registrations ?? 0).toLocaleString())}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-[#676a79]">Open flags</span>
                <span className="text-sm font-bold text-[#14191e]">{dash(flags.loading, openFlags.length.toLocaleString())}</span>
              </div>
            </div>
          </TCard>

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
            {!flags.loading && openFlags.length === 0 ? (
              <p className="text-xs text-[#676a79]">No open flags.</p>
            ) : null}
          </TCard>
        </div>
      </div>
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
        </div>
      ),
    },
  ];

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
            options: [
              { value: 'Member', label: 'Member' },
              { value: 'Community Guide', label: 'Community Guide' },
              { value: 'Moderator', label: 'Moderator' },
              { value: 'Admin', label: 'Admin' },
              { value: 'Owner', label: 'Owner' },
            ],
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

  async function setStatus(id: string, action: 'activate' | 'archive') {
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
        <TBadge color={r.status === 'ACTIVE' ? 'success' : r.status === 'PENDING' ? 'warning' : 'muted'}>{r.status}</TBadge>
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
            AI moderation-assist flags are advisory only. They never remove content or suspend members automatically.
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
          description={pending.flag.target ? `“${pending.flag.target.body.slice(0, 160)}${pending.flag.target.body.length > 160 ? '…' : ''}”` : 'Content is no longer available.'}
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
    </AdminShell>
  );
}

/* ---------- Content (live: /admin/blogs) ---------- */

const BLOG_STATUS_LABEL: Record<string, string> = { DRAFT: 'Draft', SCHEDULED: 'Scheduled', PUBLISHED: 'Published', ARCHIVED: 'Archived' };
const BLOG_SEARCH_KEYS: (keyof AdminBlogItem)[] = ['title', 'slug', 'status'];

type BlogDraft = { id: string | null; version: number; title: string; excerpt: string; bodyPlain: string };
type BlogPending = { post: AdminBlogItem; action: 'publish' | 'unpublish' | 'archive' };

export function AdminContentScreen() {
  const page = useAdminPage<AdminBlogItem>('/api/admin/blogs?limit=50');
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
    { key: 'updated', label: 'Updated', sortable: true, sortValue: (r) => r.updatedAt, render: (r) => <span className="text-xs text-[#a1a5b3]">{formatDateTime(r.updatedAt)}</span> },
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
    <AdminShell
      title="Content management"
      subtitle="Create, edit, publish, and archive blog content"
      action={<TBtn size="sm" onClick={() => openEditor(null)}><Plus size={14} className="inline mr-1" />Create new</TBtn>}
    >
      <ErrorBanner message={page.error ?? (!draft && !pending ? actionError : null)} onRetry={page.reload} />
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

export function AdminDonationsScreen() {
  const page = useAdminPage<AdminDonationItem>('/api/admin/donations?limit=50');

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
      <DataTable
        columns={columns}
        data={page.items}
        rowKey={(r) => r.id}
        searchKeys={DONATION_SEARCH_KEYS}
        searchPlaceholder="Search donations..."
        emptyTitle={page.loading ? 'Loading donations…' : 'No donations yet'}
        selectable={false}
        filters={[
          { id: 'status', label: 'Status', options: Object.entries(DONATION_STATUS_LABEL).map(([value, label]) => ({ value, label })), filterFn: (r, v) => r.status === v },
          { id: 'cadence', label: 'Cadence', options: [{ value: 'MONTHLY', label: 'Monthly' }, { value: 'ONE_TIME', label: 'One-time' }], filterFn: (r, v) => r.frequency === v },
        ]}
        pageSize={8}
      />
      <LoadMore visible={Boolean(page.nextCursor)} loading={page.loading} onClick={page.loadMore} />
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

  const range = useMemo(() => {
    const to = new Date();
    const from = new Date(to.getTime() - Number(days) * 24 * 60 * 60 * 1000);
    return `from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`;
  }, [days]);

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
  const error = users.error ?? engagement.error ?? funnel.error;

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
        <ErrorBanner message={error} onRetry={() => { users.reload(); engagement.reload(); funnel.reload(); }} />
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
    <AdminShell title="Audit log" subtitle="Immutable record of all admin actions">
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
