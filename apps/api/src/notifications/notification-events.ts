export const NOTIFICATION_EVENTS = {
  MESSAGE_RECEIVED: 'message.received',
  COMMENT_CREATED: 'comment.created',
  POST_REACTION: 'post.reaction',
  CONNECTION_REQUESTED: 'connection.requested',
  CONNECTION_ACCEPTED: 'connection.accepted',
  CIRCLE_INVITE_RECEIVED: 'circle.invite_received',
  CIRCLE_MEMBERSHIP_REQUESTED: 'circle.membership_requested',
  CIRCLE_MEMBERSHIP_APPROVED: 'circle.membership.approved',
  CIRCLE_MEMBERSHIP_DECLINED: 'circle.membership.declined',
  BROADCAST_SENT: 'broadcast.sent',
  EVENT_REMINDER: 'event.reminder',
} as const;

export const NOTIFICATION_KEYS = {
  commentCreated: {
    titleKey: 'notification.comment.title',
    bodyKey: 'notification.comment.body',
  },
  postReaction: {
    titleKey: 'notification.reaction.title',
    bodyKey: 'notification.reaction.body',
  },
  connectionRequested: {
    titleKey: 'notification.connection_request.title',
    bodyKey: 'notification.connection_request.body',
  },
  connectionAccepted: {
    titleKey: 'notification.connection_accepted.title',
    bodyKey: 'notification.connection_accepted.body',
  },
  circleMembershipRequested: {
    titleKey: 'notification.circle_request.title',
    bodyKey: 'notification.circle_request.body',
  },
  circleMembershipApproved: {
    titleKey: 'notification.circle_approved.title',
    bodyKey: 'notification.circle_approved.body',
  },
  circleMembershipDeclined: {
    titleKey: 'notification.circle_declined.title',
    bodyKey: 'notification.circle_declined.body',
  },
} as const;
