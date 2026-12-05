'use client';

import { Bell, Calendar, Circle, Compass, Download, Flag, Lock, Search, Share2, Shield, Sparkles, User } from 'lucide-react';
import { DesignLink } from '@/design/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { AccountExportResponse, AccountResponse, EventsListResponse, ProfileResponse, ResourcesListResponse, RsvpStatus, WellnessTrendsResponse } from '@notonlyhere/contracts';
import { resourceToCard } from '@/design/api/mappers';
import { clearEventRsvp, rsvpEvent, uploadAvatarImage, uploadCoverImage } from '@/design/api/post-actions';
import { ColorIcon, PageHeader, TAvatar, TBtn, TCard } from '@/design/components/template';
import { events, images, resources } from '@/design/data/mock';
import { MemberShell } from '@/design/layouts/Shells';

const avaStarters = [
  'I need help calming down',
  'How do I start a conversation in a circle?',
  'I feel lonely today',
  'Suggest a grounding exercise',
];

type AvaConversation = { id: string; lastMessageAt: string | null; createdAt: string };

export function AvaScreen({ account }: { account: AccountResponse }) {
  const [consentAccepted, setConsentAccepted] = useState<boolean | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [message, setMessage] = useState('');
  const [quota, setQuota] = useState({ used: 0, limit: 50 });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [history, setHistory] = useState<AvaConversation[]>([]);

  useEffect(() => {
    Promise.all([
      fetch('/api/ai/consent').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/ai/quota').then((r) => (r.ok ? r.json() : null)),
    ]).then(([consent, q]) => {
      setConsentAccepted(Boolean(consent?.consents?.AI_USE));
      if (q) setQuota({ used: q.used ?? 0, limit: q.limit ?? 50 });
    });
  }, []);

  async function acceptConsent() {
    await fetch('/api/ai/consent', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ consentType: 'AI_USE', granted: true }),
    });
    setConsentAccepted(true);
    const convRes = await fetch('/api/ai/conversations', { method: 'POST' });
    if (convRes.ok) {
      const conv = await convRes.json();
      setConversationId(conv.id);
      void loadHistory();
    }
  }

  async function sendAvaMessage() {
    if (!message.trim() || !conversationId || sending) return;
    setSending(true);
    setError('');
    const content = message.trim();
    setMessage('');
    setMessages((m) => [...m, { role: 'user', content }]);
    const res = await fetch(`/api/ai/conversations/${encodeURIComponent(conversationId)}/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ content }),
    });
    setSending(false);
    if (res.status === 429) {
      setError('Daily message limit reached. Your quota resets at midnight UTC.');
      setMessages((m) => m.slice(0, -1));
      return;
    }
    if (res.ok) {
      const data = await res.json();
      const reply = data.assistantMessage?.content ?? data.content ?? 'I hear you. Thank you for sharing.';
      setMessages((m) => [...m, { role: 'assistant', content: reply }]);
      setQuota((q) => ({ ...q, used: q.used + 1 }));
      void loadHistory();
    } else {
      setError('Unable to send message. Please try again.');
      setMessages((m) => m.slice(0, -1));
    }
  }

  const loadHistory = useCallback(async () => {
    const res = await fetch('/api/ai/conversations');
    const data = res.ok ? await res.json() : null;
    const items: AvaConversation[] = Array.isArray(data?.items) ? data.items : [];
    setHistory(items);
    return items;
  }, []);

  const openConversation = useCallback(async (id: string) => {
    setError('');
    setConversationId(id);
    setMessages([]);
    const res = await fetch(`/api/ai/conversations/${encodeURIComponent(id)}/messages`);
    if (!res.ok) {
      setError('Unable to load that conversation.');
      return;
    }
    const data = await res.json();
    const items: { role: 'USER' | 'ASSISTANT'; content: string }[] = Array.isArray(data?.items) ? data.items : [];
    setMessages(items.map((m) => ({ role: m.role === 'USER' ? 'user' : 'assistant', content: m.content })));
  }, []);

  async function startNewConversation() {
    const res = await fetch('/api/ai/conversations', { method: 'POST' });
    if (!res.ok) {
      setError('Unable to start a new conversation.');
      return;
    }
    const conv = await res.json();
    setConversationId(conv.id);
    setMessages([]);
    await loadHistory();
  }

  async function deleteConversation(id: string) {
    if (!window.confirm('Delete this Ava conversation? This cannot be undone.')) return;
    const res = await fetch(`/api/ai/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      setError('Unable to delete conversation.');
      return;
    }
    const remaining = history.filter((c) => c.id !== id);
    setHistory(remaining);
    if (conversationId === id) {
      setMessages([]);
      if (remaining[0]) await openConversation(remaining[0].id);
      else await startNewConversation();
    }
  }

  // Open the most recent conversation, or start one if the member has no history yet.
  useEffect(() => {
    if (!consentAccepted || conversationId) return;
    loadHistory().then((items) => {
      if (items[0]) openConversation(items[0].id);
      else startNewConversation();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consentAccepted, conversationId]);

  if (consentAccepted === null) {
    return (
      <MemberShell account={account}>
        <TCard className="text-sm text-[#676a79]">Loading Ava…</TCard>
      </MemberShell>
    );
  }

  if (!consentAccepted) {
    return (
      <MemberShell account={account}>
        <PageHeader title="Ava" subtitle="Your private AI companion on NotOnlyHere" />
        <TCard className="mb-4 border-[#0f6fec]/20 bg-[#0f6fec]/5">
          <p className="text-xs font-bold text-[#0f6fec] uppercase tracking-wide mb-2">Before you start</p>
          <p className="text-sm font-semibold text-[#14191e] mb-1">Ava is an AI companion, not a therapist or emergency service.</p>
          <p className="text-sm text-[#676a79]">NotOnlyHere does not automatically detect or escalate crises. If you are in danger, contact local emergency services or use our crisis resources.</p>
        </TCard>

        <TCard className="mb-4">
          <h3 className="text-sm font-bold text-[#14191e] mb-4">How Ava works</h3>
          <div className="space-y-4">
            {[
              { title: 'Private chat', desc: 'Only you can read your Ava conversations. They are not shown on your profile or in circles.', icon: Lock, color: 'blue' as const },
              { title: 'Supportive, not clinical', desc: 'Ava offers warm, non-clinical conversation. It does not diagnose, prescribe, or replace professional care.', icon: Shield, color: 'green' as const },
              { title: 'Daily limit', desc: 'You can send up to 50 messages per day. Your count resets at midnight UTC.', icon: Calendar, color: 'yellow' as const },
              { title: 'Your data', desc: 'Messages are sent to our AI provider under a no-training contract. You can delete history anytime in Settings.', icon: Download, color: 'purple' as const },
              { title: 'Optional extras', desc: 'You can separately opt in to personalization and circle recommendations in Settings > Ava data & consent.', icon: Sparkles, color: 'pink' as const },
            ].map((item) => (
              <div key={item.title} className="flex gap-3">
                <ColorIcon icon={item.icon} color={item.color} size="sm" />
                <div>
                  <p className="text-sm font-semibold text-[#14191e]">{item.title}</p>
                  <p className="text-xs text-[#676a79] mt-0.5 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </TCard>

        <TCard className="mb-4">
          <h3 className="text-sm font-bold text-[#14191e] mb-2">Crisis resources</h3>
          <p className="text-xs text-[#676a79] mb-3">Always available — even if you decline Ava or reach your daily limit.</p>
          <div className="flex flex-wrap gap-2">
            <a href="https://www.iasp.info/suicidalthoughts/" target="_blank" rel="noreferrer">
              <TBtn variant="outline" size="sm">Crisis helplines</TBtn>
            </a>
            <a href="https://findahelpline.com/" target="_blank" rel="noreferrer">
              <TBtn variant="outline" size="sm">Find a local helpline</TBtn>
            </a>
          </div>
          <p className="text-xs text-[#676a79] mt-3 leading-relaxed">
            <strong className="text-[#14191e]">In immediate danger?</strong> Call your local emergency number now (for example 911 in the US/Canada, 999 in the UK, 112 in the EU, 000 in Australia) or go to the nearest emergency department.
          </p>
        </TCard>

        <div className="flex flex-col sm:flex-row gap-3">
          <TBtn className="flex-1" onClick={acceptConsent}>Accept & start chatting</TBtn>
          <DesignLink href="/app/feed" className="flex-1"><TBtn variant="outline" className="w-full">Decline</TBtn></DesignLink>
        </div>
        <p className="text-xs text-[#a1a5b3] text-center mt-4">
          Manage consent anytime in <DesignLink href="/app/settings" className="text-[#0f6fec] font-semibold hover:underline">Settings → Ava data & consent</DesignLink>
        </p>
      </MemberShell>
    );
  }

  return (
    <MemberShell account={account}>
      <PageHeader
        title="Ava"
        subtitle="Private AI companion · not a therapist"
        action={
          <DesignLink href="/app/settings">
            <TBtn variant="outline" size="sm">Ava settings</TBtn>
          </DesignLink>
        }
      />

      <TCard className="bg-[#0f6fec]/5 border-[#0f6fec]/20 mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-[#0f6fec] uppercase">AI companion — not a therapist</p>
          <p className="text-xs text-[#676a79] mt-1">For crisis support, use <a href="https://www.iasp.info/suicidalthoughts/" target="_blank" rel="noreferrer" className="text-[#0f6fec] font-semibold underline">crisis resources</a> — not Ava. If you are in immediate danger, call local emergency services.</p>
        </div>
        <p className="text-xs font-semibold text-[#676a79] shrink-0">{quota.used} of {quota.limit} messages today</p>
      </TCard>

      {error ? <TCard className="mb-4 text-sm text-[#d6293e]">{error}</TCard> : null}

      <TCard className="p-0 overflow-hidden">
        <div className="p-4 border-b border-[#e8eaed] flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#0f6fec] to-[#6610f2] flex items-center justify-center text-white text-lg">✨</div>
          <div>
            <p className="text-sm font-bold text-[#14191e]">Ava</p>
            <p className="text-xs text-[#676a79]">Private · AI-generated responses</p>
          </div>
        </div>

        <div className="p-4 space-y-4 min-h-80 bg-[#f5f6f8]/30">
          {messages.length === 0 && (
            <div className="flex justify-start">
              <div className="max-w-[85%] bg-white border border-[#e8eaed] rounded-2xl rounded-bl-md px-4 py-3 text-sm">
                <span className="text-[10px] font-bold text-[#a1a5b3] uppercase block mb-1">Ava · AI</span>
                Hi {account.displayName.split(' ')[0]}. I&apos;m here for supportive conversation — not therapy or emergencies. What would feel helpful today?
              </div>
            </div>
          )}
          {messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${msg.role === 'user' ? 'bg-[#0f6fec]/10 rounded-br-md' : 'bg-white border border-[#e8eaed] rounded-bl-md'}`}>
                {msg.role === 'assistant' && <span className="text-[10px] font-bold text-[#a1a5b3] uppercase block mb-1">Ava · AI</span>}
                {msg.content}
              </div>
            </div>
          ))}

          <div className="pt-2">
            <p className="text-[10px] font-semibold text-[#a1a5b3] uppercase mb-2">Conversation starters</p>
            <div className="flex flex-wrap gap-2">
              {avaStarters.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => setMessage(starter)}
                  className="text-xs font-semibold px-3 py-2 rounded-full bg-white border border-[#e8eaed] text-[#676a79] hover:border-[#0f6fec]/30 hover:text-[#0f6fec] transition-colors"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-[#e8eaed] flex gap-2">
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && sendAvaMessage()}
            className="flex-1 text-sm bg-[#f5f6f8] rounded-full px-4 py-3 focus:outline-none focus:ring-2 focus:ring-[#0f6fec]/10"
            placeholder="Message Ava..."
          />
          <TBtn onClick={sendAvaMessage} disabled={sending || !message.trim()}>Send</TBtn>
        </div>
      </TCard>

      <TCard className="mt-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-[#14191e]">Conversation history</h3>
          <TBtn size="sm" variant="soft" onClick={startNewConversation}>New chat</TBtn>
        </div>
        {history.length === 0 ? (
          <p className="text-xs text-[#676a79]">No saved conversations yet.</p>
        ) : (
          <ul className="space-y-2">
            {history.map((conv) => (
              <li key={conv.id} className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${conv.id === conversationId ? 'border-[#0f6fec]/40 bg-[#0f6fec]/5' : 'border-[#e8eaed]'}`}>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#14191e] truncate">
                    {new Date(conv.lastMessageAt ?? conv.createdAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                  </p>
                  <p className="text-xs text-[#676a79]">{conv.lastMessageAt ? 'Last message' : 'No messages yet'}{conv.id === conversationId ? ' · Open' : ''}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <TBtn size="sm" variant="outline" disabled={conv.id === conversationId} onClick={() => openConversation(conv.id)}>Open</TBtn>
                  <TBtn size="sm" variant="danger" onClick={() => deleteConversation(conv.id)}>Delete</TBtn>
                </div>
              </li>
            ))}
          </ul>
        )}
      </TCard>

      <TCard className="mt-4">
        <h3 className="text-sm font-bold text-[#14191e] mb-3">What Ava can help with</h3>
        <div className="grid sm:grid-cols-2 gap-3 text-xs text-[#676a79]">
          <div className="p-3 rounded-xl bg-[#f5f6f8]">Reflect on how you&apos;re feeling</div>
          <div className="p-3 rounded-xl bg-[#f5f6f8]">Prepare to post in a circle</div>
          <div className="p-3 rounded-xl bg-[#f5f6f8]">Learn about grounding techniques</div>
          <div className="p-3 rounded-xl bg-[#f5f6f8]">Explore circles (with opt-in only)</div>
        </div>
        <p className="text-xs text-[#a1a5b3] mt-3">Ava cannot message other members, access your DMs, or replace peer support in circles.</p>
      </TCard>
    </MemberShell>
  );
}

export function MoodScreen({ account }: { account: AccountResponse }) {
  const [period, setPeriod] = useState('7');
  const [mood, setMood] = useState(4);
  const [note, setNote] = useState('');
  const [trends, setTrends] = useState<WellnessTrendsResponse | null>(null);

  const loadTrends = useCallback(async (windowDays: string) => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const res = await fetch(`/api/wellness/trends?window=${windowDays}d&timeZone=${encodeURIComponent(tz)}`);
    if (res.ok) setTrends(await res.json());
  }, []);

  useEffect(() => {
    loadTrends(period);
  }, [period, loadTrends]);

  async function saveCheckin() {
    await fetch('/api/wellness/checkins', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mood, note: note || null, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
    });
    setNote('');
    await loadTrends(period);
  }
  return (
    <MemberShell account={account}>
      <PageHeader title="Mood check-in" subtitle="Private to you — not shared on your profile" />
      <TCard className="mb-4">
        <h3 className="text-sm font-bold text-[#14191e] mb-4">How are you feeling today?</h3>
        <div className="grid grid-cols-5 gap-2 mb-4">
          {['😔', '😕', '😐', '🙂', '😊'].map((e, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setMood(i + 1)}
              className={`p-4 rounded-xl border text-2xl transition-all ${mood === i + 1 ? 'border-[#0f6fec] bg-[#0f6fec]/5 shadow-sm' : 'border-[#e8eaed] hover:border-[#0f6fec]/30'}`}
            >
              {e}
            </button>
          ))}
        </div>
        <textarea
          className="w-full min-h-24 text-sm p-4 bg-[#f5f6f8] rounded-xl border-0 focus:ring-2 focus:ring-[#0f6fec]/10 focus:outline-none mb-4"
          placeholder="Optional private note..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <TBtn className="w-full" onClick={saveCheckin}>Save check-in</TBtn>
      </TCard>
      <TCard>
        <h3 className="text-sm font-bold text-[#14191e] mb-3">Your trend</h3>
        <div className="flex gap-1 border-b border-[#e8eaed] mb-4">
          {[{ id: '7', label: '7 days' }, { id: '30', label: '30 days' }].map((t) => (
            <button key={t.id} type="button" onClick={() => setPeriod(t.id)} className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px ${period === t.id ? 'border-[#0f6fec] text-[#0f6fec]' : 'border-transparent text-[#676a79]'}`}>{t.label}</button>
          ))}
        </div>
        <div className="h-40 flex items-end gap-1.5 mt-4">
          {(trends?.points ?? [3, 2, 4, 3, 5, 4, 3]).map((point, i) => {
            const v = typeof point === 'number' ? point : (point.mood ?? 3);
            return (
              <div
                key={i}
                className="flex-1 bg-[#0f6fec]/70 hover:bg-[#0f6fec] rounded-t-md transition-colors"
                style={{ height: `${v * 18}%` }}
              />
            );
          })}
        </div>
      </TCard>
    </MemberShell>
  );
}

type EventCard = {
  id: string;
  title: string;
  date: string;
  time: string;
  location: string;
  rsvpLabel: string;
  cover: string;
  viewerRsvp?: string | null;
};

export function EventsScreen({ account }: { account: AccountResponse }) {
  const [apiEvents, setApiEvents] = useState<EventCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [rsvpBusy, setRsvpBusy] = useState<string | null>(null);
  const [rsvpError, setRsvpError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState({ title: '', description: '', locationName: '', startsAt: '', endsAt: '' });
  // Mirrors API `event.write` (STAFF + SUPER_ADMIN); the API still enforces permission.
  const canCreate = account.roles.some((r) => r === 'SUPER_ADMIN' || r === 'STAFF');

  async function loadEvents() {
    setLoading(true);
    const from = new Date().toISOString();
    const to = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString();
    const res = await fetch(`/api/events?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&view=list`);
    setLoading(false);
    if (!res.ok) return;
    const data: EventsListResponse = await res.json();
    if (!data?.items?.length) {
      setApiEvents([]);
      return;
    }
    setApiEvents(
      data.items.map((event, i) => ({
        id: event.id,
        title: event.title,
        date: new Date(event.startsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        time: new Date(event.startsAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }),
        location: event.locationName ?? 'Online',
        rsvpLabel: `${event.counts.going} going`,
        cover: [images.event1, images.event2][i % 2],
        viewerRsvp: event.viewer.rsvpStatus,
      })),
    );
  }

  useEffect(() => {
    loadEvents();
  }, []);

  async function handleRsvp(eventId: string, status: RsvpStatus, current?: string | null) {
    setRsvpBusy(eventId);
    setRsvpError('');
    // Selecting the active status again clears the RSVP.
    const res = current === status ? await clearEventRsvp(eventId) : await rsvpEvent(eventId, status);
    setRsvpBusy(null);
    if (!res.ok) setRsvpError('Unable to update your RSVP. Please try again.');
    await loadEvents();
  }

  async function createEvent(e: FormEvent) {
    e.preventDefault();
    setCreateError('');
    const startsAt = new Date(form.startsAt);
    const endsAt = new Date(form.endsAt);
    if (!form.title.trim() || !form.description.trim() || Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      setCreateError('Title, description, start and end are required.');
      return;
    }
    setCreating(true);
    const res = await fetch('/api/events', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: form.title.trim(),
        description: form.description.trim(),
        locationName: form.locationName.trim() || null,
        startsAt: startsAt.toISOString(),
        endsAt: endsAt.toISOString(),
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        status: 'PUBLISHED',
      }),
    });
    setCreating(false);
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      setCreateError(res.status === 403 ? 'You do not have permission to create events.' : (body?.message ?? body?.detail ?? 'Unable to create event.'));
      return;
    }
    setForm({ title: '', description: '', locationName: '', startsAt: '', endsAt: '' });
    setShowCreate(false);
    await loadEvents();
  }

  const rsvpOptions: { status: RsvpStatus; label: string }[] = [
    { status: 'GOING', label: 'Going' },
    { status: 'MAYBE', label: 'Maybe' },
    { status: 'NOT_GOING', label: "Can't go" },
  ];
  const inputClass = 'w-full text-sm bg-[#f5f6f8] rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-[#0f6fec]/10';
  return (
    <MemberShell account={account} fullWidth>
      <PageHeader
        title="Events"
        subtitle="Community events and workshops"
        action={
          canCreate ? (
            <TBtn variant="soft" size="sm" onClick={() => setShowCreate((v) => !v)}>
              {showCreate ? 'Cancel' : 'Staff: Create event'}
            </TBtn>
          ) : undefined
        }
      />
      {canCreate && showCreate && (
        <TCard className="mb-4">
          <form onSubmit={createEvent} className="space-y-3">
            <h3 className="text-sm font-bold text-[#14191e]">Create event</h3>
            <input className={inputClass} placeholder="Title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            <textarea className={`${inputClass} min-h-24`} placeholder="Description" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            <input className={inputClass} placeholder="Location (optional, blank = Online)" value={form.locationName} onChange={(e) => setForm((f) => ({ ...f, locationName: e.target.value }))} />
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-[#676a79]">
                Starts
                <input type="datetime-local" className={`${inputClass} mt-1`} value={form.startsAt} onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))} />
              </label>
              <label className="text-xs font-semibold text-[#676a79]">
                Ends
                <input type="datetime-local" className={`${inputClass} mt-1`} value={form.endsAt} onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))} />
              </label>
            </div>
            {createError ? <p className="text-sm text-[#d6293e]">{createError}</p> : null}
            <TBtn type="submit" disabled={creating}>{creating ? 'Creating…' : 'Publish event'}</TBtn>
          </form>
        </TCard>
      )}
      {rsvpError ? <TCard className="mb-4 text-sm text-[#d6293e]">{rsvpError}</TCard> : null}
      <div className="space-y-4">
        {loading ? (
          <TCard className="text-sm text-[#676a79]">Loading events…</TCard>
        ) : apiEvents.length === 0 ? (
          <TCard className="text-sm text-[#676a79]">No upcoming events.</TCard>
        ) : apiEvents.map((event) => (
          <TCard key={event.id} className="p-0 overflow-hidden">
            <div className="flex flex-col sm:flex-row">
              <div className="relative sm:w-48 h-36 sm:h-auto shrink-0">
                <img src={event.cover} alt="" className="w-full h-full object-cover" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-r from-black/20 to-transparent sm:hidden" />
              </div>
              <div className="flex-1 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <ColorIcon icon={Calendar} color="red" size="sm" />
                    <span className="text-xs font-semibold text-[#0f6fec]">{event.date}</span>
                  </div>
                  <h3 className="text-sm font-bold text-[#14191e]">{event.title}</h3>
                  <p className="text-xs text-[#676a79] mt-1">{event.time} · {event.location}</p>
                  <p className="text-xs text-[#0cbc87] font-semibold mt-2">{event.rsvpLabel} attending</p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {rsvpOptions.map((opt) => {
                    const isActive = event.viewerRsvp === opt.status;
                    return (
                      <TBtn
                        key={opt.status}
                        size="sm"
                        variant={isActive ? 'primary' : 'outline'}
                        disabled={rsvpBusy === event.id}
                        aria-pressed={isActive}
                        title={isActive ? 'Click again to clear your RSVP' : undefined}
                        onClick={() => handleRsvp(event.id, opt.status, event.viewerRsvp)}
                      >
                        {isActive ? `${opt.label} ✓` : opt.label}
                      </TBtn>
                    );
                  })}
                  {event.viewerRsvp ? (
                    <TBtn size="sm" variant="soft" disabled={rsvpBusy === event.id} onClick={() => handleRsvp(event.id, event.viewerRsvp as RsvpStatus, event.viewerRsvp)}>
                      Clear
                    </TBtn>
                  ) : null}
                </div>
              </div>
            </div>
          </TCard>
        ))}
      </div>
    </MemberShell>
  );
}

export function ResourcesScreen({ account }: { account: AccountResponse }) {
  const [items, setItems] = useState<(typeof resources[0] & { slug?: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    fetch('/api/resources')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ResourcesListResponse | null) => {
        setLoading(false);
        if (!data?.items?.length) {
          setItems([]);
          return;
        }
        setItems(
          data.items.map((item, i) => {
            const card = resourceToCard(item, i);
            return {
              id: card.id,
              slug: card.slug,
              title: card.title,
              type: card.kind,
              access: item.access === 'PUBLIC_FREE' ? 'Free' : 'Members',
              cover: card.image,
              progress: item.viewer.progressPercent,
            };
          }),
        );
      })
      .catch(() => setLoading(false));
  }, []);

  const filtered = items.filter((r) => !query.trim() || r.title.toLowerCase().includes(query.toLowerCase()));
  return (
    <MemberShell account={account} fullWidth>
      <PageHeader title="Resources" subtitle="Learning library and progress" />
      <input
        className="w-full text-sm px-5 py-3.5 bg-white border border-[#e8eaed] rounded-xl shadow-sm mb-5 focus:outline-none focus:ring-2 focus:ring-[#0f6fec]/10"
        placeholder="Search resources..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <TCard className="text-sm text-[#676a79] sm:col-span-2 lg:col-span-3">Loading resources…</TCard>
        ) : filtered.length === 0 ? (
          <TCard className="text-sm text-[#676a79] sm:col-span-2 lg:col-span-3">No resources found.</TCard>
        ) : filtered.map((r) => (
          <TCard key={r.id} className="p-0 overflow-hidden hover:shadow-md transition-shadow">
            <div className="relative h-36">
              <img src={r.cover} alt="" className="w-full h-full object-cover" loading="lazy" />
              <div className="absolute top-3 left-3">
                <span className="text-[10px] font-bold uppercase px-2 py-1 rounded-md bg-white/90 text-[#676a79]">{r.type}</span>
              </div>
            </div>
            <div className="p-4">
              <h3 className="text-sm font-bold text-[#14191e]">{r.title}</h3>
              <p className="text-xs text-[#676a79] mt-1">{r.access}</p>
              {r.progress > 0 && r.progress < 100 && (
                <div className="mt-3 h-1.5 bg-[#f5f6f8] rounded-full"><div className="h-full bg-[#0f6fec] rounded-full" style={{ width: `${r.progress}%` }} /></div>
              )}
              <DesignLink href={r.slug ? `/app/resources/${r.slug}` : '/app/resources'}>
                <TBtn size="sm" className="mt-4" variant={r.progress === 100 ? 'outline' : 'primary'}>
                  {r.progress === 100 ? 'Completed' : r.progress > 0 ? 'Continue' : 'Open'}
                </TBtn>
              </DesignLink>
            </div>
          </TCard>
        ))}
      </div>
    </MemberShell>
  );
}

export function ExploreScreen({ account }: { account: AccountResponse }) {
  const items = [
    { title: 'Search', desc: 'Find posts, members, circles', image: images.exploreSearch, icon: Search, color: 'blue' as const, to: '/app/search' },
    { title: 'Circles', desc: 'Peer-support communities', image: images.exploreCircles, icon: Circle, color: 'teal' as const, to: '/app/circles' },
    { title: 'Events', desc: 'Upcoming community events', image: images.exploreEvents, icon: Calendar, color: 'red' as const, to: '/app/events' },
    { title: 'Resources', desc: 'Learning library', image: images.exploreResources, icon: Compass, color: 'yellow' as const, to: '/app/resources' },
    { title: 'Ava', desc: 'Private AI companion chat', image: images.exploreAva, icon: Sparkles, color: 'pink' as const, to: '/app/ava' },
    { title: 'Mood', desc: 'Private check-in', image: images.exploreMood, icon: Bell, color: 'purple' as const, to: '/app/mood' },
  ];
  return (
    <MemberShell account={account} fullWidth>
      <PageHeader title="Explore" subtitle="Discover everything NotOnlyHere offers" />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {items.map((item) => (
          <DesignLink key={item.title} href={item.to} className="block group">
            <TCard className="p-0 overflow-hidden hover:shadow-md hover:border-[#0f6fec]/20 transition-all h-full">
              <div className="relative h-32">
                <img src={item.image} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute bottom-3 left-3">
                  <ColorIcon icon={item.icon} color={item.color} size="sm" className="!bg-white/90 shadow-sm" />
                </div>
              </div>
              <div className="p-4">
                <h3 className="text-sm font-bold text-[#14191e] group-hover:text-[#0f6fec] transition-colors">{item.title}</h3>
                <p className="text-xs text-[#676a79] mt-1">{item.desc}</p>
              </div>
            </TCard>
          </DesignLink>
        ))}
      </div>
    </MemberShell>
  );
}

export function SettingsScreen({ account }: { account: AccountResponse }) {
  const [active, setActive] = useState('Profile');
  const [displayName, setDisplayName] = useState(account.displayName);
  const [username, setUsername] = useState(account.username);
  const [bio, setBio] = useState('');
  const [profileVersion, setProfileVersion] = useState(1);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [connections, setConnections] = useState<import('@notonlyhere/contracts').ConnectionItem[]>([]);
  const [sessions, setSessions] = useState<{ id: string; userAgentSummary: string; lastUsedAt: string; isCurrent?: boolean }[]>([]);
  const [myReports, setMyReports] = useState<{ id: string; targetType: string; reason: string; status: string; createdAt: string; resolutionNote: string | null }[]>([]);
  const [message, setMessage] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [usernameHint, setUsernameHint] = useState('');
  const [exportState, setExportState] = useState<AccountExportResponse | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);

  useEffect(() => {
    fetch('/api/profile/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        if (p) {
          setDisplayName(p.displayName);
          setUsername(p.username ?? account.username);
          setBio(p.bio ?? '');
          setProfileVersion(p.version);
          setAvatarUrl(p.avatar?.url ?? null);
          setCoverUrl(p.cover?.url ?? null);
        }
      });
    fetch('/api/connections').then((r) => (r.ok ? r.json() : [])).then(setConnections);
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

  const loadExport = useCallback(async () => {
    const res = await fetch('/api/account/export');
    if (res.ok) setExportState(await res.json());
  }, []);

  useEffect(() => {
    if (active === 'Active sessions') {
      fetch('/api/account/sessions').then((r) => (r.ok ? r.json() : [])).then(setSessions);
    }
    if (active === 'My reports') {
      fetch('/api/reports')
        .then((r) => (r.ok ? r.json() : []))
        .then((rows) => setMyReports(Array.isArray(rows) ? rows : []));
    }
    if (active === 'Account data export') void loadExport();
  }, [active, loadExport]);

  // Poll the export job while it is queued or processing.
  useEffect(() => {
    if (active !== 'Account data export') return;
    if (exportState?.status !== 'QUEUED' && exportState?.status !== 'PROCESSING') return;
    const timer = setInterval(() => void loadExport(), 5000);
    return () => clearInterval(timer);
  }, [active, exportState?.status, loadExport]);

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
      setMessage(p.username && p.username !== account.username ? 'Profile saved. Username updated — refresh if links look stale.' : 'Profile saved.');
    } else {
      const body = await res.json().catch(() => ({}));
      setMessage(body.message ?? body.detail ?? 'Profile save failed.');
    }
  }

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

  async function signOutOthers() {
    const res = await fetch('/api/auth/logout-others', { method: 'POST' });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      setMessage('Signed out of all other devices.');
    } else {
      setMessage('Could not sign out other sessions.');
    }
  }

  function reloadSessions() {
    fetch('/api/account/sessions').then((r) => (r.ok ? r.json() : [])).then(setSessions);
  }

  async function onAvatarSelected(file: File | null) {
    if (!file) return;
    setUploadingAvatar(true);
    try {
      // intent -> binary -> complete, then PATCH profile with the media id.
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

  async function revokeSession(id: string) {
    const res = await fetch(`/api/account/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      setSessions((prev) => prev.filter((s) => s.id !== id));
      setMessage('Session revoked.');
    } else {
      setMessage('Could not revoke session.');
    }
  }

  async function reloadConnections() {
    const list = await fetch('/api/connections').then((r) => (r.ok ? r.json() : []));
    setConnections(list);
  }

  const sections: {
    title: string;
    desc: string;
    icon: typeof User;
    color: 'blue' | 'green' | 'red' | 'purple' | 'pink' | 'teal' | 'orange';
    to?: string;
  }[] = [
    { title: 'Profile', desc: 'Display name, username, bio, avatar', icon: User, color: 'blue' },
    { title: 'Security', desc: 'Password and sign-out', icon: Lock, color: 'purple' },
    { title: 'Invite people', desc: 'Share your personal link and grow the community', icon: Share2, color: 'green', to: '/app/invite' },
    { title: 'Connections', desc: 'Requests and mutual connections for messaging', icon: User, color: 'green' },
    { title: 'Blocked accounts', desc: 'Manage blocked members', icon: Shield, color: 'red', to: '/app/settings/blocked' },
    { title: 'My reports', desc: 'Reports you submitted', icon: Flag, color: 'orange' },
    { title: 'Active sessions', desc: 'Signed-in devices', icon: Lock, color: 'purple' },
    { title: 'Ava data & consent', desc: 'AI preferences, consent, and chat history', icon: Sparkles, color: 'pink' },
    { title: 'Account data export', desc: 'GDPR data request', icon: Download, color: 'teal' },
    { title: 'Delete account', desc: 'Schedule account deletion', icon: Shield, color: 'red' },
  ];

  return (
    <MemberShell account={account}>
      <PageHeader title="Settings" subtitle="Manage your account and preferences" />
      {message && <TCard className="mb-4 text-sm text-[#0cbc87]">{message}</TCard>}
      <div className="grid lg:grid-cols-3 gap-4">
        <TCard className="p-0 overflow-hidden divide-y divide-[#e8eaed] lg:col-span-1">
          {sections.map((s) => {
            const content = (
              <>
                <ColorIcon icon={s.icon} color={s.color} size="sm" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#14191e]">{s.title}</p>
                  <p className="text-xs text-[#676a79] mt-0.5">{s.desc}</p>
                </div>
                {s.to ? <span className="text-[#a1a5b3]">›</span> : null}
              </>
            );
            return s.to ? (
              <DesignLink key={s.title} href={s.to} className="w-full text-left p-4 transition-colors flex items-center gap-3 group hover:bg-[#f5f6f8]">
                {content}
              </DesignLink>
            ) : (
              <button
                key={s.title}
                type="button"
                onClick={() => { setActive(s.title); setMessage(''); }}
                className={`w-full text-left p-4 transition-colors flex items-center gap-3 group ${active === s.title ? 'bg-[#0f6fec]/5' : 'hover:bg-[#f5f6f8]'}`}
              >
                {content}
              </button>
            );
          })}
        </TCard>
        <TCard className="lg:col-span-2">
          {active === 'Profile' && (
            <div className="space-y-4">
              <div className="relative h-28 rounded-xl overflow-hidden bg-gradient-to-br from-[#0f6fec]/15 to-[#6610f2]/15">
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
              <label className="block text-sm font-semibold text-[#14191e]">Display name
                <input className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              </label>
              <label className="block text-sm font-semibold text-[#14191e]">Username
                <input className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2" value={username} onChange={(e) => setUsername(e.target.value)} />
              </label>
              {usernameHint ? <p className="text-xs text-[#676a79]">{usernameHint}</p> : null}
              <label className="block text-sm font-semibold text-[#14191e]">Bio
                <textarea className="mt-1 w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2 min-h-24" value={bio} onChange={(e) => setBio(e.target.value)} />
              </label>
              <TBtn onClick={() => void saveProfile()}>Save profile</TBtn>
            </div>
          )}
          {active === 'Security' && (
            <div className="space-y-6">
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
            </div>
          )}
          {active === 'Connections' && (
            <div className="space-y-3">
              {connections.map((c) => {
                const other = c.requester.id === account.id ? c.addressee : c.requester;
                return (
                  <div key={c.id} className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#f5f6f8]">
                    <span className="text-sm font-semibold">{other.displayName} · {c.status}</span>
                    <div className="flex gap-2">
                      {c.status === 'PENDING' && c.direction === 'incoming' && (
                        <>
                          <TBtn size="sm" onClick={() => fetch(`/api/connections/${c.id}/accept`, { method: 'POST' }).then(() => reloadConnections())}>Accept</TBtn>
                          <TBtn size="sm" variant="outline" onClick={() => fetch(`/api/connections/${c.id}`, { method: 'DELETE' }).then(() => reloadConnections())}>Decline</TBtn>
                        </>
                      )}
                      {(c.status === 'ACCEPTED' || (c.status === 'PENDING' && c.direction === 'outgoing')) && (
                        <TBtn size="sm" variant="outline" onClick={() => fetch(`/api/connections/${c.id}`, { method: 'DELETE' }).then(() => reloadConnections())}>
                          {c.status === 'ACCEPTED' ? 'Remove' : 'Cancel'}
                        </TBtn>
                      )}
                    </div>
                  </div>
                );
              })}
              {!connections.length && <p className="text-sm text-[#676a79]">No connections yet.</p>}
            </div>
          )}
          {active === 'My reports' && (
            <div className="space-y-3">
              <p className="text-sm text-[#676a79]">Reports you filed. Status updates when safety staff review them.</p>
              {myReports.map((r) => (
                <div key={r.id} className="text-sm p-3 rounded-lg bg-[#f5f6f8] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#14191e] capitalize">{r.targetType} · {r.reason}</p>
                    <span className="text-[10px] font-bold uppercase tracking-wide text-[#676a79]">{r.status}</span>
                  </div>
                  <p className="text-xs text-[#676a79]">Filed {new Date(r.createdAt).toLocaleString()}</p>
                  {r.resolutionNote ? <p className="text-xs text-[#087f60]">Note: {r.resolutionNote}</p> : null}
                </div>
              ))}
              {!myReports.length && <p className="text-sm text-[#676a79]">You haven’t submitted any reports yet.</p>}
            </div>
          )}
          {active === 'Active sessions' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-[#676a79]">Devices currently signed in to your account.</p>
                <div className="flex flex-wrap gap-2">
                  <TBtn size="sm" variant="outline" onClick={() => reloadSessions()}>Refresh</TBtn>
                  {sessions.some((s) => !s.isCurrent) ? (
                    <TBtn size="sm" variant="outline" onClick={() => void signOutOthers()}>
                      Sign out other devices
                    </TBtn>
                  ) : null}
                </div>
              </div>
              {sessions.map((s) => (
                <div key={s.id} className="text-sm p-2 rounded-lg bg-[#f5f6f8] flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#14191e]">{s.userAgentSummary ?? 'Unknown device'}{s.isCurrent ? ' (this device)' : ''}</p>
                    <p className="text-xs text-[#676a79]">Last active {new Date(s.lastUsedAt).toLocaleString()}</p>
                  </div>
                  {!s.isCurrent && (
                    <TBtn size="sm" variant="outline" onClick={() => void revokeSession(s.id)}>Revoke</TBtn>
                  )}
                </div>
              ))}
              {!sessions.length && <p className="text-sm text-[#676a79]">No active sessions found.</p>}
              <div className="pt-2 border-t border-[#e8eaed]">
                <a href="/api/auth/logout-all" className="text-xs font-semibold text-[#d6293e] hover:underline">
                  Sign out everywhere (including this device)
                </a>
              </div>
            </div>
          )}
          {active === 'Ava data & consent' && (
            <div className="space-y-3">
              <p className="text-sm text-[#676a79]">Manage your Ava AI consent and preferences.</p>
              <DesignLink href="/app/ava"><TBtn variant="soft">Open Ava settings</TBtn></DesignLink>
            </div>
          )}
          {active === 'Account data export' && (
            <div className="space-y-3">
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
            </div>
          )}
          {active === 'Delete account' && (
            <div className="space-y-3">
              <p className="text-sm text-[#676a79]">Schedules deletion after the grace period and signs you out. Enter your password to confirm.</p>
              <input
                type="password"
                className="w-full text-sm border border-[#e8eaed] rounded-lg px-3 py-2"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <TBtn onClick={() => void requestDeletion()}>Delete my account</TBtn>
            </div>
          )}
        </TCard>
      </div>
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
      <PageHeader title="Blocked accounts" subtitle="Blocked members can’t contact you or appear in your feed" />
      {message && <TCard className="mb-4 text-sm text-[#0cbc87]">{message}</TCard>}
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
                <p className="text-xs text-[#676a79]">@{member.username} · Blocked {new Date(member.blockedAt).toLocaleDateString()}</p>
              </div>
              <TBtn variant="outline" size="sm" onClick={() => unblock(member)}>Unblock</TBtn>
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
