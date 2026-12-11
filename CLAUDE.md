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

- [src/App.vue](src/App.vue) is the only shell: a hand-rolled tab bar driven by `currentTab` in `data()`. There is no vue-router. Adding a tab means adding a tab `<div>`, a `v-if` component line, and registering the component in `App.vue`.
- Tabs are self-contained components in [src/components/](src/components/): `WeatherWidget`, `CurrencyConverter`, `TechNotes`. Each fetches its own data (OpenWeatherMap and exchangerate-api via `fetch`; `TechNotes` reads and writes the Supabase `notes` table, with schema, RLS policies and seed data in `supabase/notes.sql`).
- Most styling is in the global [src/assets/styles.css](src/assets/styles.css); `TechNotes.vue` also has its own scoped styles. Remove a component's global CSS when deleting the component.
- [src/supabase.js](src/supabase.js) exports a Supabase client configured from `VUE_APP_SUPABASE_URL` and `VUE_APP_SUPABASE_KEY`. Vue CLI only exposes env vars prefixed `VUE_APP_`. Locally these come from `.env.local` (untracked, do not commit).

## Deployment

Pushing to `main` triggers [.github/workflows/deploy.yml](.github/workflows/deploy.yml). It runs `npm install` and `npm run build` on Node 18, then publishes `dist/` to the `gh-pages` branch with `peaceiris/actions-gh-pages`. The Supabase vars are injected at build time from the repo secrets `VUE_APP_SUPABASE_URL` and `VUE_APP_SUPABASE_KEY`. Anything pushed to `main` goes live, so a push is effectively a release.

## Gotchas

- Note content is Markdown from Supabase rendered with `v-html`; keep it passing through DOMPurify. `marked` is pinned to 4.x because newer versions fail to compile with this Vue CLI Babel setup.
- The OpenWeatherMap and exchangerate-api keys are hardcoded in `WeatherWidget.vue` and `CurrencyConverter.vue`, unlike the Supabase config.
