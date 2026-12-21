<template>
	<div class="sim">
		<!-- Controls -->
		<div class="controls">
			<div class="control">
				<span class="label">Producer: send an order for</span>
				<div class="buttons">
					<button v-for="k in KEYS" :key="k" :class="['key-btn', `k-${k}`]" @click="produce(k)">{{ k }}</button>
					<button class="key-btn k-none" title="No key: Kafka spreads these over the partitions" @click="produce(null)">no key</button>
				</div>
			</div>
			<div class="control">
				<span class="label">Run</span>
				<div class="buttons">
					<button @click="consumeStep">Consumers poll once</button>
					<button :class="{ primary: playing }" @click="togglePlay">{{ playing ? 'Pause' : 'Auto-run' }}</button>
					<button @click="reset(partitionCount)">Reset</button>
				</div>
			</div>
			<div class="control">
				<span class="label">Partitions in topic <code>orders</code></span>
				<div class="buttons">
					<button v-for="n in 4" :key="n" :class="{ primary: partitionCount === n }" @click="reset(n)">{{ n }}</button>
				</div>
			</div>
		</div>

		<!-- Topic: one row per partition -->
		<div class="topic">
			<div class="topic-head">
				<strong>Topic <code>orders</code></strong>
				<span class="legend">
					<span><i class="bar g-email"></i> read by email-service</span>
					<span><i class="bar g-analytics"></i> read by analytics</span>
					<span class="muted">Keeps the last {{ RETENTION }} messages per partition (retention)</span>
				</span>
			</div>
			<div v-for="(part, p) in partitions" :key="p" class="partition">
				<div class="p-label">
					<strong>P{{ p }}</strong>
					<small>next offset {{ part.next }}</small>
				</div>
				<div class="cells">
					<transition-group name="pop">
						<div
							v-for="m in part.messages"
							:key="m.id"
							:class="['cell', `k-${m.key || 'none'}`, { flash: flashing[m.id] }]"
							:title="`offset ${m.offset} · key ${m.key || 'none'} · ${m.value}`"
						>
							<span class="off">{{ m.offset }}</span>
							<span class="key">{{ m.key ? m.key[0].toUpperCase() : '·' }}</span>
							<span class="bars">
								<i v-for="g in groups" :key="g.id" :class="['bar', `g-${g.id}`, { on: m.offset < g.committed[p] }]"></i>
							</span>
						</div>
					</transition-group>
					<span v-if="!part.messages.length" class="empty">empty: send a message</span>
				</div>
				<div class="p-owners">
					<span v-for="g in groups" :key="g.id" :class="['owner', `g-${g.id}`]">
						{{ ownerOf(g, p) }} · lag {{ part.next - g.committed[p] }}
					</span>
				</div>
			</div>
		</div>

		<!-- Consumer groups -->
		<div class="groups">
			<div v-for="g in groups" :key="g.id" :class="['group', `g-${g.id}`]">
				<div class="group-head">
					<strong>Consumer group <code>{{ g.name }}</code></strong>
					<span class="lag">total lag {{ totalLag(g) }}</span>
				</div>
				<ul>
					<li v-for="(parts, c) in assignment(g)" :key="c">
						<span class="consumer">consumer-{{ c + 1 }}</span>
						<span v-if="parts.length">reads {{ parts.map((p) => `P${p}`).join(', ') }}</span>
						<span v-else class="muted">idle (more consumers than partitions)</span>
					</li>
					<li v-if="!g.consumers" class="muted">No consumers: messages wait in Kafka, lag grows.</li>
				</ul>
				<div class="buttons">
					<button :disabled="g.consumers >= 5" @click="scale(g, 1)">+ consumer</button>
					<button :disabled="g.consumers <= 0" @click="scale(g, -1)">− consumer (crash)</button>
				</div>
			</div>
		</div>

		<!-- What just happened -->
		<div class="log">
			<strong>What just happened</strong>
			<ol reversed>
				<li v-for="entry in log" :key="entry.id" :class="entry.type">{{ entry.text }}</li>
				<li v-if="!log.length" class="muted">Click a customer above to send your first order.</li>
			</ol>
		</div>
	</div>
</template>

<script>
const KEYS = ['alice', 'bob', 'carol', 'dave'];
const RETENTION = 10;
const LOG_SIZE = 10;

// Real Kafka uses murmur2(key) % partitions. A simpler hash shows the same idea:
// the same key always gives the same partition.
const hashKey = (key) => {
	let h = 0;
	for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
	return h;
};

const newGroups = (n) => [
	{ id: 'email', name: 'email-service', consumers: 2, committed: Array(n).fill(0) },
	{ id: 'analytics', name: 'analytics', consumers: 1, committed: Array(n).fill(0) }
];

export default {
	name: 'KafkaSimulator',
	data() {
		return {
			KEYS,
			RETENTION,
			partitionCount: 3,
			partitions: [],
			groups: [],
			log: [],
			flashing: {},
			playing: false,
			nextId: 1,
			orderNo: 1001,
			roundRobin: 0
		};
	},
	created() {
		this.reset(3);
	},
	deactivated() {
		this.stop();
	},
	beforeUnmount() {
		this.stop();
	},
	methods: {
		reset(n) {
			this.stop();
			this.partitionCount = n;
			this.partitions = Array.from({ length: n }, () => ({ messages: [], next: 0 }));
			this.groups = newGroups(n);
			this.log = [];
			this.flashing = {};
			this.orderNo = 1001;
			this.note('info', `Created topic "orders" with ${n} partition${n > 1 ? 's' : ''}. Each partition is its own ordered log.`);
		},
		note(type, text) {
			this.log.unshift({ id: this.nextId++, type, text });
			if (this.log.length > LOG_SIZE) this.log.pop();
		},
		produce(key) {
			const n = this.partitionCount;
			let p;
			let how;
			if (key) {
				p = hashKey(key) % n;
				how = `hash("${key}") % ${n} = ${p}`;
			} else {
				p = this.roundRobin++ % n;
				how = 'no key, so Kafka picks a partition to spread the load';
			}
			const part = this.partitions[p];
			const msg = { id: this.nextId++, offset: part.next++, key, value: `order #${this.orderNo++}` };
			part.messages.push(msg);
			this.note('produce', `Producer sent ${msg.value} (key ${key || 'none'}): ${how} → P${p}, stored at offset ${msg.offset}.`);

			if (part.messages.length > RETENTION) {
				const old = part.messages.shift();
				this.note('retention', `Retention: P${p} deleted its oldest message (offset ${old.offset}). Kafka deletes by age or size, never because a message was read.`);
				// a group that had not read it yet skips ahead and misses it
				this.groups.forEach((g) => {
					if (g.committed[p] <= old.offset) {
						g.committed[p] = old.offset + 1;
						this.note('warn', `${g.name} was too slow and missed offset ${old.offset} on P${p}.`);
					}
				});
			}
		},
		// partition p goes to consumer p % count (like Kafka's round-robin assignor)
		assignment(g) {
			const result = Array.from({ length: g.consumers }, () => []);
			if (!g.consumers) return result;
			for (let p = 0; p < this.partitionCount; p++) result[p % g.consumers].push(p);
			return result;
		},
		ownerOf(g, p) {
			return g.consumers ? `${g.id === 'email' ? 'email' : 'analytics'} c${(p % g.consumers) + 1}` : `${g.id}: nobody`;
		},
		totalLag(g) {
			return this.partitions.reduce((sum, part, p) => sum + part.next - g.committed[p], 0);
		},
		// every consumer reads one message per poll, from its partition that is furthest behind
		consumeStep() {
			let read = 0;
			this.groups.forEach((g) => {
				this.assignment(g).forEach((parts, c) => {
					const behind = parts.filter((p) => g.committed[p] < this.partitions[p].next);
					if (!behind.length) return;
					const p = behind.reduce((a, b) =>
						this.partitions[b].next - g.committed[b] > this.partitions[a].next - g.committed[a] ? b : a
					);
					const part = this.partitions[p];
					const msg = part.messages.find((m) => m.offset === g.committed[p]);
					g.committed[p]++;
					read++;
					if (msg) this.flash(msg.id);
					this.note(
						'consume',
						`${g.name} consumer-${c + 1} read ${msg ? msg.value : 'a message'} from P${p} offset ${g.committed[p] - 1}, then committed offset ${g.committed[p]}.`
					);
				});
			});
			if (!read) this.note('info', 'Consumers polled, but there was nothing new to read.');
		},
		flash(id) {
			this.flashing = { ...this.flashing, [id]: true };
			setTimeout(() => {
				const { [id]: _, ...rest } = this.flashing; // eslint-disable-line no-unused-vars
				this.flashing = rest;
			}, 700);
		},
		scale(g, delta) {
			g.consumers += delta;
			const parts = this.assignment(g)
				.map((ps, c) => `c${c + 1}: ${ps.length ? ps.map((p) => `P${p}`).join(',') : 'idle'}`)
				.join(' · ');
			this.note(
				'rebalance',
				delta > 0
					? `A consumer joined ${g.name}. Rebalance: ${parts}.`
					: g.consumers
						? `A consumer of ${g.name} crashed. Rebalance: its partitions move to the others (${parts}). No data is lost: the offsets are committed in Kafka.`
						: `The last consumer of ${g.name} stopped. Messages keep waiting in Kafka.`
			);
		},
		togglePlay() {
			if (this.playing) return this.stop();
			this.playing = true;
			this.timer = setInterval(() => {
				// about 1.5 new orders per tick: a group with one consumer falls behind
				const count = Math.random() < 0.5 ? 1 : 2;
				for (let i = 0; i < count; i++) this.produce(KEYS[Math.floor(Math.random() * KEYS.length)]);
				this.consumeStep();
			}, 1300);
		},
		stop() {
			this.playing = false;
			clearInterval(this.timer);
		}
	}
};
</script>

<style scoped>
.sim {
	display: grid;
	gap: 16px;
	padding: 18px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
}

/* key colors come from the syntax-highlight tokens, which exist in both themes */
.k-alice { --k: var(--hl-title); }
.k-bob { --k: var(--hl-string); }
.k-carol { --k: var(--hl-number); }
.k-dave { --k: var(--hl-keyword); }
.k-none { --k: var(--muted); }
.g-email { --g: var(--accent); }
.g-analytics { --g: var(--accent-2); }

.controls {
	display: flex;
	flex-wrap: wrap;
	gap: 14px 28px;
}
.control { display: grid; gap: 6px; }
.label { font-size: 13px; color: var(--muted); }
.buttons { display: flex; flex-wrap: wrap; gap: 6px; }
.buttons button { padding: 6px 12px; font-size: 14px; }
.key-btn {
	color: var(--on-accent);
	font-weight: 600;
	background: var(--k);
	border-color: transparent;
}
.key-btn:hover { background: var(--k); filter: brightness(1.1); }

.topic { display: grid; gap: 8px; }
.topic-head {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
}
.legend { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; color: var(--muted); }
.legend span { display: flex; align-items: center; gap: 6px; }
.legend .bar { width: 16px; }

.partition {
	display: grid;
	grid-template-columns: 82px minmax(0, 1fr) auto;
	align-items: center;
	gap: 12px;
	padding: 8px 10px;
	background: var(--code-bg);
	border-radius: 12px;
}
.p-label { display: grid; line-height: 1.2; }
.p-label small { color: var(--muted); font-size: 11px; }
.cells {
	display: flex;
	gap: 6px;
	min-height: 54px;
	align-items: center;
	overflow-x: auto;
}
.empty { color: var(--muted); font-size: 13px; }
.cell {
	position: relative;
	flex: none;
	display: grid;
	justify-items: center;
	width: 42px;
	padding: 4px 0 5px;
	color: var(--on-accent);
	background: var(--k);
	border-radius: 8px;
	line-height: 1.1;
	transition: transform 0.2s, box-shadow 0.2s;
}
.cell .off { font-size: 10px; opacity: 0.85; }
.cell .key { font-weight: 700; font-size: 15px; }
.cell .bars { display: flex; gap: 3px; margin-top: 3px; }
.cell.flash { transform: translateY(-4px); box-shadow: 0 0 0 2px var(--text); }
.bar {
	display: inline-block;
	width: 12px;
	height: 4px;
	border-radius: 2px;
	background: var(--g);
}
.cell .bar { background: var(--on-accent); opacity: 0.25; }
.cell .bar.on { background: var(--g); opacity: 1; box-shadow: 0 0 0 1px var(--on-accent); }

.p-owners { display: grid; gap: 2px; font-size: 12px; text-align: right; }
.owner { color: var(--g); white-space: nowrap; }

.groups {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
	gap: 12px;
}
.group {
	padding: 12px 14px;
	border: 1px solid var(--g);
	border-radius: 12px;
}
.group-head { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
.group-head code { color: var(--g); }
.lag { color: var(--muted); font-size: 13px; }
.group ul { margin: 8px 0 10px; padding: 0; list-style: none; font-size: 14px; }
.group li { display: flex; gap: 8px; flex-wrap: wrap; }
.consumer { color: var(--g); font-weight: 600; }

.log ol {
	margin: 6px 0 0;
	padding-left: 22px;
	font-size: 13px;
	max-height: 230px;
	overflow-y: auto;
}
.log li { padding: 2px 0; }
.log li::marker { color: var(--muted); }
.log .produce { color: var(--text); }
.log .consume { color: var(--accent-2); }
.log .rebalance { color: var(--hl-type); }
.log .retention, .log .info { color: var(--muted); }
.log .warn { color: var(--danger); }

.muted { color: var(--muted); }

.pop-enter-active { transition: transform 0.3s ease, opacity 0.3s ease; }
.pop-leave-active { transition: opacity 0.3s ease; position: absolute; }
.pop-enter-from { opacity: 0; transform: scale(0.4); }
.pop-leave-to { opacity: 0; }
.pop-move { transition: transform 0.3s ease; }

@media (max-width: 600px) {
	.partition { grid-template-columns: 1fr; }
	.p-owners { text-align: left; }
}
</style>
