<template>
	<div class="gold">
		<!-- Headline: spot price -->
		<section class="headline card">
			<div class="price-block">
				<span class="label">Spot gold (XAU) · {{ unit.label }}</span>
				<strong class="price">{{ spot ? format(convert(spot.price)) : '—' }}</strong>
				<span v-if="change" :class="['change', change.abs >= 0 ? 'up' : 'down']">
					{{ change.abs >= 0 ? '▲' : '▼' }} {{ change.pct >= 0 ? '+' : '' }}{{ change.pct.toFixed(2) }}%
					<span class="muted">over {{ range.long }}</span>
				</span>
			</div>
			<div class="status">
				<span :class="['live', { on: wsLive }]">
					<i></i>{{ wsLive ? 'Live' : 'Connecting...' }}
				</span>
				<span v-if="spot" class="muted">Spot updated {{ ago(spot.updatedAt) }}</span>
				<span v-if="live" class="muted">PAXG {{ format(convert(live)) }}</span>
			</div>
		</section>

		<!-- Members only -->
		<a v-if="auth.session" class="card my-gold-link" href="/my-gold" @click="openMyGold">
			<span><strong>My gold</strong><span class="muted">Record what you bought and see your profit or loss</span></span>
			<span aria-hidden="true">→</span>
		</a>

		<!-- Controls -->
		<div class="controls">
			<div class="seg" role="group" aria-label="Time range">
				<button v-for="r in RANGES" :key="r.id" :class="{ active: rangeId === r.id }" @click="setRange(r.id)">{{ r.id }}</button>
			</div>
			<div class="seg" role="group" aria-label="Unit">
				<button
					v-for="u in UNITS"
					:key="u.id"
					:class="{ active: unitId === u.id }"
					:disabled="u.id === 'vnd' && !vndRate"
					@click="setUnit(u.id)"
				>
					{{ u.short }}
				</button>
			</div>
		</div>

		<!-- Chart -->
		<section class="card chart-card">
			<p v-if="error" class="error">{{ error }}</p>
			<p v-else-if="loading && !points.length" class="muted">Loading chart...</p>
			<div ref="box" class="chart-box">
				<svg
					v-if="points.length > 1 && width"
					:width="width"
					:height="HEIGHT"
					class="chart"
					role="img"
					:aria-label="ariaSummary"
					@pointermove="onMove"
					@pointerleave="hover = null"
				>
					<defs>
						<linearGradient id="gold-fill" x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" class="fill-top" />
							<stop offset="1" class="fill-bottom" />
						</linearGradient>
					</defs>

					<!-- grid + y labels (right side) -->
					<g v-for="t in yTicks" :key="'y' + t.label">
						<line :x1="0" :x2="plotW" :y1="y(t.at)" :y2="y(t.at)" class="grid" />
						<text :x="plotW + 8" :y="y(t.at) + 4" class="axis">{{ formatAxis(t.label) }}</text>
					</g>
					<!-- x labels -->
					<text v-for="t in xTicks" :key="'x' + t" :x="x(t)" :y="HEIGHT - 6" class="axis" text-anchor="middle">{{ formatTime(t, true) }}</text>

					<path :d="areaPath" fill="url(#gold-fill)" />
					<path :d="linePath" class="line" />
					<circle :cx="x(last.t)" :cy="y(last.p)" r="4" class="last-dot" />

					<!-- hover layer -->
					<g v-if="hover">
						<line :x1="x(hover.t)" :x2="x(hover.t)" :y1="PAD_TOP" :y2="plotH" class="crosshair" />
						<circle :cx="x(hover.t)" :cy="y(hover.p)" r="5" class="hover-dot" />
					</g>
				</svg>
				<div v-if="hover" class="tooltip" :style="tooltipStyle">
					<strong>{{ format(convert(hover.p)) }}</strong>
					<span>{{ formatTime(hover.t) }}</span>
				</div>
			</div>

			<div v-if="stats" class="stats">
				<div><span>Open</span><strong>{{ format(convert(stats.open)) }}</strong></div>
				<div><span>High</span><strong>{{ format(convert(stats.high)) }}</strong></div>
				<div><span>Low</span><strong>{{ format(convert(stats.low)) }}</strong></div>
				<div><span>Last</span><strong>{{ format(convert(stats.last)) }}</strong></div>
			</div>
		</section>

		<VnGoldPrices :world-vnd="worldVnd" />

		<GoldForecast :spot="spot ? spot.price : null" :convert="convert" :format="format" :format-axis="formatAxis" />

		<CurrencyConverter :rates="rates" :updated-at="ratesUpdatedAt" :gold-usd="spot ? spot.price : null" />

		<p class="note muted">
			The big number is the spot price of gold (XAU) from gold-api.com. The charts follow PAXG/USD on Kraken, live: PAXG is a
			token backed by one troy ounce of gold, so it moves with spot gold, usually within 1%. The trend and projection use
			daily PAXG closes, scaled to today's spot price.
			<template v-if="unitId === 'vnd'">
				VND per lượng (37.5 g) is the world price converted at {{ vndRate ? Math.round(vndRate).toLocaleString('vi-VN') : '?' }} ₫ per USD;
				shop prices in Vietnam (e.g. SJC) are usually higher.
			</template>
		</p>
	</div>
</template>

<script>
import { auth } from '../auth';
import GoldForecast from './GoldForecast.vue';
import CurrencyConverter from './CurrencyConverter.vue';
import VnGoldPrices from './VnGoldPrices.vue';

const OZ_GRAMS = 31.1034768;
const LUONG_GRAMS = 37.5;
const HEIGHT = 320;
const PAD_TOP = 14;
const AXIS_W = 78; // room for the y labels on the right
const AXIS_H = 26; // room for the x labels at the bottom
const SPOT_EVERY = 30 * 1000;

// Kraken returns the latest 720 candles of the given interval (minutes)
const RANGES = [
	{ id: '1D', long: '1 day', interval: 5, seconds: 86400 },
	{ id: '1W', long: '1 week', interval: 60, seconds: 7 * 86400 },
	{ id: '1M', long: '1 month', interval: 240, seconds: 30 * 86400 },
	{ id: '1Y', long: '1 year', interval: 1440, seconds: 365 * 86400 }
];

const UNITS = [
	{ id: 'oz', short: 'USD / oz', label: 'USD per troy ounce' },
	{ id: 'g', short: 'USD / g', label: 'USD per gram' },
	{ id: 'vnd', short: 'VND / lượng', label: 'VND per lượng (37.5 g)' }
];

const getJson = async (url) => {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res.json();
};

// "nice" axis ticks: 1, 2, 2.5 or 5 × 10^n
function niceTicks(min, max, count = 5) {
	const span = max - min || 1;
	const raw = span / count;
	const mag = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
	const ticks = [];
	for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(+v.toFixed(6));
	return ticks;
}

export default {
	name: 'GoldPrice',
	inject: ['navigate'],
	components: { GoldForecast, CurrencyConverter, VnGoldPrices },
	data() {
		return {
			auth,
			RANGES,
			UNITS,
			HEIGHT,
			PAD_TOP,
			rangeId: localStorage.getItem('gold-range') || '1D',
			unitId: localStorage.getItem('gold-unit') || 'oz',
			points: [], // { t: unix seconds, p: USD per oz }
			spot: null,
			live: null,
			rates: null, // units of each currency per 1 USD
			ratesUpdatedAt: null,
			wsLive: false,
			loading: false,
			error: '',
			width: 0,
			hover: null,
			now: Date.now()
		};
	},
	computed: {
		// world price in VND per lượng, to compare with Vietnamese shop prices
		worldVnd() {
			return this.spot && this.vndRate ? (this.spot.price / OZ_GRAMS) * LUONG_GRAMS * this.vndRate : null;
		},
		vndRate() {
			return (this.rates && this.rates.VND) || null;
		},
		range() {
			return RANGES.find((r) => r.id === this.rangeId) || RANGES[0];
		},
		unit() {
			return UNITS.find((u) => u.id === this.unitId) || UNITS[0];
		},
		last() {
			return this.points[this.points.length - 1];
		},
		plotW() {
			return Math.max(this.width - AXIS_W, 10);
		},
		plotH() {
			return HEIGHT - AXIS_H;
		},
		extent() {
			const ps = this.points.map((d) => d.p);
			const min = Math.min(...ps);
			const max = Math.max(...ps);
			const pad = (max - min) * 0.08 || max * 0.001;
			return { t0: this.points[0].t, t1: this.last.t, min: min - pad, max: max + pad };
		},
		// ticks are picked in the unit on screen, so labels land on round numbers in every unit
		factor() {
			return this.convert(1);
		},
		yTicks() {
			const { min, max } = this.extent;
			return niceTicks(min * this.factor, max * this.factor, 5)
				.filter((t) => t >= min * this.factor && t <= max * this.factor)
				.map((t) => ({ label: t, at: t / this.factor }));
		},
		xTicks() {
			const { t0, t1 } = this.extent;
			const n = Math.max(2, Math.min(6, Math.floor(this.plotW / 120)));
			return Array.from({ length: n }, (_, i) => t0 + ((t1 - t0) * (i + 0.5)) / n);
		},
		linePath() {
			return this.points.map((d, i) => `${i ? 'L' : 'M'}${this.x(d.t).toFixed(1)},${this.y(d.p).toFixed(1)}`).join('');
		},
		areaPath() {
			return `${this.linePath}L${this.x(this.last.t).toFixed(1)},${this.plotH}L${this.x(this.points[0].t).toFixed(1)},${this.plotH}Z`;
		},
		stats() {
			if (!this.points.length) return null;
			const ps = this.points.map((d) => d.p);
			return { open: ps[0], high: Math.max(...ps), low: Math.min(...ps), last: ps[ps.length - 1] };
		},
		change() {
			if (!this.stats) return null;
			const abs = this.stats.last - this.stats.open;
			return { abs, pct: (abs / this.stats.open) * 100 };
		},
		tooltipStyle() {
			const left = Math.min(Math.max(this.x(this.hover.t), 70), this.plotW - 70);
			return { left: `${left}px`, top: `${Math.max(this.y(this.hover.p) - 64, 0)}px` };
		},
		ariaSummary() {
			if (!this.stats) return 'Gold price chart';
			const f = (v) => this.format(this.convert(v));
			return `Gold price over ${this.range.long}: opened at ${f(this.stats.open)}, high ${f(this.stats.high)}, low ${f(this.stats.low)}, now ${f(this.stats.last)}.`;
		}
	},
	created() {
		this.loadCandles();
		this.loadRate();
	},
	mounted() {
		this.resizer = new ResizeObserver(([entry]) => {
					// next frame: changing the chart size inside the callback would re-trigger it in the same frame
					requestAnimationFrame(() => (this.width = Math.floor(entry.contentRect.width)));
				});
		this.resizer.observe(this.$refs.box);
	},
	// keep-alive: only stream prices while the tab is visible
	activated() {
		this.loadSpot();
		this.spotTimer = setInterval(this.loadSpot, SPOT_EVERY);
		this.clock = setInterval(() => (this.now = Date.now()), 5000);
		this.connect();
	},
	deactivated() {
		this.stopLive();
	},
	beforeUnmount() {
		this.stopLive();
		this.resizer && this.resizer.disconnect();
	},
	methods: {
		openMyGold(event) {
			// Ctrl/Cmd/Shift-click opens a new browser tab, as with any link
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
			event.preventDefault();
			this.navigate('/my-gold');
		},
		x(t) {
			const { t0, t1 } = this.extent;
			return ((t - t0) / (t1 - t0 || 1)) * this.plotW;
		},
		y(p) {
			const { min, max } = this.extent;
			return PAD_TOP + (1 - (p - min) / (max - min)) * (this.plotH - PAD_TOP);
		},
		convert(usdPerOz) {
			if (this.unitId === 'g') return usdPerOz / OZ_GRAMS;
			if (this.unitId === 'vnd') return (usdPerOz / OZ_GRAMS) * LUONG_GRAMS * (this.vndRate || 0);
			return usdPerOz;
		},
		format(v) {
			if (this.unitId === 'vnd') return `${Math.round(v).toLocaleString('vi-VN')} ₫`;
			return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
		},
		formatAxis(v) {
			if (this.unitId === 'vnd') return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}M ₫`;
			return `$${v.toLocaleString('en-US', { maximumFractionDigits: this.unitId === 'g' ? 2 : 0 })}`;
		},
		formatTime(t, short) {
			const d = new Date(t * 1000);
			if (this.rangeId === '1D') return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
			if (short && this.rangeId === '1Y') return d.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
			if (short) return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
			return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
		},
		ago(iso) {
			const s = Math.max(0, Math.round((this.now - new Date(iso).getTime()) / 1000));
			if (s < 60) return 'just now';
			if (s < 3600) return `${Math.round(s / 60)} min ago`;
			return `${Math.round(s / 3600)} h ago`;
		},
		setRange(id) {
			this.rangeId = id;
			localStorage.setItem('gold-range', id);
			this.loadCandles();
		},
		setUnit(id) {
			this.unitId = id;
			localStorage.setItem('gold-unit', id);
		},

		async loadCandles() {
			const range = this.range;
			this.loading = true;
			this.error = '';
			try {
				const data = await getJson(`https://api.kraken.com/0/public/OHLC?pair=PAXGUSD&interval=${range.interval}`);
				if (data.error && data.error.length) throw new Error(data.error[0]);
				const key = Object.keys(data.result).find((k) => k !== 'last');
				const from = Date.now() / 1000 - range.seconds;
				const points = data.result[key].map((c) => ({ t: c[0], p: parseFloat(c[4]) })).filter((d) => d.t >= from);
				if (range === this.range) this.points = points; // ignore answers for a range that is no longer selected
			} catch (e) {
				this.error = 'Could not load the gold chart. Please try again later.';
			} finally {
				this.loading = false;
			}
		},
		async loadSpot() {
			try {
				const data = await getJson('https://api.gold-api.com/price/XAU');
				this.spot = { price: data.price, updatedAt: data.updatedAt };
			} catch (e) {
				// keep the last known spot price
			}
		},
		async loadRate() {
			try {
				const data = await getJson('https://open.er-api.com/v6/latest/USD');
				this.rates = data.rates;
				this.ratesUpdatedAt = data.time_last_update_unix * 1000;
			} catch (e) {
				if (this.unitId === 'vnd') this.unitId = 'oz';
			}
		},

		// Kraken's public websocket: a message on every PAXG/USD trade
		connect() {
			this.closed = false;
			const ws = new WebSocket('wss://ws.kraken.com/v2');
			this.ws = ws;
			ws.onopen = () =>
				ws.send(JSON.stringify({ method: 'subscribe', params: { channel: 'ticker', symbol: ['PAXG/USD'] } }));
			ws.onmessage = (event) => {
				const msg = JSON.parse(event.data);
				if (msg.channel !== 'ticker' || !msg.data) return;
				this.wsLive = true;
				this.onTick(msg.data[0].last);
			};
			ws.onclose = () => {
				this.wsLive = false;
				if (!this.closed) this.retry = setTimeout(this.connect, 5000);
			};
			ws.onerror = () => ws.close();
		},
		onTick(price) {
			this.live = price;
			if (!this.points.length) return;
			// update the current candle, or start a new one when its interval is over
			const step = this.range.interval * 60;
			const t = Math.floor(Date.now() / 1000 / step) * step;
			const last = this.last;
			if (t > last.t) {
				this.points.push({ t, p: price });
				const from = Date.now() / 1000 - this.range.seconds;
				while (this.points.length > 2 && this.points[0].t < from) this.points.shift();
			} else {
				last.p = price;
			}
		},
		stopLive() {
			this.closed = true;
			clearTimeout(this.retry);
			clearInterval(this.spotTimer);
			clearInterval(this.clock);
			if (this.ws) this.ws.close();
			this.wsLive = false;
		},

		onMove(event) {
			const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
			if (px > this.plotW) return (this.hover = null);
			// binary search for the nearest point
			const pts = this.points;
			let lo = 0;
			let hi = pts.length - 1;
			while (hi - lo > 1) {
				const mid = (lo + hi) >> 1;
				if (this.x(pts[mid].t) < px) lo = mid;
				else hi = mid;
			}
			this.hover = Math.abs(this.x(pts[lo].t) - px) < Math.abs(this.x(pts[hi].t) - px) ? pts[lo] : pts[hi];
		}
	}
};
</script>

<style scoped>
.my-gold-link { display: flex; align-items: center; justify-content: space-between; gap: 12px; color: var(--text); text-decoration: none; }
.my-gold-link:hover { background: var(--surface-hover); border-color: var(--accent); }
.my-gold-link strong { display: block; }
.gold {
	display: grid;
	grid-template-columns: minmax(0, 1fr); /* a wide section must not stretch the page on phones */
	gap: 16px;
	text-align: left;
}
.card {
	padding: 20px 22px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
}
.muted { color: var(--muted); }
.error { color: var(--danger); }

.headline {
	display: flex;
	flex-wrap: wrap;
	align-items: flex-end;
	justify-content: space-between;
	gap: 16px;
}
.price-block { display: grid; gap: 2px; }
.label { color: var(--muted); font-size: 14px; }
.price {
	font-size: clamp(34px, 6vw, 52px);
	line-height: 1.1;
	letter-spacing: -0.02em;
	font-variant-numeric: tabular-nums;
}
.change { font-weight: 600; font-size: 15px; }
.change.up { color: var(--hl-string); }
.change.down { color: var(--danger); }
.change .muted { font-weight: 400; }

.status { display: grid; justify-items: end; gap: 2px; font-size: 13px; }
.live { display: flex; align-items: center; gap: 6px; color: var(--muted); font-weight: 600; }
.live i {
	width: 8px;
	height: 8px;
	border-radius: 50%;
	background: var(--muted);
}
.live.on { color: var(--text); }
.live.on i {
	background: var(--hl-string);
	box-shadow: 0 0 0 0 var(--hl-string);
	animation: pulse 1.6s ease-out infinite;
}
@keyframes pulse {
	0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--hl-string) 60%, transparent); }
	100% { box-shadow: 0 0 0 8px transparent; }
}

.controls {
	display: flex;
	flex-wrap: wrap;
	justify-content: space-between;
	gap: 10px;
}
.seg {
	display: flex;
	gap: 4px;
	padding: 4px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: 999px;
}
.seg button {
	padding: 6px 14px;
	font-size: 14px;
	color: var(--muted);
	background: transparent;
	border: none;
	border-radius: 999px;
}
.seg button:hover { color: var(--text); }
.seg button.active { color: var(--on-accent); font-weight: 600; background: var(--gradient); }

.chart-card { padding: 16px 12px 16px 18px; }
.chart-box { position: relative; min-height: 40px; }
.chart { display: block; touch-action: pan-y; }
.grid { stroke: var(--border); stroke-width: 1; }
.axis { fill: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.line { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.fill-top { stop-color: var(--accent); stop-opacity: 0.28; }
.fill-bottom { stop-color: var(--accent); stop-opacity: 0; }
.last-dot { fill: var(--accent); stroke: var(--popover); stroke-width: 2; }
.crosshair { stroke: var(--muted); stroke-width: 1; stroke-dasharray: 3 3; }
.hover-dot { fill: var(--accent); stroke: var(--popover); stroke-width: 2; }

.tooltip {
	position: absolute;
	transform: translateX(-50%);
	display: grid;
	padding: 6px 10px;
	font-size: 13px;
	white-space: nowrap;
	pointer-events: none;
	background: var(--popover);
	border: 1px solid var(--border);
	border-radius: 8px;
	box-shadow: var(--shadow);
}
.tooltip strong { font-variant-numeric: tabular-nums; }
.tooltip span { color: var(--muted); }

.stats {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
	gap: 10px;
	margin-top: 14px;
	padding-top: 14px;
	border-top: 1px solid var(--border);
}
.stats div { display: grid; }
.stats span { color: var(--muted); font-size: 13px; }
.stats strong { font-variant-numeric: tabular-nums; }

.note { margin: 0; font-size: 13px; max-width: 110ch; }

@media (max-width: 600px) {
	.status { justify-items: start; }
}
</style>
