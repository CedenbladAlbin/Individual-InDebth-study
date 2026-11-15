/**
 * fetch() for the app's own API. The browser sends the httpOnly session cookie
 * automatically; when the session has expired the user is sent to the login page.
 */
export async function api(path: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(path, { ...options, headers, credentials: 'same-origin' });
  if (res.status === 401 && typeof window !== 'undefined') {
    const next = encodeURIComponent(location.pathname + location.search);
    window.location.href = `/login?expired=1&next=${next}`;
  }
  return res;
}

/** End the session and go to the start page */
export async function signOut() {
  try {
    await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
  } finally {
    window.location.href = '/';
  }
}

// Older versions kept the token in localStorage; remove it so nothing readable is left behind
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('token');
  } catch {
    // ignore
  }
}
