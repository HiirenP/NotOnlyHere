'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AccountExportResponse, AccountResponse } from '@notonlyhere/contracts';
import { Download, Flag, Lock, Share2, Shield, Sparkles, User } from 'lucide-react';
import { DesignLink } from '@/design/navigation';
import { uploadAvatarImage, uploadCoverImage } from '@/design/api/post-actions';
import { ColorIcon, PageHeader, TAvatar, TBtn, TCard } from '@/design/components/template';
import { MemberShell } from '@/design/layouts/Shells';

type SectionColor = 'blue' | 'green' | 'red' | 'purple' | 'pink' | 'teal' | 'orange';

const SETTINGS_SECTIONS: {
  title: string;
  desc: string;
  icon: typeof User;
  color: SectionColor;
  href: string;
}[] = [
  { title: 'Profile', desc: 'Display name, username, bio, avatar', icon: User, color: 'blue', href: '/app/settings/profile' },
  { title: 'Security', desc: 'Password and sign-out', icon: Lock, color: 'purple', href: '/app/settings/security' },
  { title: 'Invite people', desc: 'Share your personal link and grow the community', icon: Share2, color: 'green', href: '/app/invite' },
  { title: 'Connections', desc: 'Requests and mutual connections for messaging', icon: User, color: 'green', href: '/app/settings/connections' },
  { title: 'Blocked accounts', desc: 'Manage blocked members', icon: Shield, color: 'red', href: '/app/settings/blocked' },
  { title: 'My reports', desc: 'Reports you submitted', icon: Flag, color: 'orange', href: '/app/settings/reports' },
  { title: 'Active sessions', desc: 'Signed-in devices', icon: Lock, color: 'purple', href: '/app/settings/sessions' },
  { title: 'Ava data & consent', desc: 'AI preferences, consent, and chat history', icon: Sparkles, color: 'pink', href: '/app/settings/ava' },
  { title: 'Account data export', desc: 'GDPR data request', icon: Download, color: 'teal', href: '/app/settings/data' },
  { title: 'Delete account', desc: 'Schedule account deletion', icon: Shield, color: 'red', href: '/app/settings/delete' },
];

function SettingsBackHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-5">
      <DesignLink href="/app/settings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0f6fec] hover:underline mb-2">
        <span aria-hidden="true">←</span>
        Settings
      </DesignLink>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#14191e]">{title}</h1>
          {subtitle ? <p className="text-sm text-[#676a79] mt-1">{subtitle}</p> : null}
        </div>
        {action}
      </div>
    </div>
  );
}

function MessageBanner({ message }: { message: string }) {
  if (!message) return null;
  return <TCard className="mb-4 text-sm text-[#0cbc87]">{message}</TCard>;
}

/** Facebook-style settings hub: one full-width list, each row opens its own page. */
export function SettingsScreen({ account }: { account: AccountResponse }) {
  return (
    <MemberShell account={account}>
      <PageHeader title="Settings" subtitle="Manage your account and preferences" />
      <TCard className="p-0 overflow-hidden divide-y divide-[#e8eaed] w-full">
        {SETTINGS_SECTIONS.map((s) => (
          <DesignLink
            key={s.href}
            href={s.href}
            className="w-full text-left p-4 sm:px-5 transition-colors flex items-center gap-3 hover:bg-[#f5f6f8]"
          >
            <ColorIcon icon={s.icon} color={s.color} size="sm" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-[#14191e]">{s.title}</p>
              <p className="text-xs text-[#676a79] mt-0.5">{s.desc}</p>
            </div>
            <span className="text-[#a1a5b3] text-lg leading-none" aria-hidden="true">
              ›
            </span>
          </DesignLink>
        ))}
      </TCard>
    </MemberShell>
  );
}

export function SettingsProfileScreen({ account }: { account: AccountResponse }) {
  const [displayName, setDisplayName] = useState(account.displayName);
  const [username, setUsername] = useState(account.username);
  const [bio, setBio] = useState('');
  const [profileVersion, setProfileVersion] = useState(1);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [usernameHint, setUsernameHint] = useState('');
  const [message, setMessage] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  useEffect(() => {
    fetch('/api/profile/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (!p) return;
        setDisplayName(p.displayName);
        setUsername(p.username ?? account.username);
        setBio(p.bio ?? '');
        setProfileVersion(p.version);
        setAvatarUrl(p.avatar?.url ?? null);
        setCoverUrl(p.cover?.url ?? null);
      });
  }, [account.username]);

  useEffect(() => {
    const normalized = username.trim().toLowerCase();
    if (!normalized || normalized === account.username) {
      setUsernameHint('');
      return;
    }
    if (!/^[a-z0-9_]{3,30}$/.test(normalized)) {
      setUsernameHint('Username must be 3–30 lowercase letters, numbers, or underscore.');
      return;
    }
    const timer = setTimeout(() => {
      void fetch(`/api/auth/username-available?username=${encodeURIComponent(normalized)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data) return;
          setUsernameHint(data.available ? 'Username is available.' : 'Username is already taken.');
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [username, account.username]);

  async function saveProfile(extra?: { avatarMediaId?: string; coverMediaId?: string }) {
    const nextUsername = username.trim().toLowerCase();
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        displayName,
        bio,
        version: profileVersion,
        ...(nextUsername && nextUsername !== account.username ? { username: nextUsername } : {}),
        ...extra,
      }),
    });
    if (res.ok) {
      const p = await res.json();
      setProfileVersion(p.version);
      if (p.username) setUsername(p.username);
      if (p.avatar?.url) setAvatarUrl(p.avatar.url);
      if (p.cover?.url) setCoverUrl(p.cover.url);
      setMessage(
        p.username && p.username !== account.username
          ? 'Profile saved. Username updated — refresh if links look stale.'
          : 'Profile saved.',
      );
    } else {
      const body = await res.json().catch(() => ({}));
      setMessage(body.message ?? body.detail ?? 'Profile save failed.');
    }
  }

  async function onAvatarSelected(file: File | null) {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const mediaId = await uploadAvatarImage(file);
      await saveProfile({ avatarMediaId: mediaId });
    } catch {
      setMessage('Avatar upload failed. Use a JPEG, PNG or WebP image up to 2MB.');
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function onCoverSelected(file: File | null) {
    if (!file) return;
    setUploadingCover(true);
    try {
      const mediaId = await uploadCoverImage(file);
      await saveProfile({ coverMediaId: mediaId });
    } catch {
      setMessage('Cover upload failed. Use a JPEG, PNG or WebP image up to 5MB.');
    } finally {
      setUploadingCover(false);
    }
  }

  return (
    <MemberShell account={account}>
      <SettingsBackHeader title="Profile" subtitle="Display name, username, bio, and photos" />
      <MessageBanner message={message} />
      <TCard className="space-y-4">
        <div className="relative h-28 sm:h-36 rounded-xl overflow-hidden bg-gradient-to-br from-[#0f6fec]/15 to-[#6610f2]/15">
          {coverUrl ? <img src={coverUrl} alt="" className="w-full h-full object-cover" /> : null}
          <label className="absolute bottom-2 right-2 text-xs font-semibold px-3 py-1.5 rounded-lg bg-white/90 text-[#0f6fec] cursor-pointer shadow-sm">
            {uploadingCover ? 'Uploading…' : 'Change cover'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={uploadingCover}
              onChange={(e) => void onCoverSelected(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
        <div className="flex items-center gap-4">
          {avatarUrl ? (
            <img src={avatarUrl} alt="" className="w-16 h-16 rounded-full object-cover" />
          ) : (
            <div className="w-16 h-16 rounded-full bg-[#0f6fec]/10" />
          )}
          <label className="text-xs font-semibold text-[#0f6fec] cursor-pointer">
            {uploadingAvatar ? 'Uploading…' : 'Change avatar'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={uploadingAvatar}
              onChange={(e) => void onAvatarSelected(e.target.files?.[0] ?? null)}
            />
          </label>
        </div>
        <label className="block text-sm font-semibold text-[#14191e]">
          Display name
          <input
            className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </label>
        <label className="block text-sm font-semibold text-[#14191e]">
          Username
          <input
            className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        {usernameHint ? <p className="text-xs text-[#676a79]">{usernameHint}</p> : null}
        <label className="block text-sm font-semibold text-[#14191e]">
          Bio
          <textarea
            className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 min-h-24"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
          />
        </label>
        <TBtn onClick={() => void saveProfile()}>Save profile</TBtn>
      </TCard>
    </MemberShell>
  );
}

export function SettingsSecurityScreen({ account }: { account: AccountResponse }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');

  async function changePassword() {
    if (!currentPassword || !newPassword) {
      setMessage('Enter your current and new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage('New password and confirmation do not match.');
      return;
    }
    const res = await fetch('/api/auth/password/change', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('Password updated. Other sessions were signed out.');
    } else {
      setMessage(body.message ?? body.detail ?? 'Could not change password.');
    }
  }

  return (
    <MemberShell account={account}>
      <SettingsBackHeader title="Security" subtitle="Password and sign-out" />
      <MessageBanner message={message} />
      <TCard className="space-y-6">
        <div className="space-y-3">
          <p className="text-sm font-semibold text-[#14191e]">Change password</p>
          <input
            type="password"
            className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2"
            placeholder="Current password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
          />
          <input
            type="password"
            className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2"
            placeholder="New password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
          />
          <input
            type="password"
            className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2"
            placeholder="Confirm new password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
          />
          <p className="text-xs text-[#676a79]">Must be at least 8 characters with a number and symbol. Other devices will be signed out.</p>
          <TBtn onClick={() => void changePassword()}>Update password</TBtn>
        </div>
        <div className="border-t border-[#e8eaed] pt-4 space-y-3">
          <p className="text-sm font-semibold text-[#14191e]">Sign out</p>
          <p className="text-xs text-[#676a79]">End this session, or sign out everywhere including this device.</p>
          <div className="flex flex-wrap gap-2">
            <a href="/api/auth/logout">
              <TBtn variant="outline">Log out</TBtn>
            </a>
            <a href="/api/auth/logout-all">
              <TBtn variant="outline">Log out everywhere</TBtn>
            </a>
          </div>
        </div>
      </TCard>
    </MemberShell>
  );
}

export function SettingsConnectionsScreen({ account }: { account: AccountResponse }) {
  const [connections, setConnections] = useState<import('@notonlyhere/contracts').ConnectionItem[]>([]);
  const [message, setMessage] = useState('');

  async function reloadConnections() {
    const list = await fetch('/api/connections').then((r) => (r.ok ? r.json() : []));
    setConnections(list);
  }

  useEffect(() => {
    void reloadConnections();
  }, []);

  return (
    <MemberShell account={account}>
      <SettingsBackHeader title="Connections" subtitle="Requests and mutual connections for messaging" />
      <MessageBanner message={message} />
      <TCard className="space-y-3">
        {connections.map((c) => {
          const other = c.requester.id === account.id ? c.addressee : c.requester;
          return (
            <div key={c.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#f5f6f8]">
              <span className="text-sm font-semibold">
                {other.displayName} · {c.status}
              </span>
              <div className="flex gap-2">
                {c.status === 'PENDING' && c.direction === 'incoming' && (
                  <>
                    <TBtn
                      size="sm"
                      onClick={() =>
                        fetch(`/api/connections/${c.id}/accept`, { method: 'POST' }).then(() => {
                          setMessage('Connection accepted.');
                          void reloadConnections();
                        })
                      }
                    >
                      Accept
                    </TBtn>
                    <TBtn
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        fetch(`/api/connections/${c.id}`, { method: 'DELETE' }).then(() => {
                          setMessage('Request declined.');
                          void reloadConnections();
                        })
                      }
                    >
                      Decline
                    </TBtn>
                  </>
                )}
                {(c.status === 'ACCEPTED' || (c.status === 'PENDING' && c.direction === 'outgoing')) && (
                  <TBtn
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      fetch(`/api/connections/${c.id}`, { method: 'DELETE' }).then(() => {
                        setMessage(c.status === 'ACCEPTED' ? 'Connection removed.' : 'Request cancelled.');
                        void reloadConnections();
                      })
                    }
                  >
                    {c.status === 'ACCEPTED' ? 'Remove' : 'Cancel'}
                  </TBtn>
                )}
              </div>
            </div>
          );
        })}
        {!connections.length && <p className="text-sm text-[#676a79]">No connections yet.</p>}
      </TCard>
    </MemberShell>
  );
}

export function SettingsReportsScreen({ account }: { account: AccountResponse }) {
  const [myReports, setMyReports] = useState<
    { id: string; targetType: string; reason: string; status: string; createdAt: string; resolutionNote: string | null }[]
  >([]);

  useEffect(() => {
    fetch('/api/reports')
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setMyReports(Array.isArray(rows) ? rows : []));
  }, []);

  return (
    <MemberShell account={account}>
      <SettingsBackHeader title="My reports" subtitle="Reports you submitted" />
      <TCard className="space-y-3">
        <p className="text-sm text-[#676a79]">Reports you filed. Status updates when safety staff review them.</p>
        {myReports.map((r) => (
          <div key={r.id} className="text-sm p-3 rounded-lg bg-[#f5f6f8] space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#14191e] capitalize">
                {r.targetType} · {r.reason}
              </p>
              <span className="text-[10px] font-bold uppercase tracking-wide text-[#676a79]">{r.status}</span>
            </div>
            <p className="text-xs text-[#676a79]">Filed {new Date(r.createdAt).toLocaleString()}</p>
            {r.resolutionNote ? <p className="text-xs text-[#087f60]">Note: {r.resolutionNote}</p> : null}
          </div>
        ))}
        {!myReports.length && <p className="text-sm text-[#676a79]">You haven’t submitted any reports yet.</p>}
      </TCard>
    </MemberShell>
  );
}

export function SettingsSessionsScreen({ account }: { account: AccountResponse }) {
  const [sessions, setSessions] = useState<{ id: string; userAgentSummary: string; lastUsedAt: string; isCurrent?: boolean }[]>([]);
  const [message, setMessage] = useState('');

  function reloadSessions() {
    fetch('/api/account/sessions')
      .then((r) => (r.ok ? r.json() : []))
      .then(setSessions);
  }

  useEffect(() => {
    reloadSessions();
  }, []);

  async function signOutOthers() {
    const res = await fetch('/api/auth/logout-others', { method: 'POST' });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      setMessage('Signed out of all other devices.');
    } else {
      setMessage('Could not sign out other sessions.');
    }
  }

  async function revokeSession(id: string) {
    const res = await fetch(`/api/account/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      setMessage('Session revoked.');
    } else {
      setMessage('Could not revoke session.');
    }
  }

  return (
    <MemberShell account={account}>
      <SettingsBackHeader
        title="Active sessions"
        subtitle="Signed-in devices"
        action={
          <div className="flex flex-wrap gap-2">
            <TBtn size="sm" variant="outline" onClick={() => reloadSessions()}>
              Refresh
            </TBtn>
            {sessions.some((s) => !s.isCurrent) ? (
              <TBtn size="sm" variant="outline" onClick={() => void signOutOthers()}>
                Sign out other devices
              </TBtn>
            ) : null}
          </div>
        }
      />
      <MessageBanner message={message} />
      <TCard className="space-y-3">
        <p className="text-sm text-[#676a79]">Devices currently signed in to your account.</p>
        {sessions.map((s) => (
          <div key={s.id} className="text-sm p-3 rounded-lg bg-[#f5f6f8] flex items-center justify-between gap-3">
            <div>
              <p className="font-semibold text-[#14191e]">
                {s.userAgentSummary ?? 'Unknown device'}
                {s.isCurrent ? ' (this device)' : ''}
              </p>
              <p className="text-xs text-[#676a79]">Last active {new Date(s.lastUsedAt).toLocaleString()}</p>
            </div>
            {!s.isCurrent && (
              <TBtn size="sm" variant="outline" onClick={() => void revokeSession(s.id)}>
                Revoke
              </TBtn>
            )}
          </div>
        ))}
        {!sessions.length && <p className="text-sm text-[#676a79]">No active sessions found.</p>}
        <div className="pt-2 border-t border-[#e8eaed]">
          <a href="/api/auth/logout-all" className="text-xs font-semibold text-[#d6293e] hover:underline">
            Sign out everywhere (including this device)
          </a>
        </div>
      </TCard>
    </MemberShell>
  );
}

export function SettingsAvaScreen({ account }: { account: AccountResponse }) {
  return (
    <MemberShell account={account}>
      <SettingsBackHeader title="Ava data & consent" subtitle="AI preferences, consent, and chat history" />
      <TCard className="space-y-3">
        <p className="text-sm text-[#676a79]">Manage your Ava AI consent and preferences in Ava.</p>
        <DesignLink href="/app/ava">
          <TBtn variant="soft">Open Ava settings</TBtn>
        </DesignLink>
      </TCard>
    </MemberShell>
  );
}

export function SettingsExportScreen({ account }: { account: AccountResponse }) {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [exportState, setExportState] = useState<AccountExportResponse | null>(null);

  const loadExport = useCallback(async () => {
    const res = await fetch('/api/account/export');
    if (res.ok) setExportState(await res.json());
  }, []);

  useEffect(() => {
    void loadExport();
  }, [loadExport]);

  useEffect(() => {
    if (exportState?.status !== 'QUEUED' && exportState?.status !== 'PROCESSING') return;
    const timer = setInterval(() => void loadExport(), 5000);
    return () => clearInterval(timer);
  }, [exportState?.status, loadExport]);

  async function requestExport() {
    if (!password.trim()) {
      setMessage('Enter your password to request an export.');
      return;
    }
    const res = await fetch('/api/account/export', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password, idempotencyKey: `web-${Date.now()}` }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setExportState(body);
      setMessage('Export requested. Status will update when ready.');
      setPassword('');
    } else {
      setMessage(body.message ?? body.detail ?? 'Export request failed.');
    }
  }

  return (
    <MemberShell account={account}>
      <SettingsBackHeader title="Account data export" subtitle="GDPR data request" />
      <MessageBanner message={message} />
      <TCard className="space-y-3">
        <p className="text-sm text-[#676a79]">Request a copy of your account data. Re-enter your password to confirm.</p>
        <input
          type="password"
          className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TBtn onClick={() => void requestExport()}>Request export</TBtn>
        {exportState ? (
          <div className="text-xs text-[#676a79] space-y-1">
            <p>
              Status: <span className="font-semibold text-[#14191e]">{exportState.status}</span>
              {' · '}requested {new Date(exportState.requestedAt).toLocaleString()}
            </p>
            {exportState.expiresAt && exportState.status === 'READY' ? (
              <p>Available until {new Date(exportState.expiresAt).toLocaleString()}</p>
            ) : null}
            {exportState.downloadUrl ? (
              <a
                href={`/api/account/export/${encodeURIComponent(exportState.id)}/download`}
                className="text-[#0f6fec] font-semibold underline"
              >
                Download export
              </a>
            ) : null}
          </div>
        ) : null}
      </TCard>
    </MemberShell>
  );
}

export function SettingsDeleteScreen({ account }: { account: AccountResponse }) {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  async function requestDeletion() {
    if (!password.trim()) {
      setMessage('Enter your password to delete your account.');
      return;
    }
    if (!window.confirm('Schedule account deletion after the grace period? You will be signed out.')) return;
    const res = await fetch('/api/account/delete', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      setMessage(body.message ?? 'Deletion scheduled. Signing you out…');
      setPassword('');
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
      window.location.href = '/login';
    } else {
      setMessage(body.message ?? body.detail ?? 'Deletion request failed.');
    }
  }

  return (
    <MemberShell account={account}>
      <SettingsBackHeader title="Delete account" subtitle="Schedule account deletion" />
      <MessageBanner message={message} />
      <TCard className="space-y-3">
        <p className="text-sm text-[#676a79]">
          Schedules deletion after the grace period and signs you out. Enter your password to confirm.
        </p>
        <input
          type="password"
          className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TBtn variant="danger" onClick={() => void requestDeletion()}>
          Delete my account
        </TBtn>
      </TCard>
    </MemberShell>
  );
}

type BlockedMember = { userId: string; username: string; displayName: string; blockedAt: string };

export function BlockedAccountsScreen({ account }: { account: AccountResponse }) {
  const [members, setMembers] = useState<BlockedMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetch('/api/blocks')
      .then((r) => (r.ok ? r.json() : []))
      .then((data: BlockedMember[]) => {
        if (Array.isArray(data)) setMembers(data);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  async function unblock(member: BlockedMember) {
    const res = await fetch(`/api/blocks/${encodeURIComponent(member.userId)}`, { method: 'DELETE' });
    if (res.ok) {
      setMembers((current) => current.filter((m) => m.userId !== member.userId));
      setMessage(`Unblocked @${member.username}.`);
    } else {
      setMessage('Could not unblock this member. Please try again.');
    }
  }

  return (
    <MemberShell account={account}>
      <SettingsBackHeader title="Blocked accounts" subtitle="Blocked members can’t contact you or appear in your feed" />
      <MessageBanner message={message} />
      <TCard className="p-0 overflow-hidden divide-y divide-[#e8eaed]">
        {loading ? (
          <p className="p-4 text-sm text-[#676a79]">Loading…</p>
        ) : members.length === 0 ? (
          <p className="p-4 text-sm text-[#676a79]">You haven’t blocked anyone.</p>
        ) : (
          members.map((member) => (
            <div key={member.userId} className="p-4 flex items-center gap-3">
              <TAvatar name={member.displayName} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[#14191e]">{member.displayName}</p>
                <p className="text-xs text-[#676a79]">
                  @{member.username} · Blocked {new Date(member.blockedAt).toLocaleDateString()}
                </p>
              </div>
              <TBtn variant="outline" size="sm" onClick={() => unblock(member)}>
                Unblock
              </TBtn>
            </div>
          ))
        )}
      </TCard>
      <p className="text-xs text-[#676a79] mt-4 leading-relaxed">
        Blocking is private. It hides their posts and messages from you without removing them from the platform.
      </p>
    </MemberShell>
  );
}
