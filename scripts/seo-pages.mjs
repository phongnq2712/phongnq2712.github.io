// Runs after `vue-cli-service build` (see "build" in package.json).
//
// GitHub Pages cannot rewrite URLs. Before this script, /gold, /notes, ... were only
// reachable through 404.html, so they answered with HTTP 404 and Google would not
// index them. Here every tab gets its own dist/<path>.html (HTTP 200), with
// its own title, description and canonical URL from src/pages.json already in the
// HTML, so crawlers see them before any JavaScript runs.
// Also writes dist/sitemap.xml and dist/404.html (fallback for any other URL).
// (A file, not <path>/index.html: GitHub Pages serves /gold from gold.html as is, but
// would redirect /gold to /gold/ for a folder.)
import { readFileSync, writeFileSync } from 'node:fs';

const SITE = 'https://phongnq2712.github.io';
const pages = JSON.parse(readFileSync(new URL('../src/pages.json', import.meta.url), 'utf8'));
const html = readFileSync('dist/index.html', 'utf8');
const home = pages['/'];

// public/index.html holds Home's values; make sure they are still there to swap
// (only the canonical link and og:url move to the page's URL; the JSON-LD WebSite url stays on Home)
const canonical = `href="${SITE}/"`;
const ogUrl = `content="${SITE}/"`;
for (const needle of [home.title, home.description, canonical, ogUrl]) {
	if (!html.includes(needle)) {
		throw new Error(`dist/index.html does not contain "${needle}". Keep public/index.html in sync with src/pages.json.`);
	}
}

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

for (const [path, page] of Object.entries(pages)) {
	if (path === '/') continue;
	const out = html
		.split(home.title).join(escape(page.title))
		.split(home.description).join(escape(page.description))
		.split(canonical).join(`href="${SITE}${path}"`)
		.split(ogUrl).join(`content="${SITE}${path}"`);
	writeFileSync(`dist${path}.html`, out);
}

writeFileSync('dist/404.html', html);

const today = new Date().toISOString().slice(0, 10);
const urls = Object.keys(pages)
	.map((path) => `  <url><loc>${SITE}${path}</loc><lastmod>${today}</lastmod></url>`)
	.join('\n');
writeFileSync(
	'dist/sitemap.xml',
	`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
);

console.log(`SEO pages: ${Object.keys(pages).length - 1} tab pages, 404.html and sitemap.xml written`);
