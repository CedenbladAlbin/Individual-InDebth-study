<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { api } from '$lib/api';
  import Avatar from '$lib/Avatar.svelte';
  import Modal from '$lib/Modal.svelte';
  import { LOCALE } from '$lib/calendar';
  import { fold } from '$lib/quickSearch';
  import { refreshNextSessions } from '$lib/nextSessions';
  import EmojiPanel from './EmojiPanel.svelte';
  import PollCard from './PollCard.svelte';
  import PollDialog from './PollDialog.svelte';
  import ReferenceCard from './ReferenceCard.svelte';
  import { prepareImage, type Attachment } from './prepareImage';
  import {
    DEFAULT_ROOMS, QUICK_REACTIONS, MAX_MESSAGE, MAX_ROOM_NAME, MAX_IMAGES, MAX_IMAGE_BYTES,
    mergeMessages, continues, isEmojiOnly, textParts, mentionAt, type Answer, type ChatMessage, type ChatRoom, type Ref
  } from './shared';

  export let gameId: string;
  /** The DM picks dates, and can mention (and thereby share) anything */
  export let isDm = false;
  /** When the next session starts; undefined until loaded */
  export let nextSession: string | null | undefined = undefined;

  const POLL_MS = 2500;
  const base = `/api/games/${gameId}/messages`;

  let rooms: ChatRoom[] = DEFAULT_ROOMS.map((r) => ({ id: r.id, name: r.name, canEdit: false }));
  let room: string = 'general';
  /** Unread messages per room */
  let unread: Record<string, number> = {};
  let messages: ChatMessage[] = [];
  let hasMore = false;
  let cursor = '';
  let loading = true;
  let loadingOlder = false;
  let loadError = '';
  let offline = false;
  let closed = false;

  let text = '';
  let attachments: Attachment[] = [];
  /** What has been mentioned in the text so far */
  let refs: Ref[] = [];
  /** What was being written in the other rooms */
  let drafts: Record<string, { text: string; attachments: Attachment[]; refs: Ref[] }> = {};
  let sending = false;
  let preparing = 0;
  let actionError = '';

  let reactingTo: string | null = null;
  /** Who the emoji list is open for: the text field, or a message to react to */
  let emojiFor: 'text' | ChatMessage | null = null;

  let scroller: HTMLDivElement;
  let roomList: HTMLElement;
  /** The reader is at the newest message; keep them there when the space for messages changes */
  let stick = true;
  let textarea: HTMLTextAreaElement;
  let fileInput: HTMLInputElement;
  let newBelow = false;
  let lastRead = '';
  /** Raised when the room changes, so a slow answer for the old room is thrown away */
  let view = 0;

  $: current = rooms.find((r) => r.id === room);
  /** Everyone's newest picture, also next to what they wrote before changing it */
  $: avatars = new Map(messages.map((m) => [m.authorId, m.avatar]));
  $: placeholder = DEFAULT_ROOMS.find((r) => r.id === room)?.hint ?? `Write in ${current?.name ?? 'this room'}…`;

  const query = (extra: Record<string, string> = {}) => `${base}?${new URLSearchParams({ room, ...extra })}`;
  const problem = async (res: Response, fallback: string) => (await res.json().catch(() => ({}))).message || fallback;
  const atBottom = () => !scroller || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 89;

  async function toBottom() {
    await tick();
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
    newBelow = false;
    stick = true;
    markRead();
  }

  function markRead() {
    const last = messages[messages.length - 1]?._id;
    if (!last || last <= lastRead || document.hidden) return;
    lastRead = last;
    api(`${base}/read`, { method: 'PUT', body: JSON.stringify({ messageId: last }) }).catch(() => {});
  }

  async function load() {
    const mine = ++view;
    loading = true;
    loadError = '';
    messages = [];
    cursor = '';
    lastRead = '';
    newBelow = false;
    try {
      const res = await api(query());
      if (mine !== view) return;
      if (res.status === 410) return roomGone();
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (mine !== view) return;
      ({ messages, hasMore, cursor, rooms, unread } = data);
      setNextSession(data.nextSession);
    } catch {
      if (mine === view) loadError = 'Could not load the chat.';
    }
    if (mine !== view) return;
    loading = false;
    await toBottom();
  }

  function setNextSession(at: string | null) {
    // The countdown in the top bar should follow when the DM picks a date
    if (nextSession !== undefined && nextSession !== at) refreshNextSessions(true);
    nextSession = at;
  }

  let polling = false;
  async function poll() {
    if (polling || document.hidden || !cursor || closed) return;
    polling = true;
    const mine = view;
    try {
      const res = await api(query({ since: cursor }));
      if (res.status === 404) closed = true;
      else if (res.status === 410) {
        if (mine === view) roomGone();
      } else if (res.ok) {
        const data = await res.json();
        if (mine === view) {
          const newest = messages[messages.length - 1]?._id ?? '';
          const follow = atBottom();
          cursor = data.cursor;
          rooms = data.rooms;
          setNextSession(data.nextSession);
          if (data.unread) unread = data.unread;
          if (data.messages.length) messages = mergeMessages(messages, data.messages, hasMore);
          if ((messages[messages.length - 1]?._id ?? '') > newest) {
            if (follow) await toBottom();
            else newBelow = true;
          }
        }
        offline = false;
      } else offline = true;
    } catch {
      offline = true;
    }
    polling = false;
  }

  async function loadOlder() {
    const mine = view;
    loadingOlder = true;
    actionError = '';
    try {
      const res = await api(query({ before: messages[0]._id }));
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (mine === view) {
        // Keep the message the reader was looking at in place
        const fromBottom = scroller.scrollHeight - scroller.scrollTop;
        hasMore = data.hasMore;
        messages = [...data.messages, ...messages];
        await tick();
        scroller.scrollTop = scroller.scrollHeight - fromBottom;
      }
    } catch {
      if (mine === view) actionError = 'Could not load older messages.';
    }
    loadingOlder = false;
  }

  /* ---------- Rooms ---------- */
  function pickRoom(id: string) {
    if (id === room) return;
    drafts[room] = { text, attachments, refs };
    ({ text, attachments, refs } = drafts[id] ?? { text: '', attachments: [], refs: [] });
    mention = null;
    room = id;
    reactingTo = emojiFor = null;
    actionError = '';
    load();
    showRoom();
  }
  /** On a phone the rooms are in a row that scrolls sideways */
  async function showRoom() {
    await tick();
    const el = roomList?.querySelector<HTMLElement>('[aria-current]');
    if (el) roomList.scrollTo({ left: el.offsetLeft - roomList.offsetLeft - (roomList.clientWidth - el.offsetWidth) / 2 });
  }

  function roomGone() {
    pickRoom('general');
    actionError = 'That room has been deleted.';
  }

  let dialog: { id: string | null; name: string } | null = null;
  let dialogBusy = false;
  let dialogError = '';
  function openDialog(of: ChatRoom | null) {
    dialog = { id: of?.id ?? null, name: of?.name ?? '' };
    dialogError = '';
  }
  async function saveRoom() {
    if (!dialog || dialogBusy) return;
    dialogBusy = true;
    dialogError = '';
    const { id, name } = dialog;
    try {
      const res = await api(`/api/games/${gameId}/rooms${id ? `/${id}` : ''}`, { method: id ? 'PATCH' : 'POST', body: JSON.stringify({ name }) });
      if (res.ok) {
        const saved: ChatRoom = await res.json();
        rooms = id ? rooms.map((r) => (r.id === id ? saved : r)) : [...rooms.filter((r) => r.id !== saved.id), saved];
        dialog = null;
        if (!id) pickRoom(saved.id);
      } else dialogError = await problem(res, 'Could not save the room.');
    } catch {
      dialogError = 'Could not reach the server.';
    }
    dialogBusy = false;
  }
  async function deleteRoom() {
    if (!dialog?.id || !confirm(`Delete the room "${current?.name}"?`)) return;
    dialogBusy = true;
    dialogError = '';
    const { id } = dialog;
    try {
      const res = await api(`/api/games/${gameId}/rooms/${id}`, { method: 'DELETE' });
      if (res.ok) {
        dialog = null;
        rooms = rooms.filter((r) => r.id !== id);
        if (room === id) pickRoom('general');
      } else dialogError = await problem(res, 'Could not delete the room.');
    } catch {
      dialogError = 'Could not reach the server.';
    }
    dialogBusy = false;
  }

  /* ---------- Writing ---------- */
  async function addFiles(files: Iterable<File>) {
    actionError = '';
    const into = room;
    for (const file of files) {
      if (attachments.length + preparing >= MAX_IMAGES) {
        actionError = `You can send at most ${MAX_IMAGES} images at a time.`;
        break;
      }
      preparing++;
      try {
        const a = await prepareImage(file);
        if (into !== room) {
          URL.revokeObjectURL(a.url);
        } else if (attachments.reduce((sum, x) => sum + x.blob.size, a.blob.size) > MAX_IMAGE_BYTES) {
          URL.revokeObjectURL(a.url);
          actionError = 'The images are too large together (max 5 MB). Send them one at a time.';
        } else attachments = [...attachments, a];
      } catch (e) {
        actionError = e instanceof Error ? e.message : 'Could not read the image.';
      }
      preparing--;
    }
  }
  function removeAttachment(a: Attachment) {
    URL.revokeObjectURL(a.url);
    attachments = attachments.filter((x) => x !== a);
  }

  function onPaste(e: ClipboardEvent) {
    const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
    // Text copied from e.g. Word comes with a picture of itself; then the text is what was meant
    if (!files.length || e.clipboardData?.getData('text/plain')) return;
    e.preventDefault();
    addFiles(files);
  }
  let dragging = false;
  const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');
  function onDrop(e: DragEvent) {
    dragging = false;
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (!closed) addFiles(e.dataTransfer!.files);
  }

  $: canSend = !sending && !preparing && (!!text.trim() || attachments.length > 0);

  async function send() {
    if (!canSend) return;
    sending = true;
    actionError = '';
    emojiFor = null;
    mention = null;
    const mentioned = refs.filter((r) => text.includes(`@${r.name}`)).map(({ type, id }) => ({ type, id }));
    const sentIn = room;
    const images = attachments;
    try {
      let body: FormData | string;
      if (images.length) {
        body = new FormData();
        body.set('text', text);
        body.set('room', room);
        body.set('refs', JSON.stringify(mentioned));
        for (const a of images) {
          body.append('image', a.blob, 'image');
          body.append('size', `${a.width}x${a.height}`);
        }
      } else body = JSON.stringify({ text, room, refs: mentioned });
      const res = await api(base, { method: 'POST', body });
      if (res.ok) {
        const sent: ChatMessage = await res.json();
        for (const a of images) URL.revokeObjectURL(a.url);
        if (room === sentIn) {
          text = '';
          attachments = [];
          refs = [];
          messages = mergeMessages(messages, [sent], hasMore);
          await toBottom();
        } else delete drafts[sentIn];
      } else if (res.status === 410) roomGone();
      else actionError = await problem(res, 'Could not send the message.');
    } catch {
      actionError = 'Could not reach the server. Your message is still here; try again.';
    }
    sending = false;
  }

  /* ---------- Mentions ---------- */
  type Candidate = Ref & { shared: boolean };
  const TYPE_NAME = { npc: 'NPC', player: 'Player', item: 'Item', scene: 'Scene' };
  const MAX_MATCHES = 8;
  let candidates: Candidate[] | null = null;
  let candidatesAt = 0;
  let mention: { start: number; query: string } | null = null;
  /** The "@" the list was closed for, so it doesn't open again while writing on */
  let dismissed = -1;
  let activeMatch = 0;
  let openRef: Ref | null = null;

  $: matches = mention && candidates ? findMatches(candidates, mention.query) : [];
  function findMatches(list: Candidate[], query: string) {
    const q = fold(query);
    const hit = list.filter((c) => fold(c.name).includes(q));
    return [...hit.filter((c) => fold(c.name).startsWith(q)), ...hit.filter((c) => !fold(c.name).startsWith(q))].slice(0, MAX_MATCHES);
  }

  async function updateMention() {
    const found = mentionAt(textarea.value, textarea.selectionStart);
    if (!found) dismissed = -1;
    const next = found && found.start !== dismissed ? found : null;
    if (next?.start !== mention?.start || next?.query !== mention?.query) activeMatch = 0;
    mention = next;
    if (!mention || Date.now() - candidatesAt < 30_000) return;
    candidatesAt = Date.now();
    const res = await api(`/api/games/${gameId}/refs`).catch(() => null);
    if (res?.ok) candidates = await res.json();
    else candidatesAt = 0;
  }

  function startMention() {
    const at = textarea.selectionStart;
    const space = at > 0 && !/\s/.test(textarea.value[at - 1]) ? ' ' : '';
    textarea.setRangeText(`${space}@`, at, textarea.selectionEnd, 'end');
    text = textarea.value;
    textarea.focus();
    updateMention();
  }

  async function pickMention(c: Candidate) {
    if (!mention) return;
    const { start, query } = mention;
    if (!c.shared) {
      // Only the DM ever sees these
      if (!confirm(`The players don't know about "${c.name}" yet. Mention it and share its name with them? Your description and notes stay hidden.`)) return;
      const res = await api(`/api/games/${gameId}/refs`, { method: 'PATCH', body: JSON.stringify({ type: c.type, ids: [c.id], shared: true }) }).catch(() => null);
      if (!res?.ok) {
        actionError = 'Could not share it. Try again.';
        return;
      }
      candidates = (candidates ?? []).map((x) => (x.id === c.id ? { ...x, shared: true } : x));
    }
    textarea.setRangeText(`@${c.name} `, start, start + 1 + query.length, 'end');
    text = textarea.value;
    refs = [...refs.filter((r) => r.id !== c.id), { type: c.type, id: c.id, name: c.name }];
    dismissed = start;
    mention = null;
    textarea.focus();
  }

  /* ---------- Who can play when ---------- */
  let pollOpen = false;
  export function openPoll() {
    pollOpen = true;
  }
  /** Returns what went wrong, or '' */
  async function createPoll(question: string, dates: string[]): Promise<string> {
    try {
      const res = await api(base, { method: 'POST', body: JSON.stringify({ text: question, room: 'planning', poll: { dates } }) });
      if (!res.ok) return problem(res, 'Could not post the poll.');
      pollOpen = false;
      if (room === 'planning') {
        messages = mergeMessages(messages, [await res.json()], hasMore);
        await toBottom();
      } else pickRoom('planning');
      return '';
    } catch {
      return 'Could not reach the server.';
    }
  }
  async function answerPoll(m: ChatMessage, method: 'PUT' | 'POST', body: { option: string; answer?: Answer | null }) {
    actionError = '';
    try {
      const res = await api(`${base}/${m._id}/poll`, { method, body: JSON.stringify(body) });
      if (!res.ok) {
        actionError = await problem(res, 'Could not save your answer.');
        return;
      }
      const data = await res.json();
      const updated: ChatMessage = method === 'POST' ? data.message : data;
      messages = messages.map((x) => (x._id === updated._id ? updated : x));
      if (method === 'POST') setNextSession(data.nextSession);
    } catch {
      actionError = 'Could not reach the server.';
    }
  }

  function onKeydown(e: KeyboardEvent) {
    if (mention && !e.isComposing) {
      if (e.key === 'Escape') {
        dismissed = mention.start;
        mention = null;
        return;
      }
      if (matches.length) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          activeMatch = (activeMatch + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length;
          return;
        }
        if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
          e.preventDefault();
          pickMention(matches[activeMatch]);
          return;
        }
      }
    }
    // Enter sends, Shift+Enter makes a new line; isComposing means a character is still being composed (IME)
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    }
  }

  /* ---------- Reactions and emojis ---------- */
  function pickEmoji(emoji: string) {
    if (emojiFor === 'text') {
      // At the cursor; the list stays open so several can be added
      textarea.setRangeText(emoji, textarea.selectionStart, textarea.selectionEnd, 'end');
      text = textarea.value;
    } else if (emojiFor) {
      const m = messages.find((x) => x._id === (emojiFor as ChatMessage)._id);
      emojiFor = null;
      if (m) react(m, emoji, true);
    }
  }

  async function react(m: ChatMessage, emoji: string, on = !m.reactions.find((r) => r.emoji === emoji)?.mine) {
    reactingTo = null;
    actionError = '';
    try {
      const res = await api(`${base}/${m._id}/reactions`, { method: 'PUT', body: JSON.stringify({ emoji, on }) });
      if (res.ok) {
        const updated: ChatMessage = await res.json();
        const follow = atBottom();
        messages = messages.map((x) => (x._id === updated._id ? updated : x));
        if (follow) await toBottom();
      } else actionError = await problem(res, 'Could not save the reaction.');
    } catch {
      actionError = 'Could not reach the server.';
    }
  }

  async function remove(m: ChatMessage) {
    if (!confirm('Delete your message for everyone?')) return;
    actionError = '';
    try {
      const res = await api(`${base}/${m._id}`, { method: 'DELETE' });
      if (res.ok) messages = messages.filter((x) => x._id !== m._id);
      else actionError = await problem(res, 'Could not delete the message.');
    } catch {
      actionError = 'Could not reach the server.';
    }
  }

  function onScroll() {
    stick = atBottom();
    if (!stick) return;
    newBelow = false;
    markRead();
  }

  onMount(() => {
    load();
    const timer = setInterval(poll, POLL_MS);
    // An attached image, an error or the phone's keyboard makes the list shorter
    const resized = new ResizeObserver(() => { if (stick) scroller.scrollTop = scroller.scrollHeight; });
    resized.observe(scroller);
    const onVisible = () => {
      if (document.hidden) return;
      if (atBottom()) markRead();
      poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      view++;
      clearInterval(timer);
      resized.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
      for (const a of [...attachments, ...Object.values(drafts).flatMap((d) => d.attachments)]) URL.revokeObjectURL(a.url);
    };
  });

  /** Size on screen, known before the image has loaded so the text doesn't jump */
  function fit(i: { width: number; height: number }) {
    if (!i.width || !i.height) return {};
    const scale = Math.min(1, 377 / i.width, 288 / i.height);
    return { width: Math.round(i.width * scale), height: Math.round(i.height * scale) };
  }
  const imageUrl = (id: string) => `/api/games/${gameId}/images/${id}`;
  const dayOf = (iso: string) => new Date(iso).toDateString();
  const dayLabel = (iso: string) =>
    new Date(iso).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
  class="chat card"
  class:dragging
  aria-label="Campaign chat"
  on:dragover={(e) => { if (hasFiles(e)) { e.preventDefault(); dragging = true; } }}
  on:dragleave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) dragging = false; }}
  on:drop={onDrop}
>
  <nav class="rooms" aria-label="Chat rooms" bind:this={roomList}>
    {#each rooms as r (r.id)}
      <button class="room" aria-current={r.id === room ? 'true' : undefined} on:click={() => pickRoom(r.id)}>
        <span class="room-name">{r.name}</span>
        {#if r.id !== room && unread[r.id]}
          <span class="badge badge-primary" aria-label={`${unread[r.id]} unread`}>{unread[r.id] > 99 ? '99+' : unread[r.id]}</span>
        {/if}
      </button>
    {/each}
    <button class="room new" on:click={() => openDialog(null)}>+ New room</button>
  </nav>

  <div class="conversation">
    <header class="room-head">
      <h2>{current?.name ?? ''}</h2>
      {#if current?.canEdit}<button class="btn btn-ghost btn-sm" on:click={() => current && openDialog(current)}>Edit room</button>{/if}
    </header>

    <div class="messages" bind:this={scroller} on:scroll={onScroll} role="log" aria-label="Messages" aria-busy={loading}>
      {#if loading}
        <p class="muted center">Loading…</p>
      {:else if loadError}
        <div class="center stack">
          <div class="alert alert-error" role="alert">{loadError}</div>
          <button class="btn btn-outline btn-sm" on:click={load}>Try again</button>
        </div>
      {:else if messages.length === 0}
        <div class="center">
          <h3>Nothing here yet</h3>
          <p class="muted">Write the first message below.</p>
        </div>
      {:else}
        {#if hasMore}
          <button class="btn btn-ghost btn-sm older" disabled={loadingOlder} on:click={loadOlder}>
            {loadingOlder ? 'Loading…' : 'Show older messages'}
          </button>
        {/if}
        {#each messages as m, i (m._id)}
          {#if i === 0 || dayOf(messages[i - 1].createdAt) !== dayOf(m.createdAt)}
            <div class="day muted small"><span>{dayLabel(m.createdAt)}</span></div>
          {/if}
          {@const continued = continues(messages[i - 1], m)}
          <div class="line" class:mine={m.mine} class:continued>
            {#if !continued}<Avatar name={m.name} seed={m.authorId} avatar={avatars.get(m.authorId)} />{/if}
            <article class="message" class:mine={m.mine} title={continued ? timeLabel(m.createdAt) : undefined}>
              <header class:sr-only={continued}>
                <strong>{m.name}</strong>
                {#if m.isDm}<span class="badge badge-primary">DM</span>{/if}
                <time class="muted small" datetime={m.createdAt}>{timeLabel(m.createdAt)}</time>
              </header>
              {#if m.text}
                <p class="text" class:jumbo={isEmojiOnly(m.text)}>{#each textParts(m.text, m.refs) as part}{#if part.ref}{@const ref = part.ref}<button class="mention" data-type={ref.type} on:click={() => (openRef = ref)}>{part.text}</button>{:else if part.href}<a href={part.href} target="_blank" rel="noopener noreferrer nofollow">{part.text}</a>{:else}{part.text}{/if}{/each}</p>
              {/if}
              {#if m.poll}
                <PollCard
                  poll={m.poll}
                  {isDm}
                  onVote={(option, answer) => answerPoll(m, 'PUT', { option, answer })}
                  onPick={(option) => answerPoll(m, 'POST', { option })}
                />
              {/if}
              {#if m.images.length}
                <div class="images">
                  {#each m.images as image (image.id)}
                    <a href={imageUrl(image.id)} target="_blank" rel="noopener" title="Open full size">
                      <img src={imageUrl(image.id)} {...fit(image)} alt={`Sent by ${m.name}`} loading="lazy" />
                    </a>
                  {/each}
                </div>
              {/if}
              <div class="reactions">
                {#each m.reactions as r (r.emoji)}
                  <button
                    class="reaction"
                    aria-pressed={r.mine}
                    title={r.names.join(', ')}
                    aria-label={`${r.emoji} ${r.count}: ${r.names.join(', ')}`}
                    on:click={() => react(m, r.emoji)}
                  >{r.emoji} {r.count}</button>
                {/each}
                {#if reactingTo === m._id}
                  {#each QUICK_REACTIONS.filter((e) => !m.reactions.some((r) => r.emoji === e)) as emoji}
                    <button class="reaction pick" aria-label={`React with ${emoji}`} on:click={() => react(m, emoji)}>{emoji}</button>
                  {/each}
                  <button class="reaction" on:click={() => { reactingTo = null; emojiFor = m; }}>More…</button>
                {/if}
                <button class="quiet" aria-expanded={reactingTo === m._id} on:click={() => (reactingTo = reactingTo === m._id ? null : m._id)}>
                  {reactingTo === m._id ? 'Close' : 'React'}
                </button>
                {#if m.mine}<button class="quiet" on:click={() => remove(m)}>Delete</button>{/if}
              </div>
            </article>
          </div>
        {/each}
      {/if}
    </div>

    {#if newBelow}
      <button class="btn btn-primary btn-sm jump" on:click={toBottom}>New messages ↓</button>
    {/if}

    {#if closed}
      <div class="alert alert-error" role="alert">You no longer have access to this campaign's chat.</div>
    {:else}
      {#if offline}<div class="alert alert-info" role="status">Connection lost. Trying again…</div>{/if}
      {#if actionError}<div class="alert alert-error" role="alert">{actionError}</div>{/if}
      <form class="composer" on:submit|preventDefault={send}>
        {#if emojiFor}
          {#key emojiFor}
            <EmojiPanel
              label={emojiFor === 'text' ? 'Add emojis' : `React to ${emojiFor.name}`}
              onPick={pickEmoji}
              onClose={() => { emojiFor = null; textarea?.focus(); }}
            />
          {/key}
        {/if}
        {#if mention && candidates && (matches.length || !mention.query)}
          <div class="mentions" role="listbox" aria-label="Mention">
            {#each matches as c, i (c.id)}
              <!-- mousedown keeps the focus in the text field -->
              <button type="button" class="match" class:active={i === activeMatch} role="option" aria-selected={i === activeMatch} data-type={c.type} on:mousedown|preventDefault on:click={() => pickMention(c)}>
                <span class="dot"></span><span class="match-name">{c.name}</span>
                {#if !c.shared}<span class="badge">Hidden from players</span>{/if}
                <span class="faint small">{TYPE_NAME[c.type]}</span>
              </button>
            {:else}
              <p class="muted small none">{isDm ? 'The campaign has nothing to mention yet.' : "Your DM hasn't shared anything to mention yet."}</p>
            {/each}
          </div>
        {/if}
        {#if attachments.length || preparing}
          <div class="attachments">
            {#each attachments as a (a.url)}
              <div class="attachment">
                <img src={a.url} alt="Ready to send" />
                <button type="button" aria-label="Remove image" disabled={sending} on:click={() => removeAttachment(a)}>×</button>
              </div>
            {/each}
            {#if preparing}<span class="muted small">Preparing image…</span>{/if}
          </div>
        {/if}
        <textarea
          class="input"
          rows="1"
          aria-label={`Message in ${current?.name ?? 'the chat'}`}
          maxlength={MAX_MESSAGE}
          {placeholder}
          readonly={sending}
          bind:this={textarea}
          bind:value={text}
          on:keydown={onKeydown}
          on:input={updateMention}
          on:click={updateMention}
          on:paste={onPaste}
        ></textarea>
        <input
          bind:this={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          multiple
          hidden
          on:change={() => { addFiles([...(fileInput.files ?? [])]); fileInput.value = ''; }}
        />
        <div class="tools">
          <button type="button" class="btn btn-ghost btn-icon" aria-label="Add image or GIF" title="Image or GIF (you can also paste or drop it here)" on:click={() => fileInput.click()}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
              <rect x="2.5" y="3.5" width="15" height="13" rx="2" /><circle cx="7" cy="8" r="1.4" /><path d="M3 14.5l4.5-4 3 2.5 3-3 4 3.5" />
            </svg>
          </button>
          <button type="button" class="btn btn-ghost btn-icon" aria-label="Mention something in the campaign" title="Mention something in the campaign (@)" on:click={startMention}>@</button>
          <button type="button" class="btn btn-ghost btn-icon" aria-label="Ask who can play when" title="Ask who can play when" on:click={openPoll}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="2.5" y="4" width="15" height="13" rx="2" /><path d="M2.5 8h15M6.5 2.5v3M13.5 2.5v3M7 12.5l2 2 4-4" />
            </svg>
          </button>
          <button type="button" class="btn btn-ghost btn-icon emoji" aria-label="Add emojis" title="Emojis" aria-expanded={emojiFor === 'text'} on:click={() => (emojiFor = emojiFor === 'text' ? null : 'text')}>😀</button>
          <button class="btn btn-primary" disabled={!canSend}>{sending ? 'Sending…' : 'Send'}</button>
        </div>
      </form>
    {/if}
  </div>
</section>

{#if pollOpen}<PollDialog onCreate={createPoll} onClose={() => (pollOpen = false)} />{/if}
{#if openRef}<ReferenceCard {gameId} {isDm} ref={openRef} onClose={() => (openRef = null)} />{/if}

{#if dialog}
  <Modal title={dialog.id ? 'Edit room' : 'New room'} size="sm" onClose={() => (dialog = null)}>
    <form class="stack" on:submit|preventDefault={saveRoom}>
      {#if dialogError}<div class="alert alert-error" role="alert">{dialogError}</div>{/if}
      <label class="field">
        <span class="field-label">Name</span>
        <!-- svelte-ignore a11y_autofocus -->
        <input class="input" maxlength={MAX_ROOM_NAME} placeholder="e.g. Memes, Character ideas" bind:value={dialog.name} autofocus />
        <span class="hint">Everyone in the campaign can read and write in the room.</span>
      </label>
      <div class="row-end">
        {#if dialog.id}<button type="button" class="btn btn-danger delete-room" disabled={dialogBusy} on:click={deleteRoom}>Delete room</button>{/if}
        <button type="button" class="btn btn-ghost" on:click={() => (dialog = null)}>Cancel</button>
        <button class="btn btn-primary" disabled={dialogBusy || !dialog.name.trim()}>{dialog.id ? 'Save' : 'Create room'}</button>
      </div>
    </form>
  </Modal>
{/if}

<style>
  .chat {
    display: grid;
    grid-template-columns: 178px minmax(0, 1fr);
    gap: var(--sp-4);
    height: calc(100dvh - 305px);
    min-height: 377px;
    padding: var(--sp-4);
  }
  .chat.dragging { outline: 2px dashed var(--primary-text); outline-offset: -4px; }

  .rooms { display: flex; flex-direction: column; gap: var(--sp-1); overflow-y: auto; padding-right: var(--sp-3); border-right: 1px solid var(--border); }
  .room {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2);
    min-height: var(--control-h);
    padding: var(--sp-1) var(--sp-3);
    border: none;
    border-radius: var(--r-md);
    background: none;
    color: var(--text-muted);
    font-size: var(--fs-xs);
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .room:hover { color: var(--text); background: var(--surface-2); }
  .room[aria-current] { background: var(--primary-soft); color: var(--primary-text); }
  .room.new { color: var(--text-faint); }
  .room-name { min-width: 0; overflow-wrap: anywhere; }

  .conversation { display: flex; flex-direction: column; gap: var(--sp-3); min-width: 0; min-height: 0; }
  .room-head { display: flex; flex: none; align-items: center; justify-content: space-between; gap: var(--sp-3); min-height: var(--control-h-sm); }
  .room-head h2 { font-size: var(--fs-base); overflow-wrap: anywhere; }

  .messages {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: var(--sp-4);
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .center { margin: auto; text-align: center; }
  .older { align-self: center; flex: none; }
  .day { display: flex; align-items: center; gap: var(--sp-4); }
  .day::before, .day::after { content: ''; flex: 1; height: 1px; background: var(--border); }

  .line { --avatar: 34px; display: flex; flex: none; align-items: flex-start; align-self: flex-start; gap: var(--sp-2); max-width: min(652px, 94%); }
  .line.mine { flex-direction: row-reverse; align-self: flex-end; }
  /* Closer to the message before it, with room for the picture that isn't repeated */
  .line.continued { margin-top: calc(var(--sp-1) - var(--sp-4)); padding-left: calc(var(--avatar) + var(--sp-2)); }
  .line.continued.mine { padding: 0 calc(var(--avatar) + var(--sp-2)) 0 0; }
  .message {
    min-width: 0;
    padding: var(--sp-3) var(--sp-4);
    background: var(--surface-2);
    border-radius: var(--r-lg);
  }
  .message.mine { background: var(--primary-soft); }
  .message header { display: flex; align-items: center; flex-wrap: wrap; gap: var(--sp-1) var(--sp-3); overflow-wrap: anywhere; }
  .text { white-space: pre-wrap; overflow-wrap: anywhere; }
  .text a { color: var(--primary-text); text-decoration: underline; text-underline-offset: 2px; }
  .mention { padding: 0 3px; border: none; border-radius: var(--r-sm); background: color-mix(in srgb, var(--type-color) 18%, transparent); color: var(--text); font: inherit; font-weight: 600; cursor: pointer; }
  .mention:hover { text-decoration: underline; text-underline-offset: 2px; }
  .jumbo { font-size: 2.618rem; line-height: 1.272; }
  .images { display: flex; flex-wrap: wrap; gap: var(--sp-2); margin-top: var(--sp-2); }
  .images a { max-width: 100%; }
  .images img { display: block; max-width: 100%; height: auto; border-radius: var(--r-md); background: var(--surface-3); }

  .reactions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--sp-2); margin-top: var(--sp-2); }
  .reaction {
    min-height: var(--control-h-sm);
    padding: 0 var(--sp-3);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-pill);
    background: var(--surface);
    font-size: var(--fs-xs);
    cursor: pointer;
  }
  .reaction:hover { background: var(--surface-3); }
  .reaction[aria-pressed='true'] { border-color: var(--primary-text); color: var(--primary-text); }
  .reaction.pick { font-size: var(--fs-base); }
  .quiet {
    min-height: var(--control-h-sm);
    padding: 0 var(--sp-2);
    border: none;
    background: none;
    color: var(--text-muted);
    font-size: var(--fs-xs);
    cursor: pointer;
  }
  .quiet:hover { color: var(--text); text-decoration: underline; }

  .jump { align-self: center; flex: none; }
  .composer { position: relative; display: flex; flex: none; flex-wrap: wrap; gap: var(--sp-2); align-items: end; }
  .composer textarea { flex: 1; min-width: 144px; min-height: 42px; max-height: 144px; resize: none; field-sizing: content; }
  .tools { display: flex; align-items: center; gap: var(--sp-1); }
  .emoji { font-size: var(--fs-md); }
  .mentions {
    position: absolute;
    bottom: calc(100% + var(--sp-2));
    left: 0;
    z-index: 5;
    width: min(377px, 100%);
    max-height: 288px;
    overflow-y: auto;
    padding: var(--sp-1);
    background: var(--surface);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    box-shadow: var(--shadow-lg);
  }
  .match { display: flex; align-items: center; gap: var(--sp-3); width: 100%; min-height: var(--control-h); padding: 0 var(--sp-3); border: none; border-radius: var(--r-md); background: none; text-align: left; cursor: pointer; }
  .match.active, .match:hover { background: var(--surface-3); }
  .match-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  .none { padding: var(--sp-3); }
  .attachments { display: flex; flex: 1 0 100%; flex-wrap: wrap; align-items: center; gap: var(--sp-3); }
  .attachment { position: relative; }
  .attachment img { display: block; height: 89px; max-width: 144px; object-fit: cover; border-radius: var(--r-md); }
  .attachment button {
    position: absolute;
    top: 4px;
    right: 4px;
    width: 24px;
    height: 24px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: rgba(6, 7, 10, 0.78);
    color: #fff;
    line-height: 1;
    cursor: pointer;
  }
  .delete-room { margin-right: auto; }

  @media (max-width: 610px) {
    .chat { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); height: calc(100dvh - 254px); gap: var(--sp-3); padding: var(--sp-3); }
    .rooms { flex-direction: row; gap: var(--sp-2); overflow-x: auto; padding: 0 0 var(--sp-2); border-right: none; border-bottom: 1px solid var(--border); scrollbar-width: none; }
    .room { border: 1px solid var(--border-strong); border-radius: var(--r-pill); padding: 0 var(--sp-4); }
    .room-name { white-space: nowrap; }
    .composer textarea { flex: 1 0 100%; }
    .tools { flex: 1; }
    .tools .btn-primary { margin-left: auto; }
  }
</style>
