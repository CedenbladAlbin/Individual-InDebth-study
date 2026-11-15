import { json } from '@sveltejs/kit';
import { pingDb } from '$lib/server/db.js';

/**
 * GET /api/health — for the host's health check / uptime monitor. 200 when the database answers.
 * @type {import('./$types').RequestHandler}
 */
export async function GET() {
  try {
    await pingDb();
    return json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return json({ status: 'db-unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
