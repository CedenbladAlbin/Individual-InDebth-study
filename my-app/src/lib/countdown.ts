import { LOCALE } from './calendar.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** "3 d 4 h", "5 h 12 min"; with seconds during the last day if wanted. "now" once the time has come. */
export function timeLeft(at: string, now: number, seconds = false): string {
  const ms = new Date(at).getTime() - now;
  if (ms <= 0) return 'now';
  if (ms >= DAY) return `${Math.floor(ms / DAY)} d ${Math.floor((ms % DAY) / HOUR)} h`;
  const h = Math.floor(ms / HOUR);
  const m = Math.floor((ms % HOUR) / MIN);
  const s = Math.floor((ms % MIN) / 1000);
  if (seconds) return [h && `${h} h`, (h || m) && `${m} min`, `${s} s`].filter(Boolean).join(' ');
  return h ? `${h} h ${m} min` : `${Math.max(1, m)} min`;
}

/** "Sat 20 Dec, 18:00" in the reader's own time zone */
export const sessionLabel = (at: string) =>
  new Date(at).toLocaleString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
