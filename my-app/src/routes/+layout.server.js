/** Every page knows who is signed in (set from the session cookie in hooks.server.js) */
/** @type {import('./$types').LayoutServerLoad} */
export function load({ locals }) {
  return { user: locals.user };
}
