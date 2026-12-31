// Gold prices at Vietnamese shops (SJC, DOJI, PNJ, ...), in VND per lượng (37.5 g).
// Both sources are keyless and allow requests from the browser (CORS):
// - vang.today: an aggregator with SJC, DOJI, PNJ, Bảo Tín and the change since yesterday
// - PNJ's own price list, used only when vang.today does not answer
// SJC's and DOJI's own sites block requests that do not come from a browser on their site.

const BRANDS = [
	{ id: 'SJC', test: /^SJ/ },
	{ id: 'DOJI', test: /^DO/ },
	{ id: 'PNJ', test: /^PQ/ },
	{ id: 'Bảo Tín', test: /^BT/ },
	{ id: 'Others', test: /./ }
];

// clearer product names than the aggregator's English labels
const NAMES = {
	SJL1L10: 'Vàng miếng SJC',
	SJ9999: 'Nhẫn SJC 99,99',
	DOHNL: 'Vàng miếng SJC · DOJI Hà Nội',
	DOHCML: 'Vàng miếng SJC · DOJI TP.HCM',
	DOJINHTV: 'Nhẫn tròn trơn DOJI',
	PQHNVM: 'Vàng miếng SJC · PNJ',
	PQHN24NTT: 'Nhẫn trơn PNJ 24K',
	BTSJC: 'Vàng miếng SJC · Bảo Tín',
	BT9999NTT: 'Nhẫn tròn trơn Bảo Tín',
	VNGSJC: 'Vàng miếng SJC · VN Gold',
	VIETTINMSJC: 'Vàng miếng SJC · Viettin'
};

const getJson = async (url) => {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return res.json();
};

async function fromVangToday() {
	const data = await getJson('https://www.vang.today/api/prices');
	if (!data.success || !data.prices) throw new Error('No prices');
	const rows = Object.entries(data.prices)
		.filter(([, p]) => p.currency === 'VND' && p.sell > 0)
		.map(([code, p]) => ({
			code,
			brand: BRANDS.find((b) => b.test.test(code)).id,
			name: NAMES[code] || p.name,
			buy: p.buy || null,
			sell: p.sell,
			change: p.change_sell || 0
		}));
	if (!rows.length) throw new Error('No prices');
	return { rows, updatedAt: data.timestamp * 1000, source: 'vang.today' };
}

// PNJ quotes thousands of VND per chỉ (1/10 lượng)
async function fromPnj() {
	const data = await getJson('https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00');
	const wanted = { SJC: 'Vàng miếng SJC · PNJ', N24K: 'Nhẫn trơn PNJ 99,99' };
	const rows = data.data
		.filter((p) => wanted[p.masp] && p.giaban)
		.map((p) => ({ code: `PNJ-${p.masp}`, brand: 'PNJ', name: wanted[p.masp], buy: p.giamua * 10000, sell: p.giaban * 10000, change: null }));
	if (!rows.length) throw new Error('No prices');
	// "21/12/2026 14:54:12", Vietnam time (UTC+7)
	const m = /^(\d+)\/(\d+)\/(\d+) (\d+):(\d+)/.exec(data.updateDate || '');
	const updatedAt = m ? Date.UTC(+m[3], m[2] - 1, +m[1], m[4] - 7, +m[5]) : Date.now();
	return { rows, updatedAt, source: 'PNJ' };
}

export async function fetchVnGold() {
	try {
		return await fromVangToday();
	} catch (e) {
		return fromPnj();
	}
}

// What SJC pays for its 99,99 ring (Nhẫn SJC 99,99), in VND per chỉ. Only vang.today has it.
export async function fetchSjcRing() {
	const { rows, updatedAt } = await fromVangToday();
	const ring = rows.find((r) => r.code === 'SJ9999');
	if (!ring || !ring.buy) throw new Error('No SJC ring price');
	return { price: ring.buy / 10, updatedAt };
}

export const BRAND_ORDER = BRANDS.map((b) => b.id);

// the reference price people quote: SJC bars at SJC itself, or else any SJC bar
export function headlineRow(rows) {
	return rows.find((r) => r.code === 'SJL1L10') || rows.find((r) => /SJC/.test(r.name)) || rows[0];
}
