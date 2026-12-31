<template>
	<div class="playground">
		<a class="back" href="/notes" @click="backToNotes">← Notes</a>

		<!-- Run and load -->
		<div class="toolbar">
			<button :class="{ primary: !running }" @click="running ? pause() : start()">{{ running ? 'Pause' : 'Start' }}</button>
			<button @click="loadExample">Online shop example</button>
			<button @click="clear">Clear</button>
			<button v-if="previous" @click="undo">Undo</button>
			<span class="hint">Drag parts to the board, then drag from a part's dot to connect it.</span>
		</div>

		<div class="editor">
			<!-- Parts to add -->
			<div class="palette" role="group" aria-label="Parts">
				<button
					v-for="type in ADDABLE"
					:key="type"
					:class="['part', `t-${type}`]"
					:title="PARTS[type].about"
					:disabled="nodes.length >= MAX_PARTS"
					@pointerdown="dragNew($event, type)"
					@click="onPaletteClick($event, type)"
				>
					<svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[type]" /></svg>
					{{ PARTS[type].label }}
				</button>
			</div>

			<!-- Board -->
			<div class="board" @pointerdown.self="select(null)">
				<div ref="world" class="world" :style="{ width: `${W}px`, height: `${H}px` }" @pointerdown.self="select(null)">
					<svg ref="lines" class="lines" :viewBox="`0 0 ${W} ${H}`" :width="W" :height="H">
						<g v-for="line in lines" :key="line.key" :class="['line', `s-${line.status}`, { selected: selected === line.key, target: drag && drag.onLine === line.key }]">
							<path class="stroke" :d="line.path" />
							<path
								class="hit"
								:d="line.path"
								tabindex="0"
								role="button"
								:aria-label="`Line from ${name(line.edge.from)} to ${name(line.edge.to)}`"
								@pointerdown.stop="select(line.key)"
								@focus="select(line.key)"
								@keydown.delete.prevent="removeSelected"
							/>
							<circle v-for="n in line.dots" :key="n" class="request" r="4">
								<animateMotion :path="line.path" dur="1.4s" :begin="`${(-1.4 * n) / line.dots}s`" repeatCount="indefinite" />
							</circle>
						</g>
						<path v-if="drag && drag.kind === 'link'" class="new-line" :d="curve(drag.from, drag.x, drag.y)" />
					</svg>

					<div
						v-for="n in nodes"
						:key="n.id"
						:class="['node', `t-${n.type}`, `s-${status(n)}`, { selected: selected === n.id, target: drag && drag.over === n.id }]"
						:style="{ transform: `translate(${n.x}px, ${n.y}px)`, width: `${NODE_W}px`, height: `${NODE_H}px` }"
						tabindex="0"
						role="button"
						:aria-label="`${name(n.id)}, ${stateText(n)}. Arrow keys move it, Delete removes it.`"
						@pointerdown="dragNode($event, n)"
						@focus="select(n.id)"
						@keydown="onNodeKey($event, n)"
					>
						<svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[n.type]" /></svg>
						<div class="node-text">
							<strong>{{ name(n.id) }}</strong>
							<small>{{ stateText(n) }}</small>
						</div>
						<i v-if="n.type !== 'visitors'" class="meter"><b :style="{ width: `${Math.min(100, load(n) * 100)}%` }"></b></i>
						<span v-if="n.type !== 'database'" class="port" title="Drag to another part to connect" @pointerdown.stop="dragLink($event, n)"></span>
					</div>
				</div>
			</div>

			<!-- Settings of the selected part or line -->
			<div class="settings">
				<template v-if="selectedNode">
					<h2>{{ name(selectedNode.id) }}</h2>
					<p v-if="selectedNode.type === 'visitors'" class="muted">The people using your site. Set how many requests they send with the traffic slider.</p>
					<p v-else class="muted">{{ PARTS[selectedNode.type].about }}</p>

					<label v-if="PARTS[selectedNode.type].range" class="field">
						<span>{{ selectedNode.type === 'queue' ? 'Room for' : 'Handles' }} <strong>{{ fmt(selectedNode.capacity) }}</strong> {{ selectedNode.type === 'queue' ? 'jobs' : 'requests/s' }}</span>
						<input
							v-model.number="selectedNode.capacity"
							type="range"
							:min="PARTS[selectedNode.type].range[0]"
							:max="PARTS[selectedNode.type].range[1]"
							:step="PARTS[selectedNode.type].range[2]"
						/>
					</label>
					<label v-if="selectedNode.type === 'cache'" class="field">
						<span>Answers <strong>{{ selectedNode.hitRate }}%</strong> of requests itself</span>
						<input v-model.number="selectedNode.hitRate" type="range" min="0" max="100" step="5" />
					</label>

					<label v-if="connectable.length" class="field">
						<span>Connect to</span>
						<select value="" @change="connectFromSelect">
							<option value="" disabled>Choose a part…</option>
							<option v-for="n in connectable" :key="n.id" :value="n.id">{{ name(n.id) }}</option>
						</select>
					</label>
					<ul v-if="outgoing.length" class="links">
						<li v-for="e in outgoing" :key="e.to">
							<span>→ {{ name(e.to) }}</span>
							<button :aria-label="`Remove the line to ${name(e.to)}`" title="Remove this line" @click="removeEdge(e)">✕</button>
						</li>
					</ul>

					<div v-if="selectedNode.type !== 'visitors'" class="actions">
						<button @click="selectedNode.crashed = !selectedNode.crashed">{{ selectedNode.crashed ? 'Restart' : 'Crash it' }}</button>
						<button class="danger" @click="removeSelected">Remove</button>
					</div>
				</template>

				<template v-else-if="selectedEdge">
					<h2>{{ name(selectedEdge.from) }} → {{ name(selectedEdge.to) }}</h2>
					<p class="muted">Put a part on this line:</p>
					<div class="actions">
						<button v-for="type in ADDABLE.filter((t) => t !== 'database')" :key="type" :disabled="nodes.length >= MAX_PARTS" @click="insertOnSelected(type)">{{ PARTS[type].label }}</button>
					</div>
					<div class="actions"><button class="danger" @click="removeSelected">Remove line</button></div>
				</template>

				<template v-else>
					<h2>Try this</h2>
					<ol>
						<li>Press <strong>Start</strong>. With 100 requests per second, everything is green.</li>
						<li>Move the traffic to <strong>2,000</strong>. The database can only handle 500.</li>
						<li>Drag a <strong>Cache</strong> onto the line between the server and the database.</li>
						<li>Click the cache and <strong>crash it</strong>. See what happens to the database.</li>
					</ol>
					<button class="more" @click="showGuide">Step-by-step practice ↓</button>
				</template>
			</div>
		</div>

		<!-- Traffic and results -->
		<div class="panel">
			<label class="traffic">
				<span>Traffic <strong>{{ fmt(rate) }}</strong> requests/s</span>
				<input v-model.number="rate" type="range" min="100" max="10000" step="100" />
			</label>
			<dl class="stats">
				<div><dt>Answered</dt><dd>{{ result ? `${fmt(result.answered)}/s` : '–' }}</dd></div>
				<div :class="{ bad: result && result.errorRate > 0.001 }"><dt>Errors</dt><dd>{{ result ? percent(result.errorRate) : '–' }}</dd></div>
				<div><dt>Response time</dt><dd>{{ result && result.time !== null ? duration(result.time) : '–' }}</dd></div>
				<div><dt>Waiting</dt><dd>{{ result ? fmt(result.waiting) : '–' }}</dd></div>
			</dl>
			<p :class="['advice', `s-${message.tone}`]" role="status">{{ message.text }}</p>
		</div>

		<p class="muted note">A simplified model that runs in your browser. The numbers show how systems behave, not what real servers can handle.</p>

		<PlaygroundGuide ref="guide" class="practice" />

		<!-- Part that follows the pointer while it is dragged from the list -->
		<div v-if="drag && drag.kind === 'new' && drag.moved" :class="['ghost', `t-${drag.type}`]" :style="{ transform: `translate(${drag.clientX}px, ${drag.clientY}px) translate(-50%, -50%)` }">
			{{ PARTS[drag.type].label }}
		</div>
	</div>
</template>

<script>
import { PARTS, simulate, explain, connectError, edgeKey } from '../playgroundSim.mjs';
import PlaygroundGuide from './PlaygroundGuide.vue';

const STORAGE_KEY = 'playground-v1';
const W = 780;
const H = 440;
const NODE_W = 146;
const NODE_H = 68;
const MAX_PARTS = 20;
const TICK_MS = 100;
const ADDABLE = ['server', 'database', 'cache', 'queue', 'balancer'];

// stroke icons, 24x24
const ICONS = {
	visitors: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75',
	server: 'M4 3h16a1 1 0 0 1 1 1v6H3V4a1 1 0 0 1 1-1z M3 14h18v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M7 6.5h.01 M7 17.5h.01',
	database: 'M12 2c-5 0-8 1.3-8 3s3 3 8 3 8-1.3 8-3-3-3-8-3z M4 5v14c0 1.7 3 3 8 3s8-1.3 8-3V5 M4 12c0 1.7 3 3 8 3s8-1.3 8-3',
	cache: 'M13 2 4 14h7l-1 8 9-12h-7z',
	queue: 'M3 6h4v12H3z M10 6h4v12h-4z M17 6h4v12h-4z',
	balancer: 'M3 12h6 M9 12l8-7h4 M9 12h12 M9 12l8 7h4'
};

const makeNode = (id, type, x, y) => ({
	id,
	type,
	x,
	y,
	capacity: PARTS[type].capacity ?? null,
	hitRate: PARTS[type].hitRate ?? null,
	crashed: false
});

const example = () => ({
	nodes: [makeNode('n1', 'visitors', 20, 186), makeNode('n2', 'server', 240, 186), makeNode('n3', 'database', 610, 186)],
	edges: [{ from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3' }],
	rate: 100
});

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const inBoard = (x, y) => ({ x: clamp(Math.round(x), 0, W - NODE_W - 10), y: clamp(Math.round(y), 0, H - NODE_H) });

// The saved design, checked piece by piece: localStorage can hold anything
function loadSaved() {
	try {
		const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
		const nodes = [];
		for (const s of saved.nodes.slice(0, MAX_PARTS)) {
			if (typeof s.id !== 'string' || !Object.keys(PARTS).includes(s.type) || nodes.some((n) => n.id === s.id)) continue;
			const n = makeNode(s.id, s.type, 0, 0);
			Object.assign(n, inBoard(Number(s.x) || 0, Number(s.y) || 0));
			const range = PARTS[s.type].range;
			if (range && Number.isFinite(s.capacity)) n.capacity = clamp(s.capacity, range[0], range[1]);
			if (s.type === 'cache' && Number.isFinite(s.hitRate)) n.hitRate = clamp(s.hitRate, 0, 100);
			n.crashed = s.type !== 'visitors' && s.crashed === true;
			nodes.push(n);
		}
		if (nodes.filter((n) => n.type === 'visitors').length !== 1) return null;
		const edges = [];
		for (const e of saved.edges) {
			if (!connectError({ nodes, edges }, e.from, e.to)) edges.push({ from: e.from, to: e.to });
		}
		return { nodes, edges, rate: clamp(Number(saved.rate) || 100, 100, 10000) };
	} catch {
		return null;
	}
}

// Points of the curve between two parts (cubic Bezier)
const curvePoints = (x1, y1, x2, y2) => {
	const bend = Math.max(40, Math.abs(x2 - x1) / 2);
	return [x1, y1, x1 + bend, y1, x2 - bend, y2, x2, y2];
};
const toPath = (p) => `M${p[0]} ${p[1]} C${p[2]} ${p[3]} ${p[4]} ${p[5]} ${p[6]} ${p[7]}`;

export default {
	name: 'SystemPlayground',
	components: { PlaygroundGuide },
	inject: ['navigate'],
	data() {
		return {
			PARTS,
			ICONS,
			ADDABLE,
			MAX_PARTS,
			W,
			H,
			NODE_W,
			NODE_H,
			...(loadSaved() || example()),
			running: false,
			result: null,
			selected: null, // id of a part, or key of a line
			drag: null,
			previous: null, // the design before the last removal, for Undo
			problem: ''
		};
	},
	computed: {
		selectedNode() {
			return this.nodes.find((n) => n.id === this.selected);
		},
		selectedEdge() {
			return this.edges.find((e) => edgeKey(e) === this.selected);
		},
		outgoing() {
			return this.edges.filter((e) => e.from === this.selected);
		},
		connectable() {
			return this.nodes.filter((n) => !connectError(this, this.selected, n.id));
		},
		// "Server", or "Server 1" and "Server 2" when there are more
		names() {
			const names = {};
			for (const type of Object.keys(PARTS)) {
				const same = this.nodes.filter((n) => n.type === type);
				same.forEach((n, i) => {
					names[n.id] = PARTS[type].label + (same.length > 1 ? ` ${i + 1}` : '');
				});
			}
			return names;
		},
		lines() {
			return this.edges.map((edge) => {
				const key = edgeKey(edge);
				const flow = (this.result && this.result.flow[key]) || 0;
				const to = this.nodes.find((n) => n.id === edge.to);
				return {
					edge,
					key,
					path: toPath(this.pointsOf(edge)),
					status: this.status(to),
					// more traffic, more dots: 1 at 1/s up to 8 at 10,000/s
					dots: flow < 0.5 || this.reducedMotion ? 0 : clamp(Math.round(1 + 1.75 * Math.log10(Math.max(1, flow))), 1, 8)
				};
			});
		},
		message() {
			if (this.problem) return { tone: 'busy', text: this.problem };
			if (!this.result) return { tone: 'idle', text: 'Press Start to send traffic through your system.' };
			return explain(this, this.result);
		},
		saved() {
			return JSON.stringify({ nodes: this.nodes, edges: this.edges, rate: this.rate });
		}
	},
	watch: {
		saved(value) {
			clearTimeout(this.saveTimer);
			this.saveTimer = setTimeout(() => this.save(value), 300);
		}
	},
	created() {
		this.waiting = {}; // simulation state, not shown directly
		this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	},
	activated() {
		if (this.running) this.startTimer();
	},
	deactivated() {
		this.leave();
	},
	beforeUnmount() {
		this.leave();
	},
	methods: {
		fmt: (n) => Math.round(n).toLocaleString('en-US'),
		percent: (v) => (v > 0 && v < 0.001 ? '<0.1%' : `${(v * 100).toFixed(v > 0 && v < 0.1 ? 1 : 0)}%`),
		duration: (ms) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`),
		name(id) {
			return this.names[id];
		},
		status(n) {
			if (n.crashed) return 'crashed';
			return this.result && this.result.parts[n.id] ? this.result.parts[n.id].status : 'idle';
		},
		load(n) {
			return this.result && this.result.parts[n.id] ? this.result.parts[n.id].load : 0;
		},
		stateText(n) {
			if (n.crashed) return 'Crashed';
			if (n.type === 'visitors') return `${this.fmt(this.rate)}/s`;
			const p = this.result && this.result.parts[n.id];
			if (!p) return n.type === 'queue' ? `room for ${this.fmt(n.capacity)}` : `up to ${this.fmt(n.capacity)}/s`;
			if (n.type === 'queue') return `${this.fmt(p.waiting)} jobs`;
			return `${this.fmt(p.arriving)}/s · ${Math.round(p.load * 100)}%`;
		},
		save(value) {
			try {
				localStorage.setItem(STORAGE_KEY, value);
			} catch {
				// storage is full or blocked: the design still works, it is just not kept
			}
		},

		backToNotes(event) {
			// Ctrl/Cmd/Shift-click opens a new browser tab, as with any link
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
			event.preventDefault();
			this.navigate('/notes');
		},
		showGuide() {
			this.$refs.guide.$el.scrollIntoView({ behavior: this.reducedMotion ? 'auto' : 'smooth' });
		},

		/* ---- running ---- */
		start() {
			this.running = true;
			this.problem = '';
			this.startTimer();
			this.tick();
		},
		startTimer() {
			clearInterval(this.timer);
			this.timer = setInterval(this.tick, TICK_MS);
			this.$refs.lines.unpauseAnimations();
		},
		pause() {
			this.running = false;
			clearInterval(this.timer);
			this.$refs.lines.pauseAnimations();
		},
		tick() {
			this.result = simulate(this, this.waiting, this.rate, TICK_MS / 1000);
		},
		leave() {
			clearInterval(this.timer);
			clearTimeout(this.saveTimer);
			this.save(this.saved);
			this.endDrag();
		},

		/* ---- editing ---- */
		select(id) {
			this.selected = id;
			this.problem = '';
		},
		// after parts or lines changed: show the effect, also when paused
		changed() {
			for (const id of Object.keys(this.waiting)) {
				if (!this.nodes.some((n) => n.id === id)) delete this.waiting[id];
			}
			if (!this.running) this.result = null;
			else this.tick();
		},
		remember() {
			this.previous = this.saved;
		},
		replace(design) {
			this.nodes = design.nodes;
			this.edges = design.edges;
			this.rate = design.rate;
			this.waiting = {};
			this.select(null);
			this.changed();
		},
		loadExample() {
			this.remember();
			this.replace(example());
		},
		clear() {
			this.remember();
			this.replace({ nodes: [makeNode('n1', 'visitors', 20, 186)], edges: [], rate: this.rate });
		},
		undo() {
			this.replace(JSON.parse(this.previous));
			this.previous = null;
		},
		connect(from, to) {
			this.problem = connectError(this, from, to);
			if (this.problem) return;
			this.edges.push({ from, to });
			this.changed();
		},
		connectFromSelect(event) {
			this.connect(this.selected, event.target.value);
			event.target.value = '';
		},
		removeEdge(edge) {
			this.remember();
			this.edges = this.edges.filter((e) => e !== edge);
			this.changed();
		},
		removeSelected() {
			if (this.selectedEdge) {
				this.removeEdge(this.selectedEdge);
				this.select(null);
				return;
			}
			const node = this.selectedNode;
			if (!node || node.type === 'visitors') return;
			this.remember();
			const before = this.edges.filter((e) => e.to === node.id);
			const after = this.edges.filter((e) => e.from === node.id);
			this.nodes = this.nodes.filter((n) => n !== node);
			this.edges = this.edges.filter((e) => e.from !== node.id && e.to !== node.id);
			// taking a part off a line closes the gap
			if (before.length === 1 && after.length === 1 && !connectError(this, before[0].from, after[0].to)) {
				this.edges.push({ from: before[0].from, to: after[0].to });
			}
			this.select(null);
			this.changed();
		},
		// x, y: top left corner. With an edge, the new part goes in between.
		addPart(type, x, y, edge) {
			if (this.nodes.length >= MAX_PARTS) return;
			const last = Math.max(0, ...this.nodes.map((n) => Number(n.id.slice(1)) || 0));
			const node = makeNode(`n${last + 1}`, type, 0, 0);
			Object.assign(node, inBoard(x, y));
			this.nodes.push(node);
			if (edge && type !== 'database') {
				this.edges = this.edges.filter((e) => e !== edge);
				this.edges.push({ from: edge.from, to: node.id }, { from: node.id, to: edge.to });
			}
			this.select(node.id);
			this.changed();
		},
		insertOnSelected(type) {
			const p = this.pointsOf(this.selectedEdge);
			const spot = this.freeSpot((p[0] + p[6] - NODE_W) / 2, (p[1] + p[7] - NODE_H) / 2);
			this.addPart(type, spot.x, spot.y, this.selectedEdge);
		},
		// the place nearest to x, y where a new part covers no other part
		freeSpot(x, y) {
			const wanted = inBoard(x, y);
			const spots = [wanted];
			for (let sy = 10; sy <= H - NODE_H; sy += 22) {
				for (let sx = 10; sx <= W - NODE_W - 10; sx += 20) spots.push({ x: sx, y: sy });
			}
			const free = spots.filter((s) => this.nodes.every((n) => Math.abs(n.x - s.x) > NODE_W + 8 || Math.abs(n.y - s.y) > NODE_H + 8));
			const distance = (s) => Math.hypot(s.x - wanted.x, s.y - wanted.y);
			return free.length ? free.reduce((a, b) => (distance(b) < distance(a) ? b : a)) : wanted;
		},
		onNodeKey(event, node) {
			const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key];
			if (step) Object.assign(node, inBoard(node.x + step[0], node.y + step[1]));
			else if (event.key === 'Delete' || event.key === 'Backspace') this.removeSelected();
			else return;
			event.preventDefault();
		},

		/* ---- lines ---- */
		pointsOf(edge) {
			const a = this.nodes.find((n) => n.id === edge.from);
			const b = this.nodes.find((n) => n.id === edge.to);
			return curvePoints(a.x + NODE_W, a.y + NODE_H / 2, b.x, b.y + NODE_H / 2);
		},
		curve(from, x, y) {
			const n = this.nodes.find((p) => p.id === from);
			return toPath(curvePoints(n.x + NODE_W, n.y + NODE_H / 2, x, y));
		},
		// the line closest to a point, if it is near enough to drop a part on
		edgeNear(x, y) {
			let best = null;
			let nearest = 36;
			for (const edge of this.edges) {
				const p = this.pointsOf(edge);
				for (let i = 0; i <= 24; i++) {
					const t = i / 24;
					const u = 1 - t;
					const at = (k) => u * u * u * p[k] + 3 * u * u * t * p[k + 2] + 3 * u * t * t * p[k + 4] + t * t * t * p[k + 6];
					const d = Math.hypot(at(0) - x, at(1) - y);
					if (d < nearest) {
						nearest = d;
						best = edge;
					}
				}
			}
			return best;
		},

		/* ---- dragging: a new part, a part on the board, or a new line ---- */
		beginDrag(event, drag) {
			if (event.button !== 0 || this.drag) return;
			this.drag = { moved: false, startX: event.clientX, startY: event.clientY, pointerId: event.pointerId, ...drag };
			window.addEventListener('pointermove', this.onMove);
			window.addEventListener('pointerup', this.onUp);
			window.addEventListener('pointercancel', this.cancelDrag);
			window.addEventListener('keydown', this.onDragKey);
		},
		endDrag() {
			window.removeEventListener('pointermove', this.onMove);
			window.removeEventListener('pointerup', this.onUp);
			window.removeEventListener('pointercancel', this.cancelDrag);
			window.removeEventListener('keydown', this.onDragKey);
			this.drag = null;
		},
		dragNew(event, type) {
			this.skipClick = false;
			this.beginDrag(event, { kind: 'new', type, onLine: null });
		},
		dragNode(event, node) {
			this.select(node.id);
			this.beginDrag(event, { kind: 'node', id: node.id, fromX: node.x, fromY: node.y });
		},
		dragLink(event, node) {
			this.select(node.id);
			this.beginDrag(event, { kind: 'link', from: node.id, over: null, ...this.toBoard(event) });
		},
		toBoard(event) {
			const box = this.$refs.world.getBoundingClientRect();
			return { x: event.clientX - box.left, y: event.clientY - box.top };
		},
		// the board can be scrolled sideways on phones: only its visible part counts
		overBoard(event) {
			const box = this.$refs.world.parentElement.getBoundingClientRect();
			return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
		},
		onMove(event) {
			const d = this.drag;
			if (event.pointerId !== d.pointerId) return;
			const dx = event.clientX - d.startX;
			const dy = event.clientY - d.startY;
			if (!d.moved && Math.hypot(dx, dy) < 5) return;
			d.moved = true;
			const at = this.toBoard(event);
			if (d.kind === 'node') {
				Object.assign(this.nodes.find((n) => n.id === d.id), inBoard(d.fromX + dx, d.fromY + dy));
			} else if (d.kind === 'link') {
				Object.assign(d, at);
				const over = this.nodes.find((n) => n.id !== d.from && at.x > n.x - 12 && at.x < n.x + NODE_W + 12 && at.y > n.y - 12 && at.y < n.y + NODE_H + 12);
				d.over = over ? over.id : null;
			} else {
				d.clientX = event.clientX;
				d.clientY = event.clientY;
				const edge = d.type !== 'database' && this.overBoard(event) && this.edgeNear(at.x, at.y);
				d.onLine = edge ? edgeKey(edge) : null;
			}
		},
		onUp(event) {
			const d = this.drag;
			if (event.pointerId !== d.pointerId) return;
			this.endDrag();
			if (!d.moved) return;
			if (d.kind === 'link' && d.over) this.connect(d.from, d.over);
			if (d.kind === 'new') {
				this.skipClick = true; // the browser may still send a click to the button
				if (!this.overBoard(event)) return;
				const at = this.toBoard(event);
				this.addPart(d.type, at.x - NODE_W / 2, at.y - NODE_H / 2, this.edges.find((e) => edgeKey(e) === d.onLine));
			}
		},
		cancelDrag() {
			const d = this.drag;
			if (d.kind === 'node') Object.assign(this.nodes.find((n) => n.id === d.id), { x: d.fromX, y: d.fromY });
			if (d.kind === 'new') this.skipClick = true;
			this.endDrag();
		},
		onDragKey(event) {
			if (event.key === 'Escape') this.cancelDrag();
		},
		onPaletteClick(event, type) {
			// detail is 0 for a click from the keyboard, which never belongs to a drag
			if (this.skipClick && event.detail !== 0) return;
			const board = this.$refs.world.parentElement;
			const spot = this.freeSpot(board.scrollLeft + (Math.min(board.clientWidth, W) - NODE_W) / 2, 60);
			this.addPart(type, spot.x, spot.y);
		}
	}
};
</script>

<style scoped>
.playground { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }

/* colors: --t is the kind of part, --s its state */
.t-visitors { --t: var(--accent); }
.t-server { --t: var(--c-weather); }
.t-database { --t: var(--c-world); }
.t-cache { --t: var(--c-news); }
.t-queue { --t: var(--c-gold); }
.t-balancer { --t: var(--accent-2); }
.s-idle { --s: var(--muted); }
.s-ok { --s: var(--c-tech); }
.s-busy { --s: var(--c-gold); }
.s-over, .s-crashed { --s: var(--danger); }

.back { justify-self: start; font-size: 15px; text-decoration: none; }
.back:hover { text-decoration: underline; }
.more { margin-top: 14px; }
.practice { margin-top: 14px; scroll-margin-top: 80px; } /* below the sticky menu */

.toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.hint { margin-left: auto; }
.hint, .muted { color: var(--muted); font-size: 14px; }

.editor { display: grid; grid-template-columns: 150px minmax(0, 1fr) 250px; gap: 14px; }

.palette { display: flex; flex-direction: column; gap: 8px; }
.part {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 10px 12px;
	font-size: 14px;
	text-align: left;
	cursor: grab;
	touch-action: none;
	user-select: none;
}
.part svg, .node > svg {
	flex: none;
	width: 20px;
	height: 20px;
	fill: none;
	stroke: var(--t);
	stroke-width: 2;
	stroke-linecap: round;
	stroke-linejoin: round;
}

.board, .settings, .panel {
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
}
.board {
	overflow: auto;
	background-image: radial-gradient(var(--border) 1.5px, transparent 1.5px);
	background-size: 20px 20px;
}
.world { position: relative; }
.lines { position: absolute; inset: 0; pointer-events: none; }
.stroke, .new-line { fill: none; stroke: var(--s); stroke-width: 2.5; opacity: 0.6; }
.hit { fill: none; stroke: transparent; stroke-width: 22; pointer-events: stroke; cursor: pointer; outline: none; }
.line.selected .stroke, .line.target .stroke { stroke: var(--accent); stroke-width: 5; opacity: 1; }
.new-line { stroke: var(--accent); stroke-dasharray: 6 5; opacity: 1; }
.request { fill: var(--s); }

.node {
	position: absolute;
	top: 0;
	left: 0;
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 0 12px 6px 10px;
	background: var(--popover);
	border: 2px solid var(--s);
	border-radius: 14px;
	cursor: grab;
	touch-action: none;
	user-select: none;
}
.node.selected { box-shadow: 0 0 0 4px var(--glow-1), 0 0 0 2px var(--accent); }
.node.target { box-shadow: 0 0 0 4px var(--accent); }
.node.s-crashed { border-style: dashed; }
.node.s-crashed > svg { opacity: 0.4; }
.node-text { display: grid; min-width: 0; line-height: 1.3; }
.node-text strong { font-size: 13px; white-space: nowrap; }
.node-text small { font-size: 11px; color: var(--muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.s-over .node-text small, .s-crashed .node-text small { color: var(--danger); }
.meter { position: absolute; left: 12px; right: 12px; bottom: 7px; height: 4px; overflow: hidden; border-radius: 2px; background: var(--border); }
.meter b { display: block; height: 100%; background: var(--s); }
/* the dot is small, the area that reacts to a finger is 32px */
.port { position: absolute; top: 50%; right: -17px; width: 32px; height: 32px; margin-top: -16px; cursor: crosshair; touch-action: none; }
.port::after {
	content: '';
	position: absolute;
	inset: 9px;
	background: var(--accent);
	border: 2px solid var(--popover);
	border-radius: 50%;
	transition: transform 0.15s;
}
.port:hover::after { transform: scale(1.4); }

.settings { padding: 16px; font-size: 14px; }
.settings h2 { margin: 0 0 6px; font-size: 17px; }
.settings p { margin: 0 0 12px; }
.settings ol { margin: 0; padding-left: 20px; display: grid; gap: 8px; }
.field { display: grid; gap: 4px; margin-bottom: 12px; }
.field select { width: 100%; padding: 8px 10px; }
input[type="range"] { width: 100%; padding: 0; accent-color: var(--accent); }
.links { margin: 0 0 12px; padding: 0; list-style: none; display: grid; gap: 4px; }
.links li { display: flex; align-items: center; justify-content: space-between; }
.links button { padding: 2px 10px; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.actions button { padding: 6px 12px; }
.danger { color: var(--danger); }

.panel { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr); gap: 14px 28px; align-items: center; padding: 16px 18px; }
.traffic { display: grid; gap: 6px; }
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; margin: 0; }
.stats dt { font-size: 13px; color: var(--muted); }
.stats dd { margin: 0; font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; }
.stats .bad dd { color: var(--danger); }
.advice { grid-column: 1 / -1; margin: 0; padding: 10px 14px; border-left: 4px solid var(--s); border-radius: 8px; background: var(--code-bg); }
.note { margin: 0; }

.ghost {
	position: fixed;
	top: 0;
	left: 0;
	z-index: 30;
	padding: 10px 16px;
	font-size: 14px;
	font-weight: 600;
	background: var(--popover);
	border: 2px solid var(--t);
	border-radius: 12px;
	box-shadow: var(--shadow);
	pointer-events: none;
}

@media (max-width: 1080px) {
	/* parts, board, traffic, then the settings: the slider stays close to the board */
	.editor { display: contents; }
	.settings { order: 1; }
	.note { order: 2; }
	.practice { order: 3; }
	.palette { flex-flow: row wrap; }
	.hint { margin-left: 0; }
}
@media (max-width: 700px) {
	.panel { grid-template-columns: minmax(0, 1fr); }
	.stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
