// Fetches the Daily news RSS feeds and writes public/news.json.
// Runs in GitHub Actions before the build (and hourly on a schedule), because most news
// sites do not allow browsers on other domains to read their feeds (no CORS headers).
// Locally: `npm run news`, then `npm run serve`.
import { writeFile, mkdir } from 'node:fs/promises';

const FEEDS = [
	// Vietnam, in Vietnamese
	{ section: 'vietnam', lang: 'vi', source: 'VnExpress', url: 'https://vnexpress.net/rss/tin-moi-nhat.rss' },
	{ section: 'vietnam', lang: 'vi', source: 'Tuổi Trẻ', url: 'https://tuoitre.vn/rss/tin-moi-nhat.rss' },
	{ section: 'vietnam', lang: 'vi', source: 'Thanh Niên', url: 'https://thanhnien.vn/rss/home.rss' },
	{ section: 'vietnam', lang: 'vi', source: 'Dân trí', url: 'https://dantri.com.vn/rss/home.rss' },
	// Vietnam, in English
	{ section: 'vietnam', lang: 'en', source: 'VnExpress International', url: 'https://e.vnexpress.net/rss/news.rss' },
	// World
	{ section: 'world', lang: 'en', source: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml' },
	{ section: 'world', lang: 'en', source: 'The New York Times', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml' },
	{ section: 'world', lang: 'en', source: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml' },
	{ section: 'world', lang: 'en', source: 'NPR', url: 'https://feeds.npr.org/1004/rss.xml' }
];
const MAX_AGE_HOURS = 48;
const PER_FEED = 30;
const OUT = new URL('../public/news.json', import.meta.url);

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) =>
	s
		.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
		.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
		.replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
const unwrap = (s) => (s || '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1').trim();
const tag = (xml, name) => {
	const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
	return m ? unwrap(m[1]) : '';
};
const attr = (xml, name, attribute) => {
	const m = xml.match(new RegExp(`<${name}\\s[^>]*${attribute}="([^"]+)"`, 'i'));
	return m ? decode(m[1]) : '';
};
const text = (html) =>
	decode(decode(html).replace(/<[^>]*>/g, ' '))
		.replace(/\s+/g, ' ')
		.trim();

function parse(xml, feed) {
	const items = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
	return items.slice(0, PER_FEED).map((item) => {
		const description = tag(item, 'description');
		const image =
			attr(item, 'media:thumbnail', 'url') ||
			attr(item, 'media:content', 'url') ||
			attr(item, 'enclosure', 'url') ||
			(decode(description).match(/<img[^>]+src="([^"]+)"/i) || [])[1] ||
			'';
		const summary = text(description);
		const date = new Date(tag(item, 'pubDate') || tag(item, 'dc:date'));
		return {
			section: feed.section,
			lang: feed.lang,
			source: feed.source,
			title: text(tag(item, 'title')),
			link: text(tag(item, 'link')) || attr(item, 'link', 'href'),
			date: Number.isNaN(date.getTime()) ? '' : date.toISOString(),
			summary: summary.length > 240 ? `${summary.slice(0, 237).replace(/\s\S*$/, '')}...` : summary,
			image: image.replace(/^http:/, 'https:')
		};
	});
}

async function load(feed) {
	const res = await fetch(feed.url, {
		headers: { 'User-Agent': 'Mozilla/5.0 (compatible; daily-news-reader)' },
		signal: AbortSignal.timeout(15000)
	});
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return parse(await res.text(), feed);
}

const cutoff = Date.now() - MAX_AGE_HOURS * 3600 * 1000;
const results = await Promise.allSettled(FEEDS.map(load));
const seen = new Set();
const items = [];
const sources = [];
results.forEach((r, i) => {
	const feed = FEEDS[i];
	if (r.status === 'rejected') {
		console.warn(`✕ ${feed.source}: ${r.reason.message}`);
		sources.push({ ...feed, ok: false });
		return;
	}
	let kept = 0;
	for (const item of r.value) {
		const time = new Date(item.date).getTime();
		if (!item.title || !item.link || Number.isNaN(time) || time < cutoff || seen.has(item.link)) continue;
		seen.add(item.link);
		items.push(item);
		kept++;
	}
	console.log(`✓ ${feed.source}: ${kept} items`);
	sources.push({ ...feed, ok: true });
});
items.sort((a, b) => (a.date < b.date ? 1 : -1));

await mkdir(new URL('.', OUT), { recursive: true });
await writeFile(OUT, JSON.stringify({ fetchedAt: new Date().toISOString(), sources, items }));
console.log(`Wrote ${items.length} items to public/news.json`);
// a broken feed should not break the deploy, but no news at all should
if (!items.length) process.exit(1);
