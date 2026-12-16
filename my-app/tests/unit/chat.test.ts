import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeMessages, continues, isEmoji, isEmojiOnly, textParts, mentionAt, bestDates, type Poll, type Ref, type ChatMessage } from '../../src/lib/chat/shared.ts';
import { monthWeeks, shiftMonth, dayLabel } from '../../src/lib/calendar.ts';
import { timeLeft, sessionLabel } from '../../src/lib/countdown.ts';
import { initials, hue } from '../../src/lib/avatar.ts';
import { safeNext } from '../../src/lib/nextPath.ts';

const msg = (_id: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  _id, authorId: 'a', name: 'A', avatar: null, isDm: false, mine: false, room: 'general', text: _id, images: [], refs: [], createdAt: '2026-01-01T00:00:00Z', reactions: [], ...extra
});
const ids = (list: ChatMessage[]) => list.map((m) => m._id).join('');

test('new messages are added once and in order', () => {
  assert.equal(ids(mergeMessages([msg('a'), msg('c')], [msg('d'), msg('b'), msg('c')], false)), 'abcd');
});

test('messages right after each other by one person belong together', () => {
  const at = (createdAt: string, authorId = 'a') => msg('x', { createdAt, authorId });
  const first = at('2026-01-01T12:00:00Z');
  assert.equal(continues(undefined, first), false);
  assert.equal(continues(first, at('2026-01-01T12:04:00Z')), true);
  assert.equal(continues(first, at('2026-01-01T12:04:00Z', 'b')), false);
  assert.equal(continues(first, at('2026-01-01T12:06:00Z')), false);
});

test('initials and colour stand in for a missing picture', () => {
  assert.equal(initials('Robin'), 'R');
  assert.equal(initials('  robin of  greyhaven '), 'RG');
  assert.equal(initials('🐲 Åsa'), '🐲Å');
  assert.equal(initials(' '), '?');
  assert.equal(hue('65a0'), hue('65a0'));
  assert.notEqual(hue('65a0'), hue('65a1'));
  assert.ok(hue('6912f0c3a1b2c3d4e5f60718') >= 0 && hue('6912f0c3a1b2c3d4e5f60718') <= 360);
});

test('changes replace and deletions remove', () => {
  const out = mergeMessages([msg('a'), msg('b')], [msg('a', { text: 'new' }), msg('b', { deleted: true }), msg('x', { deleted: true })], false);
  assert.equal(ids(out), 'a');
  assert.equal(out[0].text, 'new');
});

test('a change to a message that is not loaded yet leaves no gap', () => {
  assert.equal(ids(mergeMessages([msg('m')], [msg('a')], true)), 'm');
});

test('any single emoji is a valid reaction, nothing else', () => {
  for (const good of ['👍', '❤️', '❤', '🎲', '👩🏽‍🚀', '👨‍👩‍👧‍👦', '🇸🇪', '1️⃣', '🐉']) assert.ok(isEmoji(good), good);
  for (const bad of ['', '1', '#', 'a', '$x', '👍👍', '👍a', '👍\u0301', '🇸', null, {}, '👍'.repeat(50)]) assert.ok(!isEmoji(bad), String(bad));
});

test('only short messages of nothing but emojis are shown large', () => {
  assert.ok(isEmojiOnly('🎉 🐉\n👍🏽'));
  for (const t of ['', '  ', '🎉 yes', '12', '👍'.repeat(7)]) assert.ok(!isEmojiOnly(t), t);
});

test('links are found without the punctuation around them', () => {
  const links = (t: string) => textParts(t).filter((p) => p.href).map((p) => p.href).join(' ');
  assert.equal(links('See https://a.se/x?y=1. And (https://b.se/c), ok'), 'https://a.se/x?y=1 https://b.se/c');
  assert.equal(links('https://en.wikipedia.org/wiki/Elf_(game)'), 'https://en.wikipedia.org/wiki/Elf_(game)');
  assert.equal(links('javascript:alert(1) http:// www.a.se'), '');
  for (const t of ['no link', 'a https://b.se c', 'https://a.se!', '']) assert.equal(textParts(t).map((p) => p.text).join(''), t);
});

test('mentions become links to the right thing', () => {
  const refs: Ref[] = [{ type: 'player', id: '1', name: 'Kara' }, { type: 'npc', id: '2', name: 'Kara Stone' }];
  const found = (t: string) => textParts(t, refs).filter((p) => p.ref).map((p) => p.ref!.id).join('');
  assert.equal(found('@Kara met @Kara Stone, and @Kara!'), '121');
  assert.equal(found('Kara @Karamel mail@Karl https://a.se/@Kara'), '');
  for (const t of ['@Kara', 'x @Kara y', '@ @@Kara']) assert.equal(textParts(t, refs).map((p) => p.text).join(''), t);
});

test('a mention starts with @ at the start of a word', () => {
  assert.deepEqual(mentionAt('Where is @silver sw', 19), { start: 9, query: 'silver sw' });
  assert.deepEqual(mentionAt('@', 1), { start: 0, query: '' });
  assert.equal(mentionAt('me@mail.com', 11), null);
  assert.equal(mentionAt('@Kara\nnew line', 14), null);
});

test('the best dates are the ones most people can', () => {
  const poll = (...o: [number, number, number][]): Poll => ({ chosen: null, waiting: [], options: o.map(([y, m, n], i) => ({ id: 'o' + i, at: '', mine: null, yes: Array(y).fill('a'), maybe: Array(m).fill('a'), no: Array(n).fill('a') })) });
  assert.deepEqual(bestDates(poll([2, 0, 1], [3, 0, 0], [2, 1, 0])), ['o1']);
  assert.deepEqual(bestDates(poll([2, 0, 1], [2, 0, 0])), ['o1']);
  assert.deepEqual(bestDates(poll([1, 0, 0], [1, 0, 0])), ['o0', 'o1']);
  assert.deepEqual(bestDates(poll([0, 0, 2], [0, 0, 0])), []);
});

test('time left is short and never negative', () => {
  const now = Date.UTC(2026, 0, 1);
  const left = (ms: number, s = false) => timeLeft(new Date(now + ms).toISOString(), now, s);
  const H = 3600_000;
  assert.equal(left(51 * H + 59 * 60_000), '2 d 3 h');
  assert.equal(left(5 * H + 7 * 60_000 + 9000), '5 h 7 min');
  assert.equal(left(5 * H + 7 * 60_000 + 9000, true), '5 h 7 min 9 s');
  assert.equal(left(90_000, true), '1 min 30 s');
  assert.equal(left(20_000), '1 min');
  assert.equal(left(-1000), 'now');
});

test('the calendar runs Monday to Sunday', () => {
  const dec = monthWeeks('2026-12');
  assert.deepEqual(dec[0], ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  assert.equal(dec.length, 5);
  assert.equal(monthWeeks('2027-02').length, 4);
  for (const m of ['2026-03', '2026-10', '2028-02']) for (const w of monthWeeks(m)) assert.equal(new Date(w[0]).getUTCDay(), 1);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
});

test('dates are European with a 24-hour clock', () => {
  assert.equal(dayLabel('2026-12-19'), 'Sat 19 Dec 2026');
  assert.match(sessionLabel(new Date(2026, 11, 19, 18, 5).toISOString()), /^Sat,? 19 Dec,? 18:05$/);
  assert.match(sessionLabel(new Date(2026, 11, 19, 0, 30).toISOString()), /00:30$/);
});

test('next only accepts addresses on this site', () => {
  const next = (n: string) => safeNext(new URL('https://app.test/login?next=' + encodeURIComponent(n)));
  assert.equal(next('/join/abc?x=1'), '/join/abc?x=1');
  for (const bad of ['https://evil.test', '//evil.test', '/\\evil.test', '/\t/evil.test', 'javascript:alert(1)']) assert.equal(next(bad), null);
});
