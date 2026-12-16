/** Shared by the chat UI and the API, so both agree on what is allowed. */

/** The rooms every campaign starts with. People can add their own next to these. */
export const DEFAULT_ROOMS = [
  { id: 'general', name: 'General', hint: 'Write to the table…' },
  { id: 'question', name: 'Questions', hint: 'Ask the DM or the group something…' },
  { id: 'recap', name: 'After the session', hint: 'What did you think of the last session?' },
  { id: 'planning', name: 'Planning', hint: 'When can you play next? What do you want to do?' }
] as const;

/** One-tap reactions; any other emoji can be picked from the full list */
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '🎉', '🎲'];

export const MAX_MESSAGE = 2000;
export const MAX_ROOM_NAME = 40;
export const MAX_IMAGES = 4;
/** For all images in one message together */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export type ChatRoom = { id: string; name: string; canEdit: boolean };

export type EntityType = 'npc' | 'player' | 'item' | 'scene';
/** Something in the campaign that a message mentions with "@Name" */
export type Ref = { type: EntityType; id: string; name: string };

export const ANSWERS = ['yes', 'maybe', 'no'] as const;
export type Answer = (typeof ANSWERS)[number];
export type PollOption = { id: string; at: string; mine: Answer | null } & Record<Answer, string[]>;
/** "Who can play when?"; `waiting` are the people who haven't answered anything yet */
export type Poll = { options: PollOption[]; chosen: string | null; waiting: string[] };

export type ChatMessage = {
  _id: string;
  authorId: string;
  name: string;
  /** Key of the author's profile picture */
  avatar: string | null;
  isDm: boolean;
  mine: boolean;
  room: string;
  text: string;
  images: { id: string; width: number; height: number }[];
  refs: Ref[];
  poll?: Poll;
  createdAt: string;
  deleted?: boolean;
  reactions: { emoji: string; count: number; mine: boolean; names: string[] }[];
};

/**
 * Merge changes from the server into the loaded messages: replaces edited ones, drops deleted ones
 * and keeps them in order. A change to a message older than what is loaded is ignored while there is
 * more history to fetch; showing it would leave a gap in the conversation.
 */
export function mergeMessages(current: ChatMessage[], changes: ChatMessage[], hasMore: boolean): ChatMessage[] {
  const byId = new Map(current.map((m) => [m._id, m]));
  const oldest = current[0]?._id;
  for (const m of changes) {
    if (m.deleted) byId.delete(m._id);
    else if (byId.has(m._id) || !hasMore || !oldest || m._id > oldest) byId.set(m._id, m);
  }
  // ObjectIds start with their creation time, so id order is time order
  return [...byId.values()].sort((a, b) => (a._id < b._id ? -1 : a._id > b._id ? 1 : 0));
}

const GROUP_MS = 5 * 60 * 1000;

/** Whether a message follows right after another one by the same person, so the name needn't be repeated */
export function continues(previous: ChatMessage | undefined, m: ChatMessage): boolean {
  if (previous?.authorId !== m.authorId) return false;
  const [a, b] = [new Date(previous.createdAt), new Date(m.createdAt)];
  return b.getTime() - a.getTime() < GROUP_MS && a.toDateString() === b.toDateString();
}

const graphemes = (text: string) => [...new Intl.Segmenter().segment(text)].map((s) => s.segment);
const EMOJI_PARTS = /^[\p{Extended_Pictographic}\p{Emoji_Component}]+$/u;
// A picture, a flag or a keycap; digits and # alone are "emoji components" too
const EMOJI_CORE = /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|\u20e3/u;

/** Exactly one emoji, including skin tones, flags and joined ones such as 👩‍👩‍👧 */
export function isEmoji(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && EMOJI_PARTS.test(value) && EMOJI_CORE.test(value) && graphemes(value).length === 1;
}

/** A message of only a few emojis is shown large */
export function isEmojiOnly(text: string): boolean {
  const t = text.replace(/\s+/g, '');
  if (!t || t.length > 120) return false;
  const all = graphemes(t);
  return all.length <= 6 && all.every(isEmoji);
}

export type TextPart = { text: string; href?: string; ref?: Ref };

/** Split a message into plain text, web links and mentions */
export function textParts(text: string, refs: Ref[] = []): TextPart[] {
  return linkParts(text).flatMap((p) => (p.href ? [p] : refParts(p.text, refs)));
}

function linkParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    let url = m[0].replace(/[.,!?;:']+$/, '');
    // "(see https://a.se/b)": the bracket belongs to the sentence, unless it was opened in the address
    while (url.endsWith(')') && url.split(')').length > url.split('(').length) url = url.slice(0, -1).replace(/[.,!?;:']+$/, '');
    if (!URL.canParse(url)) continue;
    if (m.index > at) parts.push({ text: text.slice(at, m.index) });
    parts.push({ text: url, href: url });
    at = m.index + url.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

function refParts(text: string, refs: Ref[]): TextPart[] {
  // Longest first, so "@Kara Stone" isn't taken for a mention of "Kara"
  const names = [...refs].sort((a, b) => b.name.length - a.name.length);
  const parts: TextPart[] = [];
  let from = 0;
  for (let at = text.indexOf('@'); at >= 0; at = text.indexOf('@', at + 1)) {
    if (at < from) continue;
    const ref = names.find((r) => text.startsWith(r.name, at + 1) && !/[\p{L}\p{N}]/u.test(text.charAt(at + 1 + r.name.length)));
    if (!ref) continue;
    if (at > from) parts.push({ text: text.slice(from, at) });
    parts.push({ text: `@${ref.name}`, ref });
    from = at + 1 + ref.name.length;
  }
  if (from < text.length) parts.push({ text: text.slice(from) });
  return parts;
}

/** The mention being written just before the cursor: where its "@" is and what has been typed after it */
export function mentionAt(text: string, caret: number): { start: number; query: string } | null {
  const m = /(?:^|[\s(])@([^@\n]{0,40})$/.exec(text.slice(0, caret));
  return m ? { start: caret - m[1].length - 1, query: m[1] } : null;
}

/** The dates most people can, counting "if needed" as half a yes. Empty until someone has answered. */
export function bestDates(poll: Poll): string[] {
  const score = (o: PollOption) => o.yes.length + o.maybe.length / 2 - o.no.length / 100;
  const top = Math.max(...poll.options.map(score));
  return top > 0 ? poll.options.filter((o) => score(o) === top).map((o) => o.id) : [];
}
