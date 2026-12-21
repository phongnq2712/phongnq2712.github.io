<template>
	<section class="vn card" aria-labelledby="vn-title">
		<header class="head">
			<div>
				<span class="eyebrow">Giá vàng trong nước</span>
				<h3 id="vn-title">Vietnam gold prices</h3>
			</div>
			<span v-if="data" class="muted small">VND per lượng (37.5 g) · {{ updatedLabel }} · {{ data.source }}</span>
		</header>

		<p v-if="error && !data" class="error">{{ error }}</p>
		<p v-else-if="!data" class="muted">Loading Vietnam prices...</p>

		<template v-else>
			<div v-if="headline" class="summary">
				<div class="big">
					<span class="label">{{ headline.name }}</span>
					<div class="pair">
						<div><span>Buy</span><strong>{{ vnd(headline.buy) }}</strong></div>
						<div><span>Sell</span><strong>{{ vnd(headline.sell) }}</strong></div>
					</div>
				</div>
				<div v-if="premium" class="premium">
					<span class="label">Above the world price</span>
					<strong>+{{ million(premium.abs) }}</strong>
					<span class="muted small">
						{{ premium.pct.toFixed(1) }}% more than {{ million(worldVnd) }}, the world price converted to VND per lượng
					</span>
				</div>
			</div>

			<div class="chips" role="group" aria-label="Brand">
				<button :class="['chip', { active: !brand }]" @click="brand = ''">All</button>
				<button v-for="b in brands" :key="b" :class="['chip', { active: brand === b }]" @click="brand = b">{{ b }}</button>
			</div>

			<div class="table-wrap">
				<table>
					<thead>
						<tr>
							<th scope="col">Product</th>
							<th scope="col" class="num">Buy</th>
							<th scope="col" class="num">Sell</th>
							<th scope="col" class="num">Today</th>
						</tr>
					</thead>
					<tbody>
						<tr v-for="r in shownRows" :key="r.code">
							<th scope="row">
								<span class="brand">{{ r.brand }}</span>
								{{ r.name }}
							</th>
							<td class="num">{{ vnd(r.buy) }}</td>
							<td class="num">{{ vnd(r.sell) }}</td>
							<td :class="['num', 'chg', r.change > 0 ? 'up' : r.change < 0 ? 'down' : '']">
								<template v-if="r.change === null">—</template>
								<template v-else-if="r.change === 0">0</template>
								<template v-else>{{ r.change > 0 ? '▲ +' : '▼ ' }}{{ thousands(r.change) }}</template>
							</td>
						</tr>
					</tbody>
				</table>
			</div>
			<p class="muted small note">
				Buy is what the shop pays you, sell is what you pay. "Today" is the change in the sell price since yesterday.
				Prices are refreshed every 5 minutes while this tab is open; check with the shop before trading.
			</p>
		</template>
	</section>
</template>

<script>
import { fetchVnGold, BRAND_ORDER, headlineRow } from '../goldVn';

const REFRESH_MS = 5 * 60 * 1000;

export default {
	name: 'VnGoldPrices',
	props: {
		worldVnd: { type: Number, default: null } // world price, VND per lượng
	},
	data() {
		return { data: null, error: '', brand: '' };
	},
	computed: {
		brands() {
			const present = new Set(this.data.rows.map((r) => r.brand));
			return BRAND_ORDER.filter((b) => present.has(b));
		},
		shownRows() {
			const rows = this.brand ? this.data.rows.filter((r) => r.brand === this.brand) : this.data.rows;
			return [...rows].sort((a, b) => BRAND_ORDER.indexOf(a.brand) - BRAND_ORDER.indexOf(b.brand));
		},
		headline() {
			return headlineRow(this.data.rows);
		},
		premium() {
			if (!this.worldVnd || !this.headline) return null;
			const abs = this.headline.sell - this.worldVnd;
			return { abs, pct: (abs / this.worldVnd) * 100 };
		},
		updatedLabel() {
			const d = new Date(this.data.updatedAt);
			return d.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
		}
	},
	// The tab is lazy-loaded, so this nested component misses the tab's first
	// "activated": start on mount too, and let start() ignore the second call.
	mounted() {
		this.start();
	},
	activated() {
		this.start();
	},
	deactivated() {
		this.stop();
	},
	beforeUnmount() {
		this.stop();
	},
	methods: {
		start() {
			if (this.timer) return;
			this.load();
			this.timer = setInterval(this.load, REFRESH_MS);
		},
		stop() {
			clearInterval(this.timer);
			this.timer = null;
		},
		async load() {
			try {
				this.data = await fetchVnGold();
				this.error = '';
			} catch (e) {
				this.error = 'Could not load Vietnam gold prices right now. Please try again later.';
			}
		},
		vnd(v) {
			return v ? v.toLocaleString('vi-VN') : '—';
		},
		thousands(v) {
			return Math.abs(v).toLocaleString('vi-VN');
		},
		million(v) {
			return `${(v / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tr ₫`;
		}
	}
};
</script>

<style scoped>
.card {
	padding: 20px 22px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
}
.muted { color: var(--muted); }
.small { font-size: 13px; }
.error { color: var(--danger); }

.head {
	display: flex;
	flex-wrap: wrap;
	align-items: flex-end;
	justify-content: space-between;
	gap: 4px 12px;
	margin-bottom: 16px;
}
.eyebrow { color: var(--muted); font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; }
h3 { margin: 2px 0 0; font-size: 20px; }

.summary {
	display: grid;
	grid-template-columns: 1.3fr 1fr;
	gap: 12px;
	margin-bottom: 16px;
}
.summary > div {
	display: grid;
	align-content: start;
	gap: 6px;
	padding: 14px 16px;
	border-radius: 12px;
	background: var(--input-bg);
	border: 1px solid var(--border);
}
.label { color: var(--muted); font-size: 13px; }
.pair { display: flex; flex-wrap: wrap; gap: 8px 28px; }
.pair div { display: grid; }
.pair span { color: var(--muted); font-size: 12px; }
.pair strong, .premium strong {
	font-size: clamp(20px, 3.2vw, 26px);
	line-height: 1.2;
	font-variant-numeric: tabular-nums;
}
.premium strong { color: var(--hl-type); }

.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.chip {
	padding: 5px 12px;
	font-size: 13px;
	color: var(--muted);
	background: transparent;
	border-radius: 999px;
}
.chip.active { color: var(--on-accent); background: var(--gradient); border-color: transparent; }

.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 9px 10px; border-bottom: 1px solid var(--border); text-align: left; white-space: nowrap; }
thead th { color: var(--muted); font-size: 12px; font-weight: 600; }
tbody th { font-weight: 500; white-space: normal; min-width: 180px; }
tbody tr:last-child th, tbody tr:last-child td { border-bottom: 0; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.brand {
	display: inline-block;
	min-width: 66px;
	margin-right: 6px;
	padding: 1px 7px;
	font-size: 11px;
	font-weight: 700;
	text-align: center;
	color: var(--muted);
	border: 1px solid var(--border);
	border-radius: 999px;
}
.chg { font-size: 13px; }
.chg.up { color: var(--hl-string); }
.chg.down { color: var(--danger); }
.note { margin: 12px 0 0; }

@media (max-width: 640px) {
	.summary { grid-template-columns: 1fr; }
	.brand { display: none; }
}
</style>
