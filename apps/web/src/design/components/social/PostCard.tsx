'use client';

import { Ban, Bookmark, Check, Copy, Flag, HandHeart, Heart, Lightbulb, MessageCircle, MoreHorizontal, Pencil, Send, Trash2, UserPlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DesignLink } from '@/design/navigation';
import type { FeedPost } from '@/design/data/mock';
import type { ReactionKind } from '@notonlyhere/contracts';
import { ReportFlow, blockUser } from '@/design/components/safety/ReportFlow';
import { sharePostToDm, togglePostBookmark } from '@/design/api/post-actions';
import { FoundingMemberBadge } from './FoundingMemberBadge';

function PostImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={`bg-gradient-to-br from-[#0f6fec]/10 to-[#6610f2]/10 flex items-center justify-center text-xs text-[#676a79] font-medium ${className ?? ''}`}>
        Image unavailable
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function ImageGrid({ images: imgs }: { images: NonNullable<FeedPost['images']> }) {
  if (imgs.length === 1) {
    return <PostImage src={imgs[0].src} alt={imgs[0].alt ?? ''} className="w-full max-h-[420px] object-cover rounded-lg" />;
  }
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg overflow-hidden">
      {imgs.slice(0, 4).map((img, i) => (
        <div key={i} className={`relative ${imgs.length === 3 && i === 0 ? 'row-span-2' : 'aspect-square'}`}>
          <PostImage src={img.src} alt={img.alt ?? ''} className="w-full h-full object-cover" />
        </div>
      ))}
    </div>
  );
}

type PostCardProps = {
  post: FeedPost;
  showCommentInput?: boolean;
  viewerAvatar?: string;
  viewerName?: string;
  onReact?: (postId: string, kind: ReactionKind, activate: boolean) => void | Promise<void>;
  onComment?: (postId: string, body: string) => void | Promise<void>;
  onEdit?: (postId: string, body: string, version: number) => void | Promise<void>;
  onDelete?: (postId: string) => void | Promise<void>;
  /** Circle admins may remove other members' posts via onDelete. */
  canModerate?: boolean;
};

export function PostCard({
  post,
  showCommentInput = true,
  viewerAvatar,
  viewerName,
  onReact,
  onComment,
  onEdit,
  onDelete,
  canModerate = false,
}: PostCardProps) {
  const [comment, setComment] = useState('');
  const [reacting, setReacting] = useState(false);
  const [viewerReaction, setViewerReaction] = useState<ReactionKind | null>(
    post.viewerReaction ?? (post.liked ? 'SUPPORT' : null),
  );
  const [counts, setCounts] = useState(
    post.reactionCounts ?? { SUPPORT: post.liked ? post.reactions : 0, HUG: 0, INSIGHTFUL: 0 },
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.content);
  const [busy, setBusy] = useState(false);
  const [body, setBody] = useState(post.content);
  const [isEdited, setIsEdited] = useState(Boolean(post.isEdited));
  const [reportOpen, setReportOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [shareOpen, setShareOpen] = useState(false);
  const [bookmarked, setBookmarked] = useState(Boolean(post.bookmarked));
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [dmUsername, setDmUsername] = useState('');
  const [dmBusy, setDmBusy] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const shareRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setViewerReaction(post.viewerReaction ?? (post.liked ? 'SUPPORT' : null));
    setCounts(post.reactionCounts ?? { SUPPORT: post.liked ? post.reactions : 0, HUG: 0, INSIGHTFUL: 0 });
    setBody(post.content);
    setDraft(post.content);
    setIsEdited(Boolean(post.isEdited));
    setBookmarked(Boolean(post.bookmarked));
  }, [post]);

  useEffect(() => {
    if (!menuOpen && !shareOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
      if (shareRef.current && !shareRef.current.contains(e.target as Node)) setShareOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [menuOpen, shareOpen]);

  async function toggleReaction(kind: ReactionKind) {
    if (!onReact || reacting) return;
    setReacting(true);
    const wasActive = viewerReaction === kind;
    const activate = !wasActive;
    try {
      await onReact(post.id, kind, activate);
      setCounts((prev) => {
        const next = { ...prev };
        if (viewerReaction && viewerReaction !== kind) {
          next[viewerReaction] = Math.max(0, next[viewerReaction] - 1);
        }
        if (wasActive) {
          next[kind] = Math.max(0, next[kind] - 1);
        } else {
          next[kind] = next[kind] + 1;
        }
        return next;
      });
      setViewerReaction(wasActive ? null : kind);
    } finally {
      setReacting(false);
    }
  }

  async function submitComment() {
    if (!onComment || !comment.trim()) return;
    await onComment(post.id, comment.trim());
    setComment('');
  }

  async function saveEdit() {
    if (!onEdit || !draft.trim()) return;
    setBusy(true);
    try {
      await onEdit(post.id, draft.trim(), post.version ?? 1);
      setBody(draft.trim());
      setIsEdited(true);
      setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  async function doDelete() {
    if (!onDelete || !window.confirm('Delete this post? This cannot be undone.')) return;
    setBusy(true);
    setMenuOpen(false);
    try {
      await onDelete(post.id);
    } finally {
      setBusy(false);
    }
  }

  const profileHref = post.anonymous ? undefined : `/app/profile/${post.username}`;
  const canEdit = Boolean(post.viewer?.isAuthor && post.viewer.canEdit && onEdit);
  const canDelete = Boolean((post.viewer?.isAuthor || canModerate) && onDelete);
  const canReport = !post.viewer?.isAuthor;
  const canBlockAuthor = Boolean(canReport && !post.anonymous && post.authorUserId);
  const hasMenu = canEdit || canDelete || canReport;
  const totalReactions = counts.SUPPORT + counts.HUG + counts.INSIGHTFUL;

  async function doBlockAuthor() {
    if (!post.authorUserId) return;
    if (!window.confirm(`Block @${post.username}? They won’t be able to interact with you.`)) return;
    setBusy(true);
    setMenuOpen(false);
    try {
      await blockUser({ userId: post.authorUserId });
      setNotice(`Blocked @${post.username}.`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Could not block user.');
    } finally {
      setBusy(false);
    }
  }

  async function copyPostLink() {
    const url = `${window.location.origin}/app/post/${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Link copied.');
      setShareOpen(false);
    } catch {
      setNotice('Could not copy link.');
    }
  }

  async function toggleBookmark() {
    if (bookmarkBusy) return;
    setBookmarkBusy(true);
    const next = !bookmarked;
    setBookmarked(next);
    try {
      const res = await togglePostBookmark(post.id, next);
      if (!res.ok) setBookmarked(!next);
      else setNotice(next ? 'Saved to bookmarks.' : 'Removed from bookmarks.');
    } catch {
      setBookmarked(!next);
    } finally {
      setBookmarkBusy(false);
    }
  }

  async function shareViaDm() {
    const username = dmUsername.trim().replace(/^@/, '');
    if (!username) return;
    setDmBusy(true);
    try {
      const profileRes = await fetch(`/api/profiles/${encodeURIComponent(username)}`);
      if (!profileRes.ok) {
        setNotice('Member not found.');
        return;
      }
      const profile = await profileRes.json();
      const res = await sharePostToDm(profile.userId, post.id);
      if (!res.ok) {
        setNotice('Could not share via message. You may need to be connected.');
        return;
      }
      setNotice(`Shared with @${username}.`);
      setShareOpen(false);
      setDmUsername('');
    } catch {
      setNotice('Could not share via message.');
    } finally {
      setDmBusy(false);
    }
  }

  return (
    <article className="bg-white border border-[#e8eaed] rounded-lg shadow-[0_1px_3px_rgba(0,0,0,0.06)] overflow-hidden mb-4">
      <div className="flex items-start justify-between p-4 pb-2">
        <div className="flex items-center gap-3">
          {post.anonymous ? (
            <div className="w-10 h-10 rounded-full bg-[#6610f2]/15 text-[#6610f2] flex items-center justify-center font-bold text-sm">?</div>
          ) : (
            <img src={post.avatar} alt="" className="w-10 h-10 rounded-full object-cover" loading="lazy" />
          )}
          <div>
            <div className="flex items-center gap-1.5 min-w-0">
              {profileHref ? (
                <DesignLink href={profileHref} className="text-sm font-bold text-[#14191e] hover:text-[#0f6fec] transition-colors truncate">
                  {post.author}
                </DesignLink>
              ) : (
                <span className="text-sm font-bold text-[#14191e] truncate">{post.author}</span>
              )}
              {!post.anonymous && post.foundingMember ? <FoundingMemberBadge compact /> : null}
            </div>
            <p className="text-xs text-[#a1a5b3]">
              {post.time} ago
              {isEdited ? <span className="ml-1">· Edited</span> : null}
              {!post.anonymous && post.jobTitle && (
                <>
                  <span className="mx-1">·</span>
                  <span className="text-[#676a79]">{post.jobTitle}</span>
                </>
              )}
              <span className="mx-1">·</span>
              <span className="text-[#676a79]">
                {post.audience === 'ONLY_ME'
                  ? 'Only me'
                  : post.audience === 'CONNECTIONS'
                    ? 'Connections'
                    : post.audience === 'PUBLIC'
                      ? 'Public'
                      : 'Members'}
              </span>
            </p>
          </div>
        </div>
        {hasMenu ? (
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="w-8 h-8 rounded-md flex items-center justify-center text-[#a1a5b3] hover:bg-[#f5f6f8]"
              aria-label="Post options"
            >
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-9 z-20 w-44 rounded-lg border border-[#e8eaed] bg-white shadow-lg py-1 text-sm">
                {canEdit && (
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[#f5f6f8] text-[#14191e]"
                    onClick={() => {
                      setMenuOpen(false);
                      setEditing(true);
                      setDraft(body);
                    }}
                  >
                    <Pencil size={14} /> Edit
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-rose-50 text-rose-600"
                    onClick={() => void doDelete()}
                    disabled={busy}
                  >
                    <Trash2 size={14} /> Delete
                  </button>
                )}
                {canReport && (
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[#f5f6f8] text-[#14191e]"
                    onClick={() => {
                      setMenuOpen(false);
                      setReportOpen(true);
                    }}
                  >
                    <Flag size={14} /> Report
                  </button>
                )}
                {canBlockAuthor && (
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-rose-50 text-rose-600"
                    onClick={() => void doBlockAuthor()}
                    disabled={busy}
                  >
                    <Ban size={14} /> Block author
                  </button>
                )}
              </div>
            )}
          </div>
        ) : null}
      </div>
      {notice ? <p className="px-4 pb-2 text-xs text-[#0cbc87]">{notice}</p> : null}
      <ReportFlow
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        targetType="post"
        targetId={post.id}
        title="Report post"
      />

      <div className="px-4 pb-3">
        {editing ? (
          <div className="space-y-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={4}
              className="w-full rounded-lg border border-[#e8eaed] px-3 py-2 text-sm text-[#14191e] focus:outline-none focus:ring-2 focus:ring-[#0f6fec]/20"
              disabled={busy}
            />
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                className="text-xs font-semibold px-3 py-1.5 rounded-lg text-[#676a79] hover:bg-[#f5f6f8]"
                onClick={() => {
                  setEditing(false);
                  setDraft(body);
                }}
                disabled={busy}
              >
                Cancel
              </button>
              <button
                type="button"
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#0f6fec] text-white disabled:opacity-50"
                onClick={() => void saveEdit()}
                disabled={busy || !draft.trim()}
              >
                Save
              </button>
            </div>
          </div>
        ) : (
          <>
            <p className="text-sm text-[#14191e] leading-relaxed whitespace-pre-wrap">{body}</p>
            {post.anonymous && (
              <span className="inline-block mt-2 text-[10px] font-bold px-2 py-0.5 bg-[#6610f2]/10 text-[#6610f2] rounded uppercase">
                Anonymous
              </span>
            )}
          </>
        )}
      </div>

      {post.images && post.images.length > 0 && (
        <div className="px-4 pb-3">
          <ImageGrid images={post.images} />
        </div>
      )}

      <div className="px-4 py-2 flex items-center gap-2 sm:gap-3 flex-wrap border-t border-[#e8eaed]">
        <button
          type="button"
          disabled={!onReact || reacting}
          onClick={() => void toggleReaction('SUPPORT')}
          className={`flex items-center gap-1 text-xs font-semibold transition-colors ${
            viewerReaction === 'SUPPORT' ? 'text-[#0f6fec]' : 'text-[#676a79] hover:text-[#0f6fec]'
          }`}
          title="Support"
        >
          <Heart size={14} className={viewerReaction === 'SUPPORT' ? 'fill-[#0f6fec]' : ''} />
          Support{counts.SUPPORT > 0 ? ` (${counts.SUPPORT})` : ''}
        </button>
        <button
          type="button"
          disabled={!onReact || reacting}
          onClick={() => void toggleReaction('HUG')}
          className={`flex items-center gap-1 text-xs font-semibold transition-colors ${
            viewerReaction === 'HUG' ? 'text-amber-600' : 'text-[#676a79] hover:text-amber-600'
          }`}
          title="Hug"
        >
          <HandHeart size={14} />
          Hug{counts.HUG > 0 ? ` (${counts.HUG})` : ''}
        </button>
        <button
          type="button"
          disabled={!onReact || reacting}
          onClick={() => void toggleReaction('INSIGHTFUL')}
          className={`flex items-center gap-1 text-xs font-semibold transition-colors ${
            viewerReaction === 'INSIGHTFUL' ? 'text-teal-700' : 'text-[#676a79] hover:text-teal-700'
          }`}
          title="Insightful"
        >
          <Lightbulb size={14} />
          Insightful{counts.INSIGHTFUL > 0 ? ` (${counts.INSIGHTFUL})` : ''}
        </button>
        <DesignLink
          href={`/app/post/${post.id}`}
          className="flex items-center gap-1.5 text-xs font-semibold text-[#676a79] hover:text-[#0f6fec] transition-colors"
        >
          <MessageCircle size={14} />
          Comments ({post.comments})
        </DesignLink>
        <div className="relative" ref={shareRef}>
          <button
            type="button"
            onClick={() => setShareOpen((o) => !o)}
            className="flex items-center gap-1.5 text-xs font-semibold text-[#676a79] hover:text-[#0f6fec] transition-colors"
          >
            <Send size={14} />
            Share
          </button>
          {shareOpen ? (
            <div className="absolute left-0 bottom-8 z-20 w-64 rounded-lg border border-[#e8eaed] bg-white shadow-lg p-2 text-sm space-y-2">
              <button
                type="button"
                className="w-full flex items-center gap-2 px-3 py-2 rounded-md hover:bg-[#f5f6f8] text-left"
                onClick={() => void copyPostLink()}
              >
                <Copy size={14} /> Copy link
              </button>
              <div className="px-2 pb-1 space-y-1.5">
                <p className="text-[11px] font-semibold text-[#676a79] flex items-center gap-1">
                  <UserPlus size={12} /> Share via message
                </p>
                <div className="flex gap-1">
                  <input
                    value={dmUsername}
                    onChange={(e) => setDmUsername(e.target.value)}
                    placeholder="@username"
                    className="flex-1 text-xs border border-[#e8eaed] rounded-md px-2 py-1.5"
                  />
                  <button
                    type="button"
                    disabled={dmBusy || !dmUsername.trim()}
                    onClick={() => void shareViaDm()}
                    className="text-xs font-semibold px-2 py-1.5 rounded-md bg-[#0f6fec] text-white disabled:opacity-50"
                  >
                    Send
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
        <span className="ml-auto text-[10px] text-[#a1a5b3] tabular-nums">{totalReactions > 0 ? `${totalReactions} reactions` : ''}</span>
        <button
          type="button"
          disabled={bookmarkBusy}
          onClick={() => void toggleBookmark()}
          className={`w-8 h-8 rounded-md flex items-center justify-center hover:bg-[#f5f6f8] ${bookmarked ? 'text-[#0f6fec]' : 'text-[#a1a5b3]'}`}
          aria-label={bookmarked ? 'Remove bookmark' : 'Save post'}
          title={bookmarked ? 'Saved' : 'Save'}
        >
          {bookmarked ? <Check size={16} /> : <Bookmark size={16} />}
        </button>
      </div>

      {post.topComments && post.topComments.length > 0 && (
        <div className="px-4 py-3 border-t border-[#e8eaed] space-y-3 bg-[#fafbfc]">
          {post.topComments.map((c) => (
            <div key={`${c.author}-${c.text}`} className="text-sm">
              <span className="font-bold text-[#14191e]">{c.author}</span>{' '}
              <span className="text-[#676a79]">{c.text}</span>
            </div>
          ))}
        </div>
      )}

      {showCommentInput && onComment && (
        <div className="px-4 py-3 border-t border-[#e8eaed] flex items-center gap-3">
          {viewerAvatar ? (
            <img src={viewerAvatar} alt={viewerName ?? ''} className="w-8 h-8 rounded-full object-cover shrink-0" />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#0f6fec]/10 shrink-0" />
          )}
          <input
            placeholder="Add a comment..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submitComment()}
            className="flex-1 text-sm bg-[#f5f6f8] border border-transparent rounded-lg px-4 py-2 focus:outline-none focus:bg-white focus:border-[#0f6fec]/30"
          />
        </div>
      )}
    </article>
  );
}
