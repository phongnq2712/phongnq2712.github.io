<template>
	<div class="daily">
		<p v-if="fetchedAt" class="updated muted">
			Updated {{ ago(fetchedAt) }} · refreshed every hour
		</p>
		<p v-if="error" class="error">{{ error }}</p>
		<p v-if="loading && !items.length" class="muted">Loading the news...</p>

		<section v-for="sec in sections" :key="sec.id" class="section">
			<header class="sec-head">
				<h2>{{ sec.title }}</h2>
				<div class="filters">
					<div v-if="sec.id === 'vietnam'" class="seg" role="group" aria-label="Language">
						<button :class="{ active: lang === 'vi' }" @click="setLang('vi')">Tiếng Việt</button>
						<button :class="{ active: lang === 'en' }" @click="setLang('en')">English</button>
					</div>
					<div class="chips">
						<button :class="['chip', { active: !source[sec.id] }]" @click="source[sec.id] = ''">All</button>
						<button
							v-for="s in sourcesOf(sec.id)"
							:key="s"
							:class="['chip', { active: source[sec.id] === s }]"
							@click="source[sec.id] = s"
						>
							{{ s }}
						</button>
					</div>
				</div>
			</header>

			<p v-if="!sec.items.length && !loading" class="muted">No stories right now.</p>

			<!-- lead story -->
			<a v-if="sec.items[0]" class="lead" :href="sec.items[0].link" target="_blank" rel="noopener noreferrer">
				<img
					v-if="sec.items[0].image && !broken[sec.items[0].link]"
					:src="sec.items[0].image"
					alt=""
					referrerpolicy="no-referrer"
					@error="markBroken(sec.items[0].link)"
				/>
				<div class="lead-text">
					<span class="meta">{{ sec.items[0].source }} · {{ ago(sec.items[0].date) }}</span>
					<h3>{{ sec.items[0].title }}</h3>
					<p>{{ sec.items[0].summary }}</p>
				</div>
			</a>

			<ul class="grid">
				<li v-for="item in sec.items.slice(1, shown[sec.id])" :key="item.link">
					<a :href="item.link" target="_blank" rel="noopener noreferrer">
						<img
							v-if="item.image && !broken[item.link]"
							:src="item.image"
							alt=""
							loading="lazy"
							referrerpolicy="no-referrer"
							@error="markBroken(item.link)"
						/>
						<div class="text">
							<span class="meta">{{ item.source }} · {{ ago(item.date) }}</span>
							<h4>{{ item.title }}</h4>
							<p>{{ item.summary }}</p>
						</div>
					</a>
				</li>
			</ul>
			<button v-if="sec.items.length > shown[sec.id]" class="more" @click="shown[sec.id] += PAGE">
				Show more ({{ sec.items.length - shown[sec.id] }} left)
			</button>
		</section>
	</div>
</template>

<script>
// The feeds are fetched by scripts/fetch-news.mjs in GitHub Actions (every hour), because
// most news sites do not let browsers on other domains read their RSS feeds.
const PAGE = 13; // the lead story + 12 cards
const REFRESH_MS = 15 * 60 * 1000;

export default {
	name: 'DailyNews',
	data() {
		return {
			PAGE,
			items: [],
			fetchedAt: null,
			lang: localStorage.getItem('daily-lang') || 'vi',
			source: { vietnam: '', world: '' },
			shown: { vietnam: PAGE, world: PAGE },
			broken: {},
			loading: false,
			error: '',
			now: Date.now()
		};
	},
	computed: {
		// Vietnam first, then the world
		sections() {
			return [
				{ id: 'vietnam', title: 'Việt Nam' },
				{ id: 'world', title: 'World' }
			].map((sec) => ({
				...sec,
				items: this.items.filter(
					(i) =>
						i.section === sec.id &&
						(sec.id !== 'vietnam' || i.lang === this.lang) &&
						(!this.source[sec.id] || i.source === this.source[sec.id])
				)
			}));
		}
	},
	created() {
		this.load();
	},
	activated() {
		this.timer = setInterval(() => {
			this.now = Date.now();
			if (!this.loadedAt || Date.now() - this.loadedAt > REFRESH_MS) this.load();
		}, 60000);
	},
	deactivated() {
		clearInterval(this.timer);
	},
	methods: {
		async load() {
			this.loading = true;
			this.error = '';
			try {
				const res = await fetch(`${process.env.BASE_URL}news.json`, { cache: 'no-cache' });
				if (!res.ok) throw new Error(res.status === 404 ? 'missing' : `HTTP ${res.status}`);
				const data = await res.json();
				this.items = data.items;
				this.fetchedAt = data.fetchedAt;
				this.loadedAt = Date.now();
			} catch (e) {
				this.error =
					e.message === 'missing'
						? 'No news file yet. Locally, run "npm run news" first.'
						: 'Could not load the news. Please try again later.';
			} finally {
				this.loading = false;
			}
		},
		sourcesOf(section) {
			return [
				...new Set(this.items.filter((i) => i.section === section && (section !== 'vietnam' || i.lang === this.lang)).map((i) => i.source))
			];
		},
		setLang(lang) {
			this.lang = lang;
			this.source.vietnam = '';
			this.shown.vietnam = PAGE;
			localStorage.setItem('daily-lang', lang);
		},
		markBroken(link) {
			this.broken = { ...this.broken, [link]: true };
		},
		ago(date) {
			const minutes = Math.round((this.now - new Date(date).getTime()) / 60000);
			if (minutes < 1) return 'just now';
			if (minutes < 60) return `${minutes} min ago`;
			const hours = Math.round(minutes / 60);
			if (hours < 24) return `${hours} h ago`;
			return `${Math.round(hours / 24)} d ago`;
		}
	}
};
</script>

<style scoped>
.daily { text-align: left; }
.muted { color: var(--muted); }
.error { color: var(--danger); }
.updated { margin: 0 0 8px; font-size: 13px; text-align: right; }

.section { margin-bottom: 40px; }
.sec-head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	margin-bottom: 16px;
}
.sec-head h2 { margin: 0; font-size: 26px; }
.filters { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }

.seg {
	display: flex;
	gap: 4px;
	padding: 4px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: 999px;
}
.seg button {
	padding: 5px 14px;
	font-size: 14px;
	color: var(--muted);
	background: transparent;
	border: none;
	border-radius: 999px;
}
.seg button.active { color: var(--on-accent); font-weight: 600; background: var(--gradient); }

.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
	padding: 4px 12px;
	font-size: 13px;
	color: var(--muted);
	border-radius: 999px;
}
.chip.active { color: var(--on-accent); font-weight: 600; background: var(--gradient); border-color: transparent; }

a { color: inherit; text-decoration: none; }
.meta { font-size: 12px; color: var(--accent-2); font-weight: 600; }

.lead {
	display: grid;
	grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
	gap: 20px;
	margin-bottom: 14px;
	padding: 14px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
	transition: border-color 0.2s;
}
.lead:hover { border-color: var(--accent); }
.lead img {
	width: 100%;
	aspect-ratio: 16 / 9;
	object-fit: cover;
	border-radius: 12px;
	background: var(--code-bg);
}
.lead-text { align-self: center; }
.lead h3 { margin: 6px 0 8px; font-size: 24px; line-height: 1.25; }
.lead p { margin: 0; color: var(--muted); }
.lead:not(:has(img)) { grid-template-columns: 1fr; }

.grid {
	list-style: none;
	margin: 0;
	padding: 0;
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
	gap: 12px;
}
.grid a {
	display: flex;
	gap: 12px;
	height: 100%;
	padding: 12px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: 14px;
	transition: border-color 0.2s;
}
.grid a:hover { border-color: var(--accent); }
.grid img {
	flex: none;
	width: 96px;
	height: 72px;
	object-fit: cover;
	border-radius: 8px;
	background: var(--code-bg);
}
.text { min-width: 0; }
.grid h4 {
	margin: 2px 0 4px;
	font-size: 15px;
	line-height: 1.35;
}
.grid p {
	margin: 0;
	font-size: 13px;
	color: var(--muted);
	display: -webkit-box;
	-webkit-line-clamp: 2;
	-webkit-box-orient: vertical;
	overflow: hidden;
}
.lead:hover h3, .grid a:hover h4 { color: var(--accent-2); }

.more { display: block; margin: 14px auto 0; border-radius: 999px; }

@media (max-width: 700px) {
	.lead { grid-template-columns: 1fr; }
	.lead h3 { font-size: 20px; }
}
</style>
