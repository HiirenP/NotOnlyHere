'use client';

import { Settings, UserPlus, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DesignLink } from '@/design/navigation';
import { ReportFlow, blockUser } from '@/design/components/safety/ReportFlow';
import type {
  AccountResponse,
  CircleDetail,
  CircleDirectoryResponse,
  CircleMembersResponse,
  ConnectionItem,
  FeedResponse,
  NotificationsResponse,
  PostItem,
  ProfileResponse,
} from '@notonlyhere/contracts';
import {
  circleSummaryToGroup,
  conversationToListItem,
  notificationToListItem,
  postItemToFeedPost,
  profileToCurrentUser,
  timeAgo,
} from '@/design/api/mappers';
import { useMessageSocket } from '@/design/api/messages-socket';
import {
  deletePost,
  editPost,
  joinCircle,
  leaveCircle,
  postComment,
  sendConnectionRequest,
  togglePostReaction,
} from '@/design/api/post-actions';
import { PageHeader, TAvatar, TBadge, TBtn, TCard, TListItem, TSearch, TTabs } from '@/design/components/template';
import { GroupCard, PostCard } from '@/design/components/social';
import { images } from '@/design/data/mock';
import type { CircleGroup, FeedPost } from '@/design/data/mock';
import { MemberShell } from '@/design/layouts/Shells';
import type { ReactionKind } from '@notonlyhere/contracts';

export function CirclesScreen({ account }: { account: AccountResponse }) {
  const router = useRouter();
  const [tab, setTab] = useState('joined');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<CircleGroup[]>([]);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [guidelines, setGuidelines] = useState('Be kind. No medical advice. Respect privacy.');
  const [visibility, setVisibility] = useState<'PUBLIC' | 'PRIVATE'>('PRIVATE');
  const [joinPolicy, setJoinPolicy] = useState<'OPEN' | 'APPROVAL' | 'PRIVATE'>('APPROVAL');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reload = useCallback(() => {
    const url = query.trim() ? `/api/circles?q=${encodeURIComponent(query.trim())}` : '/api/circles';
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CircleDirectoryResponse | null) => {
        if (data?.items) setItems(data.items.map(circleSummaryToGroup));
      });
  }, [query]);

  useEffect(() => {
    reload();
  }, [reload]);

  async function createCircle() {
    if (!name.trim()) return;
    setBusy(true);
    setError('');
    const res = await fetch('/api/circles', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: name.trim(),
        description: description.trim() || 'A peer support circle',
        guidelines: guidelines.trim() || 'Be kind.',
        visibility,
        joinPolicy,
      }),
    });
    setBusy(false);
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      setError(err?.message ?? 'Could not create circle.');
      return;
    }
    const created = await res.json();
    router.push(`/app/circles/${created.id}`);
  }

  const joined = items.filter((c) => c.joined);
  const discover = items.filter((c) => !c.joined);

  return (
    <MemberShell account={account} fullWidth>
      <PageHeader
        title="Circles"
        subtitle="Discover and join peer-support communities"
        action={<TBtn onClick={() => setCreating((v) => !v)}>{creating ? 'Cancel' : 'Create circle'}</TBtn>}
      />
      {creating && (
        <TCard className="mb-4 space-y-3">
          <p className="text-sm font-bold text-[#14191e]">Create a new circle</p>
          {error ? <p className="text-xs text-rose-600">{error}</p> : null}
          <input className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
          <textarea className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 min-h-20" placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
          <textarea className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 min-h-16" placeholder="Guidelines" value={guidelines} onChange={(e) => setGuidelines(e.target.value)} />
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block text-xs font-semibold text-[#676a79]">Visibility
              <select className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 bg-white" value={visibility} onChange={(e) => setVisibility(e.target.value as 'PUBLIC' | 'PRIVATE')}>
                <option value="PRIVATE">Private</option>
                <option value="PUBLIC">Visible to members</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-[#676a79]">Joining
              <select className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 bg-white" value={joinPolicy} onChange={(e) => setJoinPolicy(e.target.value as 'OPEN' | 'APPROVAL' | 'PRIVATE')}>
                <option value="APPROVAL">Request to join</option>
                <option value="OPEN">Open</option>
                <option value="PRIVATE">Invite only</option>
              </select>
            </label>
          </div>
          <TBtn onClick={() => void createCircle()} disabled={busy || !name.trim()}>{busy ? 'Creating…' : 'Create'}</TBtn>
        </TCard>
      )}
      <TSearch placeholder="Search circles..." className="mb-4" value={query} onChange={(e) => setQuery(e.target.value)} />
      <TTabs className="mb-4" tabs={[{ id: 'joined', label: `Your circles (${joined.length})` }, { id: 'discover', label: 'Discover' }]} active={tab} onChange={setTab} />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {(tab === 'joined' ? joined : discover).map((circle) => (
          <GroupCard key={circle.id} circle={circle} />
        ))}
      </div>
    </MemberShell>
  );
}

export function CircleDetailScreen({ account, circleId }: { account: AccountResponse; circleId?: string }) {
  const [circle, setCircle] = useState<CircleGroup | null>(null);
  const [circleDetail, setCircleDetail] = useState<CircleDetail | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [members, setMembers] = useState<CircleMembersResponse['items']>([]);
  const [requests, setRequests] = useState<{ userId: string; username?: string; displayName?: string }[]>([]);
  const [tab, setTab] = useState('discussion');
  const [joining, setJoining] = useState(false);
  const [loading, setLoading] = useState(true);
  const [inviteUsername, setInviteUsername] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [adminMessage, setAdminMessage] = useState('');

  const id = circleId?.trim() || '';

  const load = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }
    // Initial state is loading=true; refreshes after actions update in place without flashing.
    const [circleRes, feedRes, membersRes] = await Promise.all([
      fetch(`/api/circles/${encodeURIComponent(id)}`),
      fetch(`/api/circles/${encodeURIComponent(id)}/feed`),
      fetch(`/api/circles/${encodeURIComponent(id)}/members`),
    ]);
    let circleName = 'Circle';
    let isAdmin = false;
    if (circleRes.ok) {
      const data: CircleDetail = await circleRes.json();
      setCircleDetail(data);
      setCircle(circleSummaryToGroup(data));
      circleName = data.name;
      isAdmin = Boolean(data.viewer?.isAdmin);
    }
    if (feedRes.ok) {
      const feed: FeedResponse = await feedRes.json();
      setPosts(feed.items.map((item) => postItemToFeedPost(item, circleName)));
    }
    if (membersRes.ok) {
      const data: CircleMembersResponse = await membersRes.json();
      setMembers(data.items);
    }
    if (isAdmin) {
      const reqRes = await fetch(`/api/circles/${encodeURIComponent(id)}/membership-requests`);
      if (reqRes.ok) {
        const data = await reqRes.json();
        setRequests(Array.isArray(data) ? data : data.items ?? []);
      }
    } else {
      setRequests([]);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function adminAction(url: string, method: 'POST' | 'PUT' | 'DELETE', okMessage: string, body?: Record<string, unknown>) {
    setAdminMessage('');
    const res = await fetch(url, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) {
      setAdminMessage(okMessage);
      await load();
    } else {
      const err = await res.json().catch(() => null);
      setAdminMessage(err?.message ?? 'Action failed. Please try again.');
    }
  }

  async function toggleMembership() {
    setJoining(true);
    if (circleDetail?.viewer.isMember) {
      await leaveCircle(id);
    } else {
      await joinCircle(id);
    }
    setJoining(false);
    await load();
  }

  async function sendInvite() {
    setInviteMessage('');
    const profileRes = await fetch(`/api/profiles/${encodeURIComponent(inviteUsername.trim())}`);
    if (!profileRes.ok) {
      setInviteMessage('Member not found.');
      return;
    }
    const profile: ProfileResponse = await profileRes.json();
    const res = await fetch(`/api/circles/${encodeURIComponent(id)}/invites`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ inviteeUserId: profile.userId }),
    });
    if (res.ok) {
      const body = await res.json();
      setInviteMessage(body.inviteUrl ? `Invite created: ${body.inviteUrl}` : 'Invite sent.');
      setInviteUsername('');
    } else {
      setInviteMessage('Invite failed.');
    }
  }

  const isMember = circleDetail?.viewer.isMember ?? circle?.joined ?? false;
  const isAdmin = Boolean(circleDetail?.viewer?.isAdmin);

  if (!id) {
    return (
      <MemberShell account={account} fullWidth>
        <TCard className="text-sm text-[#676a79]">Circle not found. Pick one from Circles.</TCard>
      </MemberShell>
    );
  }

  if (loading || !circle) {
    return (
      <MemberShell account={account} fullWidth>
        <TCard className="text-sm text-[#676a79]">Loading circle…</TCard>
      </MemberShell>
    );
  }

  return (
    <MemberShell account={account} fullWidth>
      <TCard className="p-0 overflow-hidden mb-4">
        <div className="relative h-48 md:h-56">
          <img src={circle.cover} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
        </div>
        <div className="px-6 pb-6 -mt-14 relative">
          <div className="flex flex-col sm:flex-row sm:items-end gap-4">
            <img src={circle.thumb} alt="" className="w-24 h-24 rounded-2xl border-4 border-white shadow-lg object-cover" />
            <div className="flex-1">
              <h1 className="text-xl font-bold text-[#14191e]">{circle.name}</h1>
              <p className="text-sm text-[#676a79] mt-1 flex items-center gap-3">
                <span className="flex items-center gap-1"><Users size={14} /> {circle.members.toLocaleString()} members</span>
                <TBadge>{circle.access}</TBadge>
              </p>
            </div>
            <div className="flex gap-2">
              {isAdmin && (
                <TBtn variant="outline" size="sm" onClick={() => setShowInvite((v) => !v)}>
                  <UserPlus size={14} className="inline mr-1" />Invite
                </TBtn>
              )}
              <TBtn size="sm" onClick={() => void toggleMembership()} disabled={joining}>
                {isMember ? 'Leave circle' : circle.access === 'Request' ? 'Request to join' : 'Join circle'}
              </TBtn>
            </div>
          </div>
          <p className="text-sm text-[#676a79] mt-4">{circle.description}</p>
          {showInvite && (
            <div className="mt-4 p-3 rounded-xl bg-[#f5f6f8] space-y-2">
              <input
                className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2"
                placeholder="Invite by username"
                value={inviteUsername}
                onChange={(e) => setInviteUsername(e.target.value)}
              />
              <TBtn size="sm" onClick={() => void sendInvite()}>Send invite</TBtn>
              {inviteMessage ? <p className="text-xs text-[#676a79] break-all">{inviteMessage}</p> : null}
            </div>
          )}
        </div>
      </TCard>

      {isAdmin && (
        <TCard className="mb-4 space-y-3">
          <p className="text-sm font-bold text-[#14191e]">Circle admin</p>
          {adminMessage ? <p className="text-xs text-[#676a79]">{adminMessage}</p> : null}
          {requests.length ? requests.map((req) => (
            <div key={req.userId} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#f5f6f8]">
              <span className="text-sm font-semibold">{req.displayName ?? req.username ?? req.userId}</span>
              <div className="flex gap-2">
                <TBtn size="sm" onClick={() => void adminAction(`/api/circles/${encodeURIComponent(id)}/membership-requests/${encodeURIComponent(req.userId)}/approve`, 'POST', 'Request approved.')}>Approve</TBtn>
                <TBtn size="sm" variant="outline" onClick={() => void adminAction(`/api/circles/${encodeURIComponent(id)}/membership-requests/${encodeURIComponent(req.userId)}/decline`, 'POST', 'Request declined.')}>Decline</TBtn>
              </div>
            </div>
          )) : <p className="text-xs text-[#676a79]">No pending join requests.</p>}
        </TCard>
      )}

      <TCard className="p-0 overflow-hidden">
        <TTabs
          tabs={[
            { id: 'discussion', label: 'Discussion' },
            { id: 'about', label: 'About' },
            { id: 'members', label: 'Members' },
            { id: 'events', label: 'Events' },
          ]}
          active={tab}
          onChange={setTab}
        />
        <div className="p-4">
          {tab === 'discussion' && (
            <>
              <div className="flex items-center gap-3 p-3 bg-[#f5f6f8] rounded-xl mb-4">
                <TAvatar name={account.displayName} />
                <DesignLink href={`/app/composer?circleId=${id}`} className="flex-1 text-sm text-[#a1a5b3]">Share with {circle.name}...</DesignLink>
              </div>
              {posts.length ? posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  showCommentInput
                  viewerName={account.displayName}
                  onReact={async (postId, kind: ReactionKind, activate) => {
                    await togglePostReaction(postId, kind, activate);
                  }}
                  onComment={async (postId, body) => {
                    await postComment(postId, body);
                    await load();
                  }}
                  onEdit={async (postId, body, version) => {
                    await editPost(postId, body, version);
                    await load();
                  }}
                  canModerate={isAdmin}
                  onDelete={async (postId) => {
                    if (isAdmin && !post.viewer?.isAuthor) {
                      const reason = window.prompt('Reason for removing this post (min. 8 characters):', 'Removed by circle admin');
                      if (!reason) return;
                      await adminAction(`/api/circles/${encodeURIComponent(id)}/posts/${encodeURIComponent(postId)}/remove`, 'POST', 'Post removed.', { reason });
                    } else {
                      await deletePost(postId);
                      await load();
                    }
                  }}
                />
              )) : (
                <p className="text-sm text-[#676a79]">No posts in this circle yet.</p>
              )}
            </>
          )}
          {tab === 'about' && <p className="text-sm text-[#676a79]">{circle.description}</p>}
          {tab === 'members' && (
            <div className="grid sm:grid-cols-2 gap-2">
              {members.map((member) => (
                <div key={member.userId} className="flex items-center gap-3 p-3 rounded-xl hover:bg-[#f5f6f8]">
                  <DesignLink href={`/app/profile/${member.username}`} className="flex items-center gap-3 flex-1 min-w-0">
                    <TAvatar name={member.displayName} />
                    <div>
                      <p className="text-sm font-semibold text-[#14191e]">{member.displayName}</p>
                      <p className="text-xs text-[#0f6fec] font-semibold">{member.role === 'ADMIN' ? 'Circle Admin' : 'Member'}</p>
                    </div>
                  </DesignLink>
                  {isAdmin && member.userId !== account.id && (
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        className="text-[10px] font-semibold text-[#676a79]"
                        onClick={() => void adminAction(`/api/circles/${encodeURIComponent(id)}/mutes/${encodeURIComponent(member.userId)}`, 'PUT', `Muted ${member.displayName}.`, { reason: 'Muted by circle admin' })}
                      >
                        Mute
                      </button>
                      <button
                        type="button"
                        className="text-[10px] font-semibold text-[#676a79]"
                        onClick={() => void adminAction(`/api/circles/${encodeURIComponent(id)}/mutes/${encodeURIComponent(member.userId)}`, 'DELETE', `Unmuted ${member.displayName}.`)}
                      >
                        Unmute
                      </button>
                      <button
                        type="button"
                        className="text-[10px] font-semibold text-rose-600"
                        onClick={() => {
                          if (window.confirm(`Remove ${member.displayName} from this circle?`)) {
                            void adminAction(`/api/circles/${encodeURIComponent(id)}/members/${encodeURIComponent(member.userId)}`, 'DELETE', `Removed ${member.displayName}.`);
                          }
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
          {tab === 'events' && <p className="text-sm text-[#676a79]">No upcoming events. <DesignLink href="/app/events" className="text-[#0f6fec] font-semibold">Browse events</DesignLink></p>}
        </div>
      </TCard>
    </MemberShell>
  );
}

export function CircleInviteScreen({ account, token }: { account: AccountResponse; token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<'accept' | 'decline' | null>(null);
  const [result, setResult] = useState<{ tone: 'ok' | 'error'; text: string; circleId?: string } | null>(null);

  async function respond(action: 'accept' | 'decline') {
    setBusy(action);
    setResult(null);
    const res = await fetch(`/api/circle-invites/${encodeURIComponent(token)}/${action}`, { method: 'POST' });
    setBusy(null);
    const data = await res.json().catch(() => null);
    if (res.ok) {
      if (action === 'accept' && data?.circleId) {
        router.push(`/app/circles/${data.circleId}`);
        return;
      }
      setResult({ tone: 'ok', text: action === 'accept' ? 'Invite accepted.' : 'Invite declined.' });
    } else {
      setResult({ tone: 'error', text: data?.message ?? 'This invite could not be processed. It may have expired or been used.' });
    }
  }

  return (
    <MemberShell account={account}>
      <PageHeader title="Circle invitation" subtitle="You have been invited to join a circle" />
      <TCard className="space-y-4">
        <p className="text-sm text-[#676a79]">
          Accepting adds you to the circle as a member. You can leave at any time. Declining lets the sender know you are not interested.
        </p>
        {result ? (
          <p className={`text-sm ${result.tone === 'ok' ? 'text-[#0cbc87]' : 'text-[#d6293e]'}`}>{result.text}</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <TBtn onClick={() => void respond('accept')} disabled={busy !== null}>{busy === 'accept' ? 'Accepting…' : 'Accept invite'}</TBtn>
          <TBtn variant="outline" onClick={() => void respond('decline')} disabled={busy !== null}>{busy === 'decline' ? 'Declining…' : 'Decline'}</TBtn>
          <DesignLink href="/app/circles"><TBtn variant="soft">Browse circles</TBtn></DesignLink>
        </div>
      </TCard>
    </MemberShell>
  );
}
export function ProfileScreen({ account, username }: { account: AccountResponse; username: string }) {
  const router = useRouter();
  const [tab, setTab] = useState('posts');
  const [profile, setProfile] = useState(profileToCurrentUser({
    userId: account.id,
    username: account.username,
    displayName: account.displayName,
    bio: '',
    joinDate: new Date().toISOString(),
    avatar: null,
    cover: null,
    connectionCount: 0,
    version: 1,
    viewer: { isSelf: true, connectionStatus: null, connectionId: null, isBlocked: false, isBlockedBy: false, canConnect: false, canMessage: false },
  }));
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [circleCount, setCircleCount] = useState(0);
  const [reportOpen, setReportOpen] = useState(false);
  const [actionMessage, setActionMessage] = useState('');

  useEffect(() => {
    const profileUrl = username === account.username ? '/api/profile/me' : `/api/profiles/${encodeURIComponent(username)}`;
    const postsUrl = `/api/profiles/${encodeURIComponent(username)}/posts`;
    Promise.all([
      fetch(profileUrl).then((r) => (r.ok ? r.json() : null)),
      fetch(postsUrl).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/connections').then((r) => (r.ok ? r.json() : [])),
      fetch('/api/circles').then((r) => (r.ok ? r.json() : null)),
    ]).then(([profileData, postsData, connData, circlesData]: [
      ProfileResponse | null,
      { items: PostItem[] } | null,
      ConnectionItem[],
      CircleDirectoryResponse | null,
    ]) => {
      if (profileData) {
        const userPosts = postsData?.items ?? [];
        const joined = circlesData?.items.filter((c) => c.viewer.isMember).length ?? 0;
        setCircleCount(joined);
        setProfile(profileToCurrentUser(profileData, userPosts.length, joined));
        setPosts(userPosts.map((item) => postItemToFeedPost(item)));
      }
      setConnections(Array.isArray(connData) ? connData : []);
    });
  }, [username, account.username, account.id]);

  async function handleConnect() {
    await sendConnectionRequest(username);
    router.refresh();
  }

  async function handleMessage() {
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userId: profile.userId }),
    });
    if (res.ok) {
      const conv = await res.json();
      router.push(`/app/messages?conversation=${conv.id}`);
    }
  }

  async function handleBlock() {
    if (!window.confirm(`Block @${profile.username}? They won’t be able to interact with you.`)) return;
    try {
      await blockUser({ userId: profile.userId });
      setActionMessage(`Blocked @${profile.username}.`);
      setProfile((p) => ({ ...p, isBlocked: true, canConnect: false, canMessage: false }));
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Could not block this member.');
    }
  }

  return (
    <MemberShell account={account} fullWidth>
      <ReportFlow
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="user"
        targetId={profile.userId}
        title={`Report @${profile.username}`}
      />
      <TCard className="p-0 mb-4" padding={false}>
        <div className="relative h-48 md:h-56">
          <img src={profile.cover} alt="" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent pointer-events-none" />
          <img src={profile.avatar} alt="" className="absolute left-6 -bottom-14 w-28 h-28 rounded-full border-4 border-white shadow-lg object-cover object-[center_20%] z-10 bg-white" />
        </div>
        <div className="px-6 pb-8 pt-20">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-[#14191e]">{profile.displayName}</h1>
              <p className="text-sm text-[#676a79] mt-1">@{profile.username} · Joined {profile.joinedAt}</p>
              {profile.isBlocked ? (
                <p className="mt-2 text-xs font-semibold text-[#d6293e]">You blocked this member.</p>
              ) : null}
              {actionMessage ? <p className="mt-2 text-xs text-[#0cbc87]">{actionMessage}</p> : null}
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {profile.isSelf ? (
                <>
                  <DesignLink href="/app/settings"><TBtn variant="outline" size="sm">Edit profile</TBtn></DesignLink>
                  <DesignLink href="/app/settings"><TBtn variant="outline" size="sm"><Settings size={14} /></TBtn></DesignLink>
                </>
              ) : (
                <>
                  {profile.canConnect && !profile.isBlocked && (
                    <TBtn variant="soft" size="sm" onClick={handleConnect}>Connect</TBtn>
                  )}
                  {profile.canMessage && !profile.isBlocked && (
                    <TBtn size="sm" onClick={handleMessage}>Message</TBtn>
                  )}
                  {!profile.isBlocked && (
                    <TBtn variant="outline" size="sm" onClick={() => void handleBlock()}>Block</TBtn>
                  )}
                  <TBtn variant="outline" size="sm" onClick={() => setReportOpen(true)}>Report</TBtn>
                </>
              )}
            </div>
          </div>
          <p className="text-sm text-[#676a79] mt-4 leading-relaxed">{profile.bio}</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 mt-4 text-sm">
            <span><strong className="text-[#14191e]">{profile.posts}</strong> <span className="text-[#676a79]">posts</span></span>
            <span><strong className="text-[#14191e]">{profile.connections}</strong> <span className="text-[#676a79]">connections</span></span>
            <span><strong className="text-[#14191e]">{profile.circles}</strong> <span className="text-[#676a79]">circles</span></span>
          </div>
        </div>
      </TCard>
      <TCard className="p-0 overflow-hidden">
        <TTabs className="px-2" tabs={[{ id: 'posts', label: 'Posts' }, { id: 'about', label: 'About' }, { id: 'connections', label: 'Connections' }]} active={tab} onChange={setTab} />
        <div className="p-4 pt-0">
          {tab === 'posts' && (posts.length ? posts.map((p) => <PostCard key={p.id} post={p} showCommentInput={false} />) : <p className="text-sm text-[#676a79] p-2">No posts yet.</p>)}
          {tab === 'about' && <p className="text-sm text-[#676a79] p-2">{profile.bio}</p>}
          {tab === 'connections' && (
            <div className="p-2 space-y-3">
              {connections.filter((c) => c.status === 'ACCEPTED').map((c) => {
                const other = c.requester.id === account.id ? c.addressee : c.requester;
                return (
                  <DesignLink key={c.id} href={`/app/profile/${other.username}`} className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#f5f6f8]">
                    <TAvatar name={other.displayName} src={other.avatar?.url} />
                    <span className="text-sm font-semibold text-[#14191e]">{other.displayName}</span>
                  </DesignLink>
                );
              })}
              {!connections.filter((c) => c.status === 'ACCEPTED').length && (
                <p className="text-sm text-[#676a79]">No connections yet.</p>
              )}
            </div>
          )}
        </div>
      </TCard>
    </MemberShell>
  );
}

type ThreadMessage = {
  id: string;
  body: string;
  mine: boolean;
  clientMessageId?: string;
  createdAt?: string;
  reactions?: { counts: Record<string, number>; viewerReactions: string[] };
};
type MessageHit = {
  id: string;
  conversationId: string;
  body: string | null;
  createdAt: string;
  isSender?: boolean;
  otherUser: { id?: string; username?: string; displayName: string } | null;
};

const MESSAGE_REACTION_EMOJIS = ['❤️', '👍', '🤗', '🙏'];

function toThreadMessage(
  m: {
    id: string;
    body: string | null;
    senderUserId: string | null;
    clientMessageId?: string;
    createdAt?: string;
    reactions?: { counts: Record<string, number>; viewerReactions: string[] };
  },
  viewerId: string,
): ThreadMessage {
  return {
    id: m.id,
    body: m.body ?? '',
    mine: m.senderUserId === viewerId,
    clientMessageId: m.clientMessageId,
    createdAt: m.createdAt,
    reactions: m.reactions ?? { counts: {}, viewerReactions: [] },
  };
}

function broadcastConnectionsBadge(count: number) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('noh:connections-pending', { detail: count }));
}

export function ConnectionsInboxScreen({ account }: { account: AccountResponse }) {
  const [items, setItems] = useState<ConnectionItem[]>([]);
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'incoming' | 'outgoing' | 'connected'>('incoming');

  async function load() {
    const res = await fetch('/api/connections');
    const data = res.ok ? await res.json() : [];
    const list = Array.isArray(data) ? (data as ConnectionItem[]) : [];
    setItems(list);
    const pending = list.filter((c) => c.status === 'PENDING' && c.direction === 'incoming').length;
    broadcastConnectionsBadge(pending);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function sendRequest() {
    setError('');
    const res = await sendConnectionRequest(username.trim());
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.detail ?? body.message ?? 'Could not send request.');
      return;
    }
    setUsername('');
    await load();
  }

  async function accept(id: string) {
    await fetch(`/api/connections/${encodeURIComponent(id)}/accept`, { method: 'POST' });
    await load();
  }

  async function remove(id: string) {
    await fetch(`/api/connections/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await load();
  }

  const incoming = items.filter((c) => c.status === 'PENDING' && c.direction === 'incoming');
  const outgoing = items.filter((c) => c.status === 'PENDING' && c.direction === 'outgoing');
  const connected = items.filter((c) => c.status === 'ACCEPTED');
  const visible = tab === 'incoming' ? incoming : tab === 'outgoing' ? outgoing : connected;

  return (
    <MemberShell account={account}>
      <PageHeader title="Connections" subtitle="Incoming requests and people you can message" />
      <TCard className="space-y-3 mb-4">
        <p className="text-sm font-semibold text-[#14191e]">Send a request</p>
        <div className="flex gap-2">
          <input
            className="flex-1 text-sm bg-[#f5f6f8] rounded-full px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#0f6fec]/10"
            placeholder="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void sendRequest()}
          />
          <TBtn size="sm" onClick={() => void sendRequest()} disabled={!username.trim()}>
            Connect
          </TBtn>
        </div>
        {error ? <p className="text-xs text-[#d6293e]">{error}</p> : null}
      </TCard>

      <div className="flex gap-2 mb-3">
        <TBtn size="sm" variant={tab === 'incoming' ? 'soft' : 'outline'} onClick={() => setTab('incoming')}>
          Incoming{incoming.length ? ` (${incoming.length})` : ''}
        </TBtn>
        <TBtn size="sm" variant={tab === 'outgoing' ? 'soft' : 'outline'} onClick={() => setTab('outgoing')}>
          Sent{outgoing.length ? ` (${outgoing.length})` : ''}
        </TBtn>
        <TBtn size="sm" variant={tab === 'connected' ? 'soft' : 'outline'} onClick={() => setTab('connected')}>
          Connected{connected.length ? ` (${connected.length})` : ''}
        </TBtn>
      </div>

      <TCard className="p-0 overflow-hidden divide-y divide-[#e8eaed]">
        {loading ? <p className="p-4 text-sm text-[#676a79]">Loading…</p> : null}
        {!loading && !visible.length ? (
          <p className="p-4 text-sm text-[#676a79]">
            {tab === 'incoming' ? 'No pending requests.' : tab === 'outgoing' ? 'No outgoing requests.' : 'No connections yet.'}
          </p>
        ) : null}
        {visible.map((c) => {
          const other = c.requester.id === account.id ? c.addressee : c.requester;
          return (
            <div key={c.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <DesignLink href={`/app/profile/${other.username}`} className="text-sm font-semibold text-[#14191e] hover:text-[#0f6fec]">
                  {other.displayName}
                </DesignLink>
                <p className="text-xs text-[#676a79]">@{other.username}</p>
              </div>
              <div className="flex gap-2 shrink-0">
                {tab === 'incoming' ? (
                  <>
                    <TBtn size="sm" onClick={() => void accept(c.id)}>
                      Accept
                    </TBtn>
                    <TBtn size="sm" variant="outline" onClick={() => void remove(c.id)}>
                      Decline
                    </TBtn>
                  </>
                ) : (
                  <TBtn size="sm" variant="outline" onClick={() => void remove(c.id)}>
                    {tab === 'outgoing' ? 'Cancel' : 'Remove'}
                  </TBtn>
                )}
              </div>
            </div>
          );
        })}
      </TCard>
    </MemberShell>
  );
}

export function MessagesScreen({ account }: { account: AccountResponse }) {
  const searchParams = useSearchParams();
  const conversationParam = searchParams.get('conversation');
  const [conversations, setConversations] = useState<ReturnType<typeof conversationToListItem>[]>([]);
  const [selected, setSelected] = useState<string | null>(conversationParam);
  const [messages, setMessages] = useState<ThreadMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(conversationParam));
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<MessageHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [composing, setComposing] = useState(false);
  const [composeQuery, setComposeQuery] = useState('');
  const [composeTargets, setComposeTargets] = useState<ConnectionItem[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const selectedRef = useRef<string | null>(selected);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const loadConversations = useCallback(async () => {
    const res = await fetch('/api/conversations');
    if (!res.ok) return [] as ReturnType<typeof conversationToListItem>[];
    const data = await res.json();
    const list = Array.isArray(data) ? data.map(conversationToListItem) : [];
    setConversations(list);
    return list;
  }, []);

  const markRead = useCallback(async (conversationId: string) => {
    setConversations((current) =>
      current.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0, unread: false } : c)),
    );
    await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/read`, { method: 'POST' }).catch(() => undefined);
  }, []);

  const loadThread = useCallback(
    async (conversationId: string) => {
      const res = await fetch(`/api/conversations/${encodeURIComponent(conversationId)}/messages`);
      if (!res.ok) return;
      const data = await res.json();
      if (selectedRef.current !== conversationId || !data?.items) return;
      setMessages(data.items.map((m: Parameters<typeof toThreadMessage>[0]) => toThreadMessage(m, account.id)));
    },
    [account.id],
  );

  // Initial list load + deep-link selection.
  useEffect(() => {
    loadConversations().then((list) => {
      if (conversationParam && list.some((c) => c.id === conversationParam)) {
        setSelected(conversationParam);
        setMobileShowThread(true);
      } else if (list[0] && !selectedRef.current) {
        setSelected(list[0].id);
      }
    });
  }, [conversationParam, loadConversations]);

  // Load the open thread and mark it read.
  useEffect(() => {
    if (!selected) return;
    setMessages([]);
    loadThread(selected);
    markRead(selected);
  }, [selected, loadThread, markRead]);

  // Broadcast the unread total so the shell badge stays accurate.
  const unreadTotal = conversations.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('noh:messages-unread', { detail: unreadTotal }));
  }, [unreadTotal]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, selected]);

  // Realtime: Socket.IO push from the Nest gateway.
  const { connected } = useMessageSocket(
    useCallback(
      ({ conversationId, message }) => {
        const isOpen = selectedRef.current === conversationId;
        if (isOpen) {
          setMessages((current) =>
            current.some((m) => m.id === message.id) ? current : [...current, toThreadMessage(message, account.id)],
          );
          if (!message.viewer.isSender) markRead(conversationId);
        }
        setConversations((current) => {
          const index = current.findIndex((c) => c.id === conversationId);
          if (index < 0) {
            loadConversations();
            return current;
          }
          const existing = current[index];
          const unreadCount = isOpen || message.viewer.isSender ? 0 : (existing.unreadCount ?? 0) + 1;
          const updated = {
            ...existing,
            preview: message.body ?? existing.preview,
            time: 'now',
            unreadCount,
            unread: unreadCount > 0,
          };
          return [updated, ...current.filter((_, i) => i !== index)];
        });
      },
      [account.id, markRead, loadConversations],
    ),
  );

  // Fallback polling when the socket is not connected.
  useEffect(() => {
    if (connected) return;
    const timer = window.setInterval(() => {
      loadConversations();
      if (selectedRef.current) loadThread(selectedRef.current);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [connected, loadConversations, loadThread]);

  // Message search (debounced).
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setHits([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const res = await fetch(`/api/conversations/search?q=${encodeURIComponent(q)}`).catch(() => null);
      const data = res && res.ok ? await res.json() : null;
      setHits(Array.isArray(data?.items) ? data.items : []);
      setSearching(false);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  async function openCompose() {
    setComposing(true);
    setComposeQuery('');
    const res = await fetch('/api/connections');
    const data = res.ok ? await res.json() : [];
    setComposeTargets(Array.isArray(data) ? data.filter((c: ConnectionItem) => c.status === 'ACCEPTED') : []);
  }

  async function startChatWith(userId: string) {
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ userId }),
    });
    if (!res.ok) return;
    const conv = await res.json();
    setComposing(false);
    await loadConversations();
    if (conv?.id) {
      setSelected(conv.id);
      setMobileShowThread(true);
    }
  }

  const active = conversations.find((c) => c.id === selected);

  async function leaveConversation() {
    if (!selected) return;
    setMenuOpen(false);
    await fetch(`/api/conversations/${encodeURIComponent(selected)}`, { method: 'DELETE' });
    setSelected(null);
    setMessages([]);
    setMobileShowThread(false);
    await loadConversations();
  }

  async function blockActiveUser() {
    const userId = conversations.find((c) => c.id === selected)?.userId;
    if (!userId) return;
    setMenuOpen(false);
    await blockUser({ userId });
    await leaveConversation();
  }

  async function toggleReaction(messageId: string, emoji: string, activeEmoji: boolean) {
    const path = `/api/messages/${encodeURIComponent(messageId)}/reactions/${encodeURIComponent(emoji)}`;
    const res = await fetch(path, { method: activeEmoji ? 'DELETE' : 'PUT' });
    if (!res.ok) return;
    const summary = await res.json();
    setMessages((current) =>
      current.map((m) => (m.id === messageId ? { ...m, reactions: summary } : m)),
    );
  }

  async function sendMessage() {
    if (!selected || !draft.trim() || sending) return;
    setSending(true);
    setSendError('');
    const res = await fetch(`/api/conversations/${encodeURIComponent(selected)}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ body: draft.trim(), clientMessageId: crypto.randomUUID() }),
    });
    setSending(false);
    if (!res.ok) {
      setSendError('Message could not be sent. Please try again.');
      return;
    }
    setDraft('');
    const sent = await res.json();
    if (sent?.id) {
      setMessages((current) => (current.some((m) => m.id === sent.id) ? current : [...current, toThreadMessage(sent, account.id)]));
    } else {
      await loadThread(selected);
    }
    loadConversations();
  }
  const normalizedQuery = query.trim().toLowerCase();
  const visibleConversations = normalizedQuery
    ? conversations.filter((c) => c.name.toLowerCase().includes(normalizedQuery))
    : conversations;
  const filteredCompose = composeTargets.filter((c) => {
    const other = c.requester.id === account.id ? c.addressee : c.requester;
    const q = composeQuery.trim().toLowerCase();
    if (!q) return true;
    return other.displayName.toLowerCase().includes(q) || other.username.toLowerCase().includes(q);
  });

  function selectConversation(id: string) {
    setSelected(id);
    setMobileShowThread(true);
    setMenuOpen(false);
  }

  const threadPanel = active ? (
    <>
      <div className="p-4 border-b border-[#e8eaed] flex items-center gap-3">
        <button
          type="button"
          className="sm:hidden text-sm font-semibold text-[#0f6fec] shrink-0"
          onClick={() => setMobileShowThread(false)}
        >
          ← Back
        </button>
        <TAvatar src={active.avatar} name={active.name} online={active.online} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-[#14191e] truncate">{active.name}</p>
          <p className="text-xs text-[#676a79]">Private conversation{connected ? ' · live' : ''}</p>
        </div>
        <div className="relative">
          <TBtn variant="outline" size="sm" onClick={() => setMenuOpen((v) => !v)}>
            ···
          </TBtn>
          {menuOpen ? (
            <div className="absolute right-0 top-full mt-1 z-20 w-44 rounded-xl border border-[#e8eaed] bg-white shadow-lg p-1">
              {active.username ? (
                <DesignLink
                  href={`/app/profile/${active.username}`}
                  className="block px-3 py-2 text-sm rounded-lg hover:bg-[#f5f6f8]"
                >
                  View profile
                </DesignLink>
              ) : null}
              <button type="button" className="w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-[#f5f6f8]" onClick={() => void leaveConversation()}>
                Hide chat
              </button>
              {active.userId ? (
                <button type="button" className="w-full text-left px-3 py-2 text-sm rounded-lg text-[#d6293e] hover:bg-[#d6293e]/5" onClick={() => void blockActiveUser()}>
                  Block
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#f5f6f8]/50">
        {messages.map((msg) => {
          const counts = msg.reactions?.counts ?? {};
          const mine = new Set(msg.reactions?.viewerReactions ?? []);
          return (
            <div key={msg.id} className={`group flex ${msg.mine ? 'justify-end' : 'justify-start'}`}>
              <div className="max-w-[70%] space-y-1">
                <div className={`rounded-2xl px-4 py-2.5 text-sm ${msg.mine ? 'bg-[#0f6fec] text-white rounded-br-md' : 'bg-white border border-[#e8eaed] rounded-bl-md'}`}>
                  {msg.body}
                </div>
                <div className={`flex flex-wrap gap-1 ${msg.mine ? 'justify-end' : 'justify-start'}`}>
                  {MESSAGE_REACTION_EMOJIS.map((emoji) => {
                    const count = counts[emoji] ?? 0;
                    const activeEmoji = mine.has(emoji);
                    return (
                      <button
                        key={emoji}
                        type="button"
                        className={`text-[11px] px-1.5 py-0.5 rounded-full border transition-opacity ${
                          activeEmoji
                            ? 'border-[#0f6fec] bg-[#0f6fec]/10 opacity-100'
                            : count > 0
                              ? 'border-[#e8eaed] bg-white opacity-100'
                              : 'border-[#e8eaed] bg-white opacity-0 group-hover:opacity-100'
                        }`}
                        onClick={() => void toggleReaction(msg.id, emoji, activeEmoji)}
                      >
                        {emoji}
                        {count > 0 ? ` ${count}` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={threadEndRef} />
      </div>
      {sendError ? <p className="px-4 pt-2 text-xs text-[#d6293e]">{sendError}</p> : null}
      <div className="p-4 border-t border-[#e8eaed] flex gap-2">
        <input
          className="flex-1 text-sm bg-[#f5f6f8] rounded-full px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#0f6fec]/10"
          placeholder="Type a message..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
        />
        <TBtn onClick={sendMessage} disabled={sending || !draft.trim()}>Send</TBtn>
      </div>
    </>
  ) : (
    <div className="flex-1 flex items-center justify-center text-sm text-[#676a79] p-6">Select a conversation or start a new chat</div>
  );

  return (
    <MemberShell account={account} fullWidth>
      <PageHeader
        title="Messages"
        subtitle="Private conversations with your connections"
        action={
          <TBtn size="sm" onClick={() => void openCompose()}>
            New chat
          </TBtn>
        }
      />
      {composing ? (
        <TCard className="mb-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-[#14191e]">Start a conversation</p>
            <TBtn size="sm" variant="outline" onClick={() => setComposing(false)}>
              Cancel
            </TBtn>
          </div>
          <TSearch placeholder="Search connections" value={composeQuery} onChange={(e) => setComposeQuery(e.target.value)} />
          <div className="max-h-56 overflow-y-auto divide-y divide-[#e8eaed]">
            {filteredCompose.map((c) => {
              const other = c.requester.id === account.id ? c.addressee : c.requester;
              return (
                <button
                  key={c.id}
                  type="button"
                  className="w-full text-left px-2 py-3 hover:bg-[#f5f6f8] flex items-center justify-between gap-2"
                  onClick={() => void startChatWith(other.id)}
                >
                  <span>
                    <span className="block text-sm font-semibold text-[#14191e]">{other.displayName}</span>
                    <span className="block text-xs text-[#676a79]">@{other.username}</span>
                  </span>
                  <span className="text-xs font-semibold text-[#0f6fec]">Message</span>
                </button>
              );
            })}
            {!filteredCompose.length ? <p className="p-2 text-sm text-[#676a79]">No accepted connections to message.</p> : null}
          </div>
        </TCard>
      ) : null}
      <TCard className="p-0 overflow-hidden flex flex-col sm:flex-row h-[calc(100vh-220px)] min-h-[500px]">
        <div className={`w-full sm:w-80 border-r border-[#e8eaed] flex flex-col ${mobileShowThread ? 'hidden sm:flex' : 'flex'}`}>
          <div className="p-4 border-b border-[#e8eaed]">
            <TSearch placeholder="Search messages" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {visibleConversations.map((c) => (
              <TListItem
                key={c.id}
                avatar={<TAvatar src={c.avatar} name={c.name} online={c.online} />}
                title={c.unreadCount > 0 ? `${c.name} (${c.unreadCount > 99 ? '99+' : c.unreadCount})` : c.name}
                subtitle={c.preview}
                meta={c.time}
                unread={c.unread}
                onClick={() => selectConversation(c.id)}
              />
            ))}
            {!visibleConversations.length && !normalizedQuery && (
              <p className="p-3 text-sm text-[#676a79]">No conversations yet. Tap New chat to message a connection.</p>
            )}
            {normalizedQuery.length >= 2 && (
              <div className="mt-2 pt-2 border-t border-[#e8eaed]">
                <p className="px-3 py-1 text-[10px] font-bold uppercase text-[#a1a5b3]">In messages</p>
                {searching ? <p className="px-3 py-2 text-xs text-[#676a79]">Searching…</p> : null}
                {!searching && hits.length === 0 ? <p className="px-3 py-2 text-xs text-[#676a79]">No matching messages.</p> : null}
                {hits.map((hit) => (
                  <TListItem
                    key={hit.id}
                    title={hit.otherUser?.displayName ?? 'Member'}
                    subtitle={`${hit.isSender ? 'You: ' : ''}${hit.body ?? ''}`}
                    meta={timeAgo(hit.createdAt)}
                    onClick={() => selectConversation(hit.conversationId)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
        <div className={`flex-1 flex flex-col ${mobileShowThread ? 'flex' : 'hidden sm:flex'}`}>
          {threadPanel}
        </div>
      </TCard>
    </MemberShell>
  );
}

export function NotificationsScreen({ account }: { account: AccountResponse }) {
  const router = useRouter();
  const [items, setItems] = useState<ReturnType<typeof notificationToListItem>[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  function broadcastUnread(count: number) {
    setUnreadCount(count);
    window.dispatchEvent(new CustomEvent('noh:notifications-unread', { detail: count }));
  }

  async function load(cursor?: string | null, append = false) {
    const qs = new URLSearchParams({ limit: '20' });
    if (cursor) qs.set('cursor', cursor);
    const res = await fetch(`/api/notifications?${qs.toString()}`);
    if (!res.ok) return;
    const data: NotificationsResponse = await res.json();
    const mapped = data.items.map(notificationToListItem);
    setItems((current) => (append ? [...current, ...mapped] : mapped));
    setNextCursor(data.nextCursor);
    broadcastUnread(data.unreadCount);
  }

  useEffect(() => {
    void load();
  }, []);

  async function markAllRead() {
    const res = await fetch('/api/notifications/read-all', { method: 'POST' });
    const body = await res.json().catch(() => ({ unreadCount: 0 }));
    setItems((current) => current.map((n) => ({ ...n, unread: false })));
    broadcastUnread(typeof body.unreadCount === 'number' ? body.unreadCount : 0);
  }

  async function handleClick(n: ReturnType<typeof notificationToListItem>) {
    await markRead(n.id);
    if (n.postId) {
      router.push(n.commentId ? `/app/post/${n.postId}?comment=${n.commentId}` : `/app/post/${n.postId}`);
    } else if (n.connectionId) {
      router.push('/app/connections');
    } else if (n.circleId) {
      router.push(`/app/circles/${n.circleId}`);
    } else if (n.conversationId) {
      router.push(`/app/messages?conversation=${n.conversationId}`);
    } else if (n.eventId) {
      router.push('/app/events');
    }
  }

  async function markRead(id: string) {
    const res = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' });
    const body = await res.json().catch(() => ({}));
    setItems((current) => current.map((n) => (n.id === id ? { ...n, unread: false } : n)));
    if (typeof body.unreadCount === 'number') broadcastUnread(body.unreadCount);
    else broadcastUnread(Math.max(0, unreadCount - 1));
  }

  const visible = filter === 'unread' ? items.filter((n) => n.unread) : items;

  return (
    <MemberShell account={account}>
      <PageHeader
        title="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : 'Stay updated on community activity'}
        action={<TBtn variant="soft" size="sm" onClick={() => void markAllRead()}>Mark all read</TBtn>}
      />
      <div className="flex gap-2 mb-3">
        <TBtn size="sm" variant={filter === 'all' ? 'soft' : 'outline'} onClick={() => setFilter('all')}>All</TBtn>
        <TBtn size="sm" variant={filter === 'unread' ? 'soft' : 'outline'} onClick={() => setFilter('unread')}>Unread</TBtn>
      </div>
      <TCard className="p-0 overflow-hidden divide-y divide-[#e8eaed]">
        {visible.length === 0 ? (
          <div className="p-6 space-y-3">
            <p className="text-sm text-[#676a79]">
              {filter === 'unread' ? 'You’re all caught up.' : 'No notifications yet.'}
            </p>
            {filter === 'all' ? (
              <div className="flex flex-wrap gap-2">
                <DesignLink href="/app/feed"><TBtn size="sm" variant="outline">Browse feed</TBtn></DesignLink>
                <DesignLink href="/app/circles"><TBtn size="sm" variant="outline">Explore circles</TBtn></DesignLink>
              </div>
            ) : null}
          </div>
        ) : (
          visible.map((n) => (
            <TListItem
              key={n.id}
              avatar={
                n.avatar ? (
                  <img src={n.avatar} alt="" className="w-10 h-10 rounded-full object-cover" />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-[#0f6fec]/10 text-[#0f6fec] flex items-center justify-center text-sm font-bold">
                    {(n.actorName ?? 'N').slice(0, 1).toUpperCase()}
                  </div>
                )
              }
              title={n.text}
              subtitle={undefined}
              meta={n.time}
              unread={n.unread}
              onClick={() => void handleClick(n)}
            />
          ))
        )}
      </TCard>
      {nextCursor && filter === 'all' ? (
        <div className="mt-3 flex justify-center">
          <TBtn
            variant="outline"
            size="sm"
            disabled={loadingMore}
            onClick={() => {
              setLoadingMore(true);
              void load(nextCursor, true).finally(() => setLoadingMore(false));
            }}
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </TBtn>
        </div>
      ) : null}
    </MemberShell>
  );
}
