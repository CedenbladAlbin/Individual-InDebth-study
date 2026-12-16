import { error } from '@sveltejs/kit';

const YEARS_AHEAD = 2;

/**
 * A date and time for a session: in the future, but not absurdly far.
 * @param {unknown} value
 */
export function sessionDate(value) {
  const at = new Date(typeof value === 'string' ? value : NaN);
  const now = Date.now();
  if (Number.isNaN(at.getTime())) error(400, 'Choose a date and time');
  if (at.getTime() <= now) error(400, 'The date has already passed');
  if (at.getTime() > now + YEARS_AHEAD * 366 * 24 * 3600_000) error(400, 'The date is too far away');
  return at;
}

/**
 * The dates for a new poll.
 * @param {unknown} value
 */
export function pollFrom(value) {
  const dates = /** @type {any} */ (value)?.dates;
  if (!Array.isArray(dates) || dates.length > 10) error(400, 'A poll can have 2 to 10 dates');
  const times = [...new Set(dates.map((d) => sessionDate(d).getTime()))].sort((a, b) => a - b);
  if (times.length < 2) error(400, 'Add at least two different dates');
  return { options: times.map((t, i) => ({ id: `o${i}`, at: new Date(t) })), votes: {}, chosen: null };
}

/** A session counts as going on for this long after it started */
export const ONGOING_MS = 6 * 3600_000;

/**
 * @param {import('mongodb').Document} game
 * @returns {Date | null}
 */
export function nextSessionOf(game) {
  const at = game.nextSession?.at;
  return at instanceof Date && at.getTime() > Date.now() - ONGOING_MS ? at : null;
}
