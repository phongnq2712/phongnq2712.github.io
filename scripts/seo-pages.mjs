// Runs after `vue-cli-service build` (see "build" in package.json).
//
// GitHub Pages cannot rewrite URLs. Without this script, /gold, /notes, ... would only be
// reachable through 404.html, so they would answer with HTTP 404 and Google would not
// index them. Here every page gets its own HTML file (HTTP 200) with its own title,
// description and canonical URL already in the HTML, so crawlers see them before any
// JavaScript runs:
//   - each tab:  dist/<path>.html, from src/pages.json
//   - each note: dist/note/<id>-<slug>.html, from the notes visitors can read in Supabase
// Also writes dist/sitemap.xml and dist/404.html (fallback for any other URL, e.g. a note
// added since the last deploy; the hourly deploy picks it up).
// Files, not <path>/index.html: GitHub Pages serves /gold from gold.html as is, but would
// redirect /gold to /gold/ for a folder.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { notePath, noteExcerpt } from '../src/notePath.mjs';

const SITE = 'https://phongnq2712.github.io';
const pages = JSON.parse(readFileSync(new URL('../src/pages.json', import.meta.url), 'utf8'));
const html = readFileSync('dist/index.html', 'utf8');
const home = pages['/'];

// public/index.html holds Home's values; make sure they are still there to swap
// (only the canonical link and og:url move to the page's URL; the JSON-LD WebSite url stays on Home)
const canonical = `href="${SITE}/"`;
const ogUrl = `content="${SITE}/"`;
const ogType = 'content="website"';
for (const needle of [home.title, home.description, canonical, ogUrl, ogType]) {
	if (!html.includes(needle)) {
		throw new Error(`dist/index.html does not contain "${needle}". Keep public/index.html in sync with src/pages.json.`);
	}
}

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function writePage(path, { title, description, type = 'website' }) {
	const out = html
		.split(home.title).join(escape(title))
		.split(home.description).join(escape(description))
		.split(canonical).join(`href="${SITE}${path}"`)
		.split(ogUrl).join(`content="${SITE}${path}"`)
		.split(ogType).join(`content="${type}"`);
	writeFileSync(`dist${path}.html`, out);
}

// Supabase settings: from the environment in CI, from .env.local on a dev machine
function supabaseConfig() {
	const env = { ...process.env };
	if (!env.VUE_APP_SUPABASE_URL && existsSync('.env.local')) {
		for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
			const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
			if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
		}
	}
	return { url: env.VUE_APP_SUPABASE_URL, key: env.VUE_APP_SUPABASE_KEY };
}

// With the public (anon) key, RLS only returns the notes visitors can see (enabled ones)
async function fetchNotes() {
	const { url, key } = supabaseConfig();
	if (!url || !key) {
		console.warn('SEO pages: no Supabase settings, so no note pages were written');
		return [];
	}
	const res = await fetch(`${url}/rest/v1/notes?select=*&order=id`, {
		headers: { apikey: key, Authorization: `Bearer ${key}` }
	});
	// Fail the build rather than deploy a site whose note links all broke: the live
	// site then stays as it was, and the next hourly run tries again.
	if (!res.ok) throw new Error(`SEO pages: could not load notes from Supabase (HTTP ${res.status})`);
	return res.json();
}

const today = new Date().toISOString().slice(0, 10);
const sitemap = [];

for (const [path, page] of Object.entries(pages)) {
	if (path !== '/') writePage(path, page);
	if (page.sitemap !== false) sitemap.push({ path, lastmod: today }); // false: only useful after login
}

const notes = await fetchNotes();
if (notes.length) mkdirSync('dist/note', { recursive: true });
for (const note of notes) {
	const path = notePath(note);
	writePage(path, {
		title: `${note.title} · Phong's Hub`,
		description: noteExcerpt(note.content) || `${note.category} notes`,
		type: 'article'
	});
	sitemap.push({ path, lastmod: (note.updated_at || note.created_at || today).slice(0, 10) });
}

writeFileSync('dist/404.html', html);

writeFileSync(
	'dist/sitemap.xml',
	'<?xml version="1.0" encoding="UTF-8"?>\n' +
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
		sitemap.map((u) => `  <url><loc>${SITE}${u.path}</loc><lastmod>${u.lastmod}</lastmod></url>`).join('\n') +
		'\n</urlset>\n'
);

console.log(`SEO pages: ${Object.keys(pages).length - 1} tab pages, ${notes.length} note pages, 404.html and sitemap.xml written`);
