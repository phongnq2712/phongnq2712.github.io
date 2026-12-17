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

- [src/App.vue](src/App.vue) is the only shell: a hand-rolled tab bar driven by `currentTab` in `data()`. There is no vue-router. Adding a tab means adding an entry to the `TABS` array (id, label, hero title/subtitle, icon path) and registering the component in `App.vue`.
- Tabs are self-contained components in [src/components/](src/components/): `WeatherWidget`, `CurrencyConverter`, `TechNotes`. `App.vue` renders the active one via `<component :is>` inside `keep-alive`, so tab ids in `TABS` must equal component names.
- [src/supabase.js](src/supabase.js) exports the Supabase client from `VUE_APP_SUPABASE_URL` and `VUE_APP_SUPABASE_KEY` (Vue CLI only exposes `VUE_APP_` vars; locally they come from the untracked `.env.local`).
- [src/auth.js](src/auth.js) is the shared reactive login state (`auth.session`, `auth.isAdmin`, `auth.ready`). Login/sign-up UI is `LoginModal.vue`, opened from the navbar. Components must wait for `auth.ready` before deciding what to load.
- Two roles, both enforced by Supabase RLS (the UI checks are only for display): **admin** (row in `admins`, checked via the `is_admin()` RPC) can write `notes`; any logged-in **member** manages their own rows in `user_cities` (Weather). Guests see a hardcoded default city list. Schema and policies: `supabase/notes.sql`, then `supabase/accounts.sql`. These are run by hand in the Supabase SQL Editor and are not applied by deploys.
- Styling: shared tokens (`--accent`, `--surface`, ...) and base element styles in [src/assets/styles.css](src/assets/styles.css); everything else is scoped in each component.

## Deployment

Pushing to `main` triggers [.github/workflows/deploy.yml](.github/workflows/deploy.yml). It runs `npm install` and `npm run build` on Node 18, then publishes `dist/` to the `gh-pages` branch with `peaceiris/actions-gh-pages`. The Supabase vars are injected at build time from the repo secrets `VUE_APP_SUPABASE_URL` and `VUE_APP_SUPABASE_KEY`. Anything pushed to `main` goes live, so a push is effectively a release.

## Gotchas

- Weather uses the OpenWeatherMap `q=City,CC` lookup; it is also used to validate a city before saving it.
- Note content is Markdown from Supabase rendered with `v-html`; keep it passing through DOMPurify. `marked` is pinned to 4.x because newer versions fail to compile with this Vue CLI Babel setup.
- The OpenWeatherMap and exchangerate-api keys are hardcoded in `WeatherWidget.vue` and `CurrencyConverter.vue`, unlike the Supabase config.
