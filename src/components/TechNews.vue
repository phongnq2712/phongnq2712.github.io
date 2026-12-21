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
import { TOPICS, DAYS, CACHE_MS, MAX_PER_DAY, readCache, fetchTechNews } from '../techFeeds';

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
			const cached = !force && readCache();
			if (cached) {
				this.items = cached.items;
				this.fetchedAt = cached.fetchedAt;
				return;
			}
			this.loading = true;
			this.error = '';
			try {
				const fresh = await fetchTechNews();
				this.items = fresh.items;
				this.fetchedAt = fresh.fetchedAt;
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
