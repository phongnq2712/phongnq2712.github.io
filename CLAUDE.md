# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm install` — install dependencies
- `npm run serve` — dev server with hot reload (Vue CLI)
- `npm run build` — production build into `dist/`
- `npm run lint` — ESLint (`vue3-essential` + `eslint:recommended`, configured in `package.json`)
- `npm run deploy` — manual publish of `dist/` via `gh-pages` (normally unnecessary, see Deployment)

There is no test suite.

## Architecture

Single-page Vue 3 app (Options API, Vue CLI 5 / webpack, not Vite) published as a GitHub Pages user site (`phongnq2712.github.io`).

- [src/App.vue](src/App.vue) is the only shell: a hand-rolled tab bar driven by `currentTab` in `data()`. There is no vue-router: each tab has a real path (`/`, `/gold`, `/daily`, `/news`, `/notes`) handled with `history.pushState` + a `popstate` listener, and the nav items are real `<a href>` links. Adding a tab means adding an entry to the `TABS` array (id, path, label, hero title/subtitle, icon path) and registering the component in `App.vue`. The Notes tab keeps its category in the URL hash (`/notes#magento`, see `applyHash`/`selectTab` in `TechNotes.vue`); ignore other hashes, because Supabase puts auth tokens in the hash on email-confirm redirects.
- Tabs are self-contained components in [src/components/](src/components/): `WeatherWidget`, `GoldPrice`, `DailyNews`, `TechNews`, `TechNotes`. `App.vue` renders the active one via `<component :is>` inside `keep-alive`, so tab ids in `TABS` must equal component names.
- [src/supabase.js](src/supabase.js) exports the Supabase client from `VUE_APP_SUPABASE_URL` and `VUE_APP_SUPABASE_KEY` (Vue CLI only exposes `VUE_APP_` vars; locally they come from the untracked `.env.local`).
- [src/auth.js](src/auth.js) is the shared reactive login state (`auth.session`, `auth.isAdmin`, `auth.ready`). Login/sign-up UI is `LoginModal.vue`, opened from the navbar. Components must wait for `auth.ready` before deciding what to load.
- Two roles, both enforced by Supabase RLS (the UI checks are only for display): **admin** (row in `admins`, checked via the `is_admin()` RPC) can write `notes`; any logged-in **member** manages their own rows in `user_cities` (Weather). Guests see a hardcoded default city list. Schema and policies: `supabase/notes.sql`, `supabase/accounts.sql`, `supabase/notes-tags.sql`, then `supabase/notes-visibility.sql`. These are run by hand in the Supabase SQL Editor and are not applied by deploys.
- Styling: shared tokens and base element styles live in [src/assets/styles.css](src/assets/styles.css); everything else is scoped in each component. Colors must come from the tokens (`var(--surface)`, `var(--popover)`, `var(--on-accent)`, ...), never hardcoded, because there are two themes: dark (default) and `:root[data-theme="light"]`. [src/theme.js](src/theme.js) toggles and persists it, and an inline script in `public/index.html` applies it before first paint.
- Weather: temperatures are kept in °C and converted on display ([src/units.js](src/units.js), unit saved in localStorage). Each card gets a `cond-*` class from the OpenWeatherMap icon code; the rain/snow/sun effects are CSS-only in `WeatherWidget.vue`. Clicking a card opens `ForecastModal.vue` (5 days, computed from the 3-hourly API data in the city's own time zone). City autocomplete uses Open-Meteo's free geocoder, because OpenWeatherMap's geocoder only matches full names.
- Notes: Markdown is rendered by `marked` with a custom code renderer (highlight.js with a hand-picked language list, plus a Copy button handled by event delegation on `.note-body`). Tags live in `notes.tags` (`supabase/notes-tags.sql`); the UI only sends `tags` once the column exists. Admins can hide a note (`notes.enabled = false`): the select policy only returns enabled rows, and admins see all rows through the `admins can write` policy, so `TechNotes` reloads notes whenever `auth.isAdmin` changes. Note tabs are derived from the categories of the notes a user can see (plus the defaults), so a tab disappears when its last note is deleted or hidden.
- Tech news (`TechNews.vue`): fetched in the browser from keyless, CORS-enabled APIs (dev.to articles by tag, and Hacker News stories via the Algolia search API). The page groups the last 7 days by day and caches them in localStorage for an hour. dev.to rate-limits bursts ("Retry later"), so its requests run one at a time. Algolia prefix-matches ("java" finds "JavaScript"), so Hacker News titles are filtered again with each topic's `match` regex. The topic is kept in the URL hash (`/news#kafka`); bump `CACHE_KEY` when `TOPICS` changes. The Kafka topic also renders `KafkaGuide.vue` (static teaching content, SVG diagrams, a quiz) with the interactive `KafkaSimulator.vue`.
- Gold price (`GoldPrice.vue`): keyless, CORS-enabled sources. The headline is spot XAU from gold-api.com (polled every 30 s); its history endpoint needs a key, so the chart uses PAXG/USD candles from Kraken's OHLC API, kept live by Kraken's public websocket (`wss://ws.kraken.com/v2`, ticker channel). The websocket and polling only run while the tab is active (keep-alive `activated`/`deactivated`). VND uses open.er-api.com. The charts are hand-rolled SVG (no chart library). `GoldForecast.vue` shows the trend (50/200-day averages, RSI, returns) and a projection for 7 and 30 days: a linear fit of log daily closes over 90 days plus an 80% band from daily volatility. It is labeled as arithmetic on past prices, not advice; keep it that way. `CurrencyConverter.vue` (bottom of the Gold tab) converts between any open.er-api.com currency plus XAU (from the live spot price); `GoldPrice` loads the rates once and passes them in.
- Daily news (`DailyNews.vue`): Vietnam first (Vietnamese or English feeds), then world. Most news sites send no CORS headers, so the browser cannot read their RSS: `scripts/fetch-news.mjs` (`npm run news`) fetches the feeds in Node and writes `public/news.json` (gitignored), which the build copies into `dist/`. Run it once locally before `npm run serve`. Feeds are listed in `FEEDS` in that script.

## Deployment

Pushing to `main` triggers [.github/workflows/deploy.yml](.github/workflows/deploy.yml). It also runs every hour on a schedule (and on demand via workflow_dispatch) so Daily news stays fresh; GitHub disables scheduled workflows after 60 days without repo activity. It runs `npm install`, `npm run news` and `npm run build` on Node 18, then publishes `dist/` to the `gh-pages` branch with `peaceiris/actions-gh-pages`. The Supabase vars are injected at build time from the repo secrets `VUE_APP_SUPABASE_URL` and `VUE_APP_SUPABASE_KEY`. GitHub Pages cannot rewrite URLs, so the workflow copies `dist/index.html` to `dist/404.html`; that is what makes direct visits to `/notes` load the app. Sign-up confirmation emails return to `window.location.origin` (`emailRedirectTo` in `auth.js`), which must also be listed in Supabase Authentication > URL Configuration (Site URL and Redirect URLs). Anything pushed to `main` goes live, so a push is effectively a release.

## Gotchas

- Weather uses the OpenWeatherMap `q=City,CC` lookup; it is also used to validate a city before saving it.
- Note content is Markdown from Supabase rendered with `v-html`; keep it passing through DOMPurify. `marked` is pinned to 4.x because newer versions fail to compile with this Vue CLI Babel setup.
- The OpenWeatherMap key is hardcoded in `WeatherWidget.vue`, unlike the Supabase config.
