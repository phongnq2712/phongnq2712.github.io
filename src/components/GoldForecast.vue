<template>
	<div class="forecast">
		<p v-if="error" class="error">{{ error }}</p>
		<p v-else-if="!model" class="muted">Loading the trend...</p>

		<template v-if="model">
			<!-- Trend -->
			<section class="card">
				<div class="trend-head">
					<div>
						<span class="label">Trend</span>
						<h3 :class="['trend', model.trend.tone]">{{ model.trend.icon }} {{ model.trend.label }}</h3>
						<p class="muted small">{{ model.trend.why }}</p>
					</div>
					<div class="returns">
						<div v-for="r in model.returns" :key="r.label">
							<span>{{ r.label }}</span>
							<strong :class="r.pct >= 0 ? 'up' : 'down'">{{ r.pct >= 0 ? '▲ +' : '▼ ' }}{{ r.pct.toFixed(1) }}%</strong>
						</div>
					</div>
				</div>

				<div class="signals">
					<div v-for="s in model.signals" :key="s.name" class="signal">
						<div class="signal-top">
							<span>{{ s.name }}</span>
							<strong :class="s.tone">{{ s.value }}</strong>
						</div>
						<p>{{ s.text }}</p>
					</div>
				</div>
			</section>

			<!-- Projection -->
			<section class="card">
				<span class="label">Projection</span>
				<h3 class="proj-title">If the last 90 days' trend continues</h3>

				<div class="proj-cards">
					<div v-for="p in model.projections" :key="p.label" class="proj">
						<span class="muted">{{ p.label }} · {{ p.dateText }}</span>
						<strong class="proj-mid">{{ format(convert(p.mid)) }}</strong>
						<span :class="p.mid >= model.anchor ? 'up' : 'down'">
							{{ p.mid >= model.anchor ? '▲ +' : '▼ ' }}{{ (((p.mid - model.anchor) / model.anchor) * 100).toFixed(1) }}% from now
						</span>
						<span class="range">Likely range (80%): {{ format(convert(p.low)) }} – {{ format(convert(p.high)) }}</span>
					</div>
				</div>

				<!-- chart: last 120 days + the projection cone for 30 days -->
				<div ref="box" class="chart-box">
					<svg
						v-if="width"
						:width="width"
						:height="H"
						role="img"
						:aria-label="`Gold price over the last 120 days and a projection for the next 30 days, ending between ${format(convert(model.projections[1].low))} and ${format(convert(model.projections[1].high))}.`"
						@pointermove="onMove"
						@pointerleave="hover = null"
					>
						<g v-for="t in yTicks" :key="t.label">
							<line :x1="0" :x2="plotW" :y1="y(t.at)" :y2="y(t.at)" class="grid" />
							<text :x="plotW + 8" :y="y(t.at) + 4" class="axis">{{ formatAxis(t.label) }}</text>
						</g>
						<text v-for="t in xTicks" :key="t" :x="x(t)" :y="H - 6" class="axis" text-anchor="middle">{{ dateLabel(t) }}</text>

						<line :x1="x(0)" :x2="x(0)" :y1="PAD" :y2="plotH" class="today" />
						<text :x="x(0) + 6" :y="PAD + 10" class="axis">today</text>

						<path :d="conePath" class="cone" />
						<path :d="pathOf(model.future, 'mid')" class="mid-line" />
						<path :d="pathOf(model.history, 'p')" class="line" />

						<g v-if="hover">
							<line :x1="x(hover.d)" :x2="x(hover.d)" :y1="PAD" :y2="plotH" class="crosshair" />
							<circle :cx="x(hover.d)" :cy="y(hover.p ?? hover.mid)" r="5" class="dot" />
						</g>
					</svg>
					<div v-if="hover" class="tooltip" :style="tipStyle">
						<template v-if="hover.p != null">
							<strong>{{ format(convert(hover.p)) }}</strong>
							<span>{{ dateLabel(hover.d, true) }}</span>
						</template>
						<template v-else>
							<strong>{{ format(convert(hover.mid)) }} <small>projected</small></strong>
							<span>{{ format(convert(hover.low)) }} – {{ format(convert(hover.high)) }}</span>
							<span>{{ dateLabel(hover.d, true) }}</span>
						</template>
					</div>
				</div>
				<p class="legend muted small">
					<span><i class="sw line-sw"></i> price</span>
					<span><i class="sw mid-sw"></i> projected path</span>
					<span><i class="sw cone-sw"></i> likely range (80%)</span>
				</p>

				<details class="how">
					<summary>How is this calculated? (and why it is not a promise)</summary>
					<p>
						We fit a straight line through the logarithm of the last 90 daily closing prices: its slope is the trend, now
						{{ model.annual >= 0 ? '+' : '' }}{{ model.annual.toFixed(1) }}% a year. The projected price extends that line from today's
						price. The range comes from how much the price moved day to day over the same 90 days ({{ model.vol.toFixed(1) }}% a year,
						"volatility"): if gold keeps moving like that, 8 times out of 10 it would end up inside the shaded band.
					</p>
					<p>
						This is arithmetic on past prices, not a forecast from analysts. Gold reacts to news nobody can see in the chart: US
						interest rates, the dollar, inflation, wars and central bank buying. Do not use it as financial advice.
					</p>
				</details>
			</section>
		</template>
	</div>
</template>

<script>
const H = 260;
const PAD = 12;
const AXIS_W = 78;
const AXIS_H = 26;
const DAY = 86400;
const Z80 = 1.2816; // 80% of a normal distribution lies within ±1.28 standard deviations
const FIT_DAYS = 90;
const SHOW_DAYS = 120;
const AHEAD = 30;

const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const sma = (a, n) => mean(a.slice(-n));

// Wilder's RSI over n days: 0-100, above 70 = bought a lot recently, below 30 = sold a lot
function rsi(closes, n = 14) {
	let gain = 0;
	let loss = 0;
	for (let i = 1; i <= n; i++) {
		const d = closes[i] - closes[i - 1];
		if (d > 0) gain += d;
		else loss -= d;
	}
	gain /= n;
	loss /= n;
	for (let i = n + 1; i < closes.length; i++) {
		const d = closes[i] - closes[i - 1];
		gain = (gain * (n - 1) + Math.max(d, 0)) / n;
		loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
	}
	return loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
}

function niceTicks(min, max, count = 4) {
	const raw = (max - min || 1) / count;
	const mag = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
	const ticks = [];
	for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(+v.toFixed(6));
	return ticks;
}

export default {
	name: 'GoldForecast',
	props: {
		spot: { type: Number, default: null }, // USD per oz
		convert: { type: Function, required: true },
		format: { type: Function, required: true },
		formatAxis: { type: Function, required: true }
	},
	data() {
		return { H, PAD, closes: [], error: '', width: 0, hover: null };
	},
	computed: {
		model() {
			const all = this.closes;
			if (all.length < 370) return null; // the 1-year return needs a year of daily closes
			const ps = all.map((c) => c.p);
			const lastPaxg = ps[ps.length - 1];
			// the history is PAXG; scale it to today's spot price so the numbers match the headline
			const anchor = this.spot || lastPaxg;
			const k = anchor / lastPaxg;

			// trend line through log prices of the last 90 days
			const fit = ps.slice(-FIT_DAYS).map(Math.log);
			const xs = fit.map((_, i) => i);
			const mx = mean(xs);
			const my = mean(fit);
			let sxy = 0;
			let sxx = 0;
			xs.forEach((xv, i) => {
				sxy += (xv - mx) * (fit[i] - my);
				sxx += (xv - mx) ** 2;
			});
			const slope = sxy / sxx; // per day
			const rets = fit.slice(1).map((v, i) => v - fit[i]);
			const sd = Math.sqrt(mean(rets.map((r) => (r - mean(rets)) ** 2)));

			const at = (h) => ({
				mid: anchor * Math.exp(slope * h),
				low: anchor * Math.exp(slope * h - Z80 * sd * Math.sqrt(h)),
				high: anchor * Math.exp(slope * h + Z80 * sd * Math.sqrt(h))
			});
			const dateText = (h) => new Date(Date.now() + h * DAY * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
			const projections = [
				{ label: 'Next week', dateText: dateText(7), ...at(7) },
				{ label: 'Next month', dateText: dateText(30), ...at(30) }
			];

			const last = ps[ps.length - 1];
			const back = (days) => ((last - ps[ps.length - 1 - days]) / ps[ps.length - 1 - days]) * 100;
			const returns = [
				{ label: '1 week', pct: back(7) },
				{ label: '1 month', pct: back(30) },
				{ label: '3 months', pct: back(90) },
				{ label: '1 year', pct: back(365) }
			];

			const ma50 = sma(ps, 50);
			const ma200 = sma(ps, 200);
			const r = rsi(ps.slice(-120));
			const annual = (Math.exp(slope * 365) - 1) * 100;

			let trend;
			if (last > ma50 && ma50 > ma200 && slope > 0) {
				trend = { label: 'Uptrend', icon: '▲', tone: 'up', why: 'The price is above its 50-day average, which is above its 200-day average, and the last 90 days point up.' };
			} else if (last < ma50 && ma50 < ma200 && slope < 0) {
				trend = { label: 'Downtrend', icon: '▼', tone: 'down', why: 'The price is below its 50-day average, which is below its 200-day average, and the last 90 days point down.' };
			} else {
				trend = { label: 'Mixed', icon: '◆', tone: 'flat', why: 'The signals disagree: the short- and long-term averages and the recent direction do not all point the same way.' };
			}

			const signals = [
				{
					name: '50-day average',
					value: this.format(this.convert(ma50 * k)),
					tone: last > ma50 ? 'up' : 'down',
					text: last > ma50 ? 'Price is above it: the short-term trend is up.' : 'Price is below it: the short-term trend is down.'
				},
				{
					name: '200-day average',
					value: this.format(this.convert(ma200 * k)),
					tone: last > ma200 ? 'up' : 'down',
					text: last > ma200 ? 'Price is above it: the long-term trend is up.' : 'Price is below it: the long-term trend is down.'
				},
				{
					name: 'RSI (14 days)',
					value: r.toFixed(0),
					tone: r > 70 ? 'down' : r < 30 ? 'up' : 'flat',
					text:
						r > 70
							? 'Above 70: bought heavily lately ("overbought"); pullbacks are common.'
							: r < 30
								? 'Below 30: sold heavily lately ("oversold"); rebounds are common.'
								: 'Between 30 and 70: no extreme buying or selling.'
				},
				{
					name: '90-day direction',
					value: `${annual >= 0 ? '+' : ''}${annual.toFixed(1)}% / yr`,
					tone: annual >= 0 ? 'up' : 'down',
					text: 'The slope of the trend line used for the projection.'
				}
			];

			// chart data: d = days from today (negative = past)
			const n = ps.length;
			const history = ps.slice(-SHOW_DAYS).map((p, i) => ({ d: i - (Math.min(SHOW_DAYS, n) - 1), p: p * k }));
			const future = Array.from({ length: AHEAD + 1 }, (_, h) => ({ d: h, ...at(h) }));

			return { anchor, slope, annual, vol: sd * Math.sqrt(365) * 100, projections, returns, signals, trend, history, future };
		},
		plotW() {
			return Math.max(this.width - AXIS_W, 10);
		},
		plotH() {
			return H - AXIS_H;
		},
		yRange() {
			const vals = [...this.model.history.map((d) => d.p), ...this.model.future.flatMap((d) => [d.low, d.high])];
			const min = Math.min(...vals);
			const max = Math.max(...vals);
			const pad = (max - min) * 0.06;
			return { min: min - pad, max: max + pad };
		},
		yTicks() {
			const f = this.convert(1);
			const { min, max } = this.yRange;
			return niceTicks(min * f, max * f)
				.filter((t) => t >= min * f && t <= max * f)
				.map((t) => ({ label: t, at: t / f }));
		},
		xTicks() {
			return [-90, -60, -30, 0, 30].filter((d) => d >= this.model.history[0].d);
		},
		conePath() {
			const f = this.model.future;
			const top = f.map((d, i) => `${i ? 'L' : 'M'}${this.x(d.d).toFixed(1)},${this.y(d.high).toFixed(1)}`).join('');
			const bottom = [...f].reverse().map((d) => `L${this.x(d.d).toFixed(1)},${this.y(d.low).toFixed(1)}`).join('');
			return `${top}${bottom}Z`;
		},
		tipStyle() {
			const left = Math.min(Math.max(this.x(this.hover.d), 80), this.plotW - 80);
			return { left: `${left}px`, top: '0px' };
		}
	},
	async created() {
		try {
			const res = await fetch('https://api.kraken.com/0/public/OHLC?pair=PAXGUSD&interval=1440');
			const data = await res.json();
			if (data.error && data.error.length) throw new Error(data.error[0]);
			const key = Object.keys(data.result).find((k) => k !== 'last');
			this.closes = data.result[key].map((c) => ({ t: c[0], p: parseFloat(c[4]) }));
		} catch (e) {
			this.error = 'Could not load the price history for the trend.';
		}
	},
	watch: {
		model(m) {
			// the chart box exists only once the model is ready
			if (m && !this.resizer) {
				this.$nextTick(() => {
					this.resizer = new ResizeObserver(([entry]) => {
					// next frame: changing the chart size inside the callback would re-trigger it in the same frame
					requestAnimationFrame(() => (this.width = Math.floor(entry.contentRect.width)));
				});
					this.resizer.observe(this.$refs.box);
				});
			}
		}
	},
	beforeUnmount() {
		this.resizer && this.resizer.disconnect();
	},
	methods: {
		x(d) {
			const d0 = this.model.history[0].d;
			return ((d - d0) / (AHEAD - d0)) * this.plotW;
		},
		y(p) {
			const { min, max } = this.yRange;
			return PAD + (1 - (p - min) / (max - min)) * (this.plotH - PAD);
		},
		pathOf(points, key) {
			return points.map((d, i) => `${i ? 'L' : 'M'}${this.x(d.d).toFixed(1)},${this.y(d[key]).toFixed(1)}`).join('');
		},
		dateLabel(d, long) {
			const date = new Date(Date.now() + d * DAY * 1000);
			return date.toLocaleDateString(undefined, long ? { weekday: 'short', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric' });
		},
		onMove(event) {
			const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
			if (px > this.plotW) return (this.hover = null);
			const d0 = this.model.history[0].d;
			const d = Math.round(d0 + (px / this.plotW) * (AHEAD - d0));
			this.hover = d <= 0 ? this.model.history.find((h) => h.d === d) : this.model.future.find((f) => f.d === d);
		}
	}
};
</script>

<style scoped>
.forecast { display: grid; gap: 16px; }
.card {
	padding: 20px 22px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
}
.muted { color: var(--muted); }
.small { font-size: 13px; }
.error { color: var(--danger); }
.label { color: var(--muted); font-size: 13px; text-transform: uppercase; letter-spacing: 0.06em; }
.up { color: var(--hl-string); }
.down { color: var(--danger); }
.flat { color: var(--hl-type); }

.trend-head {
	display: flex;
	flex-wrap: wrap;
	justify-content: space-between;
	gap: 16px;
}
.trend { margin: 2px 0 4px; font-size: 28px; }
.trend-head p { margin: 0; max-width: 60ch; }
.returns { display: flex; flex-wrap: wrap; gap: 8px 22px; }
.returns div { display: grid; }
.returns span { color: var(--muted); font-size: 13px; }
.returns strong { font-variant-numeric: tabular-nums; }

.signals {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
	gap: 10px;
	margin-top: 16px;
}
.signal { padding: 12px 14px; background: var(--code-bg); border-radius: 12px; }
.signal-top { display: flex; justify-content: space-between; gap: 8px; font-size: 14px; }
.signal-top strong { font-variant-numeric: tabular-nums; }
.signal p { margin: 4px 0 0; font-size: 13px; color: var(--muted); }

.proj-title { margin: 2px 0 14px; font-size: 20px; }
.proj-cards {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
	gap: 12px;
	margin-bottom: 18px;
}
.proj { display: grid; gap: 2px; padding: 14px 16px; background: var(--code-bg); border-radius: 12px; }
.proj span { font-size: 13px; }
.proj-mid { font-size: 28px; font-variant-numeric: tabular-nums; }
.range { color: var(--muted); }

.chart-box { position: relative; }
.chart-box svg { display: block; touch-action: pan-y; }
.grid { stroke: var(--border); }
.axis { fill: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.today { stroke: var(--muted); stroke-dasharray: 2 4; }
.line { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; }
.mid-line { fill: none; stroke: var(--accent-2); stroke-width: 2; stroke-dasharray: 6 5; }
.cone { fill: var(--accent-2); fill-opacity: 0.16; stroke: none; }
.crosshair { stroke: var(--muted); stroke-dasharray: 3 3; }
.dot { fill: var(--accent); stroke: var(--popover); stroke-width: 2; }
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
.tooltip span { color: var(--muted); }
.tooltip small { color: var(--muted); font-weight: 400; }

.legend { display: flex; flex-wrap: wrap; gap: 16px; margin: 8px 0 0; }
.legend span { display: flex; align-items: center; gap: 6px; }
.sw { display: inline-block; width: 18px; height: 3px; border-radius: 2px; }
.line-sw { background: var(--accent); }
.mid-sw { background: repeating-linear-gradient(90deg, var(--accent-2) 0 5px, transparent 5px 8px); }
.cone-sw { height: 10px; background: var(--accent-2); opacity: 0.3; }

.how { margin-top: 14px; font-size: 14px; }
.how summary { cursor: pointer; color: var(--accent-2); }
.how p { margin: 8px 0 0; max-width: 100ch; color: var(--muted); }
</style>
