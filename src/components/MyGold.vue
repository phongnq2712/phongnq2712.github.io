<template>
	<div class="my-gold">
		<a class="back" href="/gold" @click="backToGold">← Gold price</a>

		<p v-if="!auth.ready || loading" class="muted">Loading...</p>
		<p v-else-if="!auth.session" class="card">Log in with the button at the top of the page to record the gold you bought. Only you can see your list.</p>

		<template v-else>
			<p v-if="error" class="error" role="alert">{{ error }}</p>

			<template v-if="loaded">
				<!-- Everything together -->
				<dl v-if="purchases.length" class="summary">
					<div class="card"><dt>Gold bought</dt><dd>{{ chi(all.quantity) }} chỉ</dd><small>{{ chi(all.quantity / 10) }} lượng</small></div>
					<div class="card"><dt>Total paid</dt><dd>{{ vnd(all.paid) }}</dd><small>average {{ vnd(all.averageBuy) }} per chỉ</small></div>
					<div class="card"><dt>Worth now</dt><dd>{{ vnd(all.worth) }}</dd><small>at the sell prices below</small></div>
					<div class="card"><dt>{{ all.profit < 0 ? 'Loss' : 'Profit' }}</dt><dd :class="tone(all.profit)">{{ signed(all.profit) }}</dd><small :class="tone(all.profit)">{{ percent(all.percent) }}</small></div>
				</dl>

				<!-- Add or edit -->
				<form ref="form" class="card" @submit.prevent="save">
					<h2 class="form-head">
						<button type="button" class="toggle" :aria-expanded="formOpen" aria-controls="purchase-form" @click="toggleForm">
							<svg viewBox="0 0 24 24" aria-hidden="true"><path :d="formOpen ? 'M5 12h14' : 'M12 5v14 M5 12h14'" /></svg>
							{{ form.id ? 'Edit purchase' : 'Add a purchase' }}
						</button>
					</h2>
					<div v-if="formOpen" id="purchase-form" class="form-body">
						<div class="fields">
							<label>Date<input v-model="form.bought_on" type="date" :max="today()" required /></label>
							<label>Shop<input v-model="form.shop" list="gold-shops" maxlength="80" placeholder="PNJ, DOJI..." required @input="suggestSellPrice" /></label>
							<label>Weight (chỉ)<input v-model="form.quantity" inputmode="decimal" placeholder="0,5" required @input="suggestSellPrice" /></label>
							<label>You paid (₫ {{ amountFor }})<input :value="form.buy_price" inputmode="numeric" placeholder="8.275.000" required @input="typePrice($event, form, 'buy_price')" /></label>
							<label>Sells for now (₫ {{ amountFor }})<input :value="form.sell_price" inputmode="numeric" placeholder="8.100.000" :readonly="formIsLive" required @input="typeSellPrice" /></label>
						</div>
						<fieldset class="mode">
							<legend>The two amounts are for</legend>
							<label><input v-model="form.whole" type="radio" :value="true" @change="suggestSellPrice" /> {{ formQuantity ? `all ${chi(formQuantity)} chỉ` : 'the whole weight' }}</label>
							<label><input v-model="form.whole" type="radio" :value="false" @change="suggestSellPrice" /> 1 chỉ</label>
						</fieldset>
						<datalist id="gold-shops"><option v-for="s in shopNames" :key="s" :value="s" /></datalist>
						<p class="muted small">
							"Sells for now" is what the shop pays you today. 1 lượng = 10 chỉ.
							<template v-if="formIsLive">For SJC it is filled in for you: the current price of Nhẫn SJC 99,99.</template>
						</p>
						<p v-if="preview" class="preview" role="status">
							{{ chi(preview.quantity) }} chỉ: paid <strong>{{ vnd(preview.paid) }}</strong> in total ({{ vnd(preview.averageBuy) }} per chỉ)<template v-if="preview.worth">,
							worth <strong>{{ vnd(preview.worth) }}</strong> now ({{ vnd(preview.worth / preview.quantity) }} per chỉ),
							{{ preview.profit < 0 ? 'loss' : 'profit' }} <strong :class="tone(preview.profit)">{{ signed(preview.profit) }}</strong></template>.
						</p>
						<label v-if="othersToUpdate.length" class="also">
							<input v-model="form.updateOthers" type="checkbox" />
							<span>Also use this sell price ({{ vnd(formPrices().sell_price) }} per chỉ) for the other {{ othersToUpdate.length === 1 ? 'purchase' : `${othersToUpdate.length} purchases` }} at {{ namesOf(othersToUpdate) }}</span>
						</label>
						<div class="actions">
							<button type="submit" :disabled="saving">{{ form.id ? 'Update' : 'Add' }}</button>
							<button v-if="form.id" type="button" @click="closeForm">Cancel</button>
						</div>
					</div>
				</form>

				<p v-if="!purchases.length" class="muted">No purchases yet. Press + above to add the first one.</p>

				<template v-else>
					<section class="card" aria-labelledby="by-shop">
						<h2 id="by-shop">By shop</h2>
						<p class="muted small">When a shop changes its price, enter it here. It updates every purchase from that shop. SJC updates by itself, from the price of Nhẫn SJC 99,99.</p>
						<div class="table-wrap">
							<table>
								<thead>
									<tr>
										<th scope="col">Shop</th>
										<th scope="col" class="num">Chỉ</th>
										<th scope="col" class="num">Average buy price per chỉ</th>
										<th scope="col" class="num">Total paid</th>
										<th scope="col" class="num">Worth now</th>
										<th scope="col" class="num">Profit / loss</th>
										<th scope="col">Sell price now (₫ per chỉ)</th>
									</tr>
								</thead>
								<tbody>
									<tr v-for="s in shops" :key="s.key">
										<th scope="row">{{ s.name }}</th>
										<td class="num">{{ chi(s.quantity) }}</td>
										<td class="num">{{ vnd(s.averageBuy) }}</td>
										<td class="num">{{ vnd(s.paid) }}</td>
										<td class="num">{{ vnd(s.worth) }}</td>
										<td :class="['num', tone(s.profit)]">{{ signed(s.profit) }}<br /><small>{{ percent(s.percent) }}</small></td>
										<td>
											<template v-if="isLive(s.name)">
												<strong>{{ vnd(sjc.price) }}</strong><br />
												<small>Auto · Nhẫn SJC 99,99 · {{ time(sjc.updatedAt) }}</small>
											</template>
											<form v-else class="price-form" @submit.prevent="updateShopPrice(s)">
												<input
													:value="shopPrices[s.key] ?? digits(s.sellPrice)"
													inputmode="numeric"
													:placeholder="s.sellPrice === null ? 'Different prices' : ''"
													:aria-label="`Sell price now at ${s.name}`"
													@input="typePrice($event, shopPrices, s.key)"
												/>
												<button type="submit" :disabled="saving || !parseVnd(shopPrices[s.key] || '')">Update</button>
											</form>
											<small v-if="sjcFailed && isSjc(s.name)">Could not get the SJC price. This is the last one saved.</small>
											<label v-if="!isLive(s.name) && shopPrices[s.key] && s.similar.length" class="also">
												<input type="checkbox" :checked="!onlyThisShop[s.key]" @change="onlyThisShop[s.key] = !$event.target.checked" />
												<span>also {{ namesOf(s.similar) }}</span>
											</label>
										</td>
									</tr>
								</tbody>
							</table>
						</div>
					</section>

					<section class="card" aria-labelledby="purchases">
						<h2 id="purchases">Purchases</h2>
						<p class="muted small">
							<strong>Total paid</strong> is the money you paid for that purchase: weight × buy price per chỉ.
							<strong>Worth now</strong> is weight × sell price per chỉ. <strong>Profit / loss</strong> is worth now minus total paid.
						</p>
						<div class="table-wrap">
							<table>
								<thead>
									<tr>
										<th scope="col">Date</th>
										<th scope="col">Shop</th>
										<th scope="col" class="num">Chỉ</th>
										<th scope="col" class="num">Buy price per chỉ</th>
										<th scope="col" class="num">Sell price per chỉ</th>
										<th scope="col" class="num">Total paid</th>
										<th scope="col" class="num">Worth now</th>
										<th scope="col" class="num">Profit / loss</th>
										<th scope="col"><span class="sr-only">Actions</span></th>
									</tr>
								</thead>
								<tbody>
									<tr v-for="p in rows" :key="p.id">
										<td>{{ day(p.bought_on) }}</td>
										<th scope="row">{{ p.shop }}</th>
										<td class="num">{{ chi(p.quantity) }}</td>
										<td class="num">{{ vnd(p.buy_price) }}</td>
										<td class="num">{{ vnd(p.sell_price) }}</td>
										<td class="num">{{ vnd(p.paid) }}</td>
										<td class="num">{{ vnd(p.worth) }}</td>
										<td :class="['num', tone(p.profit)]">{{ signed(p.profit) }}<br /><small>{{ percent(p.percent) }}</small></td>
										<td class="row-actions">
											<button :aria-label="`Edit the purchase of ${day(p.bought_on)} at ${p.shop}`" @click="edit(p)">Edit</button>
											<button class="danger" :aria-label="`Delete the purchase of ${day(p.bought_on)} at ${p.shop}`" @click="remove(p)">Delete</button>
										</td>
									</tr>
								</tbody>
							</table>
						</div>
					</section>
				</template>
			</template>
		</template>
	</div>
</template>

<script>
import { supabase } from '../supabase';
import { auth } from '../auth';
import { fetchSjcRing } from '../goldVn';
import { totals, byShop, shopKey, similarShops, parseVnd, parseQuantity, pricePerChi } from '../goldHoldings.mjs';

const KNOWN_SHOPS = ['SJC', 'DOJI', 'PNJ', 'Bảo Tín Minh Châu'];
const SJC = 'sjc'; // shopKey of the only shop with a live price
const SJC_EVERY = 5 * 60 * 1000;
const MAX_PRICE = 1e9; // same limit as the database (gold-purchases.sql)

// today in the visitor's own time zone, as YYYY-MM-DD
function today() {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const digits = (n) => (n ? Math.round(n).toLocaleString('vi-VN') : '');
// whole: the two amounts are for the whole weight, not for 1 chỉ
// updateOthers: a new sell price also goes to the other purchases at this shop
// suggested: sell_price was filled in by the page, not typed
const emptyForm = () => ({ id: null, bought_on: today(), shop: '', quantity: '', buy_price: '', sell_price: '', whole: true, suggested: false, updateOthers: true });

export default {
	name: 'MyGold',
	inject: ['navigate'],
	data() {
		return {
			auth,
			saved: [], // rows as stored; `purchases` has the live SJC price in them
			sjc: null, // { price per chỉ, updatedAt }
			sjcFailed: false,
			loading: false,
			loaded: false,
			saving: false,
			error: '',
			form: emptyForm(),
			formOpen: false,
			shopPrices: {}, // new sell prices being typed, by shop key
			onlyThisShop: {} // true: do not change shops with a similar name, by shop key
		};
	},
	computed: {
		userId() {
			return this.auth.session ? this.auth.session.user.id : null;
		},
		purchases() {
			return this.saved.map((p) => (this.isLive(p.shop) ? { ...p, sell_price: this.sjc.price } : p));
		},
		formIsLive() {
			return this.isLive(this.form.shop);
		},
		all() {
			return totals(this.purchases);
		},
		shops() {
			return byShop(this.purchases).map((s) => ({ ...s, similar: this.purchases.filter((p) => !this.isLive(p.shop) && similarShops(p.shop, s.name)) }));
		},
		rows() {
			return this.purchases.map((p) => ({ ...p, ...totals([p]) }));
		},
		shopNames() {
			const own = this.shops.map((s) => s.name);
			return [...own, ...KNOWN_SHOPS.filter((n) => !this.shops.some((s) => s.key === shopKey(n)))];
		},
		formQuantity() {
			return parseQuantity(this.form.quantity) || 0;
		},
		// purchases at the form's shop, or one with a similar name, that have another sell price
		othersToUpdate() {
			const { shop, id } = this.form;
			const { sell_price } = this.formPrices();
			if (!sell_price || this.formIsLive) return []; // SJC purchases all get the live price anyway
			return this.purchases.filter(
				(p) => p.id !== id && !this.isLive(p.shop) && (shopKey(p.shop) === shopKey(shop) || similarShops(p.shop, shop)) && Math.abs(p.sell_price - sell_price) >= 1
			);
		},
		// "for 0,5 chỉ", so it is clear which amount to type
		amountFor() {
			if (!this.form.whole) return 'per chỉ';
			return this.formQuantity ? `for ${this.chi(this.formQuantity)} chỉ` : 'in total';
		},
		// what the form means, before it is saved
		preview() {
			const { quantity, buy_price, sell_price } = this.formPrices();
			return quantity && buy_price ? totals([{ quantity, buy_price, sell_price }]) : null;
		}
	},
	watch: {
		// logged in, logged out, or another account: never keep the previous person's list
		userId: {
			immediate: true,
			handler() {
				this.saved = [];
				this.loaded = false;
				this.error = '';
				this.shopPrices = {};
				this.onlyThisShop = {};
				this.closeForm();
				if (this.userId) {
					this.load();
					this.loadSjc();
				}
			}
		}
	},
	// keep-alive: only refresh the SJC price while the page is visible
	activated() {
		this.loadSjc();
		this.timer = setInterval(this.loadSjc, SJC_EVERY);
	},
	deactivated() {
		clearInterval(this.timer);
	},
	beforeUnmount() {
		clearInterval(this.timer);
	},
	methods: {
		isSjc: (shop) => shopKey(shop) === SJC,
		isLive(shop) {
			return !!this.sjc && shopKey(shop) === SJC;
		},
		// When this fails, SJC purchases keep the price they were saved with, or the last one loaded
		async loadSjc() {
			if (!this.userId || this.sjcLoading) return;
			this.sjcLoading = true;
			try {
				this.sjc = await fetchSjcRing();
				this.sjcFailed = false;
				if (this.formIsLive) this.suggestSellPrice();
			} catch (e) {
				this.sjcFailed = true;
			}
			this.sjcLoading = false;
		},
		time: (ms) => new Date(ms).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }),
		today,
		digits,
		parseVnd,
		vnd: (n) => `${Math.round(n).toLocaleString('vi-VN')} ₫`,
		chi: (n) => n.toLocaleString('vi-VN', { maximumFractionDigits: 3 }),
		signed(n) {
			return `${n > 0 ? '+' : ''}${this.vnd(n)}`;
		},
		percent: (n) => `${n > 0 ? '+' : ''}${n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`,
		tone: (n) => (n > 0 ? 'up' : n < 0 ? 'down' : ''),
		// "Kim Vinh, Sang Kim Vinh"
		namesOf: (purchases) => [...new Map(purchases.map((p) => [shopKey(p.shop), p.shop])).values()].join(', '),
		day: (iso) => iso.split('-').reverse().join('/'),

		backToGold(event) {
			// Ctrl/Cmd/Shift-click opens a new browser tab, as with any link
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
			event.preventDefault();
			this.navigate('/gold');
		},
		// shows 14500000 as 14.500.000 while typing
		typePrice(event, target, key) {
			target[key] = digits(parseVnd(event.target.value));
			event.target.value = target[key];
		},
		async load() {
			const user = this.userId;
			this.loading = !this.loaded;
			const { data, error } = await supabase
				.from('gold_purchases')
				.select('*')
				.order('bought_on', { ascending: false })
				.order('id', { ascending: false });
			if (user !== this.userId) return; // logged out or switched account meanwhile
			this.loading = false;
			if (error) {
				this.error = `Could not load your purchases: ${error.message}`;
				return;
			}
			this.saved = data;
			this.loaded = true;
		},
		typeSellPrice(event) {
			this.form.suggested = false;
			this.typePrice(event, this.form, 'sell_price');
		},
		// a shop that is already in the list: fill in its last known sell price, until one is typed
		suggestSellPrice() {
			const form = this.form;
			if (form.sell_price && !form.suggested && !this.formIsLive) return;
			const last = this.formIsLive ? { sell_price: this.sjc.price } : this.purchases.find((p) => shopKey(p.shop) === shopKey(form.shop));
			form.sell_price = last ? digits(last.sell_price * (form.whole ? this.formQuantity : 1)) : '';
			form.suggested = !!form.sell_price;
		},
		// the form's amounts as prices per chỉ, which is what is stored
		formPrices() {
			const quantity = this.formQuantity;
			const price = (text) => (quantity ? pricePerChi(parseVnd(text), quantity, this.form.whole) : 0);
			return { quantity, buy_price: price(this.form.buy_price), sell_price: price(this.form.sell_price) };
		},
		closeForm() {
			this.form = emptyForm();
			this.formOpen = false;
		},
		toggleForm() {
			if (this.form.id) this.closeForm(); // closing an edit cancels it; a new purchase keeps what was typed
			else this.formOpen = !this.formOpen;
		},
		edit(p) {
			this.form = {
				id: p.id,
				bought_on: p.bought_on,
				shop: p.shop,
				quantity: String(p.quantity).replace('.', ','),
				buy_price: digits(p.buy_price * p.quantity),
				sell_price: digits(p.sell_price * p.quantity),
				whole: true,
				suggested: this.isLive(p.shop),
				updateOthers: true
			};
			this.formOpen = true;
			this.$nextTick(() => this.$refs.form.scrollIntoView({ block: 'center' }));
		},
		// Runs a change, shows its error, and reloads the list. RLS makes a forbidden
		// change return no rows instead of an error.
		async change(query, what) {
			this.saving = true;
			this.error = '';
			const { data, error } = await query.select();
			this.saving = false;
			if (error || !data.length) {
				this.error = `Could not ${what}: ${error ? error.message : 'not allowed'}`;
				return false;
			}
			await this.load();
			return true;
		},
		async save() {
			const { id, bought_on } = this.form;
			const fields = {
				bought_on,
				shop: this.form.shop.normalize('NFC').trim().replace(/\s+/g, ' '),
				...this.formPrices()
			};
			if (!fields.shop) this.error = 'Enter the shop.';
			else if (!(fields.quantity > 0 && fields.quantity < 1e6)) this.error = 'Enter the weight in chỉ, for example 2 or 0,5.';
			else if (![fields.buy_price, fields.sell_price].every((n) => n >= 1 && n <= MAX_PRICE)) this.error = 'Enter both amounts in VND, up to 1.000.000.000 per chỉ.';
			else {
				const table = supabase.from('gold_purchases');
				const others = this.form.updateOthers ? this.othersToUpdate.map((p) => p.id) : [];
				if (!(await this.change(id ? table.update(fields).eq('id', id) : table.insert(fields), 'save'))) return;
				this.closeForm();
				if (others.length) await this.setSellPrice(others, fields.sell_price);
			}
		},
		setSellPrice(ids, sell_price) {
			return this.change(supabase.from('gold_purchases').update({ sell_price }).in('id', ids), 'update the sell price');
		},
		async updateShopPrice(shop) {
			const sell_price = parseVnd(this.shopPrices[shop.key]);
			if (sell_price > MAX_PRICE) {
				this.error = 'The price per chỉ can be at most 1.000.000.000.';
				return;
			}
			const similar = this.onlyThisShop[shop.key] ? [] : shop.similar;
			if (await this.setSellPrice([...shop.purchases, ...similar].map((p) => p.id), sell_price)) {
				delete this.shopPrices[shop.key];
				delete this.onlyThisShop[shop.key];
			}
		},
		async remove(p) {
			if (!window.confirm(`Delete the purchase of ${this.chi(p.quantity)} chỉ at ${p.shop}?`)) return;
			const done = await this.change(supabase.from('gold_purchases').delete().eq('id', p.id), 'delete');
			if (done && this.form.id === p.id) this.closeForm();
		}
	}
};
</script>

<style scoped>
.my-gold { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.my-gold > p { margin: 0; }
.back { justify-self: start; font-size: 15px; text-decoration: none; }
.back:hover { text-decoration: underline; }
.card {
	padding: 20px 22px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
}
.muted, small { color: var(--muted); }
.small, small { font-size: 13px; }
.error { color: var(--danger); }
h2 { margin: 0 0 12px; font-size: 20px; }

.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 12px; margin: 0; }
.summary dt { color: var(--muted); font-size: 13px; }
.summary dd { margin: 2px 0; font-size: 24px; font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }

.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr)); gap: 12px; }
.fields label { display: grid; gap: 5px; min-width: 0; color: var(--muted); font-size: 13px; }
.fields input[readonly] { opacity: 0.7; cursor: default; }
.fields input { width: 100%; min-width: 0; height: 44px; padding: 0 12px; font-size: 16px; }
.form-head { margin: 0; }
.form-body { margin-top: 16px; }
.toggle { display: flex; align-items: center; gap: 12px; width: 100%; padding: 0; font-weight: inherit; text-align: left; background: none; border: 0; }
.toggle:hover { background: none; }
.toggle:active { transform: none; }
.toggle svg {
	flex: none;
	width: 34px;
	height: 34px;
	padding: 7px;
	fill: none;
	stroke: var(--on-accent);
	stroke-width: 2.5;
	stroke-linecap: round;
	background: var(--gradient);
	border-radius: 50%;
}
.also { display: flex; align-items: flex-start; gap: 8px; font-size: 14px; cursor: pointer; }
.also input { flex: none; margin-top: 4px; accent-color: var(--accent); }
.form-body .also { margin-bottom: 14px; }
td .also { margin-top: 6px; font-size: 13px; }
.mode { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; margin: 14px 0 0; padding: 0; border: 0; font-size: 14px; }
.mode legend { float: left; padding: 0; color: var(--muted); }
.mode label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
.mode input { accent-color: var(--accent); }
.preview { margin: 0 0 14px; padding: 10px 14px; border-radius: 8px; background: var(--code-bg); }
.actions { display: flex; gap: 10px; }

.table-wrap { position: relative; overflow-x: auto; } /* relative: keeps .sr-only inside the scroll area */
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 9px 10px; border-bottom: 1px solid var(--border); text-align: left; white-space: nowrap; }
thead th { color: var(--muted); font-size: 12px; font-weight: 600; }
tbody th { font-weight: 600; }
tbody tr:last-child > * { border-bottom: 0; }
.num { text-align: right; font-variant-numeric: tabular-nums; }
.up, .up small, small.up { color: var(--hl-string); }
.down, .down small, small.down { color: var(--danger); }
.price-form { display: flex; gap: 8px; }
.price-form input { width: 140px; padding: 6px 10px; }
.price-form button, .row-actions button { padding: 6px 12px; font-size: 13px; }
.row-actions button + button { margin-left: 6px; }
.danger { color: var(--danger); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
