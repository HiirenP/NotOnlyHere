import type {
  CircleSummary,
  CommentItem,
  ConnectionItem,
  EventSummary,
  NotificationItem,
  PostItem,
  ProfileResponse,
  ResourceSummary,
} from '@notonlyhere/contracts';
import type { CircleGroup, FeedPost } from '@/design/data/mock';
import { images } from '@/design/data/mock';

const circleCovers: Record<string, { cover: string; thumb: string }> = {
  'anxiety-support': { cover: images.coverAnxiety, thumb: images.circleThumb1 },
  'new-parents': { cover: images.coverParents, thumb: images.circleThumb2 },
  'grief-loss': { cover: images.coverGrief, thumb: images.circleThumb3 },
  'work-stress': { cover: images.coverWork, thumb: images.circleThumb1 },
};

/** Design-parity short blurbs for onboarding circle cards. */
const circleIdentityLines: Record<string, string> = {
  'anxiety-support': 'A calm place when your mind won’t quiet down',
  'new-parents': 'For the village you wish you already had',
  'grief-loss': 'A gentle space that doesn’t rush your process',
  'work-stress': 'I’m joining Work Stress Circle tonight',
};

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

export function postItemToFeedPost(post: PostItem, circleName?: string, commentCount?: number): FeedPost {
  const counts = {
    SUPPORT: post.reactions?.counts?.SUPPORT ?? 0,
    HUG: post.reactions?.counts?.HUG ?? 0,
    INSIGHTFUL: post.reactions?.counts?.INSIGHTFUL ?? 0,
  };
  const reactionTotal = counts.SUPPORT + counts.HUG + counts.INSIGHTFUL;
  const comments = commentCount ?? post.commentCount ?? 0;
  const postImages =
    post.media?.length > 0
      ? post.media
          .filter((m) => m.url)
          .sort((a, b) => a.position - b.position)
          .map((m) => ({ src: m.url!, alt: m.altText ?? '' }))
      : undefined;
  const viewer = post.viewer
    ? {
        isAuthor: post.viewer.isAuthor,
        canEdit: post.viewer.canEdit,
        canDelete: post.viewer.canDelete,
      }
    : undefined;

  if (post.author.isAnonymous) {
    return {
      id: post.id,
      author: post.author.displayLabel,
      username: 'anon',
      anonymous: true,
      circle: circleName ?? 'Members',
      circleId: 'global',
      time: timeAgo(post.createdAt),
      content: post.body,
      images: postImages,
      reactions: reactionTotal,
      reactionCounts: counts,
      viewerReaction: post.reactions?.viewerReaction ?? null,
      comments,
    shares: 0,
    audience: post.visibility,
    liked: post.reactions?.viewerReaction === 'SUPPORT',
    bookmarked: Boolean((post as { bookmarked?: boolean }).bookmarked),
    version: post.version,
    isEdited: post.isEdited,
    viewer,
  };
  }

  return {
    id: post.id,
    author: post.author.displayName,
    authorUserId: post.author.id,
    username: post.author.username,
    avatar: post.author.avatar?.url ?? images.avatar2,
    anonymous: false,
    circle: circleName ?? 'Members',
    circleId: 'global',
    time: timeAgo(post.createdAt),
    content: post.body,
    images: postImages,
    reactions: reactionTotal,
    reactionCounts: counts,
    viewerReaction: post.reactions?.viewerReaction ?? null,
    comments,
    shares: 0,
    audience: post.visibility,
    liked: Boolean(post.reactions?.viewerReaction),
    bookmarked: Boolean((post as { bookmarked?: boolean }).bookmarked),
    foundingMember: Boolean(post.author.foundingMember),
    version: post.version,
    isEdited: post.isEdited,
    viewer,
  };
}

export function commentToPreview(comment: CommentItem) {
  const author = comment.author.isAnonymous
    ? comment.author.displayLabel
    : comment.author.displayName;
  return { author, text: comment.body };
}

export function circleSummaryToGroup(circle: CircleSummary): CircleGroup {
  const access =
    circle.joinPolicy === 'OPEN' ? 'Open' : circle.joinPolicy === 'APPROVAL' ? 'Request' : 'Invite';
  const visuals = circleCovers[circle.slug] ?? { cover: images.coverAnxiety, thumb: images.circleThumb1 };
  return {
    id: circle.id,
    name: circle.name,
    cover: visuals.cover,
    thumb: visuals.thumb,
    members: circle.memberCount,
    posts24h:
      circle.memberCount < 50
        ? Math.max(1, circle.memberCount)
        : Math.max(1, Math.floor(circle.memberCount / 12)),
    access,
    joined: circle.viewer.membershipStatus === 'ACTIVE',
    description: circle.description,
    identityLine: circleIdentityLines[circle.slug],
    privacy: circle.visibility === 'PUBLIC' ? 'Visible to members' : 'Private',
    admins: ['Circle Admin'],
  };
}

const NOTIFICATION_LABELS: Record<string, string> = {
  'notification.broadcast.title': 'Community announcement',
  'notification.broadcast.body': 'You have a new community broadcast.',
  'notification.reaction.title': 'New reaction on your post',
  'notification.reaction.body': 'Someone reacted to your post.',
  'notification.comment.title': 'New comment on your post',
  'notification.comment.body': 'Someone commented on your post.',
  'notification.connection_request.title': 'New connection request',
  'notification.connection_request.body': 'Someone wants to connect with you.',
  'notification.connection_accepted.title': 'Connection accepted',
  'notification.connection_accepted.body': 'Someone accepted your connection request.',
  'notification.circle_request.title': 'Circle join request',
  'notification.circle_request.body': 'Someone requested to join your circle.',
  'notification.circle_approved.title': 'Circle request approved',
  'notification.circle_approved.body': 'Your circle join request was approved.',
  'notification.circle_declined.title': 'Circle request declined',
  'notification.circle_declined.body': 'Your circle join request was declined.',
  'notification.circle_invite.title': 'Circle invite',
  'notification.circle_invite.body': 'You were invited to a circle.',
  'notification.message.title': 'New message',
  'notification.message.body': 'You have a new message.',
  'notification.event_reminder.title': 'Event reminder',
  'notification.event_reminder.body': 'An event you RSVPd to is coming up soon.',
  'notifications.event.reminder.title': 'Event reminder',
  'notifications.event.reminder.body': 'An event you RSVPd to is coming up soon.',
};

function interpolateNotification(item: NotificationItem): string {
  const params = (item.templateParams ?? {}) as Record<string, unknown>;
  const actor = typeof params.actorDisplayName === 'string' ? params.actorDisplayName : item.actor?.displayName;
  const circleName = typeof params.circleName === 'string' ? params.circleName : null;
  const reactionKind = typeof params.reactionKind === 'string' ? params.reactionKind : null;
  const preview = typeof params.preview === 'string' ? params.preview : typeof params.postPreview === 'string' ? params.postPreview : null;
  const title = typeof params.title === 'string' ? params.title : null;

  switch (item.eventType) {
    case 'comment.created':
      return actor
        ? `${actor} commented on your post${preview ? `: “${preview}”` : '.'}`
        : NOTIFICATION_LABELS[item.bodyKey] ?? 'Someone commented on your post.';
    case 'post.reaction': {
      const kindLabel = reactionKind === 'HUG' ? 'sent a hug on' : reactionKind === 'INSIGHTFUL' ? 'found insightful' : 'supported';
      return actor ? `${actor} ${kindLabel} your post.` : NOTIFICATION_LABELS[item.bodyKey] ?? 'Someone reacted to your post.';
    }
    case 'connection.requested':
      return actor ? `${actor} sent you a connection request.` : NOTIFICATION_LABELS[item.bodyKey] ?? 'New connection request.';
    case 'connection.accepted':
      return actor ? `${actor} accepted your connection request.` : NOTIFICATION_LABELS[item.bodyKey] ?? 'Connection accepted.';
    case 'circle.membership_requested':
      return actor
        ? `${actor} requested to join ${circleName ?? 'your circle'}.`
        : NOTIFICATION_LABELS[item.bodyKey] ?? 'Circle join request.';
    case 'circle.membership.approved':
      return `Your request to join ${circleName ?? 'a circle'} was approved.`;
    case 'circle.membership.declined':
      return `Your request to join ${circleName ?? 'a circle'} was declined.`;
    case 'circle.invite_received':
      return circleName ? `You were invited to ${circleName}.` : NOTIFICATION_LABELS[item.bodyKey] ?? 'Circle invite.';
    case 'message.received':
      return actor
        ? `${actor} sent you a message${preview ? `: “${preview}”` : '.'}`
        : NOTIFICATION_LABELS[item.bodyKey] ?? 'You have a new message.';
    case 'broadcast.sent':
      return title ?? NOTIFICATION_LABELS[item.bodyKey] ?? 'Community announcement';
    case 'event.reminder':
      return NOTIFICATION_LABELS[item.bodyKey] ?? NOTIFICATION_LABELS[item.titleKey] ?? 'Event reminder';
    default:
      return NOTIFICATION_LABELS[item.bodyKey] ?? NOTIFICATION_LABELS[item.titleKey] ?? item.bodyKey ?? item.titleKey;
  }
}

export function notificationToListItem(item: NotificationItem) {
  return {
    id: item.id,
    text: interpolateNotification(item),
    time: timeAgo(item.createdAt),
    unread: !item.readAt,
    avatar: item.actor?.avatarUrl ?? undefined,
    actorName: item.actor?.displayName,
    postId: item.targets.postId,
    commentId: item.targets.commentId,
    circleId: item.targets.circleId,
    conversationId: item.targets.conversationId,
    connectionId: item.targets.connectionId,
    eventId: item.targets.eventId ?? null,
    eventType: item.eventType,
  };
}

export function eventToCard(event: EventSummary) {
  return {
    id: event.id,
    title: event.title,
    description: event.description,
    startsAt: event.startsAt,
    timeZone: event.timeZone,
    locationName: event.locationName,
    going: event.counts.going,
    viewerRsvp: event.viewer.rsvpStatus,
    canRsvp: event.viewer.canRsvp,
  };
}

export function resourceToCard(resource: ResourceSummary, index: number) {
  const thumbs = [images.resource1, images.resource2, images.resource3];
  return {
    id: resource.id,
    slug: resource.slug,
    title: resource.title,
    summary: resource.summary,
    kind: resource.kind,
    image: thumbs[index % thumbs.length],
  };
}

export function connectionToSuggestion(conn: ConnectionItem, viewerId: string) {
  const other =
    conn.requester.id === viewerId
      ? conn.addressee
      : conn.requester;
  return {
    name: other.displayName,
    username: other.username,
    avatar: other.avatar?.url ?? images.avatar1,
    mutual: 0,
    userId: other.id,
  };
}

export function profileToCurrentUser(profile: ProfileResponse, postCount = 0, circleCount = 0) {
  return {
    displayName: profile.displayName,
    username: profile.username,
    avatar: profile.avatar?.url ?? images.avatar1,
    cover: profile.cover?.url ?? images.profileCover,
    title: 'Community member at NotOnlyHere',
    bio: profile.bio ?? '',
    joinedAt: new Date(profile.joinDate).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
    connections: profile.connectionCount,
    circles: circleCount,
    posts: postCount,
    followers: profile.connectionCount,
    following: profile.connectionCount,
    isSelf: profile.viewer.isSelf,
    canConnect: profile.viewer.canConnect,
    canMessage: profile.viewer.canMessage,
    connectionStatus: profile.viewer.connectionStatus,
    isBlocked: Boolean(profile.viewer.isBlocked),
    isBlockedBy: Boolean(profile.viewer.isBlockedBy),
    userId: profile.userId,
  };
}

export function conversationToListItem(conv: {
  id: string;
  otherUser: { displayName: string; username: string; id?: string } | null;
  lastMessage: { body: string | null; createdAt: string } | null;
  updatedAt: string;
  unreadCount?: number;
}) {
  const avatars = [images.avatar2, images.avatar3, images.avatar1];
  const idx = conv.id.charCodeAt(conv.id.length - 1) % avatars.length;
  return {
    id: conv.id,
    name: conv.otherUser?.displayName ?? 'Member',
    username: conv.otherUser?.username,
    userId: conv.otherUser?.id,
    avatar: avatars[idx],
    preview: conv.lastMessage?.body ?? 'Start a conversation',
    time: timeAgo(conv.updatedAt),
    unreadCount: conv.unreadCount ?? 0,
    unread: (conv.unreadCount ?? 0) > 0,
    online: false,
  };
}
