import type { ReactionKind } from '@notonlyhere/contracts';

export async function togglePostReaction(postId: string, kind: ReactionKind, active: boolean) {
  const path = `/api/posts/${encodeURIComponent(postId)}/reactions/${encodeURIComponent(kind)}`;
  if (active) {
    return fetch(path, { method: 'PUT' });
  }
  return fetch(path, { method: 'DELETE' });
}

/** @deprecated prefer togglePostReaction with kind */
export async function togglePostLike(postId: string, liked: boolean) {
  return togglePostReaction(postId, 'SUPPORT', liked);
}

export async function postComment(postId: string, body: string, isAnonymous = false) {
  return fetch(`/api/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ body, isAnonymous }),
  });
}

export async function editPost(postId: string, body: string, version: number) {
  return fetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ body, version }),
  });
}

export async function deletePost(postId: string) {
  return fetch(`/api/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' });
}

export async function editComment(commentId: string, body: string, version: number) {
  return fetch(`/api/comments/${encodeURIComponent(commentId)}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ body, version }),
  });
}

export async function deleteComment(commentId: string) {
  return fetch(`/api/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
}

export async function sendConnectionRequest(username: string) {
  return fetch('/api/connections/request', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username }),
  });
}

export async function togglePostBookmark(postId: string, save: boolean) {
  const path = `/api/posts/${encodeURIComponent(postId)}/bookmark`;
  return fetch(path, { method: save ? 'PUT' : 'DELETE' });
}

export async function sharePostToDm(userId: string, postId: string) {
  const convRes = await fetch('/api/conversations', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  if (!convRes.ok) return convRes;
  const conv = await convRes.json();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const link = `${origin}/app/post/${postId}`;
  return fetch(`/api/conversations/${encodeURIComponent(conv.id)}/messages`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ body: `Shared a post: ${link}` }),
  });
}

export async function joinCircle(circleId: string) {
  return fetch(`/api/circles/${encodeURIComponent(circleId)}/membership`, { method: 'POST' });
}

export async function leaveCircle(circleId: string) {
  return fetch(`/api/circles/${encodeURIComponent(circleId)}/membership`, { method: 'DELETE' });
}

export async function rsvpEvent(eventId: string, status: 'GOING' | 'MAYBE' | 'NOT_GOING' = 'GOING') {
  return fetch(`/api/events/${encodeURIComponent(eventId)}/rsvp`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status }),
  });
}

export async function clearEventRsvp(eventId: string) {
  return fetch(`/api/events/${encodeURIComponent(eventId)}/rsvp`, { method: 'DELETE' });
}

async function uploadImage(file: File, purpose: 'POST_IMAGE' | 'AVATAR' | 'PROFILE_COVER' | 'STORY_IMAGE') {
  const intentRes = await fetch('/api/media/uploads', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      purpose,
      declaredMime: file.type || 'image/jpeg',
      byteSize: file.size,
    }),
  });
  if (!intentRes.ok) throw new Error('upload intent failed');
  const intent = (await intentRes.json()) as { id: string; uploadToken: string };

  const binaryRes = await fetch(`/api/media/${encodeURIComponent(intent.id)}/binary`, {
    method: 'PUT',
    headers: {
      'content-type': file.type || 'application/octet-stream',
      'x-upload-token': intent.uploadToken,
    },
    body: file,
  });
  if (!binaryRes.ok) throw new Error('binary upload failed');

  const completeRes = await fetch(`/api/media/${encodeURIComponent(intent.id)}/complete`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      uploadToken: intent.uploadToken,
      detectedMime: file.type || 'image/jpeg',
    }),
  });
  if (!completeRes.ok) throw new Error('upload complete failed');
  return intent.id;
}

export async function uploadPostImage(file: File) {
  return uploadImage(file, 'POST_IMAGE');
}

export async function uploadAvatarImage(file: File) {
  return uploadImage(file, 'AVATAR');
}

export async function uploadCoverImage(file: File) {
  return uploadImage(file, 'PROFILE_COVER');
}

export async function uploadStoryImage(file: File) {
  return uploadImage(file, 'STORY_IMAGE');
}

export async function createStory(mediaId: string, caption?: string | null) {
  return fetch('/api/stories', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mediaId, caption: caption ?? null }),
  });
}

export async function markStoryViewed(storyId: string) {
  return fetch(`/api/stories/${encodeURIComponent(storyId)}/view`, { method: 'POST' });
}
