/** The `next` address to open after signing in, or null unless it stays on this site. */
export function safeNext(url: URL): string | null {
  const next = url.searchParams.get('next');
  if (!next || !next.startsWith('/')) return null;
  try {
    const target = new URL(next, url.origin);
    return target.origin === url.origin ? target.pathname + target.search : null;
  } catch {
    return null;
  }
}
