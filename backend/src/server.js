'use strict';
/**
 * Palmy Cowboy API — zero dependencies, Node 22+ (node:http + node:sqlite).
 * Shared by the Expo app and the website so both see the same listings,
 * offers and saved items.
 *
 *   GET    /health
 *   GET    /api/listings?category=Boots&q=size%208&sort=low|high|new&status=active
 *   GET    /api/listings/:id
 *   POST   /api/listings                 (user required)
 *   PATCH  /api/listings/:id             (owner only)
 *   DELETE /api/listings/:id             (owner only)
 *   POST   /api/listings/:id/offers      {amount, message?}   (user required)
 *   GET    /api/offers                   sent + received for current user
 *   PATCH  /api/offers/:id               {status: accepted|declined|withdrawn}
 *   GET    /api/saved                    current user's saved listings
 *   POST   /api/saved/:listingId
 *   DELETE /api/saved/:listingId
 *   GET    /api/auth/me                  501 until real auth is connected
 *   POST   /api/auth/login|signup        501 until real auth is connected
 *
 * Prices in requests are dollars (number); responses include both
 * price_cents (exact) and price (dollars). See src/auth.js for the
 * honest auth placeholder and the dev-only X-User-Id header.
 */
const http = require('node:http');
const crypto = require('node:crypto');
const { openDb } = require('./db');
const { getCurrentUser, AUTH_NOT_CONFIGURED } = require('./auth');

const CATEGORIES = ['Boots', 'Hats', 'Bootcut Jeans', 'Shirts', 'Belts', 'More'];
const CONDITIONS = ['New', 'Like New', 'Good', 'Worn'];
const STATUSES = ['active', 'reserved', 'sold'];
const now = () => new Date().toISOString();
const id = (prefix) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`;

function listingOut(row) {
  if (!row) return null;
  return { ...row, price: row.price_cents / 100, is_demo: !!row.is_demo };
}
function offerOut(row) {
  return { ...row, amount: row.amount_cents / 100 };
}
function toCents(dollars) {
  const n = Number(dollars);
  if (!Number.isFinite(n) || n <= 0 || n > 1000000) return null;
  return Math.round(n * 100);
}
function cleanText(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function createServer(db) {
  const send = (res, status, body) => {
    const data = JSON.stringify(body);
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': process.env.CORS_ORIGIN || '*',
      'Access-Control-Allow-Headers': 'Content-Type, X-User-Id, X-User-Name, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    });
    res.end(data);
  };
  const fail = (res, status, error, message) => send(res, status, { error, message });

  function readBody(req) {
    return new Promise((resolve) => {
      let raw = '';
      req.on('data', (chunk) => { raw += chunk; if (raw.length > 1e6) req.destroy(); });
      req.on('end', () => {
        try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve(null); }
      });
    });
  }

  const getListing = (listingId) =>
    db.prepare(
      `SELECT l.*, u.display_name AS seller_name FROM listings l
       JOIN users u ON u.id = l.seller_id WHERE l.id = ?`
    ).get(listingId);

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const parts = url.pathname.split('/').filter(Boolean);
    const method = req.method;
    if (method === 'OPTIONS') return send(res, 204, {});

    try {
      if (url.pathname === '/health') {
        return send(res, 200, { ok: true, service: 'palmy-cowboy-api', auth: 'placeholder' });
      }

      // ---- auth (honest placeholder) ----
      if (parts[0] === 'api' && parts[1] === 'auth') {
        const user = getCurrentUser(req, db);
        if (parts[2] === 'me' && method === 'GET' && user) {
          return send(res, 200, { user, dev_placeholder: true });
        }
        return send(res, 501, AUTH_NOT_CONFIGURED);
      }

      // ---- listings ----
      if (parts[0] === 'api' && parts[1] === 'listings' && !parts[2]) {
        if (method === 'GET') {
          const where = [], args = [];
          const category = url.searchParams.get('category');
          const q = cleanText(url.searchParams.get('q') || '', 100);
          const status = url.searchParams.get('status') || 'active';
          if (category && category !== 'All') {
            if (!CATEGORIES.includes(category)) return fail(res, 400, 'bad_category', `category must be one of: ${CATEGORIES.join(', ')}`);
            where.push('l.category = ?'); args.push(category);
          }
          if (status !== 'all') {
            if (!STATUSES.includes(status)) return fail(res, 400, 'bad_status', `status must be one of: ${STATUSES.join(', ')}, all`);
            where.push('l.status = ?'); args.push(status);
          }
          if (q) {
            where.push('(l.title LIKE ? OR l.category LIKE ? OR l.size LIKE ? OR l.location LIKE ?)');
            const like = `%${q}%`; args.push(like, like, like, like);
          }
          const sort = { low: 'l.price_cents ASC', high: 'l.price_cents DESC' }[url.searchParams.get('sort')] || 'l.created_at DESC';
          const rows = db.prepare(
            `SELECT l.*, u.display_name AS seller_name FROM listings l
             JOIN users u ON u.id = l.seller_id
             ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
             ORDER BY ${sort} LIMIT 200`
          ).all(...args);
          return send(res, 200, { listings: rows.map(listingOut) });
        }
        if (method === 'POST') {
          const user = getCurrentUser(req, db);
          if (!user) return send(res, 401, AUTH_NOT_CONFIGURED);
          const body = await readBody(req);
          if (!body) return fail(res, 400, 'bad_json', 'Request body must be JSON.');
          const title = cleanText(body.title, 120);
          const priceCents = toCents(body.price);
          if (!title) return fail(res, 400, 'missing_title', 'title is required.');
          if (!CATEGORIES.includes(body.category)) return fail(res, 400, 'bad_category', `category must be one of: ${CATEGORIES.join(', ')}`);
          if (!priceCents) return fail(res, 400, 'bad_price', 'price must be a positive dollar amount.');
          const condition = CONDITIONS.includes(body.condition) ? body.condition : 'Good';
          const listingId = id('lst');
          db.prepare(
            `INSERT INTO listings (id, seller_id, title, category, price_cents, size, condition,
               location, description, image_url, status, is_demo, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)`
          ).run(listingId, user.id, title, body.category, priceCents,
            cleanText(body.size, 40), condition, cleanText(body.location, 80),
            cleanText(body.description, 2000), cleanText(body.image_url, 500) || null, now(), now());
          return send(res, 201, { listing: listingOut(getListing(listingId)) });
        }
      }

      if (parts[0] === 'api' && parts[1] === 'listings' && parts[2] && !parts[3]) {
        const listing = getListing(parts[2]);
        if (method === 'GET') {
          if (!listing) return fail(res, 404, 'not_found', 'Listing not found.');
          return send(res, 200, { listing: listingOut(listing) });
        }
        const user = getCurrentUser(req, db);
        if (!user) return send(res, 401, AUTH_NOT_CONFIGURED);
        if (!listing) return fail(res, 404, 'not_found', 'Listing not found.');
        if (listing.seller_id !== user.id) return fail(res, 403, 'not_owner', 'Only the seller can change this listing.');
        if (method === 'DELETE') {
          db.prepare('DELETE FROM listings WHERE id = ?').run(parts[2]);
          return send(res, 200, { deleted: parts[2] });
        }
        if (method === 'PATCH') {
          const body = await readBody(req);
          if (!body) return fail(res, 400, 'bad_json', 'Request body must be JSON.');
          const sets = [], args = [];
          if (body.title !== undefined) { const t = cleanText(body.title, 120); if (!t) return fail(res, 400, 'missing_title', 'title cannot be empty.'); sets.push('title = ?'); args.push(t); }
          if (body.price !== undefined) { const c = toCents(body.price); if (!c) return fail(res, 400, 'bad_price', 'price must be a positive dollar amount.'); sets.push('price_cents = ?'); args.push(c); }
          if (body.status !== undefined) { if (!STATUSES.includes(body.status)) return fail(res, 400, 'bad_status', `status must be one of: ${STATUSES.join(', ')}`); sets.push('status = ?'); args.push(body.status); }
          if (body.description !== undefined) { sets.push('description = ?'); args.push(cleanText(body.description, 2000)); }
          if (body.location !== undefined) { sets.push('location = ?'); args.push(cleanText(body.location, 80)); }
          if (body.size !== undefined) { sets.push('size = ?'); args.push(cleanText(body.size, 40)); }
          if (!sets.length) return fail(res, 400, 'nothing_to_update', 'Send title, price, status, description, location or size.');
          sets.push('updated_at = ?'); args.push(now(), parts[2]);
          db.prepare(`UPDATE listings SET ${sets.join(', ')} WHERE id = ?`).run(...args);
          return send(res, 200, { listing: listingOut(getListing(parts[2])) });
        }
      }

      // ---- offers ----
      if (parts[0] === 'api' && parts[1] === 'listings' && parts[2] && parts[3] === 'offers' && method === 'POST') {
        const user = getCurrentUser(req, db);
        if (!user) return send(res, 401, AUTH_NOT_CONFIGURED);
        const listing = getListing(parts[2]);
        if (!listing) return fail(res, 404, 'not_found', 'Listing not found.');
        if (listing.seller_id === user.id) return fail(res, 400, 'own_listing', 'You cannot make an offer on your own listing.');
        if (listing.status !== 'active') return fail(res, 409, 'not_active', 'This listing is no longer active.');
        const body = await readBody(req);
        if (!body) return fail(res, 400, 'bad_json', 'Request body must be JSON.');
        const amountCents = toCents(body.amount);
        if (!amountCents) return fail(res, 400, 'bad_amount', 'amount must be a positive dollar amount.');
        const offerId = id('off');
        db.prepare(
          `INSERT INTO offers (id, listing_id, buyer_id, amount_cents, message, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`
        ).run(offerId, parts[2], user.id, amountCents, cleanText(body.message, 500), now(), now());
        const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(offerId);
        return send(res, 201, { offer: offerOut(offer) });
      }

      if (parts[0] === 'api' && parts[1] === 'offers' && !parts[2] && method === 'GET') {
        const user = getCurrentUser(req, db);
        if (!user) return send(res, 401, AUTH_NOT_CONFIGURED);
        const sent = db.prepare(
          `SELECT o.*, l.title AS listing_title FROM offers o JOIN listings l ON l.id = o.listing_id
           WHERE o.buyer_id = ? ORDER BY o.created_at DESC`
        ).all(user.id);
        const received = db.prepare(
          `SELECT o.*, l.title AS listing_title, u.display_name AS buyer_name
           FROM offers o JOIN listings l ON l.id = o.listing_id JOIN users u ON u.id = o.buyer_id
           WHERE l.seller_id = ? ORDER BY o.created_at DESC`
        ).all(user.id);
        return send(res, 200, { sent: sent.map(offerOut), received: received.map(offerOut) });
      }

      if (parts[0] === 'api' && parts[1] === 'offers' && parts[2] && method === 'PATCH') {
        const user = getCurrentUser(req, db);
        if (!user) return send(res, 401, AUTH_NOT_CONFIGURED);
        const offer = db.prepare(
          `SELECT o.*, l.seller_id FROM offers o JOIN listings l ON l.id = o.listing_id WHERE o.id = ?`
        ).get(parts[2]);
        if (!offer) return fail(res, 404, 'not_found', 'Offer not found.');
        const body = await readBody(req);
        const next = body && body.status;
        if (!['accepted', 'declined', 'withdrawn'].includes(next)) {
          return fail(res, 400, 'bad_status', 'status must be accepted, declined or withdrawn.');
        }
        if (offer.status !== 'pending') return fail(res, 409, 'already_decided', `Offer is already ${offer.status}.`);
        if ((next === 'accepted' || next === 'declined') && offer.seller_id !== user.id) {
          return fail(res, 403, 'not_seller', 'Only the seller can accept or decline an offer.');
        }
        if (next === 'withdrawn' && offer.buyer_id !== user.id) {
          return fail(res, 403, 'not_buyer', 'Only the buyer can withdraw an offer.');
        }
        db.prepare('UPDATE offers SET status = ?, updated_at = ? WHERE id = ?').run(next, now(), parts[2]);
        if (next === 'accepted') {
          db.prepare("UPDATE listings SET status = 'reserved', updated_at = ? WHERE id = ?").run(now(), offer.listing_id);
        }
        const updated = db.prepare('SELECT * FROM offers WHERE id = ?').get(parts[2]);
        return send(res, 200, { offer: offerOut(updated) });
      }

      // ---- saved ----
      if (parts[0] === 'api' && parts[1] === 'saved' && !parts[2] && method === 'GET') {
        const user = getCurrentUser(req, db);
        if (!user) return send(res, 401, AUTH_NOT_CONFIGURED);
        const rows = db.prepare(
          `SELECT l.*, u.display_name AS seller_name, s.created_at AS saved_at
           FROM saved_listings s JOIN listings l ON l.id = s.listing_id
           JOIN users u ON u.id = l.seller_id
           WHERE s.user_id = ? ORDER BY s.created_at DESC`
        ).all(user.id);
        return send(res, 200, { saved: rows.map(listingOut) });
      }

      if (parts[0] === 'api' && parts[1] === 'saved' && parts[2]) {
        const user = getCurrentUser(req, db);
        if (!user) return send(res, 401, AUTH_NOT_CONFIGURED);
        if (method === 'POST') {
          if (!getListing(parts[2])) return fail(res, 404, 'not_found', 'Listing not found.');
          db.prepare('INSERT OR IGNORE INTO saved_listings (user_id, listing_id, created_at) VALUES (?, ?, ?)')
            .run(user.id, parts[2], now());
          return send(res, 200, { saved: parts[2] });
        }
        if (method === 'DELETE') {
          db.prepare('DELETE FROM saved_listings WHERE user_id = ? AND listing_id = ?').run(user.id, parts[2]);
          return send(res, 200, { unsaved: parts[2] });
        }
      }

      return fail(res, 404, 'not_found', 'Route not found. See backend/README.md.');
    } catch (err) {
      console.error(err);
      return fail(res, 500, 'server_error', 'Something went wrong on the server.');
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 8787);
  const db = openDb();
  createServer(db).listen(port, () => {
    console.log(`Palmy Cowboy API on http://localhost:${port}  (auth: placeholder, dev header ${process.env.ALLOW_DEV_USER_HEADER === '1' ? 'ON' : 'off'})`);
  });
}

module.exports = { createServer };
