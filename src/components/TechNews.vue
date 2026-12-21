<template>
	<div class="news">
		<div class="toolbar">
			<div class="tabs">
				<button
					v-for="topic in topicTabs"
					:key="topic.id"
					:class="{ active: activeTopic === topic.id }"
					@click="selectTopic(topic.id)"
				>
					{{ topic.label }}
					<span v-if="counts[topic.id]" class="count">{{ counts[topic.id] }}</span>
				</button>
			</div>
			<div class="refresh">
				<span v-if="fetchedAt" class="muted">Updated {{ timeAgo(fetchedAt) }}</span>
				<button :disabled="loading" title="Fetch the latest news" @click="load(true)">
					{{ loading ? 'Loading...' : 'Refresh' }}
				</button>
			</div>
		</div>

		<!-- the Kafka tab is a full beginner's guide, followed by the Kafka news -->
		<template v-if="activeTopic === 'kafka'">
			<KafkaGuide />
			<h2 id="k-news" class="news-heading">Latest Kafka news</h2>
		</template>

		<p v-if="error" class="error">{{ error }}</p>
		<p v-if="loading && !items.length" class="muted">Fetching the latest news...</p>
		<p v-if="!loading && !error && !days.length" class="muted">No news in the last {{ DAYS }} days.</p>

		<section v-for="day in days" :key="day.key" class="day">
			<h3>{{ day.label }} <span class="muted">· {{ day.items.length }}</span></h3>
			<ul class="news-list">
				<li v-for="item in day.items" :key="item.id">
					<a class="title" :href="item.url" target="_blank" rel="noopener noreferrer">{{ item.title }}</a>
					<p v-if="item.description" class="desc">{{ item.description }}</p>
					<div class="meta">
						<span v-for="t in item.topics" :key="t" class="chip topic">{{ topicLabel(t) }}</span>
						<span class="chip">{{ item.source }}</span>
						<span v-if="item.domain" class="muted">{{ item.domain }}</span>
						<span class="stats muted">
							▲ {{ item.score }} ·
							<a :href="item.discussUrl" target="_blank" rel="noopener noreferrer">{{ item.comments }} comments</a>
							· {{ timeAgo(item.date) }}
						</span>
					</div>
				</li>
			</ul>
		</section>
	</div>
</template>

<script>
import KafkaGuide from './KafkaGuide.vue';

// Free APIs that allow requests from the browser (CORS), no key needed:
// - dev.to articles by tag (the main source for Java and Magento)
// - Hacker News stories through the Algolia search API (good for AI and Java)
const TOPICS = [
	// `match` is checked against Hacker News titles: Algolia does prefix matching, so "java" also finds "JavaScript"
	{ id: 'java', label: 'Java', devto: ['java'], hn: 'java', match: /\b(java|jdk|jvm|spring boot|kotlin)\b/i },
	{ id: 'magento', label: 'Magento', devto: ['magento'], hn: 'magento', match: /\b(magento|adobe commerce)\b/i },
	{ id: 'ai', label: 'AI', devto: ['ai'], hn: 'AI', match: /\b(ai|llms?|gpt|openai|anthropic|claude|gemini|machine learning|neural)\b/i },
	{ id: 'kafka', label: 'Kafka', devto: ['kafka'], hn: 'kafka', match: /\b(kafka|confluent|kraft)\b/i }
];
const DAYS = 7;
const CACHE_KEY = 'tech-news-cache-v2'; // bump when TOPICS change, so old caches are ignored
const CACHE_MS = 60 * 60 * 1000; // refetch at most once an hour unless asked
const PER_TOPIC_HN = 30;
const MAX_PER_DAY = 25;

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
async function fetchHn(topic) {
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

const dayKey = (date) => {
	const d = new Date(date);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default {
	name: 'TechNews',
	components: { KafkaGuide },
	data() {
		return {
			DAYS,
			items: [],
			fetchedAt: null,
			activeTopic: 'all',
			loading: false,
			error: ''
		};
	},
	computed: {
		topicTabs() {
			return [{ id: 'all', label: 'All' }, ...TOPICS];
		},
		counts() {
			const counts = { all: this.items.length };
			TOPICS.forEach((t) => {
				counts[t.id] = this.items.filter((i) => i.topics.includes(t.id)).length;
			});
			return counts;
		},
		// newest day first; inside a day, the most popular first
		days() {
			const list = this.activeTopic === 'all' ? this.items : this.items.filter((i) => i.topics.includes(this.activeTopic));
			const groups = new Map();
			list.forEach((item) => {
				const key = dayKey(item.date);
				if (!groups.has(key)) groups.set(key, []);
				groups.get(key).push(item);
			});
			const today = dayKey(Date.now());
			const yesterday = dayKey(Date.now() - 86400000);
			return [...groups.entries()]
				.sort(([a], [b]) => (a < b ? 1 : -1))
				.map(([key, items]) => ({
					key,
					label:
						key === today
							? 'Today'
							: key === yesterday
								? 'Yesterday'
								: new Date(items[0].date).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }),
					items: items.sort((a, b) => b.score - a.score).slice(0, MAX_PER_DAY)
				}));
		}
	},
	created() {
		this.load(false);
	},
	activated() {
		window.addEventListener('hashchange', this.applyHash);
		this.applyHash();
		// the tab stays alive (keep-alive): pick up new news when coming back after a while
		if (this.fetchedAt && Date.now() - this.fetchedAt > CACHE_MS) this.load(false);
	},
	deactivated() {
		window.removeEventListener('hashchange', this.applyHash);
	},
	methods: {
		// the topic lives in the URL hash (/news#kafka). Unknown hashes are ignored:
		// Supabase can put auth tokens there.
		applyHash() {
			const wanted = window.location.hash.slice(1).toLowerCase();
			if (TOPICS.some((t) => t.id === wanted)) {
				this.activeTopic = wanted;
			} else if (this.activeTopic !== 'all' && !wanted) {
				// coming back to the tab: the nav link has no hash, so put the topic back in the URL
				window.history.replaceState(null, '', `${window.location.pathname}#${this.activeTopic}`);
			}
		},
		selectTopic(id) {
			this.activeTopic = id;
			window.history.replaceState(null, '', id === 'all' ? window.location.pathname : `${window.location.pathname}#${id}`);
		},
		async load(force) {
			if (!force) {
				try {
					const cached = JSON.parse(localStorage.getItem(CACHE_KEY));
					if (cached && Date.now() - cached.fetchedAt < CACHE_MS) {
						this.items = cached.items;
						this.fetchedAt = cached.fetchedAt;
						return;
					}
				} catch (e) {
					// ignore a broken cache
				}
			}
			this.loading = true;
			this.error = '';
			try {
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
				this.items = [...byId.values()];
				this.fetchedAt = Date.now();
				try {
					localStorage.setItem(CACHE_KEY, JSON.stringify({ items: this.items, fetchedAt: this.fetchedAt }));
				} catch (e) {
					// storage full or disabled: just skip caching
				}
			} catch (e) {
				this.error = e.message;
			} finally {
				this.loading = false;
			}
		},
		topicLabel(id) {
			return TOPICS.find((t) => t.id === id).label;
		},
		timeAgo(date) {
			const minutes = Math.round((Date.now() - new Date(date).getTime()) / 60000);
			if (minutes < 1) return 'just now';
			if (minutes < 60) return `${minutes}m ago`;
			const hours = Math.round(minutes / 60);
			if (hours < 24) return `${hours}h ago`;
			return `${Math.round(hours / 24)}d ago`;
		}
	}
};
</script>

<style scoped>
.news {
	width: 100%;
	text-align: left;
}

.toolbar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	margin-bottom: 20px;
}
.tabs {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}
.tabs button {
	display: flex;
	align-items: center;
	gap: 8px;
	border-radius: 999px;
	padding: 8px 18px;
	color: var(--muted);
}
.tabs button.active {
	color: var(--on-accent);
	font-weight: 600;
	border-color: transparent;
	background: var(--gradient);
}
.count {
	font-size: 12px;
	opacity: 0.8;
}
.refresh {
	display: flex;
	align-items: center;
	gap: 10px;
	font-size: 14px;
}
.refresh button { border-radius: 999px; }

.news-heading {
	margin: 36px 0 16px;
	font-size: 22px;
	scroll-margin-top: 140px;
}

.day h3 {
	margin: 28px 0 12px;
	font-size: 18px;
}
.day:first-of-type h3 { margin-top: 0; }

.news-list {
	list-style: none;
	margin: 0;
	padding: 0;
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: 10px;
}
.news-list li {
	padding: 14px 20px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
	transition: border-color 0.2s, background 0.2s;
}
.news-list li:hover { border-color: rgba(124, 140, 255, 0.45); }

.title {
	color: var(--text);
	font-size: 16px;
	font-weight: 600;
	text-decoration: none;
	overflow-wrap: anywhere;
}
.title:hover { color: var(--accent-2); }
.title:visited { color: var(--muted); }

.desc {
	margin: 4px 0 0;
	color: var(--muted);
	font-size: 14px;
}

.meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	margin-top: 8px;
	font-size: 13px;
}
.chip {
	padding: 1px 10px;
	font-size: 12px;
	color: var(--muted);
	border: 1px solid var(--border);
	border-radius: 999px;
}
.chip.topic { color: var(--accent-2); }
.stats { margin-left: auto; }
.stats a { color: inherit; }
.stats a:hover { color: var(--accent-2); }

.muted { color: var(--muted); }
.error { color: var(--danger); }
</style>
