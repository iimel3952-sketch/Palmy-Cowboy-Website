'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
process.env.ALLOW_DEV_USER_HEADER = '1';
const { openDb } = require('../src/db');
const { createServer } = require('../src/server');

let server, base;
const as = (user) => ({ 'Content-Type': 'application/json', 'X-User-Id': user, 'X-User-Name': user });

before(async () => {
  server = createServer(openDb(':memory:'));
  await new Promise((r) => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('health + demo listings are seeded and flagged', async () => {
  const health = await (await fetch(`${base}/health`)).json();
  assert.equal(health.ok, true);
  const { listings } = await (await fetch(`${base}/api/listings?category=Boots`)).json();
  assert.ok(listings.length >= 1);
  assert.equal(listings[0].is_demo, true);
  assert.equal(typeof listings[0].price, 'number');
});

test('auth is an honest 501 placeholder, writes need a user', async () => {
  const login = await fetch(`${base}/api/auth/login`, { method: 'POST' });
  assert.equal(login.status, 501);
  assert.equal((await login.json()).error, 'auth_not_configured');
  const noUser = await fetch(`${base}/api/listings`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'X', category: 'Boots', price: 10 }),
  });
  assert.equal(noUser.status, 401);
});

test('listing -> offer -> accept reserves it; saved works', async () => {
  const created = await fetch(`${base}/api/listings`, {
    method: 'POST', headers: as('ji'),
    body: JSON.stringify({ title: 'Ariat square toe boots', category: 'Boots', price: 120, size: '8', condition: 'Like New', location: 'Gulf Breeze, FL' }),
  });
  assert.equal(created.status, 201);
  const { listing } = await created.json();
  assert.equal(listing.price_cents, 12000);
  assert.equal(listing.is_demo, false);

  const saved = await fetch(`${base}/api/saved/${listing.id}`, { method: 'POST', headers: as('buyer1') });
  assert.equal(saved.status, 200);
  const mine = await (await fetch(`${base}/api/saved`, { headers: as('buyer1') })).json();
  assert.equal(mine.saved[0].id, listing.id);

  const offerRes = await fetch(`${base}/api/listings/${listing.id}/offers`, {
    method: 'POST', headers: as('buyer1'), body: JSON.stringify({ amount: 100, message: 'Cash today?' }),
  });
  assert.equal(offerRes.status, 201);
  const { offer } = await offerRes.json();
  assert.equal(offer.amount_cents, 10000);

  const ownOffer = await fetch(`${base}/api/listings/${listing.id}/offers`, {
    method: 'POST', headers: as('ji'), body: JSON.stringify({ amount: 1 }),
  });
  assert.equal(ownOffer.status, 400);

  const received = await (await fetch(`${base}/api/offers`, { headers: as('ji') })).json();
  assert.equal(received.received.length, 1);

  const accept = await fetch(`${base}/api/offers/${offer.id}`, {
    method: 'PATCH', headers: as('ji'), body: JSON.stringify({ status: 'accepted' }),
  });
  assert.equal(accept.status, 200);
  const afterAccept = await (await fetch(`${base}/api/listings/${listing.id}`)).json();
  assert.equal(afterAccept.listing.status, 'reserved');

  const unsave = await fetch(`${base}/api/saved/${listing.id}`, { method: 'DELETE', headers: as('buyer1') });
  assert.equal(unsave.status, 200);
});
