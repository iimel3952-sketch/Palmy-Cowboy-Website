'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite'); // built into Node 22+

const DEMO_SELLER = { id: 'demo-seller', display_name: 'Demo seller' };
const DEMO_LISTINGS = [
  ['demo-1', 'Square Toe Western Boots', 'Boots', 14500, '8', 'Like New', 'Gulf Breeze, FL', 'Sample listing. Replace with your real boots, photos and price.'],
  ['demo-2', 'Black Felt Cowboy Hat', 'Hats', 8500, '7 1/4', 'Good', 'Santa Rosa County, FL', 'Sample listing. Add your real hat from the Sell tab.'],
  ['demo-3', 'Bootcut Jeans — Dark Wash', 'Bootcut Jeans', 5500, '32x32', 'New', 'Gulf Breeze, FL', 'Sample listing. Bootcut fit made to go over boots.'],
  ['demo-4', 'Pearl Snap Western Shirt', 'Shirts', 4000, 'M', 'Like New', 'Pensacola, FL', 'Sample listing.'],
  ['demo-5', 'Tooled Leather Belt', 'Belts', 3500, '34', 'Good', 'Milton, FL', 'Sample listing.'],
  ['demo-6', 'Straw Cowboy Hat', 'Hats', 4500, 'L', 'New', 'Navarre, FL', 'Sample listing.'],
];

function openDb(dbPath) {
  const file = dbPath || process.env.DATABASE_PATH || path.join(__dirname, '..', 'data', 'palmy-cowboy.db');
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  seedDemo(db);
  return db;
}

/** Demo rows only, clearly flagged is_demo=1. Set SEED_DEMO=0 to skip. */
function seedDemo(db) {
  if (process.env.SEED_DEMO === '0') return;
  const now = new Date().toISOString();
  db.prepare('INSERT OR IGNORE INTO users (id, display_name, created_at) VALUES (?, ?, ?)')
    .run(DEMO_SELLER.id, DEMO_SELLER.display_name, now);
  const insert = db.prepare(
    `INSERT OR IGNORE INTO listings
       (id, seller_id, title, category, price_cents, size, condition, location,
        description, status, is_demo, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?, ?)`
  );
  for (const [id, title, category, cents, size, condition, location, description] of DEMO_LISTINGS) {
    insert.run(id, DEMO_SELLER.id, title, category, cents, size, condition, location, description, now, now);
  }
}

module.exports = { openDb };
