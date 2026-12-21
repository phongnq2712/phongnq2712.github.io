<template>
	<section class="converter card" aria-labelledby="cc-title">
		<header>
			<h3 id="cc-title">Currency converter</h3>
			<span v-if="updatedAt" class="muted small">Rates of {{ updatedLabel }}</span>
		</header>

		<p v-if="!rates" class="muted">Loading exchange rates...</p>
		<template v-else>
			<div class="fields">
				<label class="amount">
					<span>Amount</span>
					<input v-model="amount" type="text" inputmode="decimal" placeholder="0" autocomplete="off" />
				</label>
				<label>
					<span>From</span>
					<select v-model="from" @change="save">
						<optgroup v-for="g in groups" :key="g.label" :label="g.label">
							<option v-for="c in g.codes" :key="c" :value="c">{{ c }} · {{ name(c) }}</option>
						</optgroup>
					</select>
				</label>
				<button class="swap" type="button" title="Swap currencies" aria-label="Swap currencies" @click="swap">⇄</button>
				<label>
					<span>To</span>
					<select v-model="to" @change="save">
						<optgroup v-for="g in groups" :key="g.label" :label="g.label">
							<option v-for="c in g.codes" :key="c" :value="c">{{ c }} · {{ name(c) }}</option>
						</optgroup>
					</select>
				</label>
			</div>

			<div class="result" aria-live="polite">
				<template v-if="result !== null">
					<span class="muted">{{ fmt(value, from) }} {{ from }} =</span>
					<strong>{{ fmt(result, to) }} {{ to }}</strong>
					<span class="muted small">1 {{ from }} = {{ fmt(rate(from, to), to, true) }} {{ to }} · 1 {{ to }} = {{ fmt(rate(to, from), from, true) }} {{ from }}</span>
				</template>
				<span v-else-if="amount.trim()" class="error">Enter a number, e.g. 1,250.50</span>
				<span v-else class="muted">Enter an amount to convert.</span>
			</div>
		</template>

		<p class="muted small note">
			Mid-market rates from open.er-api.com, updated once a day; banks and exchange shops add a margin.
			XAU is one troy ounce of gold at the live spot price above.
		</p>
	</section>
</template>

<script>
// shown first, in this order; every other currency follows alphabetically
const POPULAR = ['VND', 'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'KRW', 'SGD', 'AUD', 'CAD', 'NZD', 'CHF', 'HKD', 'TWD', 'THB'];

let names = null;
try {
	names = new Intl.DisplayNames(['en'], { type: 'currency' });
} catch (e) {
	// older browsers: codes only
}

export default {
	name: 'CurrencyConverter',
	props: {
		rates: { type: Object, default: null }, // units per 1 USD
		updatedAt: { type: Number, default: null },
		goldUsd: { type: Number, default: null } // USD per troy ounce
	},
	data() {
		return {
			amount: localStorage.getItem('cc-amount') || '100',
			from: localStorage.getItem('cc-from') || 'USD',
			to: localStorage.getItem('cc-to') || 'VND'
		};
	},
	computed: {
		allRates() {
			if (!this.rates) return {};
			const r = { ...this.rates };
			if (this.goldUsd) r.XAU = 1 / this.goldUsd;
			else delete r.XAU;
			return r;
		},
		groups() {
			const codes = Object.keys(this.allRates);
			const popular = POPULAR.filter((c) => codes.includes(c));
			if (codes.includes('XAU')) popular.push('XAU');
			const rest = codes.filter((c) => !popular.includes(c)).sort();
			return [
				{ label: 'Popular', codes: popular },
				{ label: 'All currencies', codes: rest }
			];
		},
		value() {
			// commas and spaces are thousands separators: "1,250.50" and "1 250.5" both work
			const s = this.amount.replace(/[\s,_]/g, '');
			if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
			return parseFloat(s);
		},
		result() {
			const r = this.rate(this.from, this.to);
			return this.value === null || r === null ? null : this.value * r;
		},
		updatedLabel() {
			return new Date(this.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
		}
	},
	watch: {
		amount(v) {
			localStorage.setItem('cc-amount', v);
		},
		// a saved currency can disappear from the list (e.g. XAU while the spot price is loading)
		allRates(r) {
			if (!Object.keys(r).length) return;
			if (!(this.from in r) && this.from !== 'XAU') this.from = 'USD';
			if (!(this.to in r) && this.to !== 'XAU') this.to = 'VND';
		}
	},
	methods: {
		rate(a, b) {
			const ra = this.allRates[a];
			const rb = this.allRates[b];
			return ra && rb ? rb / ra : null;
		},
		name(code) {
			if (code === 'XAU') return 'Gold (troy ounce)';
			try {
				return (names && names.of(code)) || code;
			} catch (e) {
				return code;
			}
		},
		fmt(v, code, isRate) {
			if (v === null || !isFinite(v)) return '—';
			const abs = Math.abs(v);
			let opts;
			if (abs !== 0 && abs < 1) opts = { maximumSignificantDigits: 4 };
			else if (isRate) opts = { maximumFractionDigits: abs >= 1000 ? 0 : 4 };
			else opts = { minimumFractionDigits: this.decimals(code), maximumFractionDigits: this.decimals(code) };
			return v.toLocaleString('en-US', opts);
		},
		decimals(code) {
			if (code === 'XAU') return 4;
			try {
				return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
			} catch (e) {
				return 2;
			}
		},
		swap() {
			[this.from, this.to] = [this.to, this.from];
			this.save();
		},
		save() {
			localStorage.setItem('cc-from', this.from);
			localStorage.setItem('cc-to', this.to);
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

header {
	display: flex;
	flex-wrap: wrap;
	align-items: baseline;
	justify-content: space-between;
	gap: 4px 12px;
	margin-bottom: 14px;
}
h3 { margin: 0; font-size: 18px; }

.fields {
	display: grid;
	grid-template-columns: minmax(120px, 1fr) minmax(0, 1.4fr) auto minmax(0, 1.4fr);
	align-items: end;
	gap: 10px;
}
label { display: grid; gap: 6px; min-width: 0; }
label span { color: var(--muted); font-size: 13px; }
input, select { width: 100%; min-width: 0; height: 42px; padding: 0 12px; box-sizing: border-box; }
input { font-variant-numeric: tabular-nums; }
.swap {
	padding: 10px 12px;
	font-size: 18px;
	line-height: 1;
	height: 42px;
}

.result {
	display: grid;
	gap: 2px;
	margin-top: 16px;
	padding: 14px 16px;
	border: 1px solid var(--border);
	border-radius: 12px;
	background: var(--input-bg);
	font-variant-numeric: tabular-nums;
	overflow-wrap: anywhere;
}
.result strong { font-size: clamp(22px, 4vw, 30px); line-height: 1.2; }
.note { margin: 12px 0 0; }

@media (max-width: 640px) {
	.fields { grid-template-columns: 1fr auto 1fr; }
	.amount { grid-column: 1 / -1; }
}
</style>
