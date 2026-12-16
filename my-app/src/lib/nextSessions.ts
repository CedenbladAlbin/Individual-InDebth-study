import { readable, writable } from 'svelte/store';
import { api } from '$lib/api';

export type NextSession = { gameId: string; name: string; isDm: boolean; at: string };

/** Planned sessions in all of the user's campaigns, soonest first. Shown in the top bar and on My games. */
export const nextSessions = writable<NextSession[]>([]);

/** The time, once a second, shared by every countdown on the page */
export const now = readable(Date.now(), (set) => {
  if (typeof window === 'undefined') return;
  set(Date.now());
  const timer = setInterval(() => set(Date.now()), 1000);
  return () => clearInterval(timer);
});

let loadedAt = 0;
export async function refreshNextSessions(force = false) {
  if (!force && Date.now() - loadedAt < 30_000) return;
  loadedAt = Date.now();
  try {
    const res = await api('/api/next-sessions');
    if (res.ok) nextSessions.set(await res.json());
  } catch {
    // The countdown is an extra; try again at the next page
    loadedAt = 0;
  }
}
