# Palmy Cowboy — Backend

Real API for **listings, offers and saved items**, shared by the Palmy
Cowboy app and website so both see the same marketplace.

- **Zero dependencies** — Node 22+ built-ins only (`node:http`, `node:sqlite`)
- Database schema: [`src/schema.sql`](src/schema.sql) — `users`, `listings`,
  `offers`, `saved_listings` (money as integer cents, demo rows flagged)
- Server: [`src/server.js`](src/server.js) · DB/seed: [`src/db.js`](src/db.js)

## Run it

```bash
cd backend
npm run dev     # local dev: ALLOW_DEV_USER_HEADER=1, port 8787
npm test        # API tests (listings, offers, saved, auth placeholder)
```

## Auth — honest placeholder ⚠️

**Real sign-in is not connected yet.** `POST /api/auth/login` and
`/api/auth/signup` return `501 auth_not_configured` — there are no fake
accounts. For local development only, `ALLOW_DEV_USER_HEADER=1` lets
writes send `X-User-Id: ji` (anyone can send any id, so keep it **off**
in public). To go live, connect a real provider (Supabase Auth, Clerk,
Sign in with Apple/Google) in [`src/auth.js`](src/auth.js) — every route
already goes through `getCurrentUser()`, so nothing else changes.
Payments are likewise not connected yet; accepting an offer only marks
the listing `reserved`.

## API

| Method | Route | Notes |
|---|---|---|
| GET | `/health` | `{ok, service, auth:"placeholder"}` |
| GET | `/api/listings?category=Boots&q=size%208&sort=low\|high\|new&status=active` | public |
| GET | `/api/listings/:id` | public |
| POST | `/api/listings` | user required; `{title, category, price, size, condition, location, description}` |
| PATCH | `/api/listings/:id` | owner only; title/price/status/description/location/size |
| DELETE | `/api/listings/:id` | owner only |
| POST | `/api/listings/:id/offers` | `{amount, message?}` — not on your own listing |
| GET | `/api/offers` | `{sent, received}` for current user |
| PATCH | `/api/offers/:id` | `{status:"accepted"\|"declined"\|"withdrawn"}`; accept ⇒ listing `reserved` |
| GET | `/api/saved` | current user's saved listings |
| POST / DELETE | `/api/saved/:listingId` | save / unsave |
| GET | `/api/auth/me` | dev user, else 501 |
| POST | `/api/auth/login` · `/api/auth/signup` | **501 until real auth** |

Prices in requests are dollars; responses carry `price` (dollars) and
`price_cents` (exact). Categories: Boots, Hats, Bootcut Jeans, Shirts,
Belts, More. Demo seed listings have `is_demo: true` (`SEED_DEMO=0` skips).

```bash
curl localhost:8787/api/listings?category=Boots
curl -X POST localhost:8787/api/listings -H 'X-User-Id: ji' \
  -H 'Content-Type: application/json' \
  -d '{"title":"Ariat square toe boots","category":"Boots","price":120,"size":"8"}'
```

## Deploy notes

Any Node 22+ host works (`npm start`, set `PORT`). The SQLite file lives
at `DATABASE_PATH` — put it on a persistent disk, or swap `src/db.js`
for Postgres/Supabase when traffic needs it; the schema ports directly.
Set `CORS_ORIGIN` to your website domain in production.
