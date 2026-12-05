'use client';

import { EyeOff, Image, MapPin, Smile, Users } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AccountResponse,
  CircleDirectoryResponse,
  CommentItem,
  ConnectionItem,
  FeedResponse,
  PostItem,
  PostVisibility,
  ProfileResponse,
  ReactionKind,
  SearchResponse,
} from '@notonlyhere/contracts';
import { cachedGet, invalidateApiCache } from '@/design/api/cached-fetch';
import { commentToPreview, circleSummaryToGroup, postItemToFeedPost } from '@/design/api/mappers';
import {
  deleteComment,
  deletePost,
  editComment,
  editPost,
  postComment,
  sendConnectionRequest,
  togglePostReaction,
  uploadPostImage,
} from '@/design/api/post-actions';
import { ColorIcon, PageHeader, TAvatar, TBtn, TCard, TSearch, TTabs } from '@/design/components/template';
import {
  AvaPromptCard,
  CircleMomentsRail,
  CreatePostCard,
  DailyCheckIn,
  EncouragementPromptCard,
  GroupCard,
  PostCard,
  YourCirclesRail,
} from '@/design/components/social';
import { images } from '@/design/data/mock';
import { MemberShell } from '@/design/layouts/Shells';
import type { FeedPost } from '@/design/data/mock';
import type { CircleGroup } from '@/design/data/mock';
import { DesignLink } from '@/design/navigation';
import { ReportFlow } from '@/design/components/safety/ReportFlow';

const VISIBILITY_OPTIONS: { value: PostVisibility; label: string }[] = [
  { value: 'MEMBERS', label: 'Members' },
  { value: 'CONNECTIONS', label: 'Connections' },
  { value: 'PUBLIC', label: 'Public' },
  { value: 'ONLY_ME', label: 'Only me' },
];

export function FeedScreen({ account }: { account: AccountResponse }) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [mode, setMode] = useState<'CHRONOLOGICAL' | 'RELEVANT'>('CHRONOLOGICAL');
  const [viewerAvatar, setViewerAvatar] = useState<string | undefined>();
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const loadingMoreRef = useRef(false);

  const loadFeed = useCallback(
    async (opts?: { cursor?: string | null; append?: boolean; force?: boolean }) => {
      const params = new URLSearchParams({ mode });
      if (opts?.cursor) params.set('cursor', opts.cursor);
      const url = `/api/feed?${params.toString()}`;
      const data = await cachedGet<FeedResponse>(url, {
        force: Boolean(opts?.append || opts?.force),
        fallback: null,
      });
      if (!data) {
        if (!opts?.append) setLoading(false);
        setLoadingMore(false);
        loadingMoreRef.current = false;
        return;
      }
      const mapped = data.items.map((item) => postItemToFeedPost(item));
      setPosts((prev) => (opts?.append ? [...prev, ...mapped] : mapped));
      setNextCursor(data.nextCursor ?? null);
      setLoading(false);
      setLoadingMore(false);
      loadingMoreRef.current = false;
    },
    [mode],
  );

  useEffect(() => {
    setLoading(true);
    setNextCursor(null);
    void loadFeed();
    void cachedGet<ProfileResponse>('/api/profile/me').then((p) => {
      if (p?.avatar?.url) setViewerAvatar(p.avatar.url);
    });
  }, [loadFeed]);

  useEffect(() => {
    const node = loadMoreRef.current;
    if (!node || loading || !nextCursor) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        if (loadingMoreRef.current || !nextCursor) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
        void loadFeed({ cursor: nextCursor, append: true });
      },
      { root: null, rootMargin: '240px', threshold: 0 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loadFeed, loading, nextCursor, posts.length]);

  async function handleReact(postId: string, kind: ReactionKind, activate: boolean) {
    const res = await togglePostReaction(postId, kind, activate);
    if (!res.ok) throw new Error('reaction failed');
  }

  async function handleComment(postId: string, body: string) {
    const res = await postComment(postId, body);
    if (!res.ok) throw new Error('comment failed');
    invalidateApiCache('/api/feed');
    await loadFeed({ force: true });
  }

  async function handleEdit(postId: string, body: string, version: number) {
    const res = await editPost(postId, body, version);
    if (!res.ok) throw new Error('edit failed');
    invalidateApiCache('/api/feed');
    await loadFeed({ force: true });
  }

  async function handleDelete(postId: string) {
    const res = await deletePost(postId);
    if (!res.ok) throw new Error('delete failed');
    invalidateApiCache('/api/feed');
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  }

  return (
    <MemberShell account={account} showRightRail>
      <div className="xl:hidden grid sm:grid-cols-2 gap-4 mb-4">
        <AvaPromptCard />
        <EncouragementPromptCard />
      </div>

      <DailyCheckIn />
      <CircleMomentsRail />
      <YourCirclesRail />
      <CreatePostCard displayName={account.displayName} avatarUrl={viewerAvatar} />

      <div className="flex items-center gap-2 mb-3">
        {(['CHRONOLOGICAL', 'RELEVANT'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
              mode === m
                ? 'border-[#0f6fec] bg-[#0f6fec]/10 text-[#0f6fec]'
                : 'border-[#e8eaed] text-[#676a79] hover:bg-white'
            }`}
          >
            {m === 'CHRONOLOGICAL' ? 'Chronological' : 'Relevant'}
          </button>
        ))}
      </div>

      {loading ? (
        <TCard className="text-sm text-[#676a79]">Loading feed…</TCard>
      ) : posts.length === 0 ? (
        <TCard className="text-sm text-[#676a79]">No posts yet. Be the first to share something supportive.</TCard>
      ) : (
        posts.map((post) => (
          <PostCard
            key={post.id}
            post={post}
            viewerAvatar={viewerAvatar}
            viewerName={account.displayName}
            onReact={handleReact}
            onComment={handleComment}
            onEdit={handleEdit}
            onDelete={handleDelete}
          />
        ))
      )}
      {!loading && nextCursor ? (
        <div ref={loadMoreRef} className="py-4 text-center text-sm text-[#676a79]">
          {loadingMore ? 'Loading more…' : ''}
        </div>
      ) : null}
    </MemberShell>
  );
}

export function ComposerScreen({ account }: { account: AccountResponse }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const circleId = searchParams.get('circleId');
  const mode = searchParams.get('mode');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(mode === 'anonymous');
  const [visibility, setVisibility] = useState<PostVisibility>('MEMBERS');
  const [showVisibility, setShowVisibility] = useState(false);
  const [showFeelingPicker, setShowFeelingPicker] = useState(mode === 'feeling');
  const [feeling, setFeeling] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([]);

  useEffect(() => {
    if (mode === 'event') {
      router.replace('/app/events');
    }
    if (mode === 'photo') {
      queueMicrotask(() => fileInputRef.current?.click());
    }
  }, [mode, router]);

  useEffect(() => {
    return () => {
      for (const p of photos) URL.revokeObjectURL(p.preview);
    };
  }, [photos]);

  function addPhotos(files: FileList | null) {
    if (!files) return;
    const next = Array.from(files).filter((f) => f.type.startsWith('image/'));
    setPhotos((prev) => {
      const merged = [...prev];
      for (const file of next) {
        if (merged.length >= 4) break;
        merged.push({ file, preview: URL.createObjectURL(file) });
      }
      return merged;
    });
  }

  async function publish() {
    if (!body.trim() && !feeling && photos.length === 0) return;
    setPublishing(true);
    setError('');
    try {
      const mediaIds: string[] = [];
      for (const photo of photos) {
        mediaIds.push(await uploadPostImage(photo.file));
      }
      const composed = feeling ? `${feeling}${body.trim() ? `\n\n${body.trim()}` : ''}` : body.trim();
      const payload: Record<string, unknown> = {
        body: composed || '(image)',
        visibility,
        isAnonymous,
      };
      if (circleId) payload.circleId = circleId;
      if (mediaIds.length) {
        payload.media = mediaIds.map((mediaId, position) => ({ mediaId, position, altText: null }));
      }
      const response = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || 'Publish failed');
      }
      router.push(circleId ? `/app/circles/${circleId}` : '/app/feed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Publish failed');
      setPublishing(false);
    }
  }

  const title =
    mode === 'anonymous'
      ? 'Post anonymously'
      : mode === 'feeling'
        ? 'Share how you’re feeling'
        : mode === 'photo'
          ? 'Share a photo moment'
          : mode === 'video'
            ? 'Share a video moment'
            : 'Create post';

  const visibilityLabel = VISIBILITY_OPTIONS.find((o) => o.value === visibility)?.label ?? 'Members';

  return (
    <MemberShell account={account}>
      <PageHeader
        title={title}
        subtitle={
          isAnonymous
            ? 'Your name stays hidden — only your words are shared'
            : 'Share with your community'
        }
      />
      {error ? <TCard className="mb-4 text-sm text-rose-600">{error}</TCard> : null}
      <TCard className="p-0 overflow-hidden">
        <div className="p-4 border-b border-[#e8eaed] flex items-center gap-3">
          <TAvatar name={account.displayName} />
          <div className="relative">
            <p className="text-sm font-bold text-[#14191e]">{account.displayName}</p>
            <button
              type="button"
              onClick={() => setShowVisibility((v) => !v)}
              className="text-xs font-semibold text-[#0f6fec] bg-[#0f6fec]/10 px-2 py-0.5 rounded-md mt-0.5"
            >
              {circleId ? 'Circle post' : visibilityLabel} ▾
            </button>
            {showVisibility && !circleId && (
              <div className="absolute left-0 top-full mt-1 z-20 w-40 rounded-lg border border-[#e8eaed] bg-white shadow-lg py-1">
                {VISIBILITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`w-full text-left px-3 py-2 text-xs font-semibold hover:bg-[#f5f6f8] ${
                      visibility === opt.value ? 'text-[#0f6fec]' : 'text-[#676a79]'
                    }`}
                    onClick={() => {
                      setVisibility(opt.value);
                      setShowVisibility(false);
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {showFeelingPicker && (
          <div className="px-4 pt-4 flex flex-wrap gap-2">
            {['🙂 Hopeful', '😐 Okay', '😔 Struggling', '😰 Overwhelmed', '😴 Exhausted'].map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setFeeling(option)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-colors ${
                  feeling === option
                    ? 'border-[#0f6fec] bg-[#0f6fec]/10 text-[#0f6fec]'
                    : 'border-[#e8eaed] text-[#676a79] hover:bg-[#f5f6f8]'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        )}

        {photos.length > 0 && (
          <div className="px-4 pt-4 grid grid-cols-2 gap-2">
            {photos.map((p, i) => (
              <div key={p.preview} className="relative rounded-lg overflow-hidden aspect-square bg-[#f5f6f8]">
                <img src={p.preview} alt="" className="w-full h-full object-cover" />
                <button
                  type="button"
                  className="absolute top-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded"
                  onClick={() => setPhotos((prev) => prev.filter((_, idx) => idx !== i))}
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}

        <textarea
          className="w-full min-h-48 text-base p-4 focus:outline-none resize-none placeholder:text-[#a1a5b3]"
          placeholder="What’s one true sentence for today?"
          autoFocus
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            addPhotos(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="px-4 py-3 border-t border-[#e8eaed] flex items-center gap-2 flex-wrap">
          <span className="text-xs text-[#676a79] font-semibold mr-1">Add:</span>
          {[
            {
              icon: Image,
              label: 'Photo',
              color: 'green' as const,
              action: () => fileInputRef.current?.click(),
            },
            { icon: Smile, label: 'Feeling', color: 'yellow' as const, action: () => setShowFeelingPicker(true) },
            { icon: Users, label: 'Circle', color: 'teal' as const, action: () => router.push('/app/circles') },
            { icon: MapPin, label: 'Event', color: 'red' as const, action: () => router.push('/app/events') },
            { icon: EyeOff, label: 'Anonymous', color: 'purple' as const, action: () => setIsAnonymous(true) },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.action}
              className="flex items-center gap-1.5 text-xs font-semibold text-[#676a79] hover:bg-[#f5f6f8] px-2 py-1.5 rounded-lg transition-colors"
            >
              <ColorIcon icon={item.icon} color={item.color} size="sm" />
              {item.label}
            </button>
          ))}
          {photos.length > 0 ? (
            <span className="text-xs text-[#676a79] ml-auto">{photos.length}/4 photos</span>
          ) : null}
        </div>
        <div className="px-4 py-4 bg-[#f5f6f8] border-t border-[#e8eaed] flex items-center justify-between gap-3">
          <div className="flex gap-2">
            <button type="button" className="text-xs font-semibold px-3 py-1.5 border border-[#e8eaed] rounded-lg bg-white">
              Post as: {account.displayName.split(' ')[0]}
            </button>
            <button
              type="button"
              onClick={() => setIsAnonymous((v) => !v)}
              className={`text-xs font-semibold px-3 py-1.5 border rounded-lg ${
                isAnonymous
                  ? 'border-[#6610f2]/30 bg-[#6610f2]/5 text-[#6610f2]'
                  : 'border-[#e8eaed] bg-white text-[#676a79]'
              }`}
            >
              Anonymous
            </button>
          </div>
          <TBtn onClick={publish} disabled={publishing || (!body.trim() && !feeling && photos.length === 0)}>
            {publishing ? 'Publishing…' : 'Publish post'}
          </TBtn>
        </div>
      </TCard>
    </MemberShell>
  );
}

export function SearchScreen({ account }: { account: AccountResponse }) {
  const [tab, setTab] = useState('posts');
  const [query, setQuery] = useState('');
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [apiCircles, setApiCircles] = useState<CircleGroup[]>([]);
  const [people, setPeople] = useState<{ name: string; username: string; avatar: string }[]>([]);

  async function reloadPosts() {
    const q = query.trim();
    const url = q ? `/api/feed/search?q=${encodeURIComponent(q)}` : '/api/feed?mode=CHRONOLOGICAL';
    const response = await fetch(url);
    if (!response.ok) return;
    const data: SearchResponse | FeedResponse = await response.json();
    if (data?.items) setPosts(data.items.map((item) => postItemToFeedPost(item)));
  }

  async function handleReact(postId: string, kind: ReactionKind, activate: boolean) {
    const res = await togglePostReaction(postId, kind, activate);
    if (res.ok) await reloadPosts();
  }

  async function handleComment(postId: string, body: string) {
    const res = await postComment(postId, body);
    if (res.ok) await reloadPosts();
  }

  async function handleEdit(postId: string, body: string, version: number) {
    const res = await editPost(postId, body, version);
    if (res.ok) await reloadPosts();
  }

  async function handleDelete(postId: string) {
    const res = await deletePost(postId);
    if (res.ok) setPosts((prev) => prev.filter((p) => p.id !== postId));
  }

  useEffect(() => {
    const q = query.trim();
    if (tab === 'posts') {
      const url = q ? `/api/feed/search?q=${encodeURIComponent(q)}` : '/api/feed?mode=CHRONOLOGICAL';
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: SearchResponse | FeedResponse | null) => {
          if (data?.items) setPosts(data.items.map((item) => postItemToFeedPost(item)));
        });
    }
    if (tab === 'circles' || tab === 'posts') {
      const url = q ? `/api/circles?q=${encodeURIComponent(q)}` : '/api/circles';
      fetch(url)
        .then((r) => (r.ok ? r.json() : null))
        .then((data: CircleDirectoryResponse | null) => {
          if (data?.items) setApiCircles(data.items.map(circleSummaryToGroup));
        });
    }
    if (tab === 'members') {
      fetch('/api/connections')
        .then((r) => (r.ok ? r.json() : []))
        .then(async (connections: ConnectionItem[]) => {
          const list = connections
            .filter((c) => c.status === 'ACCEPTED' || c.status === 'PENDING')
            .map((c) => {
              const other = c.requester.id === account.id ? c.addressee : c.requester;
              return {
                name: other.displayName,
                username: other.username,
                avatar: other.avatar?.url ?? images.avatar2,
              };
            })
            .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()) || p.username.toLowerCase().includes(q.toLowerCase()));
          if (q && /^[a-z0-9_]+$/i.test(q)) {
            const profileRes = await fetch(`/api/profiles/${encodeURIComponent(q)}`);
            if (profileRes.ok) {
              const profile: ProfileResponse = await profileRes.json();
              if (!list.some((p) => p.username === profile.username)) {
                list.unshift({
                  name: profile.displayName,
                  username: profile.username,
                  avatar: profile.avatar?.url ?? images.avatar2,
                });
              }
            }
          }
          setPeople(list);
        });
    }
  }, [tab, query, account.id]);

  return (
    <MemberShell account={account} fullWidth>
      <PageHeader title="Search" subtitle="Find posts, people, and circles" />
      <TSearch
        placeholder="Search posts, members, circles..."
        className="mb-4"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <TTabs
        tabs={[
          { id: 'posts', label: 'Posts' },
          { id: 'members', label: 'People' },
          { id: 'circles', label: 'Circles' },
        ]}
        active={tab}
        onChange={setTab}
        className="mb-4"
      />
      {tab === 'posts' && (
        <div className="space-y-4">
          {posts.length ? posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              showCommentInput={false}
              onReact={handleReact}
              onComment={handleComment}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          )) : (
            <TCard className="text-sm text-[#676a79]">No posts found.</TCard>
          )}
        </div>
      )}
      {tab === 'members' && (
        <TCard>
          <div className="space-y-3">
            {people.map((m) => (
              <div key={m.username} className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#f5f6f8]">
                <TAvatar src={m.avatar} name={m.name} />
                <div className="flex-1">
                  <DesignLink href={`/app/profile/${m.username}`} className="text-sm font-semibold text-[#14191e] hover:text-[#0f6fec]">
                    {m.name}
                  </DesignLink>
                  <p className="text-xs text-[#676a79]">@{m.username}</p>
                </div>
                <TBtn
                  size="sm"
                  variant="soft"
                  onClick={() => sendConnectionRequest(m.username)}
                >
                  Connect
                </TBtn>
              </div>
            ))}
            {!people.length && <p className="text-sm text-[#676a79]">No people found.</p>}
          </div>
        </TCard>
      )}
      {tab === 'circles' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {apiCircles.map((circle) => (
            <GroupCard key={circle.id} circle={circle} />
          ))}
        </div>
      )}
    </MemberShell>
  );
}

export function PostDetailScreen({ account, postId }: { account: AccountResponse; postId: string }) {
  const router = useRouter();
  const [post, setPost] = useState<FeedPost | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [viewerAvatar, setViewerAvatar] = useState<string | undefined>();
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);

  async function load() {
    const [postRes, commentsRes, profileRes] = await Promise.all([
      fetch(`/api/posts/${encodeURIComponent(postId)}`),
      fetch(`/api/posts/${encodeURIComponent(postId)}/comments`),
      fetch('/api/profile/me'),
    ]);
    if (postRes.ok) {
      const item: PostItem = await postRes.json();
      const commentList: CommentItem[] = commentsRes.ok ? await commentsRes.json() : [];
      setComments(commentList);
      setPost(postItemToFeedPost(item, undefined, commentList.length));
    }
    if (profileRes.ok) {
      const p: ProfileResponse = await profileRes.json();
      if (p.avatar?.url) setViewerAvatar(p.avatar.url);
    }
  }

  useEffect(() => {
    void load();
  }, [postId]);

  async function submitComment() {
    if (!commentBody.trim()) return;
    const res = await postComment(postId, commentBody.trim());
    if (res.ok) {
      setCommentBody('');
      await load();
    }
  }

  async function saveCommentEdit(comment: CommentItem) {
    if (!editDraft.trim()) return;
    const res = await editComment(comment.id, editDraft.trim(), comment.version);
    if (res.ok) {
      setEditingCommentId(null);
      await load();
    }
  }

  async function removeComment(commentId: string) {
    if (!window.confirm('Delete this comment?')) return;
    const res = await deleteComment(commentId);
    if (res.ok) await load();
  }

  if (!post) {
    return (
      <MemberShell account={account}>
        <TCard className="text-sm text-[#676a79]">Loading post…</TCard>
      </MemberShell>
    );
  }

  return (
    <MemberShell account={account}>
      <ReportFlow
        open={Boolean(reportingCommentId)}
        onClose={() => setReportingCommentId(null)}
        targetType="comment"
        targetId={reportingCommentId ?? ''}
        title="Report comment"
      />
      <PostCard
        post={post}
        showCommentInput={false}
        viewerAvatar={viewerAvatar}
        onReact={async (id, kind, activate) => {
          await togglePostReaction(id, kind, activate);
          await load();
        }}
        onEdit={async (id, body, version) => {
          const res = await editPost(id, body, version);
          if (!res.ok) throw new Error('edit failed');
          await load();
        }}
        onDelete={async (id) => {
          const res = await deletePost(id);
          if (!res.ok) throw new Error('delete failed');
          router.push('/app/feed');
        }}
      />
      <TCard>
        <h2 className="text-sm font-bold text-[#14191e] mb-4">Comments ({comments.length})</h2>
        <div className="space-y-4 mb-4">
          {comments.length ? comments.map((c) => {
            const preview = commentToPreview(c);
            const canEdit = c.viewer?.isAuthor && c.viewer.canEdit;
            const canDelete = c.viewer?.isAuthor && c.viewer.canDelete;
            const canReport = !c.viewer?.isAuthor;
            return (
              <div key={c.id} className="flex gap-3">
                <TAvatar name={preview.author} size="sm" />
                <div className="flex-1 bg-[#f5f6f8] rounded-2xl px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[#14191e]">
                      {preview.author}
                      {c.isEdited ? <span className="ml-1 font-normal text-[#a1a5b3]">· Edited</span> : null}
                    </p>
                    {(canEdit || canDelete || canReport) && (
                      <div className="flex gap-2 shrink-0">
                        {canEdit && (
                          <button
                            type="button"
                            className="text-[10px] font-semibold text-[#0f6fec]"
                            onClick={() => {
                              setEditingCommentId(c.id);
                              setEditDraft(c.body);
                            }}
                          >
                            Edit
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            className="text-[10px] font-semibold text-rose-600"
                            onClick={() => void removeComment(c.id)}
                          >
                            Delete
                          </button>
                        )}
                        {canReport && (
                          <button
                            type="button"
                            className="text-[10px] font-semibold text-[#676a79]"
                            onClick={() => setReportingCommentId(c.id)}
                          >
                            Report
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {editingCommentId === c.id ? (
                    <div className="mt-2 space-y-2">
                      <textarea
                        className="w-full text-sm rounded-lg border border-[#e8eaed] px-3 py-2"
                        rows={2}
                        value={editDraft}
                        onChange={(e) => setEditDraft(e.target.value)}
                      />
                      <div className="flex gap-2 justify-end">
                        <button type="button" className="text-xs text-[#676a79]" onClick={() => setEditingCommentId(null)}>
                          Cancel
                        </button>
                        <button
                          type="button"
                          className="text-xs font-semibold text-[#0f6fec]"
                          onClick={() => void saveCommentEdit(c)}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-[#676a79] mt-1">{preview.text}</p>
                  )}
                </div>
              </div>
            );
          }) : (
            <p className="text-sm text-[#676a79]">Be the first to comment on this post.</p>
          )}
        </div>
        <div className="flex gap-3 pt-3 border-t border-[#e8eaed]">
          <TAvatar name={account.displayName} size="sm" src={viewerAvatar} />
          <div className="flex-1 flex gap-2">
            <input
              className="flex-1 text-sm bg-[#f5f6f8] rounded-full px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#0f6fec]/10"
              placeholder="Write a comment..."
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submitComment()}
            />
            <TBtn size="sm" onClick={submitComment}>Post</TBtn>
          </div>
        </div>
      </TCard>
    </MemberShell>
  );
}

export function SavedPostsScreen({ account }: { account: AccountResponse }) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load(cursor?: string | null, append = false) {
    const qs = new URLSearchParams({ limit: '20' });
    if (cursor) qs.set('cursor', cursor);
    const res = await fetch(`/api/bookmarks?${qs.toString()}`);
    if (!res.ok) {
      setLoading(false);
      return;
    }
    const data = await res.json();
    const mapped = (data.items ?? []).map((item: PostItem) =>
      postItemToFeedPost({ ...item, bookmarked: true } as PostItem),
    );
    setPosts((current) => (append ? [...current, ...mapped] : mapped));
    setNextCursor(data.nextCursor ?? null);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  return (
    <MemberShell account={account}>
      <PageHeader title="Saved" subtitle="Posts you bookmarked" />
      {loading ? <TCard className="text-sm text-[#676a79]">Loading saved posts…</TCard> : null}
      {!loading && !posts.length ? (
        <TCard className="space-y-3">
          <p className="text-sm text-[#676a79]">No saved posts yet. Tap the bookmark on any post to save it here.</p>
          <DesignLink href="/app/feed">
            <TBtn size="sm" variant="outline">
              Browse feed
            </TBtn>
          </DesignLink>
        </TCard>
      ) : null}
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={{ ...post, bookmarked: true }}
          showCommentInput={false}
          onReact={async (id, kind, activate) => {
            await togglePostReaction(id, kind, activate);
          }}
        />
      ))}
      {nextCursor ? (
        <div className="mt-3 flex justify-center">
          <TBtn variant="outline" size="sm" onClick={() => void load(nextCursor, true)}>
            Load more
          </TBtn>
        </div>
      ) : null}
    </MemberShell>
  );
}
