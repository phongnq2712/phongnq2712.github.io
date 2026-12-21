<template>
	<div class="home">
		<!-- Gold -->
		<section class="card gold">
			<header>
				<h2>Gold</h2>
				<a href="/gold" class="more" @click="go($event, '/gold')">Gold price →</a>
			</header>
			<div class="gold-grid">
				<div class="figure">
					<span class="label">World (XAU)</span>
					<strong>{{ spot ? usd(spot) : '—' }}</strong>
					<span class="muted small">USD per troy ounce</span>
				</div>
				<div class="figure">
					<span class="label">{{ sjc ? sjc.name : 'Vàng miếng SJC' }}</span>
					<strong>{{ sjc ? million(sjc.sell) : '—' }}</strong>
					<span class="muted small">
						<template v-if="sjc">sell · buy {{ million(sjc.buy) }}</template>
						<template v-else>VND per lượng</template>
					</span>
				</div>
				<div class="figure">
					<span class="label">USD → VND</span>
					<strong>{{ usdVnd ? Math.round(usdVnd).toLocaleString('vi-VN') : '—' }}</strong>
					<span class="muted small">₫ per US dollar</span>
				</div>
			</div>
		</section>

		<!-- Daily news, Vietnam then world -->
		<section v-for="sec in newsSections" :key="sec.id" class="card news">
			<header>
				<h2>{{ sec.title }}</h2>
				<a href="/daily" class="more" @click="go($event, '/daily')">Daily news →</a>
			</header>
			<p v-if="newsError" class="muted">{{ newsError }}</p>
			<p v-else-if="!news" class="muted">Loading headlines...</p>
			<ol v-else class="headlines">
				<li v-for="item in sec.items" :key="item.link">
					<a :href="item.link" target="_blank" rel="noopener noreferrer">{{ item.title }}</a>
					<span class="meta">{{ item.source }} · {{ ago(item.date) }}</span>
				</li>
			</ol>
		</section>

		<!-- Weather -->
		<section class="card weather">
			<header>
				<h2>Weather</h2>
				<a href="/weather" class="more" @click="go($event, '/weather')">All cities →</a>
			</header>
			<p v-if="!cities.length" class="muted">Loading cities...</p>
			<ul v-else class="cities">
				<li v-for="c in cities.slice(0, 6)" :key="c.id">
					<img v-if="weather[key(c)] && weather[key(c)].icon" :src="`https://openweathermap.org/img/wn/${weather[key(c)].icon}.png`" alt="" width="40" height="40" />
					<span v-else class="icon-gap"></span>
					<span class="city">
						{{ c.name }}
						<small class="muted">{{ weather[key(c)] && weather[key(c)].description }}</small>
					</span>
					<strong class="temp">{{ weather[key(c)] && weather[key(c)].temp !== undefined ? formatTemp(weather[key(c)].temp, unit, true) : '—' }}</strong>
				</li>
			</ul>
		</section>

		<!-- Tech news -->
		<section class="card tech">
			<header>
				<h2>Tech news</h2>
				<a href="/news" class="more" @click="go($event, '/news')">Tech news →</a>
			</header>
			<p v-if="techError" class="muted">{{ techError }}</p>
			<p v-else-if="!tech.length" class="muted">Loading Java, Magento, AI and Kafka news...</p>
			<ol v-else class="headlines">
				<li v-for="item in tech" :key="item.id">
					<a :href="item.url" target="_blank" rel="noopener noreferrer">{{ item.title }}</a>
					<span class="meta">
						<span v-for="t in item.topics" :key="t" class="tag">{{ topicLabel(t) }}</span>
						{{ item.source }} · ▲ {{ item.score }} · {{ ago(item.date) }}
					</span>
				</li>
			</ol>
		</section>
	</div>
</template>

<script>
import { supabase } from '../supabase';
import { auth } from '../auth';
import { formatTemp } from '../units';
import { DEFAULT_CITIES, fetchCurrent } from '../weather';
import { fetchVnGold, headlineRow } from '../goldVn';
import { TOPICS, readCache, fetchTechNews } from '../techFeeds';

const STALE_MS = 10 * 60 * 1000; // refresh when coming back to Home after this long
const HEADLINES = 5;

// the newest story of each source first, so one busy site does not fill the list
function mixSources(items) {
	const picked = [];
	const seen = new Set();
	items.forEach((i) => {
		if (picked.length < HEADLINES && !seen.has(i.source)) {
			seen.add(i.source);
			picked.push(i);
		}
	});
	items.forEach((i) => {
		if (picked.length < HEADLINES && !picked.includes(i)) picked.push(i);
	});
	return picked.sort((a, b) => new Date(b.date) - new Date(a.date));
}

const getJson = async (url) => {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res.json();
};

export default {
	name: 'HomeDashboard',
	inject: ['navigate'],
	data() {
		return {
			spot: null,
			sjc: null,
			usdVnd: null,
			cities: [],
			weather: {},
			unit: localStorage.getItem('unit') === 'F' ? 'F' : 'C',
			news: null,
			newsError: '',
			techItems: [],
			techError: '',
			loadedAt: 0
		};
	},
	computed: {
		authKey() {
			if (!auth.ready) return null;
			return auth.session ? auth.session.user.id : 'guest';
		},
		newsSections() {
			const items = (this.news && this.news.items) || [];
			const lang = localStorage.getItem('daily-lang') || 'vi';
			return [
				{ id: 'vietnam', title: 'Việt Nam', items: mixSources(items.filter((i) => i.section === 'vietnam' && i.lang === lang)) },
				{ id: 'world', title: 'World', items: mixSources(items.filter((i) => i.section === 'world')) }
			];
		},
		// the most popular stories of the last two days
		tech() {
			const since = Date.now() - 2 * 86400000;
			const recent = this.techItems.filter((i) => new Date(i.date).getTime() >= since);
			return (recent.length >= 4 ? recent : this.techItems)
				.slice()
				.sort((a, b) => b.score - a.score)
				.slice(0, 6);
		}
	},
	watch: {
		authKey: {
			immediate: true,
			handler(key) {
				if (key) this.loadCities();
			}
		}
	},
	activated() {
		// the unit may have been changed on the Weather tab
		this.unit = localStorage.getItem('unit') === 'F' ? 'F' : 'C';
		if (Date.now() - this.loadedAt > STALE_MS) this.loadAll();
	},
	methods: {
		formatTemp,
		go(event, path) {
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
			event.preventDefault();
			this.navigate(path);
		},
		loadAll() {
			this.loadedAt = Date.now();
			this.loadGold();
			this.loadNews();
			this.loadTech();
			if (this.cities.length) {
				this.weather = {};
				this.cities.slice(0, 6).forEach(this.loadWeather);
			}
		},
		async loadGold() {
			const [spot, vn, fx] = await Promise.allSettled([
				getJson('https://api.gold-api.com/price/XAU'),
				fetchVnGold(),
				getJson('https://open.er-api.com/v6/latest/USD')
			]);
			if (spot.status === 'fulfilled') this.spot = spot.value.price;
			if (vn.status === 'fulfilled') this.sjc = headlineRow(vn.value.rows);
			if (fx.status === 'fulfilled') this.usdVnd = fx.value.rates.VND;
		},
		async loadCities() {
			let cities = DEFAULT_CITIES;
			if (auth.session) {
				const { data, error } = await supabase.from('user_cities').select('*').order('id');
				if (!error && data.length) cities = data;
			}
			this.cities = cities.map((c, i) => ({ ...c, id: c.id || `default-${i}` }));
			this.weather = {};
			this.cities.slice(0, 6).forEach(this.loadWeather);
		},
		key(c) {
			return `${c.name},${c.country}`;
		},
		async loadWeather(city) {
			try {
				this.weather[this.key(city)] = await fetchCurrent(city.name, city.country);
			} catch (e) {
				this.weather[this.key(city)] = { description: 'not available' };
			}
		},
		async loadNews() {
			try {
				const res = await fetch(`${process.env.BASE_URL}news.json`, { cache: 'no-cache' });
				if (!res.ok) throw new Error();
				this.news = await res.json();
				this.newsError = '';
			} catch (e) {
				if (!this.news) this.newsError = 'Headlines are not available right now.';
			}
		},
		async loadTech() {
			const cached = readCache();
			if (cached) {
				this.techItems = cached.items;
				return;
			}
			try {
				this.techItems = (await fetchTechNews()).items;
				this.techError = '';
			} catch (e) {
				if (!this.techItems.length) this.techError = e.message;
			}
		},
		topicLabel(id) {
			const t = TOPICS.find((x) => x.id === id);
			return t ? t.label : id;
		},
		usd(v) {
			return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
		},
		million(v) {
			return v ? `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tr ₫` : '—';
		},
		ago(date) {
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
.home {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: 16px;
	text-align: left;
}
.card {
	padding: 18px 20px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
	min-width: 0;
}
.gold { grid-column: 1 / -1; }
.muted { color: var(--muted); }
.small { font-size: 13px; }

header {
	display: flex;
	align-items: baseline;
	justify-content: space-between;
	gap: 12px;
	margin-bottom: 12px;
}
h2 { margin: 0; font-size: 19px; }
.more { font-size: 14px; color: var(--accent-2); text-decoration: none; white-space: nowrap; }
.more:hover { text-decoration: underline; }

.gold-grid {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 12px;
}
.figure {
	display: grid;
	gap: 2px;
	padding: 12px 14px;
	border-radius: 12px;
	background: var(--input-bg);
	border: 1px solid var(--border);
	min-width: 0;
}
.label { color: var(--muted); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.figure strong { font-size: clamp(20px, 3vw, 28px); line-height: 1.2; font-variant-numeric: tabular-nums; }

.cities { list-style: none; margin: 0; padding: 0; }
.cities li {
	display: grid;
	grid-template-columns: 40px 1fr auto;
	align-items: center;
	gap: 8px;
	padding: 2px 0;
	border-bottom: 1px solid var(--border);
}
.cities li:last-child { border-bottom: 0; }
.icon-gap { width: 40px; height: 40px; }
.city { display: grid; font-weight: 500; }
.city small { font-weight: 400; text-transform: capitalize; }
.temp { font-size: 18px; font-variant-numeric: tabular-nums; }

.headlines { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.headlines li { display: grid; gap: 3px; min-width: 0; }
.headlines a { color: var(--text); text-decoration: none; font-weight: 500; line-height: 1.35; }
.headlines a:hover { color: var(--accent-2); }
.meta { color: var(--muted); font-size: 12.5px; }
.tag {
	display: inline-block;
	margin-right: 4px;
	padding: 0 7px;
	font-size: 11px;
	font-weight: 600;
	border: 1px solid var(--border);
	border-radius: 999px;
}

@media (max-width: 760px) {
	.home { grid-template-columns: 1fr; }
	.gold-grid { grid-template-columns: 1fr; }
}
</style>
