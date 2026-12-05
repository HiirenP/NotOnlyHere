import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'docs/backend-deliverables');
const postmanDir = path.join(outDir, 'postman');
const dbDir = path.join(outDir, 'database');

const BASE_URL = '{{baseUrl}}';
const API_PREFIX = '/api/v1';

/** @typedef {{ name: string, method: string, path: string, auth?: 'none'|'member'|'admin', description?: string, query?: Record<string,string>, body?: unknown, headers?: Record<string,string> }} Endpoint */

/** @type {Record<string, { description: string, endpoints: Endpoint[] }>} */
const collections = {
  Health: {
    description: 'Liveness, startup, and readiness probes (no /api/v1 prefix).',
    endpoints: [
      { name: 'Live', method: 'GET', path: '/health/live', auth: 'none' },
      { name: 'Startup', method: 'GET', path: '/health/startup', auth: 'none' },
      { name: 'Ready', method: 'GET', path: '/health/ready', auth: 'none' },
    ],
  },
  Auth: {
    description: 'Registration, login, sessions, email verification, password reset, OAuth, and dev session.',
    endpoints: [
      {
        name: 'Register',
        method: 'POST',
        path: `${API_PREFIX}/auth/register`,
        auth: 'none',
        body: {
          displayName: 'Jane Doe',
          username: 'janedoe',
          email: 'jane@example.com',
          password: 'Valid123!',
          ageConfirmed: true,
          termsAccepted: true,
          privacyAccepted: true,
          guidelinesAccepted: true,
        },
      },
      {
        name: 'Login',
        method: 'POST',
        path: `${API_PREFIX}/auth/login`,
        auth: 'none',
        body: { email: 'demo@notonlyhere.local', password: 'Demo1234!', returnTo: '/feed' },
      },
      { name: 'Logout', method: 'POST', path: `${API_PREFIX}/auth/logout`, auth: 'member' },
      { name: 'Logout All Sessions', method: 'POST', path: `${API_PREFIX}/auth/logout-all`, auth: 'member' },
      { name: 'Verify Email', method: 'POST', path: `${API_PREFIX}/auth/email/verify`, auth: 'none', body: { token: '{{emailVerifyToken}}' } },
      { name: 'Resend Verification', method: 'POST', path: `${API_PREFIX}/auth/email/resend`, auth: 'none', body: { email: 'jane@example.com' } },
      { name: 'Forgot Password', method: 'POST', path: `${API_PREFIX}/auth/password/forgot`, auth: 'none', body: { email: 'jane@example.com' } },
      { name: 'Reset Password', method: 'POST', path: `${API_PREFIX}/auth/password/reset`, auth: 'none', body: { token: '{{resetToken}}', password: 'NewValid123!' } },
      { name: 'Dev Session (local only)', method: 'POST', path: `${API_PREFIX}/auth/dev-session`, auth: 'none', body: { email: 'demo@notonlyhere.local' } },
      { name: 'OAuth Start', method: 'GET', path: `${API_PREFIX}/auth/oauth/:provider/start`, auth: 'none', query: { returnTo: '/feed' } },
      { name: 'OAuth Callback', method: 'GET', path: `${API_PREFIX}/auth/oauth/:provider/callback`, auth: 'none', query: { code: '{{oauthCode}}', state: '{{oauthState}}' } },
      { name: 'List Sessions', method: 'GET', path: `${API_PREFIX}/account/sessions`, auth: 'member' },
      { name: 'Revoke Session', method: 'DELETE', path: `${API_PREFIX}/account/sessions/:sessionId`, auth: 'member' },
    ],
  },
  Account: {
    description: 'Account profile summary, GDPR export, and account deletion.',
    endpoints: [
      { name: 'Get Account', method: 'GET', path: `${API_PREFIX}/account`, auth: 'member' },
      { name: 'Request Export', method: 'POST', path: `${API_PREFIX}/account/export`, auth: 'member', body: { password: 'Demo1234!', idempotencyKey: '{{$guid}}' } },
      { name: 'Get Export Status', method: 'GET', path: `${API_PREFIX}/account/export`, auth: 'member' },
      { name: 'Download Export', method: 'GET', path: `${API_PREFIX}/account/export/:exportId/download`, auth: 'member' },
      { name: 'Delete Account', method: 'DELETE', path: `${API_PREFIX}/account`, auth: 'member', body: { password: 'Demo1234!' } },
    ],
  },
  Profiles: {
    description: 'Member profiles, connections, blocks, and media uploads.',
    endpoints: [
      { name: 'Get My Profile', method: 'GET', path: `${API_PREFIX}/profiles/me`, auth: 'member' },
      { name: 'Update My Profile', method: 'PATCH', path: `${API_PREFIX}/profiles/me`, auth: 'member', body: { displayName: 'Jane Doe', bio: 'Community member', version: 1 } },
      { name: 'Get Profile By Username', method: 'GET', path: `${API_PREFIX}/profiles/:username`, auth: 'member' },
      { name: 'Get Profile Posts', method: 'GET', path: `${API_PREFIX}/profiles/:username/posts`, auth: 'member' },
      { name: 'Get Profile Activity', method: 'GET', path: `${API_PREFIX}/profiles/:username/activity`, auth: 'member' },
      { name: 'List Connections', method: 'GET', path: `${API_PREFIX}/connections`, auth: 'member' },
      { name: 'Request Connection', method: 'POST', path: `${API_PREFIX}/connections/requests`, auth: 'member', body: { username: 'otheruser' } },
      { name: 'Accept Connection', method: 'POST', path: `${API_PREFIX}/connections/:connectionId/accept`, auth: 'member' },
      { name: 'Remove Connection', method: 'DELETE', path: `${API_PREFIX}/connections/:connectionId`, auth: 'member' },
      { name: 'List Blocks', method: 'GET', path: `${API_PREFIX}/blocks`, auth: 'member' },
      { name: 'Block User', method: 'POST', path: `${API_PREFIX}/blocks`, auth: 'member', body: { username: 'blockeduser' } },
      { name: 'Unblock User', method: 'DELETE', path: `${API_PREFIX}/blocks/:userId`, auth: 'member' },
      { name: 'Create Media Upload', method: 'POST', path: `${API_PREFIX}/media/uploads`, auth: 'member', body: { purpose: 'POST_IMAGE', declaredMime: 'image/jpeg', byteSize: 102400 } },
      { name: 'Complete Media Upload', method: 'POST', path: `${API_PREFIX}/media/:mediaId/complete`, auth: 'member', body: { uploadToken: '{{uploadToken}}', width: 1200, height: 800, detectedMime: 'image/jpeg' } },
      { name: 'Get Media File', method: 'GET', path: `${API_PREFIX}/media/:mediaId/file`, auth: 'member' },
    ],
  },
  Feed: {
    description: 'Community feed, posts, comments, reactions, search, and link previews.',
    endpoints: [
      { name: 'List Feed', method: 'GET', path: `${API_PREFIX}/feed`, auth: 'member', query: { mode: 'home', cursor: '', limit: '20' } },
      { name: 'Search Feed', method: 'GET', path: `${API_PREFIX}/feed/search`, auth: 'member', query: { q: 'support', cursor: '', limit: '20' } },
      {
        name: 'Create Post',
        method: 'POST',
        path: `${API_PREFIX}/posts`,
        auth: 'member',
        body: { body: 'Hello community', visibility: 'MEMBERS', isAnonymous: false, idempotencyKey: '{{$guid}}' },
      },
      { name: 'Get Post', method: 'GET', path: `${API_PREFIX}/posts/:postId`, auth: 'member' },
      { name: 'Update Post', method: 'PATCH', path: `${API_PREFIX}/posts/:postId`, auth: 'member', body: { body: 'Updated post', version: 1 } },
      { name: 'Delete Post', method: 'DELETE', path: `${API_PREFIX}/posts/:postId`, auth: 'member' },
      { name: 'List Comments', method: 'GET', path: `${API_PREFIX}/posts/:postId/comments`, auth: 'member' },
      { name: 'Create Comment', method: 'POST', path: `${API_PREFIX}/posts/:postId/comments`, auth: 'member', body: { body: 'Great post!', isAnonymous: false } },
      { name: 'Set Post Reaction', method: 'PUT', path: `${API_PREFIX}/posts/:postId/reactions/:kind`, auth: 'member', description: 'kind: SUPPORT | HUG | INSIGHTFUL' },
      { name: 'Remove Post Reaction', method: 'DELETE', path: `${API_PREFIX}/posts/:postId/reactions/:kind`, auth: 'member' },
      { name: 'Update Comment', method: 'PATCH', path: `${API_PREFIX}/comments/:commentId`, auth: 'member', body: { body: 'Edited comment', version: 1 } },
      { name: 'Delete Comment', method: 'DELETE', path: `${API_PREFIX}/comments/:commentId`, auth: 'member' },
      { name: 'Fetch Link Preview', method: 'POST', path: `${API_PREFIX}/link-previews`, auth: 'member', body: { url: 'https://example.com' } },
    ],
  },
  Anonymous: {
    description: 'Anonymous posting daily quota.',
    endpoints: [{ name: 'Get Anonymous Quota', method: 'GET', path: `${API_PREFIX}/anonymous/quota`, auth: 'member' }],
  },
  Circles: {
    description: 'Circles directory, membership, invites, moderation, and circle feed.',
    endpoints: [
      {
        name: 'Create Circle',
        method: 'POST',
        path: `${API_PREFIX}/circles`,
        auth: 'member',
        body: { name: 'Anxiety Support', description: 'A safe space', guidelines: 'Be kind', visibility: 'PUBLIC', joinPolicy: 'OPEN' },
      },
      { name: 'List Circles', method: 'GET', path: `${API_PREFIX}/circles`, auth: 'member', query: { q: '', cursor: '', limit: '20' } },
      { name: 'Get Circle', method: 'GET', path: `${API_PREFIX}/circles/:circleId`, auth: 'member' },
      { name: 'Update Circle', method: 'PATCH', path: `${API_PREFIX}/circles/:circleId`, auth: 'member', body: { name: 'Updated name', version: 1 } },
      { name: 'Archive Circle', method: 'DELETE', path: `${API_PREFIX}/circles/:circleId`, auth: 'member' },
      { name: 'Circle Feed', method: 'GET', path: `${API_PREFIX}/circles/:circleId/feed`, auth: 'member', query: { cursor: '', limit: '20' } },
      { name: 'List Members', method: 'GET', path: `${API_PREFIX}/circles/:circleId/members`, auth: 'member', query: { cursor: '', limit: '50' } },
      { name: 'List Membership Requests', method: 'GET', path: `${API_PREFIX}/circles/:circleId/membership-requests`, auth: 'member' },
      { name: 'Approve Membership Request', method: 'POST', path: `${API_PREFIX}/circles/:circleId/membership-requests/:userId/approve`, auth: 'member' },
      { name: 'Decline Membership Request', method: 'POST', path: `${API_PREFIX}/circles/:circleId/membership-requests/:userId/decline`, auth: 'member' },
      { name: 'Remove Member', method: 'DELETE', path: `${API_PREFIX}/circles/:circleId/members/:userId`, auth: 'member' },
      { name: 'Join Circle', method: 'POST', path: `${API_PREFIX}/circles/:circleId/membership`, auth: 'member' },
      { name: 'Leave Circle', method: 'DELETE', path: `${API_PREFIX}/circles/:circleId/membership`, auth: 'member' },
      { name: 'Create Invite', method: 'POST', path: `${API_PREFIX}/circles/:circleId/invites`, auth: 'member', body: { inviteeUserId: '{{userId}}' } },
      { name: 'List Invites', method: 'GET', path: `${API_PREFIX}/circles/:circleId/invites`, auth: 'member' },
      { name: 'Revoke Circle Invite', method: 'DELETE', path: `${API_PREFIX}/circles/:circleId/invites/:inviteId`, auth: 'member' },
      { name: 'Mute Member', method: 'PUT', path: `${API_PREFIX}/circles/:circleId/mutes/:userId`, auth: 'member', body: { reason: 'Repeated off-topic posts' } },
      { name: 'Unmute Member', method: 'DELETE', path: `${API_PREFIX}/circles/:circleId/mutes/:userId`, auth: 'member' },
      { name: 'Remove Post From Circle', method: 'POST', path: `${API_PREFIX}/circles/:circleId/posts/:postId/remove`, auth: 'member', body: { reason: 'Off-topic' } },
      { name: 'Accept Circle Invite', method: 'POST', path: `${API_PREFIX}/circle-invites/:token/accept`, auth: 'member' },
      { name: 'Decline Circle Invite', method: 'POST', path: `${API_PREFIX}/circle-invites/:token/decline`, auth: 'member' },
      { name: 'Revoke Invite By Id', method: 'DELETE', path: `${API_PREFIX}/circle-invites/:inviteId`, auth: 'member' },
    ],
  },
  Messaging: {
    description: 'Direct messaging (REST). Real-time Socket.IO not yet implemented.',
    endpoints: [
      { name: 'List Conversations', method: 'GET', path: `${API_PREFIX}/conversations`, auth: 'member' },
      { name: 'Create Conversation', method: 'POST', path: `${API_PREFIX}/conversations`, auth: 'member', body: { userId: '{{otherUserId}}' } },
      { name: 'Get Conversation', method: 'GET', path: `${API_PREFIX}/conversations/:conversationId`, auth: 'member' },
      { name: 'List Messages', method: 'GET', path: `${API_PREFIX}/conversations/:conversationId/messages`, auth: 'member', query: { cursor: '', limit: '50' } },
      { name: 'Send Message', method: 'POST', path: `${API_PREFIX}/conversations/:conversationId/messages`, auth: 'member', body: { body: 'Hi there', clientMessageId: '{{$guid}}' } },
      { name: 'Add Message Reaction', method: 'PUT', path: `${API_PREFIX}/messages/:messageId/reactions/:emoji`, auth: 'member' },
      { name: 'Remove Message Reaction', method: 'DELETE', path: `${API_PREFIX}/messages/:messageId/reactions/:emoji`, auth: 'member' },
    ],
  },
  Ava: {
    description: 'Ava AI consent, preferences, conversations, quota, and recommendations.',
    endpoints: [
      { name: 'Get AI Consent', method: 'GET', path: `${API_PREFIX}/ai/consent`, auth: 'member' },
      { name: 'Update AI Consent', method: 'PUT', path: `${API_PREFIX}/ai/consent`, auth: 'member', body: { consentType: 'AI_USE', granted: true, source: 'settings' } },
      { name: 'Get AI Preferences', method: 'GET', path: `${API_PREFIX}/ai/preferences`, auth: 'member' },
      { name: 'Update AI Preferences', method: 'PUT', path: `${API_PREFIX}/ai/preferences`, auth: 'member', body: { preferences: { tone: 'supportive' } } },
      { name: 'List AI Conversations', method: 'GET', path: `${API_PREFIX}/ai/conversations`, auth: 'member' },
      { name: 'Create AI Conversation', method: 'POST', path: `${API_PREFIX}/ai/conversations`, auth: 'member' },
      { name: 'Get AI Conversation', method: 'GET', path: `${API_PREFIX}/ai/conversations/:conversationId`, auth: 'member' },
      { name: 'Delete AI Conversation', method: 'DELETE', path: `${API_PREFIX}/ai/conversations/:conversationId`, auth: 'member' },
      { name: 'List AI Messages', method: 'GET', path: `${API_PREFIX}/ai/conversations/:conversationId/messages`, auth: 'member', query: { cursor: '', limit: '50' } },
      { name: 'Send AI Message', method: 'POST', path: `${API_PREFIX}/ai/conversations/:conversationId/messages`, auth: 'member', body: { content: 'I need encouragement today' } },
      { name: 'Get AI Quota', method: 'GET', path: `${API_PREFIX}/ai/quota`, auth: 'member' },
      { name: 'Get Conversation Starters', method: 'GET', path: `${API_PREFIX}/ai/conversation-starters`, auth: 'member' },
      { name: 'Get Circle Recommendations', method: 'GET', path: `${API_PREFIX}/ai/circle-recommendations`, auth: 'member' },
    ],
  },
  Notifications: {
    description: 'In-app notifications and admin broadcast campaigns.',
    endpoints: [
      { name: 'List Notifications', method: 'GET', path: `${API_PREFIX}/notifications`, auth: 'member', query: { cursor: '', limit: '20' } },
      { name: 'Mark Notification Read', method: 'PATCH', path: `${API_PREFIX}/notifications/:notificationId/read`, auth: 'member' },
      { name: 'Mark All Read', method: 'POST', path: `${API_PREFIX}/notifications/read-all`, auth: 'member' },
      {
        name: 'Create Broadcast',
        method: 'POST',
        path: `${API_PREFIX}/admin/broadcasts`,
        auth: 'admin',
        body: { title: 'Community update', body: 'Welcome to NotOnlyHere', audienceType: 'ALL_MEMBERS', idempotencyKey: '{{$guid}}' },
      },
      { name: 'Get Broadcast Status', method: 'GET', path: `${API_PREFIX}/admin/broadcasts/:broadcastId`, auth: 'admin' },
    ],
  },
  Wellness: {
    description: 'Mood check-ins and wellness trends.',
    endpoints: [
      { name: 'List Check-ins', method: 'GET', path: `${API_PREFIX}/wellness/checkins`, auth: 'member', query: { cursor: '', limit: '30' } },
      { name: 'Create Check-in', method: 'POST', path: `${API_PREFIX}/wellness/checkins`, auth: 'member', body: { mood: 4, note: 'Feeling okay today', timeZone: 'America/New_York' } },
      { name: 'Get Check-in', method: 'GET', path: `${API_PREFIX}/wellness/checkins/:checkinId`, auth: 'member' },
      { name: 'Update Check-in', method: 'PATCH', path: `${API_PREFIX}/wellness/checkins/:checkinId`, auth: 'member', body: { mood: 5, note: 'Better now', timeZone: 'America/New_York', version: 1 } },
      { name: 'Delete Check-in', method: 'DELETE', path: `${API_PREFIX}/wellness/checkins/:checkinId`, auth: 'member' },
      { name: 'Get Trends', method: 'GET', path: `${API_PREFIX}/wellness/trends`, auth: 'member', query: { window: '7d', timeZone: 'America/New_York' } },
    ],
  },
  Events: {
    description: 'Community events, RSVP, and attendee lists.',
    endpoints: [
      { name: 'List Events', method: 'GET', path: `${API_PREFIX}/events`, auth: 'member', query: { from: '', to: '', q: '', view: 'list', cursor: '', limit: '20' } },
      {
        name: 'Create Event',
        method: 'POST',
        path: `${API_PREFIX}/events`,
        auth: 'admin',
        body: {
          title: 'Community Hangout',
          description: 'Monthly virtual meetup',
          startsAt: '2026-10-01T18:00:00.000Z',
          endsAt: '2026-10-01T19:00:00.000Z',
          timeZone: 'America/New_York',
          locationName: 'Zoom',
          status: 'PUBLISHED',
        },
      },
      { name: 'Get Event', method: 'GET', path: `${API_PREFIX}/events/:eventId`, auth: 'member' },
      { name: 'Update Event', method: 'PATCH', path: `${API_PREFIX}/events/:eventId`, auth: 'admin', body: { title: 'Updated title', version: 1 } },
      { name: 'Delete Event', method: 'DELETE', path: `${API_PREFIX}/events/:eventId`, auth: 'admin' },
      { name: 'Set RSVP', method: 'PUT', path: `${API_PREFIX}/events/:eventId/rsvp`, auth: 'member', body: { status: 'GOING' } },
      { name: 'Clear RSVP', method: 'DELETE', path: `${API_PREFIX}/events/:eventId/rsvp`, auth: 'member' },
      { name: 'List Attendees', method: 'GET', path: `${API_PREFIX}/events/:eventId/attendees`, auth: 'member', query: { status: 'GOING', cursor: '', limit: '50' } },
    ],
  },
  Resources: {
    description: 'Resource library, progress tracking, and paid purchases.',
    endpoints: [
      { name: 'List Resources', method: 'GET', path: `${API_PREFIX}/resources`, auth: 'member', query: { q: '', kind: '', cursor: '', limit: '20' } },
      { name: 'Get Resource By Slug', method: 'GET', path: `${API_PREFIX}/resources/:slug`, auth: 'member' },
      { name: 'Update Progress', method: 'PUT', path: `${API_PREFIX}/resources/:resourceId/progress`, auth: 'member', body: { progressPercent: 50, lastPositionSeconds: 120 } },
      { name: 'Create Purchase Session', method: 'POST', path: `${API_PREFIX}/resources/:resourceId/purchase-session`, auth: 'member', body: { idempotencyKey: '{{$guid}}' } },
      {
        name: 'Create Resource (admin)',
        method: 'POST',
        path: `${API_PREFIX}/resources`,
        auth: 'admin',
        body: { slug: 'breathing-basics', kind: 'ARTICLE', access: 'MEMBER', title: 'Breathing Basics', summary: 'Intro guide' },
      },
    ],
  },
  Payments: {
    description: 'Stripe donations, webhooks, and admin donation reporting.',
    endpoints: [
      {
        name: 'Create Donation Checkout',
        method: 'POST',
        path: `${API_PREFIX}/donations/checkout-session`,
        auth: 'member',
        body: { frequency: 'ONE_TIME', amountMinor: 2500, currency: 'USD', idempotencyKey: '{{$guid}}' },
      },
      { name: 'Get Donation Status', method: 'GET', path: `${API_PREFIX}/donations/:publicId/status`, auth: 'none' },
      { name: 'Stripe Webhook', method: 'POST', path: `${API_PREFIX}/payments/stripe/webhook`, auth: 'none', headers: { 'stripe-signature': '{{stripeSignature}}' }, body: { id: 'evt_example', type: 'checkout.session.completed' } },
      { name: 'Admin List Donations', method: 'GET', path: `${API_PREFIX}/admin/donations`, auth: 'admin', query: { cursor: '', limit: '50' } },
    ],
  },
  Blog: {
    description: 'Public blog reads and admin blog management.',
    endpoints: [
      { name: 'List Published Blogs', method: 'GET', path: `${API_PREFIX}/blogs`, auth: 'none', query: { cursor: '', limit: '10' } },
      { name: 'Blog RSS', method: 'GET', path: `${API_PREFIX}/blogs/rss.xml`, auth: 'none' },
      { name: 'Get Blog Post', method: 'GET', path: `${API_PREFIX}/blogs/:slug`, auth: 'none' },
      { name: 'Get Related Posts', method: 'GET', path: `${API_PREFIX}/blogs/:slug/related`, auth: 'none' },
      { name: 'Admin List Blogs', method: 'GET', path: `${API_PREFIX}/admin/blogs`, auth: 'admin', query: { cursor: '', limit: '20' } },
      {
        name: 'Admin Create Blog',
        method: 'POST',
        path: `${API_PREFIX}/admin/blogs`,
        auth: 'admin',
        body: { title: 'Welcome', excerpt: 'First post', bodyRich: {}, bodyPlain: 'Hello world' },
      },
      { name: 'Admin Get Blog', method: 'GET', path: `${API_PREFIX}/admin/blogs/:blogId`, auth: 'admin' },
      { name: 'Admin Update Blog', method: 'PATCH', path: `${API_PREFIX}/admin/blogs/:blogId`, auth: 'admin', body: { title: 'Updated title', version: 1 } },
      { name: 'Admin Publish Blog', method: 'POST', path: `${API_PREFIX}/admin/blogs/:blogId/publish`, auth: 'admin' },
      { name: 'Admin Schedule Blog', method: 'POST', path: `${API_PREFIX}/admin/blogs/:blogId/schedule`, auth: 'admin', body: { scheduledAt: '2026-10-01T12:00:00.000Z' } },
      { name: 'Admin Unpublish Blog', method: 'POST', path: `${API_PREFIX}/admin/blogs/:blogId/unpublish`, auth: 'admin' },
      { name: 'Admin Delete Blog', method: 'DELETE', path: `${API_PREFIX}/admin/blogs/:blogId`, auth: 'admin' },
    ],
  },
  Analytics: {
    description: 'Product analytics ingest and admin reporting exports.',
    endpoints: [
      {
        name: 'Ingest Analytics Event',
        method: 'POST',
        path: `${API_PREFIX}/analytics/events`,
        auth: 'none',
        body: {
          dedupId: '{{$guid}}',
          eventKey: 'page_view',
          eventVersion: 1,
          occurredAt: '2026-09-15T12:00:00.000Z',
          properties: { path: '/feed' },
          source: 'web',
          anonymousId: '{{$guid}}',
        },
      },
      { name: 'Admin User Analytics', method: 'GET', path: `${API_PREFIX}/admin/analytics/users`, auth: 'admin', query: { from: '2026-09-01', to: '2026-09-30' } },
      { name: 'Admin Engagement Analytics', method: 'GET', path: `${API_PREFIX}/admin/analytics/engagement`, auth: 'admin', query: { from: '2026-09-01', to: '2026-09-30' } },
      { name: 'Admin Funnel Analytics', method: 'GET', path: `${API_PREFIX}/admin/analytics/funnel`, auth: 'admin', query: { from: '2026-09-01', to: '2026-09-30' } },
      { name: 'Admin Create Analytics Export', method: 'POST', path: `${API_PREFIX}/admin/analytics/exports`, auth: 'admin', body: { reportType: 'users', filters: {}, idempotencyKey: '{{$guid}}' } },
      { name: 'Admin Get Analytics Export', method: 'GET', path: `${API_PREFIX}/admin/analytics/exports/:exportId`, auth: 'admin' },
    ],
  },
  Moderation: {
    description: 'AI moderation-assist flags for admin review.',
    endpoints: [
      { name: 'List AI Flags', method: 'GET', path: `${API_PREFIX}/admin/ai/flags`, auth: 'admin', query: { status: 'OPEN', cursor: '', limit: '50' } },
      { name: 'Get AI Flag', method: 'GET', path: `${API_PREFIX}/admin/ai/flags/:flagId`, auth: 'admin' },
      { name: 'Update AI Flag', method: 'PATCH', path: `${API_PREFIX}/admin/ai/flags/:flagId`, auth: 'admin', body: { status: 'REVIEWED', resolutionNote: 'No action needed' } },
    ],
  },
  'Admin Tools': {
    description: 'Admin-only utilities including anonymous identity reveal.',
    endpoints: [
      {
        name: 'Reveal Anonymous Author',
        method: 'POST',
        path: `${API_PREFIX}/admin/anonymous-authors/:type/:targetId/reveal`,
        auth: 'admin',
        body: { reason: 'Moderation review for policy violation' },
        description: 'type: post | comment',
      },
    ],
  },
  Migration: {
    description: 'Legacy URL resolution, migration import runs, and release readiness.',
    endpoints: [
      { name: 'Resolve Legacy Path', method: 'GET', path: `${API_PREFIX}/legacy/resolve`, auth: 'none', query: { path: '/old-community/post/123' } },
      { name: 'Migration Claim Request', method: 'POST', path: `${API_PREFIX}/auth/migration/claim-request`, auth: 'none', body: { email: 'legacy@example.com' } },
      { name: 'Start Migration Run', method: 'POST', path: `${API_PREFIX}/admin/migration/runs`, auth: 'admin', body: { sourceSystem: 'buddyboss', dryRun: true, fixture: 'sample' } },
      { name: 'Get Run Reconciliation', method: 'GET', path: `${API_PREFIX}/admin/migration/runs/:runId/reconciliation`, auth: 'admin' },
      { name: 'Get Latest Reconciliation', method: 'GET', path: `${API_PREFIX}/admin/migration/reconciliation`, auth: 'admin' },
      { name: 'Release Readiness', method: 'GET', path: `${API_PREFIX}/admin/migration/release-readiness`, auth: 'admin' },
      { name: 'List Legacy Redirects', method: 'GET', path: `${API_PREFIX}/admin/migration/redirects`, auth: 'admin' },
      { name: 'Upsert Legacy Redirect', method: 'POST', path: `${API_PREFIX}/admin/migration/redirects`, auth: 'admin', body: { sourcePath: '/old-path', targetPath: '/new-path', statusCode: 301 } },
    ],
  },
  Internal: {
    description: 'Internal platform endpoints (not for client app use).',
    endpoints: [{ name: 'Outbox Noop', method: 'POST', path: `${API_PREFIX}/internal/outbox/noop`, auth: 'none' }],
  },
};

function buildRequestItem(endpoint) {
  const urlPath = endpoint.path.startsWith('/health')
    ? endpoint.path
    : endpoint.path.replace(API_PREFIX, '');

  const urlSegments = [];
  const rawSegments = urlPath.split('/').filter(Boolean);
  for (const segment of rawSegments) {
    if (segment.startsWith(':')) {
      urlSegments.push({ variable: segment.slice(1) });
    } else {
      urlSegments.push(segment);
    }
  }

  /** @type {Record<string, unknown>[]} */
  const header = [{ key: 'Accept', value: 'application/json' }];
  if (endpoint.auth === 'member' || endpoint.auth === 'admin') {
    header.push({ key: 'Cookie', value: '{{sessionCookie}}' });
  }
  if (endpoint.body !== undefined) {
    header.push({ key: 'Content-Type', value: 'application/json' });
  }
  if (endpoint.headers) {
    for (const [key, value] of Object.entries(endpoint.headers)) {
      header.push({ key, value });
    }
  }

  /** @type {Record<string, unknown>[]} */
  const query = [];
  if (endpoint.query) {
    for (const [key, value] of Object.entries(endpoint.query)) {
      query.push({ key, value, disabled: value === '' });
    }
  }

  const item = {
    name: endpoint.name,
    request: {
      method: endpoint.method,
      header,
      url: {
        raw: `${BASE_URL}${endpoint.path}${query.length ? '?' + Object.entries(endpoint.query ?? {}).map(([k, v]) => `${k}=${v}`).join('&') : ''}`,
        host: [BASE_URL],
        path: endpoint.path.startsWith('/health') ? endpoint.path.split('/').filter(Boolean) : ['api', 'v1', ...urlSegments],
        query: query.length ? query : undefined,
      },
      description: endpoint.description ?? '',
    },
    response: [],
  };

  if (endpoint.body !== undefined) {
    item.request.body = {
      mode: 'raw',
      raw: JSON.stringify(endpoint.body, null, 2),
      options: { raw: { language: 'json' } },
    };
  }

  return item;
}

function buildCollection(name, config) {
  return {
    info: {
      _postman_id: crypto.randomUUID(),
      name: `NotOnlyHere — ${name}`,
      description: config.description,
      schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    auth: {
      type: 'noauth',
    },
    variable: [
      { key: 'baseUrl', value: 'http://localhost:3001' },
      { key: 'sessionCookie', value: 'noh_access=REPLACE_AFTER_LOGIN' },
    ],
    item: config.endpoints.map(buildRequestItem),
  };
}

function mergeMigrations() {
  const migrationsDir = path.join(root, 'apps/api/prisma/migrations');
  const dirs = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const parts = [
    '-- NotOnlyHere PostgreSQL schema (merged Prisma migrations, phases 0–18)',
    `-- Generated: ${new Date().toISOString()}`,
    '-- Source: apps/api/prisma/migrations/',
    '',
  ];

  for (const dir of dirs) {
    const sqlPath = path.join(migrationsDir, dir, 'migration.sql');
    if (!fs.existsSync(sqlPath)) continue;
    parts.push(`-- ============================================================`);
    parts.push(`-- Migration: ${dir}`);
    parts.push(`-- ============================================================`);
    parts.push(fs.readFileSync(sqlPath, 'utf8').trim());
    parts.push('');
  }

  return parts.join('\n');
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

fs.mkdirSync(postmanDir, { recursive: true });
fs.mkdirSync(dbDir, { recursive: true });

/** @type {Record<string, unknown>[]} */
const masterItems = [];

for (const [name, config] of Object.entries(collections)) {
  const collection = buildCollection(name, config);
  const fileName = `NotOnlyHere-${name.replace(/\s+/g, '-')}.postman_collection.json`;
  writeJson(path.join(postmanDir, fileName), collection);
  masterItems.push({
    name: `NotOnlyHere — ${name}`,
    description: config.description,
    item: collection.item,
  });
}

const masterCollection = {
  info: {
    _postman_id: crypto.randomUUID(),
    name: 'NotOnlyHere — All APIs',
    description: 'Complete NotOnlyHere backend API (Phases 0–18). Import domain-specific collections from the same folder for smaller bundles.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  variable: [
    { key: 'baseUrl', value: 'http://localhost:3001' },
    { key: 'sessionCookie', value: 'noh_access=REPLACE_AFTER_LOGIN' },
  ],
  item: masterItems,
};

writeJson(path.join(postmanDir, 'NotOnlyHere-All-APIs.postman_collection.json'), masterCollection);

const prismaSchemaSrc = path.join(root, 'apps/api/prisma/schema.prisma');
fs.copyFileSync(prismaSchemaSrc, path.join(dbDir, 'schema.prisma'));
fs.writeFileSync(path.join(dbDir, 'schema.sql'), mergeMigrations(), 'utf8');

const readme = `# NotOnlyHere Backend Deliverables

Client handoff package for the backend phase (NestJS API, Phases 0–18).

## Contents

### Postman collections (\`postman/\`)

| File | Domain |
|------|--------|
${Object.keys(collections)
  .map((name) => `| \`NotOnlyHere-${name.replace(/\s+/g, '-')}.postman_collection.json\` | ${name} |`)
  .join('\n')}
| \`NotOnlyHere-All-APIs.postman_collection.json\` | Master collection (all domains) |

**Base URL:** \`http://localhost:3001\` (override \`{{baseUrl}}\` in collection variables)

**Authentication:** Session cookies (\`noh_access\`, \`noh_refresh\`). After \`POST /api/v1/auth/login\` or \`POST /api/v1/auth/dev-session\`, copy the \`Set-Cookie\` header value into the \`{{sessionCookie}}\` variable.

**Demo credentials (after \`npm run db:seed\`):**
- Email: \`demo@notonlyhere.local\`
- Password: \`Demo1234!\`

### Database schema (\`database/\`)

| File | Description |
|------|-------------|
| \`schema.prisma\` | Canonical Prisma schema (50+ models) |
| \`schema.sql\` | Merged PostgreSQL DDL from all 19 phase migrations |

## API overview

- **Prefix:** \`/api/v1\` (health endpoints at \`/health/*\` without prefix)
- **Stack:** NestJS + PostgreSQL 16 + Prisma + Redis
- **Auth:** HttpOnly session cookies; admin routes require RBAC permissions
- **Total endpoints:** ~120 REST routes across 20 domains

## Local setup

\`\`\`bash
docker compose up -d          # PostgreSQL + Redis
npm install
npm run db:migrate
npm run db:seed
npm run dev:api               # http://localhost:3001
\`\`\`

## Notes for client review

- Socket.IO realtime messaging is specified but not yet implemented (REST messaging is available).
- OpenAPI/Swagger generation is planned but not included in this package.
- Some admin endpoints from the tech design (user management dashboard, audit log browser) are not yet implemented.
`;

fs.writeFileSync(path.join(outDir, 'README.md'), readme, 'utf8');

console.log(`Generated ${Object.keys(collections).length + 1} Postman collections in ${postmanDir}`);
console.log(`Generated database schema in ${dbDir}`);
