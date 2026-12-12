# Palmy Cowboy — Website

Marketplace website for cowboy boots, hats, bootcut jeans, shirts, belts
& more — the web side of the Palmy Cowboy app
([Palmy-Cowboy-App](https://github.com/iimel3952-sketch/Palmy-Cowboy-App)).

**135 files / 20 folders** (2026-12-12 expansion: real code, no filler —
the old single-file page was split into modules and a Marketplace section
with 14 screens was added; the backend was synced to the app's expanded
marketplace API).

## Layout

- `index.html` + `assets/` — the page: hero, size-8 spotlight, catalog
  (17 real store products), outfit builder, fit guide, Marketplace, app preview
- `css/` (13) — tokens, base, topbar, hero, sections, spotlight,
  catalog-controls, cards, builder, fit-guide, phone-preview, footer, marketplace
- `js/data/` (3) — products (real store prices/links, checked Dec 12, 2026),
  categories, locations
- `js/utils/` (11) — money, escapeHtml, filter/search/sort listings,
  priceStats, dealScore, groupBy, validateListing, offerSuggestion, formatDate
- `js/state/` (3) — savedStore (shortlist persisted on device),
  searchHistory, session (dev user id)
- `js/services/` (8) — httpClient + listings, offers, saved, messages,
  notifications, social, discovery services for the backend API
- `js/api.js` — backwards-compatible `window.PalmyCowboyApi` aggregate;
  set `window.PALMY_COWBOY_API_URL` to the deployed backend. If the API is
  unreachable the page still works as a static catalog.
- `js/components/` (12) — productCard, spotlightCard, phoneRow, listingRow,
  priceRow, tagRow, statCard, emptyState, toast, ratingStars, statusBadge,
  productRecord
- `js/screens/` (14) — Marketplace screens: Browse, Categories, Nearby,
  Saved, Sell, Offers, Inbox, Alerts, Sellers, Price guide, Search,
  Dashboard, Safety, Account (see [`docs/SCREENS.md`](docs/SCREENS.md))
- `js/app.js` — bootstrap wiring it all together
- `test/` (4) — frontend tests (utils, data, screens, components)
- **`backend/`** (38) — real marketplace API + DB schema
  (`backend/src/schema.sql`), zero-dependency Node 22+: listings, offers,
  saved, conversations/messages, notifications, reviews, follows,
  search alerts, reports, recommendations, categories, locations, stats,
  price history. Same backend as the app repo, so app + website share one
  marketplace. Auth is an honest placeholder: sign-in returns
  `501 auth_not_configured` until a real provider is connected — see
  [`backend/README.md`](backend/README.md). Payments are not connected
  yet either; accepting an offer only marks a listing reserved.
- `docs/` — [`MARKETPLACE.md`](docs/MARKETPLACE.md), [`SCREENS.md`](docs/SCREENS.md)

## Run locally

```bash
# website (any static server)
npx serve .

# backend (separate terminal)
cd backend && npm run dev   # http://localhost:8787, dev user header on

# tests (from repo root)
npm test                    # 14 frontend tests
npm run test:backend        # 9 backend API tests
```

For live Marketplace data while developing, serve the site, run the
backend, set a dev user id on the Marketplace → Account screen, and point
the page at the API before the service scripts load:
`<script>window.PALMY_COWBOY_API_URL="http://localhost:8787"</script>`.

License: see [LICENSE.md](LICENSE.md) — Palmy Flask LLC, all rights reserved.
