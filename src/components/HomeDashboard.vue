<template>
	<div class="home">
		<!-- Welcome banner (replaces the App hero on this tab) -->
		<section class="banner">
			<div class="banner-text">
				<span class="greeting">{{ greeting }}</span>
				<h1>Phong's Hub</h1>
				<p>Weather, gold and the day's news at a glance.</p>
				<span class="today">
					<svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.calendar" /></svg>
					{{ today }}
				</span>
				<nav class="quick" aria-label="Sections">
					<a
						v-for="q in QUICK"
						:key="q.path"
						:href="q.path"
						:class="['chip', q.tone]"
						@click="go($event, q.path)"
					>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path :d="q.icon" /></svg>
						{{ q.label }}
					</a>
				</nav>
			</div>

			<svg class="art" viewBox="0 0 280 210" aria-hidden="true">
				<defs>
					<linearGradient id="home-globe" x1="0" y1="0" x2="1" y2="1">
						<stop offset="0" class="stop-a" />
						<stop offset="1" class="stop-b" />
					</linearGradient>
				</defs>
				<ellipse class="orbit" cx="145" cy="108" rx="128" ry="34" transform="rotate(-14 145 108)" />
				<g class="float f1">
					<circle class="globe" cx="145" cy="105" r="60" />
					<ellipse class="meridian" cx="145" cy="105" rx="26" ry="60" />
					<path class="meridian" d="M85 105h120 M93 75h104 M93 135h104" />
				</g>
				<g class="float f2">
					<circle class="coin" cx="52" cy="58" r="24" />
					<circle class="coin-ring" cx="52" cy="58" r="17" />
					<text class="coin-text" x="52" y="64" text-anchor="middle">Au</text>
				</g>
				<g class="float f3">
					<circle class="sun" cx="236" cy="40" r="16" />
					<path class="cloud" d="M206 72h40a14 14 0 0 0 0-28 20 20 0 0 0-38 6 11 11 0 0 0-2 22z" />
				</g>
				<g class="float f4">
					<rect class="paper" x="206" y="132" width="58" height="44" rx="8" />
					<rect class="paper-head" x="214" y="140" width="22" height="14" rx="3" />
					<path class="paper-line" d="M241 142h15 M241 150h15 M214 161h42 M214 168h30" />
				</g>
				<g class="float f5">
					<rect class="code" x="20" y="140" width="62" height="36" rx="10" />
					<text class="code-text" x="51" y="164" text-anchor="middle">&lt;/&gt;</text>
				</g>
				<path class="spark" d="M112 22l3 7 7 3-7 3-3 7-3-7-7-3 7-3z M190 190l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z M268 104l1.6 3.4 3.4 1.6-3.4 1.6-1.6 3.4-1.6-3.4-3.4-1.6 3.4-1.6z" />
			</svg>
		</section>

		<!-- Gold -->
		<section class="card gold" style="--i: 1">
			<header>
				<h2><span class="badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.coins" /></svg></span>Gold</h2>
				<a href="/gold" class="more" @click="go($event, '/gold')">Gold price →</a>
			</header>
			<div class="gold-grid">
				<div class="figure">
					<span class="fig-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.globe" /></svg></span>
					<span class="label">World (XAU)</span>
					<strong>{{ spot ? usd(spot) : '—' }}</strong>
					<span class="muted small">USD per troy ounce</span>
				</div>
				<div class="figure">
					<span class="fig-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.bar" /></svg></span>
					<span class="label">{{ sjc ? sjc.name : 'Vàng miếng SJC' }}</span>
					<strong>{{ sjc ? million(sjc.sell) : '—' }}</strong>
					<span class="muted small">
						<template v-if="sjc">sell · buy {{ million(sjc.buy) }}</template>
						<template v-else>VND per lượng</template>
					</span>
				</div>
				<div class="figure">
					<span class="fig-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.swap" /></svg></span>
					<span class="label">USD → VND</span>
					<strong>{{ usdVnd ? Math.round(usdVnd).toLocaleString('vi-VN') : '—' }}</strong>
					<span class="muted small">₫ per US dollar</span>
				</div>
			</div>
		</section>

		<!-- Daily news, Vietnam then world -->
		<section v-for="(sec, n) in newsSections" :key="sec.id" :class="['card', 'news', sec.id]" :style="{ '--i': n + 2 }">
			<header>
				<h2><span class="badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="sec.icon" /></svg></span>{{ sec.title }}</h2>
				<a href="/daily" class="more" @click="go($event, '/daily')">Daily news →</a>
			</header>
			<p v-if="newsError" class="muted">{{ newsError }}</p>
			<p v-else-if="!news" class="muted">Loading headlines...</p>
			<template v-else>
				<a v-if="sec.items[0]" class="lead" :href="sec.items[0].link" target="_blank" rel="noopener noreferrer">
					<img
						v-if="hasImage(sec.items[0])"
						:src="sec.items[0].image"
						alt=""
						referrerpolicy="no-referrer"
						@error="markBroken(sec.items[0].link)"
					/>
					<span v-else class="lead-fallback"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="sec.icon" /></svg></span>
					<span class="lead-text">
						<span class="meta">{{ sec.items[0].source }} · {{ ago(sec.items[0].date) }}</span>
						<strong>{{ sec.items[0].title }}</strong>
					</span>
				</a>
				<ol class="headlines">
					<li v-for="item in sec.items.slice(1)" :key="item.link">
						<a :href="item.link" target="_blank" rel="noopener noreferrer" class="row">
							<span class="row-text">
								<span class="title">{{ item.title }}</span>
								<span class="meta">{{ item.source }} · {{ ago(item.date) }}</span>
							</span>
							<img
								v-if="hasImage(item)"
								:src="item.image"
								alt=""
								loading="lazy"
								referrerpolicy="no-referrer"
								@error="markBroken(item.link)"
							/>
						</a>
					</li>
				</ol>
			</template>
		</section>

		<!-- Weather -->
		<section class="card weather" style="--i: 4">
			<header>
				<h2><span class="badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.cloudSun" /></svg></span>Weather</h2>
				<a href="/weather" class="more" @click="go($event, '/weather')">All cities →</a>
			</header>
			<p v-if="!cities.length" class="muted">Loading cities...</p>
			<ul v-else class="cities">
				<li v-for="c in cities.slice(0, 6)" :key="c.id" :class="weatherClass(c)">
					<span class="wx-icon">
						<img v-if="weather[key(c)] && weather[key(c)].icon" :src="`https://openweathermap.org/img/wn/${weather[key(c)].icon}@2x.png`" alt="" width="44" height="44" />
					</span>
					<span class="city">
						{{ c.name }}
						<small class="muted">{{ c.country }}<template v-if="weather[key(c)] && weather[key(c)].description"> · {{ weather[key(c)].description }}</template></small>
					</span>
					<strong class="temp">{{ weather[key(c)] && weather[key(c)].temp !== undefined ? formatTemp(weather[key(c)].temp, unit, true) : '—' }}</strong>
				</li>
			</ul>
		</section>

		<!-- Tech news -->
		<section class="card tech" style="--i: 5">
			<header>
				<h2><span class="badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS.code" /></svg></span>Tech news</h2>
				<a href="/news" class="more" @click="go($event, '/news')">Tech news →</a>
			</header>
			<p v-if="techError" class="muted">{{ techError }}</p>
			<p v-else-if="!tech.length" class="muted">Loading Java, Magento, AI and Kafka news...</p>
			<ol v-else class="headlines ranked">
				<li v-for="(item, n) in tech" :key="item.id">
					<span class="rank">{{ n + 1 }}</span>
					<span class="row-text">
						<a :href="item.url" target="_blank" rel="noopener noreferrer" class="title">{{ item.title }}</a>
						<span class="meta">
							<span v-for="t in item.topics" :key="t" class="tag">{{ topicLabel(t) }}</span>
							{{ item.source }} · ▲ {{ item.score }} · {{ ago(item.date) }}
						</span>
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
import { sortCities } from '../cityOrder';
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

// stroke icons, 24x24
const ICONS = {
	calendar: 'M8 2v4 M16 2v4 M3 10h18 M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z',
	coins: 'M12 3c-4.4 0-8 1.3-8 3s3.6 3 8 3 8-1.3 8-3-3.6-3-8-3z M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6 M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6',
	globe: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M2 12h20 M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z',
	bar: 'M2 19h20 M4 19l2.5-7h11l2.5 7 M8 12l1.5-5h5l1.5 5',
	swap: 'M3 8h16l-4-4 M21 16H5l4 4',
	star: 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9z',
	cloudSun: 'M12 2v2 M4.93 4.93l1.41 1.41 M20 12h2 M19.07 4.93l-1.41 1.41 M15.95 12.65a4 4 0 0 0-5.93-4.13 M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z',
	code: 'M16 18l6-6-6-6 M8 6l-6 6 6 6',
	paper: 'M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2 M18 14h-8 M15 18h-5 M10 6h8v4h-8z',
	note: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8',
	boxes: 'M9 3h6v6H9z M2 15h6v6H2z M16 15h6v6h-6z M12 9v3 M5 15v-3h14v3'
};

const QUICK = [
	{ path: '/weather', label: 'Weather', tone: 'weather', icon: ICONS.cloudSun },
	{ path: '/gold', label: 'Gold', tone: 'gold', icon: ICONS.coins },
	{ path: '/daily', label: 'Daily news', tone: 'news', icon: ICONS.paper },
	{ path: '/news', label: 'Tech news', tone: 'tech', icon: ICONS.code },
	{ path: '/notes', label: 'Notes', tone: 'world', icon: ICONS.note },
	{ path: '/playground', label: 'Playground', tone: 'weather', icon: ICONS.boxes }
];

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
			ICONS,
			QUICK,
			now: new Date(),
			broken: {},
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
		greeting() {
			const h = this.now.getHours();
			if (h < 5) return 'Good night';
			if (h < 12) return 'Good morning';
			if (h < 18) return 'Good afternoon';
			return 'Good evening';
		},
		today() {
			return this.now.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
		},
		authKey() {
			if (!auth.ready) return null;
			return auth.session ? auth.session.user.id : 'guest';
		},
		newsSections() {
			const items = (this.news && this.news.items) || [];
			const lang = localStorage.getItem('daily-lang') || 'vi';
			return [
				{ id: 'vietnam', title: 'Việt Nam', icon: ICONS.star, items: mixSources(items.filter((i) => i.section === 'vietnam' && i.lang === lang)) },
				{ id: 'world', title: 'World', icon: ICONS.globe, items: mixSources(items.filter((i) => i.section === 'world')) }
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
		this.now = new Date();
		this.unit = localStorage.getItem('unit') === 'F' ? 'F' : 'C';
		// so may the order of the cities, which can bring a new one into the first six
		this.cities = sortCities(this.cities);
		this.cities.slice(0, 6).forEach((c) => {
			if (!this.weather[this.key(c)]) this.loadWeather(c);
		});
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
		hasImage(item) {
			return item.image && !this.broken[item.link];
		},
		markBroken(link) {
			this.broken = { ...this.broken, [link]: true };
		},
		// tints the row from the OpenWeatherMap icon code: 01d, 10n, ...
		weatherClass(c) {
			const w = this.weather[this.key(c)];
			if (!w || !w.icon) return '';
			const code = w.icon.slice(0, 2);
			const kind = { '01': 'clear', '02': 'clouds', '03': 'clouds', '04': 'clouds', '09': 'rain', '10': 'rain', '11': 'storm', '13': 'snow', '50': 'mist' }[code] || 'clouds';
			return [`wx-${kind}`, w.icon.endsWith('n') && 'wx-night'];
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
			this.cities = sortCities(cities.map((c, i) => ({ ...c, id: c.id || `default-${i}` })));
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
	gap: 18px;
	text-align: left;
}
.muted { color: var(--muted); }
.small { font-size: 13px; }

svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

/* ---------- Banner ---------- */
.banner {
	grid-column: 1 / -1;
	position: relative;
	display: grid;
	grid-template-columns: minmax(0, 1fr) 300px;
	align-items: center;
	gap: 24px;
	margin-top: 24px;
	padding: 32px 36px;
	overflow: hidden;
	border: 1px solid var(--border);
	border-radius: 24px;
	background:
		radial-gradient(28rem 18rem at 0% 0%, var(--glow-1), transparent 70%),
		radial-gradient(26rem 18rem at 100% 100%, var(--glow-2), transparent 70%),
		var(--surface);
	box-shadow: var(--shadow);
	animation: rise 0.5s ease both;
}
/* faint dotted grid behind the banner */
.banner::before {
	content: '';
	position: absolute;
	inset: 0;
	background-image: radial-gradient(var(--border) 1px, transparent 1px);
	background-size: 22px 22px;
	mask-image: linear-gradient(90deg, transparent 30%, #000);
	-webkit-mask-image: linear-gradient(90deg, transparent 30%, #000);
	pointer-events: none;
}
.banner-text { position: relative; display: grid; justify-items: start; gap: 6px; }
.greeting {
	padding: 3px 12px;
	font-size: 13px;
	font-weight: 600;
	letter-spacing: 0.04em;
	text-transform: uppercase;
	color: var(--accent-2);
	border: 1px solid var(--border);
	border-radius: 999px;
	background: var(--input-bg);
}
.banner h1 {
	margin: 4px 0 0;
	font-size: clamp(32px, 5vw, 52px);
	line-height: 1.1;
	letter-spacing: -0.02em;
	background: var(--gradient);
	-webkit-background-clip: text;
	background-clip: text;
	color: transparent;
}
.banner p { margin: 0; color: var(--muted); font-size: 18px; }
.today { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: 14px; }
.today svg { width: 16px; height: 16px; }

.quick { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.chip {
	--c: var(--accent);
	display: inline-flex;
	align-items: center;
	gap: 7px;
	padding: 7px 14px;
	font-size: 14px;
	font-weight: 500;
	color: var(--text);
	text-decoration: none;
	border: 1px solid color-mix(in srgb, var(--c) 40%, var(--border));
	border-radius: 999px;
	background: color-mix(in srgb, var(--c) 12%, transparent);
	transition: transform 0.15s, background 0.2s, box-shadow 0.2s;
}
.chip svg { width: 16px; height: 16px; color: var(--c); }
.chip:hover {
	transform: translateY(-2px);
	background: color-mix(in srgb, var(--c) 22%, transparent);
	box-shadow: 0 6px 18px color-mix(in srgb, var(--c) 25%, transparent);
}
.chip.gold, .card.gold { --c: var(--c-gold); }
.chip.news, .card.vietnam { --c: var(--c-news); }
.chip.world, .card.world { --c: var(--c-world); }
.chip.weather, .card.weather { --c: var(--c-weather); }
.chip.tech, .card.tech { --c: var(--c-tech); }

/* illustration */
.art { position: relative; width: 100%; height: auto; overflow: visible; stroke: none; }
.stop-a { stop-color: var(--accent); }
.stop-b { stop-color: var(--accent-2); }
.orbit { fill: none; stroke: var(--muted); stroke-width: 1.2; stroke-dasharray: 4 6; opacity: 0.45; }
.globe { fill: url(#home-globe); }
.meridian { fill: none; stroke: var(--on-accent); stroke-width: 1.5; opacity: 0.3; }
.coin { fill: var(--c-gold); }
.coin-ring { fill: none; stroke: var(--on-accent); stroke-width: 1.5; opacity: 0.35; }
.coin-text { fill: var(--on-accent); font-size: 15px; font-weight: 700; opacity: 0.7; }
.sun { fill: var(--c-gold); opacity: 0.9; }
.cloud { fill: var(--popover); stroke: var(--c-weather); stroke-width: 2; }
.paper { fill: var(--popover); stroke: var(--border); stroke-width: 1.5; }
.paper-head { fill: var(--c-news); opacity: 0.85; }
.paper-line { fill: none; stroke: var(--muted); stroke-width: 2.5; stroke-linecap: round; opacity: 0.6; }
.code { fill: var(--popover); stroke: var(--c-tech); stroke-width: 1.5; }
.code-text { fill: var(--c-tech); font: 700 16px ui-monospace, Menlo, monospace; }
.spark { fill: var(--accent-2); opacity: 0.8; }

.float { animation: float 6s ease-in-out infinite; transform-box: fill-box; }
.f2 { animation-delay: -1.2s; }
.f3 { animation-delay: -2.4s; animation-duration: 7s; }
.f4 { animation-delay: -3.6s; }
.f5 { animation-delay: -4.8s; animation-duration: 7.5s; }
@keyframes float {
	0%, 100% { transform: translateY(0); }
	50% { transform: translateY(-6px); }
}
@keyframes rise {
	from { opacity: 0; transform: translateY(14px); }
	to { opacity: 1; transform: none; }
}

/* ---------- Cards ---------- */
.card {
	--c: var(--accent);
	position: relative;
	padding: 20px 22px;
	overflow: hidden;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
	min-width: 0;
	transition: border-color 0.2s, box-shadow 0.2s, transform 0.2s;
	animation: rise 0.5s ease both;
	animation-delay: calc(var(--i, 0) * 70ms);
}
/* colored glow in the top corner and a thin accent line */
.card::before {
	content: '';
	position: absolute;
	inset: 0;
	background:
		linear-gradient(90deg, var(--c), transparent 70%) top / 100% 3px no-repeat,
		radial-gradient(18rem 9rem at 100% 0%, color-mix(in srgb, var(--c) 14%, transparent), transparent 70%);
	pointer-events: none;
}
.card:hover {
	border-color: color-mix(in srgb, var(--c) 45%, var(--border));
	box-shadow: 0 10px 30px color-mix(in srgb, var(--c) 14%, transparent);
}
.card > * { position: relative; }
.gold { grid-column: 1 / -1; }

header {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	margin-bottom: 14px;
}
h2 { display: flex; align-items: center; gap: 10px; margin: 0; font-size: 19px; }
.badge {
	display: grid;
	place-items: center;
	width: 34px;
	height: 34px;
	flex: none;
	color: var(--c);
	border-radius: 10px;
	background: color-mix(in srgb, var(--c) 16%, transparent);
	border: 1px solid color-mix(in srgb, var(--c) 30%, transparent);
}
.badge svg { width: 18px; height: 18px; }
.more { font-size: 14px; color: var(--accent-2); text-decoration: none; white-space: nowrap; }
.more:hover { text-decoration: underline; }

/* Gold */
.gold-grid {
	display: grid;
	grid-template-columns: repeat(3, minmax(0, 1fr));
	gap: 12px;
}
.figure {
	position: relative;
	display: grid;
	gap: 2px;
	padding: 14px 16px 14px 62px;
	border-radius: 14px;
	background: var(--input-bg);
	border: 1px solid var(--border);
	min-width: 0;
}
.fig-icon {
	position: absolute;
	left: 14px;
	top: 16px;
	display: grid;
	place-items: center;
	width: 36px;
	height: 36px;
	color: var(--c);
	border-radius: 50%;
	background: color-mix(in srgb, var(--c) 14%, transparent);
}
.fig-icon svg { width: 18px; height: 18px; }
.label { color: var(--muted); font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.figure strong { font-size: clamp(20px, 3vw, 28px); line-height: 1.2; font-variant-numeric: tabular-nums; }

/* News */
.lead {
	display: block;
	position: relative;
	margin-bottom: 14px;
	overflow: hidden;
	border-radius: 12px;
	aspect-ratio: 2 / 1;
	max-height: 240px;
	width: 100%;
	color: var(--text);
	text-decoration: none;
	background: var(--input-bg);
	border: 1px solid var(--border);
}
.lead img {
	position: absolute;
	inset: 0;
	width: 100%;
	height: 100%;
	object-fit: cover;
	transition: transform 0.4s ease;
}
.lead:hover img { transform: scale(1.04); }
.lead-fallback {
	position: absolute;
	inset: 0;
	display: grid;
	place-items: center;
	color: var(--c);
	background: radial-gradient(circle at 30% 20%, color-mix(in srgb, var(--c) 25%, transparent), transparent 70%);
}
.lead-fallback svg { width: 64px; height: 64px; opacity: 0.5; stroke-width: 1.3; }
/* text sits on a dark scrim, so it stays white in both themes */
.lead-text {
	position: absolute;
	inset: auto 0 0;
	display: grid;
	gap: 2px;
	padding: 40px 16px 14px;
	color: #fff;
	background: linear-gradient(transparent, rgba(0, 0, 0, 0.8));
}
.lead-text strong { font-size: 17px; line-height: 1.3; }
.lead-text .meta { color: rgba(255, 255, 255, 0.8); }

.headlines { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.headlines li { min-width: 0; }
.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto;
	align-items: center;
	gap: 12px;
	padding: 8px 10px;
	margin: 0 -10px;
	border-radius: 10px;
	text-decoration: none;
	transition: background 0.2s;
}
.row:hover { background: var(--surface-hover); }
.row img {
	width: 64px;
	height: 48px;
	object-fit: cover;
	border-radius: 8px;
	border: 1px solid var(--border);
}
.row-text { display: grid; gap: 3px; min-width: 0; }
.title { color: var(--text); text-decoration: none; font-weight: 500; line-height: 1.35; }
.row:hover .title, a.title:hover { color: var(--accent-2); }
.meta { color: var(--muted); font-size: 12.5px; }

/* Weather */
.cities { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.cities li {
	--wx: var(--c-weather);
	display: grid;
	grid-template-columns: 48px 1fr auto;
	align-items: center;
	gap: 10px;
	padding: 4px 12px 4px 4px;
	border-radius: 12px;
	border: 1px solid var(--border);
	background: linear-gradient(90deg, color-mix(in srgb, var(--wx) 24%, transparent), transparent 80%);
	transition: transform 0.15s;
}
.cities li:hover { transform: translateX(3px); }
.cities li.wx-clear { --wx: var(--c-gold); }
.cities li.wx-rain, .cities li.wx-storm { --wx: var(--accent); }
.cities li.wx-snow, .cities li.wx-mist { --wx: var(--muted); }
.cities li.wx-night { --wx: var(--c-world); }
.wx-icon {
	display: grid;
	place-items: center;
	width: 48px;
	height: 48px;
	border-radius: 10px;
	background: var(--icon-bg);
}
.wx-icon img { width: 44px; height: 44px; }
.city { display: grid; font-weight: 500; line-height: 1.3; }
.city small { font-weight: 400; text-transform: capitalize; }
.temp { font-size: 20px; font-variant-numeric: tabular-nums; }

/* Tech */
.ranked { gap: 12px; }
.ranked li { display: grid; grid-template-columns: 30px minmax(0, 1fr); gap: 10px; align-items: start; }
.rank {
	display: grid;
	place-items: center;
	width: 28px;
	height: 28px;
	font-size: 13px;
	font-weight: 700;
	color: var(--c);
	border-radius: 8px;
	background: color-mix(in srgb, var(--c) 15%, transparent);
}
.ranked li:first-child .rank { color: var(--on-accent); background: var(--c); }
.tag {
	display: inline-block;
	margin-right: 4px;
	padding: 0 7px;
	font-size: 11px;
	font-weight: 600;
	color: var(--c);
	border: 1px solid color-mix(in srgb, var(--c) 40%, transparent);
	border-radius: 999px;
}

@media (max-width: 900px) {
	.banner { grid-template-columns: 1fr; }
	.art { display: none; }
}
@media (max-width: 760px) {
	.home { grid-template-columns: 1fr; }
	.gold-grid { grid-template-columns: 1fr; }
	.banner { padding: 24px 20px; margin-top: 12px; }
}
</style>
