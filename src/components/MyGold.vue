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
					<div class="card"><dt>Paid</dt><dd>{{ vnd(all.paid) }}</dd><small>average {{ vnd(all.averageBuy) }} per chỉ</small></div>
					<div class="card"><dt>Worth now</dt><dd>{{ vnd(all.worth) }}</dd><small>at the sell prices you entered</small></div>
					<div class="card"><dt>{{ all.profit < 0 ? 'Loss' : 'Profit' }}</dt><dd :class="tone(all.profit)">{{ signed(all.profit) }}</dd><small :class="tone(all.profit)">{{ percent(all.percent) }}</small></div>
				</dl>

				<!-- Add or edit -->
				<form ref="form" class="card" @submit.prevent="save">
					<h2>{{ form.id ? 'Edit purchase' : 'Add a purchase' }}</h2>
					<div class="fields">
						<label>Date<input v-model="form.bought_on" type="date" :max="today()" required /></label>
						<label>Shop<input v-model="form.shop" list="gold-shops" maxlength="80" placeholder="PNJ, DOJI..." required @change="suggestSellPrice" /></label>
						<label>Weight (chỉ)<input v-model="form.quantity" inputmode="decimal" placeholder="2" required /></label>
						<label>Buy price (₫ per chỉ)<input :value="form.buy_price" inputmode="numeric" placeholder="14.500.000" required @input="typePrice($event, form, 'buy_price')" /></label>
						<label>Sell price now (₫ per chỉ)<input :value="form.sell_price" inputmode="numeric" placeholder="14.200.000" required @input="typePrice($event, form, 'sell_price')" /></label>
					</div>
					<datalist id="gold-shops"><option v-for="s in shopNames" :key="s" :value="s" /></datalist>
					<p class="muted small">
						The sell price is what the shop pays you today. 1 lượng = 10 chỉ.
						<strong v-if="formTotal">You paid {{ vnd(formTotal) }} in total.</strong>
					</p>
					<div class="actions">
						<button type="submit" :disabled="saving">{{ form.id ? 'Update' : 'Add' }}</button>
						<button v-if="form.id" type="button" @click="resetForm">Cancel</button>
					</div>
				</form>

				<p v-if="!purchases.length" class="muted">No purchases yet. Add the first one above.</p>

				<template v-else>
					<section class="card" aria-labelledby="by-shop">
						<h2 id="by-shop">By shop</h2>
						<p class="muted small">When a shop changes its price, enter it here. It updates every purchase from that shop.</p>
						<div class="table-wrap">
							<table>
								<thead>
									<tr>
										<th scope="col">Shop</th>
										<th scope="col" class="num">Chỉ</th>
										<th scope="col" class="num">Average buy price</th>
										<th scope="col" class="num">Paid</th>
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
											<form class="price-form" @submit.prevent="updateShopPrice(s)">
												<input
													:value="shopPrices[s.key] ?? digits(s.sellPrice)"
													inputmode="numeric"
													:placeholder="s.sellPrice === null ? 'Different prices' : ''"
													:aria-label="`Sell price now at ${s.name}`"
													@input="typePrice($event, shopPrices, s.key)"
												/>
												<button type="submit" :disabled="saving || !parseVnd(shopPrices[s.key] || '')">Update</button>
											</form>
										</td>
									</tr>
								</tbody>
							</table>
						</div>
					</section>

					<section class="card" aria-labelledby="purchases">
						<h2 id="purchases">Purchases</h2>
						<div class="table-wrap">
							<table>
								<thead>
									<tr>
										<th scope="col">Date</th>
										<th scope="col">Shop</th>
										<th scope="col" class="num">Chỉ</th>
										<th scope="col" class="num">Buy price</th>
										<th scope="col" class="num">Sell price now</th>
										<th scope="col" class="num">Paid</th>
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
import { totals, byShop, shopKey, parseVnd, parseQuantity } from '../goldHoldings.mjs';

const KNOWN_SHOPS = ['SJC', 'DOJI', 'PNJ', 'Bảo Tín Minh Châu'];
const MAX_PRICE = 1e9; // same limit as the database (gold-purchases.sql)

// today in the visitor's own time zone, as YYYY-MM-DD
function today() {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const digits = (n) => (n ? Math.round(n).toLocaleString('vi-VN') : '');
const emptyForm = () => ({ id: null, bought_on: today(), shop: '', quantity: '', buy_price: '', sell_price: '' });

export default {
	name: 'MyGold',
	inject: ['navigate'],
	data() {
		return {
			auth,
			purchases: [],
			loading: false,
			loaded: false,
			saving: false,
			error: '',
			form: emptyForm(),
			shopPrices: {} // new sell prices being typed, by shop key
		};
	},
	computed: {
		userId() {
			return this.auth.session ? this.auth.session.user.id : null;
		},
		all() {
			return totals(this.purchases);
		},
		shops() {
			return byShop(this.purchases);
		},
		rows() {
			return this.purchases.map((p) => ({ ...p, ...totals([p]) }));
		},
		shopNames() {
			const own = this.shops.map((s) => s.name);
			return [...own, ...KNOWN_SHOPS.filter((n) => !this.shops.some((s) => s.key === shopKey(n)))];
		},
		formTotal() {
			return (parseQuantity(this.form.quantity) || 0) * parseVnd(this.form.buy_price);
		}
	},
	watch: {
		// logged in, logged out, or another account: never keep the previous person's list
		userId: {
			immediate: true,
			handler() {
				this.purchases = [];
				this.loaded = false;
				this.error = '';
				this.shopPrices = {};
				this.resetForm();
				if (this.userId) this.load();
			}
		}
	},
	methods: {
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
			this.purchases = data;
			this.loaded = true;
		},
		// a shop that is already in the list: start with its last known sell price
		suggestSellPrice() {
			if (this.form.sell_price) return;
			const last = this.purchases.find((p) => shopKey(p.shop) === shopKey(this.form.shop));
			if (last) this.form.sell_price = digits(last.sell_price);
		},
		resetForm() {
			this.form = emptyForm();
		},
		edit(p) {
			this.form = {
				id: p.id,
				bought_on: p.bought_on,
				shop: p.shop,
				quantity: String(p.quantity).replace('.', ','),
				buy_price: digits(p.buy_price),
				sell_price: digits(p.sell_price)
			};
			this.$refs.form.scrollIntoView({ block: 'center' });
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
				quantity: parseQuantity(this.form.quantity),
				buy_price: parseVnd(this.form.buy_price),
				sell_price: parseVnd(this.form.sell_price)
			};
			if (!fields.shop) this.error = 'Enter the shop.';
			else if (!(fields.quantity > 0 && fields.quantity < 1e6)) this.error = 'Enter the weight in chỉ, for example 2 or 0,5.';
			else if (![fields.buy_price, fields.sell_price].every((n) => n > 0 && n <= MAX_PRICE)) this.error = 'Enter both prices in VND per chỉ, up to 1.000.000.000.';
			else {
				const table = supabase.from('gold_purchases');
				if (await this.change(id ? table.update(fields).eq('id', id) : table.insert(fields), 'save')) this.resetForm();
			}
		},
		async updateShopPrice(shop) {
			const sell_price = parseVnd(this.shopPrices[shop.key]);
			if (sell_price > MAX_PRICE) {
				this.error = 'The price per chỉ can be at most 1.000.000.000.';
				return;
			}
			const ids = shop.purchases.map((p) => p.id);
			if (await this.change(supabase.from('gold_purchases').update({ sell_price }).in('id', ids), 'update the price')) {
				delete this.shopPrices[shop.key];
			}
		},
		async remove(p) {
			if (!window.confirm(`Delete the purchase of ${this.chi(p.quantity)} chỉ at ${p.shop}?`)) return;
			const done = await this.change(supabase.from('gold_purchases').delete().eq('id', p.id), 'delete');
			if (done && this.form.id === p.id) this.resetForm();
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
.fields input { width: 100%; min-width: 0; height: 44px; padding: 0 12px; font-size: 16px; }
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
