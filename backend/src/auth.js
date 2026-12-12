'use strict';
/**
 * AUTH — HONEST PLACEHOLDER. Read this before shipping.
 *
 * There is NO real sign-in yet: no passwords, no tokens, no sessions.
 * /api/auth/login and /api/auth/signup return 501 auth_not_configured.
 *
 * So the listings / offers / saved API can be built and tested today,
 * writes accept a development-only header:
 *
 *     X-User-Id: ji            (any short id; a users row is created)
 *     X-User-Name: Ji          (optional display name)
 *
 * That header is NOT authentication — anyone can send any id. It is
 * therefore OFF unless ALLOW_DEV_USER_HEADER=1, and it must stay off
 * on any public deployment.
 *
 * To go live: pick a real provider (e.g. Supabase Auth, Clerk, or
 * Sign in with Apple/Google), verify its token here, and return the
 * matching users row. Nothing else in the API needs to change —
 * every route already goes through getCurrentUser().
 */

function devUser(req) {
  if (process.env.ALLOW_DEV_USER_HEADER !== '1') return null;
  const id = String(req.headers['x-user-id'] || '').trim();
  if (!id || id.length > 64 || !/^[A-Za-z0-9._-]+$/.test(id)) return null;
  const name = String(req.headers['x-user-name'] || id).trim().slice(0, 80) || id;
  return { id, display_name: name, dev: true };
}

/** Returns {id, display_name} or null. Ensures the users row exists. */
function getCurrentUser(req, db) {
  const user = devUser(req);
  if (!user) return null;
  db.prepare(
    `INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET display_name = excluded.display_name`
  ).run(user.id, user.display_name, new Date().toISOString());
  return user;
}

const AUTH_NOT_CONFIGURED = {
  error: 'auth_not_configured',
  message:
    'Real sign-in is not connected yet. Connect an auth provider ' +
    '(Supabase Auth / Clerk / Sign in with Apple) in backend/src/auth.js. ' +
    'For local development only, set ALLOW_DEV_USER_HEADER=1 and send X-User-Id.',
};

module.exports = { getCurrentUser, AUTH_NOT_CONFIGURED };
