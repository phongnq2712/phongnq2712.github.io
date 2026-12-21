// Tech news feeds, shared by the Tech news tab and the Home dashboard.
// Free APIs that allow requests from the browser (CORS), no key needed:
// - dev.to articles by tag (the main source for Java and Magento)
// - Hacker News stories through the Algolia search API (good for AI and Java)
export const TOPICS = [
	// `match` is checked against Hacker News titles: Algolia does prefix matching, so "java" also finds "JavaScript"
	{ id: 'java', label: 'Java', devto: ['java'], hn: 'java', match: /\b(java|jdk|jvm|spring boot|kotlin)\b/i },
	{ id: 'magento', label: 'Magento', devto: ['magento'], hn: 'magento', match: /\b(magento|adobe commerce)\b/i },
	{ id: 'ai', label: 'AI', devto: ['ai'], hn: 'AI', match: /\b(ai|llms?|gpt|openai|anthropic|claude|gemini|machine learning|neural)\b/i },
	{ id: 'kafka', label: 'Kafka', devto: ['kafka'], hn: 'kafka', match: /\b(kafka|confluent|kraft)\b/i }
];
export const DAYS = 7;
export const CACHE_KEY = 'tech-news-cache-v2'; // bump when TOPICS change, so old caches are ignored
export const CACHE_MS = 60 * 60 * 1000; // refetch at most once an hour unless asked
const PER_TOPIC_HN = 30;
export const MAX_PER_DAY = 25;

const getJson = async (url) => {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${res.status} ${url}`);
	return res.json();
};

const domainOf = (url) => {
	try {
		return new URL(url).hostname.replace(/^www\./, '');
	} catch (e) {
		return '';
	}
};

const fromDevto = (a, topic) => ({
	id: `devto-${a.id}`,
	title: a.title,
	description: a.description,
	url: a.url,
	discussUrl: `${a.url}#comments`,
	date: a.published_timestamp,
	score: a.public_reactions_count,
	comments: a.comments_count,
	source: 'dev.to',
	domain: '',
	topics: [topic]
});

const fromHn = (h, topic) => ({
	id: `hn-${h.objectID}`,
	title: h.title,
	description: '',
	url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
	discussUrl: `https://news.ycombinator.com/item?id=${h.objectID}`,
	date: h.created_at,
	score: h.points || 0,
	comments: h.num_comments || 0,
	source: 'Hacker News',
	domain: h.url ? domainOf(h.url) : '',
	topics: [topic]
});

// Hacker News: one request per topic, these can run in parallel
export async function fetchHn(topic) {
	const since = Math.floor(Date.now() / 1000) - DAYS * 86400;
	const url =
		'https://hn.algolia.com/api/v1/search_by_date?tags=story&typoTolerance=false&restrictSearchableAttributes=title' +
		`&hitsPerPage=${PER_TOPIC_HN * 3}&query=${encodeURIComponent(topic.hn)}` +
		`&numericFilters=${encodeURIComponent(`created_at_i>${since},points>2`)}`;
	const res = await getJson(url);
	return res.hits
		.filter((h) => h.title && topic.match.test(h.title))
		.slice(0, PER_TOPIC_HN)
		.map((h) => fromHn(h, topic.id));
}

// dev.to answers "Retry later" (429) to bursts, so its requests go one at a time
async function fetchDevto() {
	const items = [];
	let failures = 0;
	for (const topic of TOPICS) {
		for (const tag of topic.devto) {
			try {
				const list = await getJson(`https://dev.to/api/articles?tag=${tag}&top=${DAYS}&per_page=30`);
				items.push(...list.map((a) => fromDevto(a, topic.id)));
			} catch (e) {
				failures++;
			}
		}
	}
	if (!items.length && failures) throw new Error('dev.to is not responding');
	return items;
}

// the cached list, if it is less than CACHE_MS old
export function readCache() {
	try {
		const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
		if (cached && Date.now() - cached.fetchedAt < CACHE_MS) return cached;
	} catch (e) {
		// ignore a broken cache
	}
	return null;
}

// every source, merged and cached; throws only when nothing could be loaded
export async function fetchTechNews() {
	// one failing source should not hide the others
	const results = await Promise.allSettled([fetchDevto(), ...TOPICS.map(fetchHn)]);
	const cutoff = Date.now() - DAYS * 86400000;
	const byId = new Map();
	results.forEach((r) => {
		if (r.status !== 'fulfilled') return;
		r.value.forEach((item) => {
			if (new Date(item.date).getTime() < cutoff) return;
			const existing = byId.get(item.id);
			if (existing) {
				// the same story can show up under several topics
				if (!existing.topics.includes(item.topics[0])) existing.topics.push(item.topics[0]);
			} else {
				byId.set(item.id, item);
			}
		});
	});
	if (!byId.size && results.some((r) => r.status === 'rejected')) {
		throw new Error('Could not load the news. Please try again later.');
	}
	const fresh = { items: [...byId.values()], fetchedAt: Date.now() };
	try {
		localStorage.setItem(CACHE_KEY, JSON.stringify(fresh));
	} catch (e) {
		// storage full or disabled: just skip caching
	}
	return fresh;
}
