// The math behind My gold (MyGold.vue). No Vue and no DOM, so it can be checked with plain Node.
// A purchase is a row of gold_purchases: { shop, quantity (chỉ), buy_price, sell_price (VND per chỉ) }.

// "PNJ", "pnj " and "Pnj" are the same shop
export const shopKey = (name) => name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();

// "Kim Vinh" and "Sang Kim Vinh": one name contains the other as whole words, so it is probably the
// same shop. Only a guess ("Bảo Tín" is not always "Bảo Tín Minh Châu"), so the page lets the user say no.
export function similarShops(a, b) {
	const [x, y] = [` ${shopKey(a)} `, ` ${shopKey(b)} `];
	return !!x.trim() && !!y.trim() && x !== y && (x.includes(y) || y.includes(x));
}

export function totals(purchases) {
	const sum = (f) => purchases.reduce((total, p) => total + f(p), 0);
	const quantity = sum((p) => p.quantity);
	const paid = sum((p) => p.quantity * p.buy_price);
	const worth = sum((p) => p.quantity * p.sell_price);
	const profit = worth - paid;
	return {
		quantity,
		paid,
		worth,
		profit,
		percent: paid ? (profit / paid) * 100 : 0,
		averageBuy: quantity ? paid / quantity : 0
	};
}

// One entry per shop, the shop with the most gold first
export function byShop(purchases) {
	const groups = new Map();
	for (const p of purchases) {
		const key = shopKey(p.shop);
		if (!groups.has(key)) groups.set(key, { key, name: p.shop, purchases: [] });
		const group = groups.get(key);
		group.purchases.push(p);
		group.name = p.shop; // the list is newest first, so the first spelling used wins
	}
	return [...groups.values()]
		.map((g) => {
			const prices = new Set(g.purchases.map((p) => p.sell_price));
			// null: the purchases of this shop have different sell prices
			return { ...g, ...totals(g.purchases), sellPrice: prices.size === 1 ? g.purchases[0].sell_price : null };
		})
		.sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'vi'));
}

// "14.500.000" -> 14500000 (whole VND, so every separator is a thousands separator)
export const parseVnd = (text) => Number(String(text).replace(/\D/g, ''));

// The price per chỉ, from an amount for the whole weight or already for 1 chỉ.
// 4 decimals, like the database, so that weight × price gives the amount back.
export const pricePerChi = (amount, quantity, whole) => (whole ? Math.round((amount / quantity) * 1e4) / 1e4 : amount);

// "1,5" or "1.5" -> 1.5; NaN when it is not a weight with at most 2 decimals
export function parseQuantity(text) {
	const s = String(text).trim().replace(',', '.');
	return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : NaN;
}
