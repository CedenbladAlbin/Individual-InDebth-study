/** Dates are written the European way everywhere, whatever the browser is set to: 24-hour clock, weeks from Monday. */
export const LOCALE = 'en-GB';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const two = (n: number) => String(n).padStart(2, '0');

/** A local date as YYYY-MM-DD */
export const dayKey = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** The local clock as HH:MM */
export const clock = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;

/** The weeks to show for a month ("YYYY-MM"), Monday to Sunday, with the neighbouring days filled in */
export function monthWeeks(month: string): string[][] {
  const [y, m] = month.split('-').map(Number);
  const before = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((before + days) / 7) }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => new Date(Date.UTC(y, m - 1, 1 - before + w * 7 + d)).toISOString().slice(0, 10))
  );
}

/** The month before or after, as "YYYY-MM" */
export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}

/** "Sat 19 Dec 2026" for a YYYY-MM-DD date */
export const dayLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(',', '');
