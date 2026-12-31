// The math behind the System design playground (SystemPlayground.vue). No Vue and no DOM,
// so it can be run and checked with plain Node.
//
// It is a flow model, not a simulation of single requests: every step moves "requests per
// second" through the parts. A design is { nodes, edges }: a node is
// { id, type, x, y, capacity, hitRate, crashed } and an edge is { from, to }.
// Edges can never form a loop (see connectError).

// Requests wait at most this long for a busy part, then fail
export const MAX_WAIT = 2; // seconds

// ms: time a part needs for one request when it is not busy
export const PARTS = {
	visitors: { label: 'Visitors', ms: 0 },
	balancer: { label: 'Load balancer', ms: 1, capacity: 20000, range: [1000, 50000, 1000], about: 'Shares the requests evenly between the parts it is connected to, and skips crashed ones.' },
	server: { label: 'Server', ms: 20, capacity: 2500, range: [100, 10000, 100], about: 'Runs your code. Each request uses every part the server is connected to.' },
	cache: { label: 'Cache', ms: 2, capacity: 20000, range: [1000, 50000, 1000], hitRate: 90, about: 'Remembers common answers. Only requests it cannot answer go on to the next part.' },
	queue: { label: 'Queue', ms: 5, capacity: 50000, range: [1000, 200000, 1000], about: 'Stores work for later. Visitors get an answer at once, and the next part takes jobs at the speed it can handle.' },
	database: { label: 'Database', ms: 10, capacity: 500, range: [100, 10000, 100], about: 'Stores the data. Usually the first part that becomes too slow.' }
};

export const edgeKey = (e) => `${e.from}>${e.to}`;

const targetsOf = (edges, id) => edges.filter((e) => e.from === id).map((e) => e.to);

function reaches(edges, start, goal) {
	const seen = new Set();
	const stack = [start];
	while (stack.length) {
		const id = stack.pop();
		if (id === goal) return true;
		if (seen.has(id)) continue;
		seen.add(id);
		stack.push(...targetsOf(edges, id));
	}
	return false;
}

// Why two parts cannot be connected, or '' when they can
export function connectError({ nodes, edges }, from, to) {
	const a = nodes.find((n) => n.id === from);
	const b = nodes.find((n) => n.id === to);
	if (!a || !b) return 'That part no longer exists.';
	if (from === to) return 'A part cannot be connected to itself.';
	if (b.type === 'visitors') return 'Requests start at the visitors, so nothing can lead to them.';
	if (a.type === 'database') return 'The database is the end of the line. Connect other parts to it instead.';
	if (edges.some((e) => e.from === from && e.to === to)) return 'These parts are already connected.';
	if (a.type === 'visitors' && targetsOf(edges, from).length) {
		return 'Visitors use one address. To use more servers, put a load balancer in between.';
	}
	if (reaches(edges, to, from)) return 'That would make requests go round in circles.';
	return '';
}

// Every part comes after all the parts that send to it
function sorted({ nodes, edges }) {
	const seen = new Set();
	const order = [];
	const visit = (id) => {
		if (seen.has(id)) return;
		seen.add(id);
		targetsOf(edges, id).forEach(visit);
		order.unshift(id);
	};
	nodes.forEach((n) => visit(n.id));
	return order.map((id) => nodes.find((n) => n.id === id));
}

// Moves the design `dt` seconds forward at `rate` requests per second.
// `waiting` ({ nodeId: requests }) is the only state; it is updated in place.
export function simulate(design, waiting, rate, dt) {
	const order = sorted(design);
	const byId = Object.fromEntries(design.nodes.map((n) => [n.id, n]));
	const out = Object.fromEntries(design.nodes.map((n) => [n.id, targetsOf(design.edges, n.id)]));
	const backwards = [...order].reverse();

	// a crashed cache is skipped: every request goes on to the next part
	const missRate = (n) => (n.crashed ? 1 : (100 - n.hitRate) / 100);

	// What each part can handle including the parts behind it. Queues use it to hand out work.
	const speed = {};
	for (const n of backwards) {
		const next = out[n.id].map((id) => speed[id]);
		if (n.type === 'queue') speed[n.id] = n.crashed ? 0 : Infinity;
		else if (n.type === 'cache') {
			const behind = next.length ? Math.min(...next) : 0;
			const miss = missRate(n);
			speed[n.id] = Math.min(n.crashed ? Infinity : n.capacity, miss > 0 ? behind / miss : Infinity);
		} else if (n.crashed) speed[n.id] = 0;
		else if (n.type === 'balancer') {
			const up = out[n.id].filter((id) => !byId[id].crashed).map((id) => speed[id]);
			speed[n.id] = up.length ? Math.min(n.capacity, up.length * Math.min(...up)) : 0;
		} else speed[n.id] = Math.min(n.capacity ?? Infinity, ...next);
	}

	// Which part of a node's output goes to each target
	const share = {};
	for (const n of order) {
		const ids = out[n.id];
		if (n.type === 'balancer') {
			const up = ids.filter((id) => !byId[id].crashed);
			share[n.id] = ids.map((id) => (up.includes(id) ? 1 / up.length : 0));
		} else if (n.type === 'queue') {
			const speeds = ids.map((id) => Math.min(speed[id], 1e9));
			const total = speeds.reduce((a, b) => a + b, 0);
			share[n.id] = speeds.map((s) => (total ? s / total : 0));
		} else if (n.type === 'cache') share[n.id] = ids.map(() => missRate(n));
		else share[n.id] = ids.map(() => 1);
	}

	// Forwards: move the requests
	const arriving = Object.fromEntries(design.nodes.map((n) => [n.id, n.type === 'visitors' ? rate : 0]));
	const accepted = {}; // part of the arriving requests that is not turned away
	const dropped = {};
	const sent = {};
	const flow = {};
	for (const n of order) {
		const incoming = arriving[n.id] * dt;
		let queue = waiting[n.id] || 0;
		let done = 0;
		let drop = 0;
		if (n.type === 'visitors' || (n.type === 'cache' && n.crashed)) {
			done = incoming;
			queue = 0;
		} else if (n.crashed) {
			drop = incoming;
			if (n.type !== 'queue') queue = 0; // a queue keeps its jobs on disk
		} else {
			const perSecond = n.type === 'queue' ? out[n.id].reduce((sum, id) => sum + speed[id], 0) : n.capacity;
			const limit = n.type === 'queue' ? n.capacity : n.capacity * MAX_WAIT;
			queue += incoming;
			done = Math.min(queue, perSecond * dt);
			queue -= done;
			drop = Math.max(0, queue - limit);
			queue -= drop;
		}
		waiting[n.id] = queue < 1e-6 ? 0 : queue;
		sent[n.id] = done;
		dropped[n.id] = drop / dt;
		accepted[n.id] = incoming > 0 ? Math.max(0, 1 - drop / incoming) : n.crashed && n.type !== 'cache' ? 0 : 1;
		out[n.id].forEach((id, i) => {
			const amount = (done / dt) * share[n.id][i];
			flow[edgeKey({ from: n.id, to: id })] = amount;
			arriving[id] += amount;
		});
	}

	// Backwards: the chance that a request arriving now succeeds, and how long it takes
	const success = {};
	const time = {}; // ms
	// answers given right now, per arriving request (requests that still wait do not count yet)
	const answered = {};
	for (const n of backwards) {
		const ids = out[n.id];
		const each = (values) => ids.reduce((sum, id, i) => sum + share[n.id][i] * values[id], 0);
		let behind = 1;
		if (n.type === 'visitors') behind = ids.length ? success[ids[0]] : 0;
		else if (n.type === 'balancer') behind = each(success);
		else if (n.type === 'server') behind = ids.reduce((p, id) => p * success[id], 1);
		else if (n.type === 'cache') {
			const miss = missRate(n);
			behind = 1 - miss + miss * (ids.length ? ids.reduce((p, id) => p * success[id], 1) : 0);
		} else if (n.type === 'queue') {
			// jobs that fail behind the queue go back into it and are tried again
			waiting[n.id] += sent[n.id] * Math.max(0, 1 - each(success));
		}
		success[n.id] = accepted[n.id] * behind;
		const slowest = ids.length ? Math.min(...ids.map((id) => answered[id])) : 1;
		const handled = arriving[n.id] > 0 ? sent[n.id] / dt / arriving[n.id] : 0;
		if (n.type === 'queue') answered[n.id] = accepted[n.id];
		else if (n.type === 'visitors') answered[n.id] = ids.length ? slowest : 0;
		else if (n.type === 'balancer') answered[n.id] = handled * each(answered);
		else if (n.type === 'cache') answered[n.id] = handled * (1 - missRate(n) * (ids.length ? 1 - slowest : 1));
		else answered[n.id] = handled * slowest;
		const ownTime = n.type === 'cache' && n.crashed ? 0 : PARTS[n.type].ms;
		const waitTime = n.type === 'queue' || !n.capacity ? 0 : (waiting[n.id] / n.capacity) * 1000;
		time[n.id] = ownTime + waitTime + (n.type === 'queue' ? 0 : each(time));
	}

	const parts = {};
	for (const n of design.nodes) {
		const isQueue = n.type === 'queue';
		const load = isQueue ? waiting[n.id] / n.capacity : n.capacity ? arriving[n.id] / n.capacity : 0;
		let status = 'ok';
		if (n.crashed) status = 'crashed';
		else if (dropped[n.id] > 0.01 || (!isQueue && load > 1.001)) status = 'over';
		else if (load >= 0.85 || (!isQueue && waiting[n.id] > n.capacity * 0.1)) status = 'busy';
		parts[n.id] = { arriving: arriving[n.id], waiting: waiting[n.id], dropped: dropped[n.id], load, status };
	}

	const visitors = design.nodes.find((n) => n.type === 'visitors');
	const ok = visitors ? success[visitors.id] : 0;
	return {
		parts,
		flow,
		answered: visitors ? rate * answered[visitors.id] : 0,
		errorRate: rate > 0 ? 1 - ok : 0,
		time: ok > 0 ? time[visitors.id] : null,
		waiting: Object.values(waiting).reduce((a, b) => a + b, 0)
	};
}

const fmt = (n) => Math.round(n).toLocaleString('en-US');

// One sentence on what is going on, and what to try
export function explain({ nodes, edges }, result) {
	const find = (id) => nodes.find((n) => n.id === id);
	const visitors = nodes.find((n) => n.type === 'visitors');
	if (!targetsOf(edges, visitors.id).length) {
		return { tone: 'over', text: 'The visitors are not connected to anything, so every request fails. Drag from the dot on the visitors to another part.' };
	}
	const used = nodes.filter((n) => reaches(edges, visitors.id, n.id));

	const deadEnd = used.find((n) => ['balancer', 'cache'].includes(n.type) && !targetsOf(edges, n.id).length);
	if (deadEnd) return { tone: 'over', text: `The ${PARTS[deadEnd.type].label.toLowerCase()} has no part behind it. Connect it to a server or a database.` };

	const over = used
		.filter((n) => result.parts[n.id].status === 'over')
		.sort((a, b) => result.parts[b.id].load - result.parts[a.id].load)[0];
	const crashed = used.filter((n) => n.crashed);
	if (over) {
		const p = result.parts[over.id];
		if (over.type === 'queue') return { tone: 'over', text: 'The queue is full, so new requests are turned away. Give it more or faster workers.' };
		const tips = {
			database: 'Drag a cache onto the line in front of it, or a queue if the work can wait.',
			server: 'Put a load balancer in front of it and connect a second server.',
			cache: 'Raise its capacity, or share the load with a second cache.',
			balancer: 'Raise its capacity.'
		};
		const cause = crashed.some((n) => n.type === 'cache') ? 'The cache crashed, so everything goes to the part behind it. ' : '';
		return {
			tone: 'over',
			text: `${cause}The ${PARTS[over.type].label.toLowerCase()} gets ${fmt(p.arriving)} requests per second but can handle ${fmt(over.capacity)}. ${cause ? 'Restart the cache.' : tips[over.type]}`
		};
	}
	if (crashed.length) {
		const name = PARTS[crashed[0].type].label.toLowerCase();
		if (result.errorRate > 0.001) return { tone: 'over', text: `A ${name} crashed and nothing can take over its work, so requests fail.` };
		return { tone: 'busy', text: `A ${name} crashed, but visitors do not notice: the rest of the system can handle it.` };
	}

	const bypass = edges.find((e) => find(e.to).type === 'cache' && targetsOf(edges, e.to).some((id) => edges.some((x) => x.from === e.from && x.to === id)));
	if (bypass) return { tone: 'busy', text: 'One part uses the cache, but is also connected directly to the part behind it, so the cache saves no work. Remove the direct line.' };

	const backlog = used.find((n) => n.type === 'queue' && result.parts[n.id].waiting > result.parts[n.id].arriving);
	if (backlog) {
		const next = targetsOf(edges, backlog.id);
		const taken = next.reduce((sum, id) => sum + result.flow[edgeKey({ from: backlog.id, to: id })], 0);
		if (next.length && taken >= result.parts[backlog.id].arriving) {
			return { tone: 'busy', text: 'Visitors get a quick answer. The part behind the queue keeps up with new jobs, and uses the time left over for the waiting ones.' };
		}
		return next.length
			? { tone: 'busy', text: 'Visitors get a quick answer, but jobs are piling up in the queue faster than they are done. That is fine for a short peak.' }
			: { tone: 'busy', text: 'Jobs are piling up: nothing takes work from the queue. Connect it to a server.' };
	}
	const busy = used.find((n) => result.parts[n.id].status === 'busy');
	if (busy) return { tone: 'busy', text: `The ${PARTS[busy.type].label.toLowerCase()} is close to its limit. A little more traffic and it will be too slow.` };
	return { tone: 'ok', text: 'Everything keeps up. Try more traffic.' };
}
