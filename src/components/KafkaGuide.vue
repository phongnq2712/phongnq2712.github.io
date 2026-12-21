<template>
	<article class="guide">
		<!-- Table of contents -->
		<nav class="toc" aria-label="Kafka guide sections">
			<button v-for="s in SECTIONS" :key="s.id" class="chip" @click="scrollTo(s.id)">{{ s.label }}</button>
		</nav>

		<!-- 1. What is Kafka -->
		<section id="k-what" class="card">
			<h2>1. What is Kafka?</h2>
			<p class="lead">
				<strong>Apache Kafka</strong> is a platform for <em>event streaming</em>: applications write <strong>events</strong>
				(facts like "order #1001 was placed") into Kafka, Kafka stores them safely and in order, and any number of other
				applications read them, in real time or later.
			</p>
			<div class="analogy">
				<div>
					<h4>An analogy: a shared notebook</h4>
					<p>
						Picture a notebook where people only ever <strong>add lines at the end</strong>. Nobody erases a line. Each reader
						keeps a bookmark showing where they stopped, so every reader goes at their own speed and nobody gets in anyone
						else's way. Kafka is that notebook, built for millions of lines per second on many servers at once.
					</p>
				</div>
				<ul class="facts">
					<li><strong>Event</strong> = a small record: key, value, timestamp (+ optional headers)</li>
					<li><strong>Durable</strong>: written to disk and copied to several servers</li>
					<li><strong>Replayable</strong>: reading does not delete; you can re-read from any point</li>
					<li><strong>Scalable</strong>: data is split into partitions spread over many servers</li>
				</ul>
			</div>

			<h3>Why do companies use it?</h3>
			<p>
				Without Kafka, every service calls every other service directly. Each new system adds more connections, and if
				one system is down or slow, the ones calling it break too. With Kafka in the middle, producers and consumers do
				not even know about each other: they only know the <em>topic</em>.
			</p>
			<div class="before-after">
				<figure>
					<svg viewBox="0 0 300 200" class="diagram" role="img" aria-label="Without Kafka: every service connected to every other">
						<line v-for="(l, i) in spaghetti" :key="i" :x1="l[0]" :y1="l[1]" :x2="l[2]" :y2="l[3]" class="wire bad" />
						<g v-for="(n, i) in SIDES" :key="'l' + i">
							<rect x="10" :y="n.y" width="80" height="30" rx="8" class="node" />
							<text x="50" :y="n.y + 20" class="t-small" text-anchor="middle">{{ n.left }}</text>
							<rect x="210" :y="n.y" width="80" height="30" rx="8" class="node" />
							<text x="250" :y="n.y + 20" class="t-small" text-anchor="middle">{{ n.right }}</text>
						</g>
					</svg>
					<figcaption>Without Kafka: 4 × 4 = 16 point-to-point links to build and keep alive.</figcaption>
				</figure>
				<figure>
					<svg viewBox="0 0 300 200" class="diagram" role="img" aria-label="With Kafka: every service connected only to Kafka">
						<g v-for="(n, i) in SIDES" :key="'w' + i">
							<line x1="90" :y1="n.y + 15" x2="120" y2="100" class="wire good" />
							<line x1="180" y1="100" x2="210" :y2="n.y + 15" class="wire good" />
							<rect x="10" :y="n.y" width="80" height="30" rx="8" class="node" />
							<text x="50" :y="n.y + 20" class="t-small" text-anchor="middle">{{ n.left }}</text>
							<rect x="210" :y="n.y" width="80" height="30" rx="8" class="node" />
							<text x="250" :y="n.y + 20" class="t-small" text-anchor="middle">{{ n.right }}</text>
						</g>
						<rect x="120" y="70" width="60" height="60" rx="12" class="node kafka" />
						<text x="150" y="105" class="t-bold" text-anchor="middle">Kafka</text>
					</svg>
					<figcaption>With Kafka: 8 links. Add a new reader without touching the writers.</figcaption>
				</figure>
			</div>
			<p class="muted small">
				Typical uses: order and payment events, activity tracking (clicks, page views), log and metrics pipelines, syncing
				data between databases (change data capture), IoT sensor data, and microservices talking asynchronously.
			</p>
		</section>

		<!-- 2. Concepts -->
		<section id="k-concepts" class="card">
			<h2>2. The building blocks</h2>
			<p>Learn these 10 words and you can read any Kafka article.</p>
			<div class="concepts">
				<div v-for="c in CONCEPTS" :key="c.name" class="concept">
					<h4>{{ c.name }}</h4>
					<p>{{ c.text }}</p>
					<p v-if="c.example" class="example">e.g. {{ c.example }}</p>
				</div>
			</div>

			<h3>A partition is an append-only log</h3>
			<p>
				Every new message goes to the <strong>end</strong> and gets the next number, its <strong>offset</strong>. Messages are
				never changed. Each consumer group only remembers one number per partition: the offset it will read next.
			</p>
			<div class="log-demo">
				<span class="log-label">orders · P0</span>
				<div class="log-cells">
					<span v-for="n in 9" :key="n" :class="['log-cell', { read: n - 1 < 6, next: n - 1 === 6 }]">{{ n - 1 }}</span>
					<span class="log-cell new">9 ✚</span>
				</div>
				<div class="log-notes">
					<span><i class="sw read"></i> already read by email-service</span>
					<span><i class="sw next"></i> email-service's committed offset = 6 (it reads this next)</span>
					<span><i class="sw new"></i> producer appends here</span>
				</div>
			</div>
		</section>

		<!-- 3. Step by step -->
		<section id="k-flow" class="card">
			<h2>3. The life of one message, step by step</h2>
			<p>
				A shop's <code>order-service</code> publishes "order placed" events to the topic <code>orders</code>. The topic has
				3 partitions, each copied to 3 brokers (replication factor 3). Two teams read it: <code>email-service</code> sends a
				confirmation email and <code>analytics</code> updates dashboards.
			</p>

			<div class="stepper">
				<svg viewBox="0 0 960 420" class="diagram flow" :class="`step-${step}`" role="img" aria-label="Kafka cluster with a producer, three brokers and two consumer groups">
					<defs>
						<marker id="k-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
							<path d="M0 0L10 5L0 10z" class="arrow-head" />
						</marker>
					</defs>

					<!-- producer -->
					<g :class="['el', { hl: active('producer') }]">
						<rect x="15" y="165" width="160" height="90" rx="12" class="node" />
						<text x="95" y="200" text-anchor="middle" class="t-bold">order-service</text>
						<text x="95" y="222" text-anchor="middle" class="t-small muted-fill">producer</text>
					</g>
					<g v-if="step >= 1 && step <= 2" class="bubble">
						<rect x="15" y="100" width="160" height="52" rx="10" />
						<text x="95" y="121" text-anchor="middle" class="t-small">key: customer-42</text>
						<text x="95" y="139" text-anchor="middle" class="t-small">value: {orderId: 1001}</text>
					</g>
					<g v-if="step === 4" class="bubble ok">
						<rect x="15" y="300" width="160" height="52" rx="10" />
						<text x="95" y="321" text-anchor="middle" class="t-small">ack ✓ partition 1</text>
						<text x="95" y="339" text-anchor="middle" class="t-small">offset 7</text>
					</g>

					<!-- cluster -->
					<rect x="230" y="10" width="430" height="400" rx="16" class="cluster" />
					<text x="445" y="32" text-anchor="middle" class="t-small muted-fill">Kafka cluster · topic "orders" · 3 partitions × 3 replicas</text>
					<g v-for="(b, bi) in BROKERS" :key="b.name" :class="['el', { down: step === 7 && bi === 1 }]">
						<rect x="245" :y="b.y" width="400" height="100" rx="12" class="broker" />
						<text x="258" :y="b.y + 22" class="t-bold">{{ b.name }}</text>
						<text v-if="step === 7 && bi === 1" x="630" :y="b.y + 22" text-anchor="end" class="t-small danger-fill">✕ crashed</text>
						<g v-for="p in 3" :key="p" :class="['el', 'pel', { hl: active(`b${bi}p${p - 1}`) }]">
							<rect
								:x="270 + (p - 1) * 125"
								:y="b.y + 40"
								width="110"
								height="44"
								rx="9"
								:class="['part', isLeader(bi, p - 1) ? 'leader' : 'follower']"
							/>
							<text :x="325 + (p - 1) * 125" :y="b.y + 59" text-anchor="middle" class="t-bold">P{{ p - 1 }}</text>
							<text :x="325 + (p - 1) * 125" :y="b.y + 76" text-anchor="middle" class="t-small">
								{{ isLeader(bi, p - 1) ? 'leader' : 'follower' }}
							</text>
						</g>
					</g>

					<!-- consumer groups -->
					<rect x="700" y="30" width="245" height="180" rx="14" class="group g-email" />
					<text x="715" y="54" class="t-bold">group: email-service</text>
					<g :class="['el', { hl: active('email-c1') }]">
						<rect x="715" y="70" width="215" height="52" rx="10" class="node" />
						<text x="725" y="93" class="t-small">consumer 1</text>
						<text x="725" y="111" class="t-small muted-fill">reads P0, P2</text>
					</g>
					<g :class="['el', { hl: active('email-c2') }]">
						<rect x="715" y="140" width="215" height="52" rx="10" class="node" />
						<text x="725" y="163" class="t-small">consumer 2</text>
						<text x="725" y="181" class="t-small muted-fill">reads P1</text>
					</g>
					<rect x="700" y="250" width="245" height="125" rx="14" class="group g-analytics" />
					<text x="715" y="274" class="t-bold">group: analytics</text>
					<g :class="['el', { hl: active('analytics-c1') }]">
						<rect x="715" y="290" width="215" height="52" rx="10" class="node" />
						<text x="725" y="313" class="t-small">consumer 1</text>
						<text x="725" y="331" class="t-small muted-fill">reads P0, P1, P2</text>
					</g>

					<!-- arrows, shown per step -->
					<path v-show="arrows.produce" d="M175 210 H205 V155 H430 V206" class="flow-line" marker-end="url(#k-arrow)" />
					<path v-show="arrows.replicate" d="M470 210 V134" class="flow-line" marker-end="url(#k-arrow)" />
					<path v-show="arrows.replicate" d="M470 254 V326" class="flow-line" marker-end="url(#k-arrow)" />
					<path v-show="arrows.ack" d="M430 254 V275 H95 V259" class="flow-line ack" marker-end="url(#k-arrow)" />
					<path v-show="arrows.email" d="M505 225 H515 V160 H690 V166 H711" class="flow-line" marker-end="url(#k-arrow)" />
					<path v-show="arrows.analytics" d="M505 238 H515 V278 H690 V316 H711" class="flow-line" marker-end="url(#k-arrow)" />
				</svg>

				<div class="step-text">
					<div class="step-head">
						<span class="step-no">Step {{ step }} / {{ STEPS.length - 1 }}</span>
						<h4>{{ STEPS[step].title }}</h4>
					</div>
					<p v-html="STEPS[step].text"></p>
					<div class="step-nav">
						<button :disabled="step === 0" @click="step--">← Back</button>
						<span class="dots">
							<button
								v-for="(s, i) in STEPS"
								:key="i"
								:class="['dot', { on: i === step }]"
								:aria-label="`Go to step ${i}: ${s.title}`"
								@click="step = i"
							></button>
						</span>
						<button class="primary" :disabled="step === STEPS.length - 1" @click="step++">Next →</button>
					</div>
				</div>
			</div>
		</section>

		<!-- 4. Simulator -->
		<section id="k-sim" class="card">
			<h2>4. Try it yourself: Kafka simulator</h2>
			<p>
				Send orders, then let the consumers read them. Things to try:
			</p>
			<ol class="tries">
				<li>Send several orders for <strong>bob</strong> and <strong>carol</strong>: same key → always the same partition, so their orders stay in order.</li>
				<li>Click <strong>Auto-run</strong>: <code>analytics</code> has one consumer and starts falling behind (its <em>lag</em> grows). Add consumers to catch up.</li>
				<li>Give <code>email-service</code> 4 or 5 consumers: with 3 partitions, the extra ones sit idle. Partitions limit how many consumers can work in parallel.</li>
				<li>Crash a consumer: its partitions move to the survivors (a <em>rebalance</em>) and they continue from the committed offset.</li>
				<li>Notice that a message read by one group is still there for the other group.</li>
			</ol>
			<KafkaSimulator />
		</section>

		<!-- 5. Guarantees -->
		<section id="k-guarantees" class="card">
			<h2>5. Ordering, replication and delivery guarantees</h2>
			<div class="two-col">
				<div>
					<h3>Ordering</h3>
					<p>
						Kafka keeps order <strong>inside a partition only</strong>, not across the whole topic. If events about the same
						thing (one order, one customer, one bank account) must be processed in order, give them the same
						<strong>key</strong>: Kafka hashes the key, so they all land in the same partition.
					</p>
					<h3>Replication</h3>
					<p>
						Each partition has one <strong>leader</strong> (takes all writes and serves reads) and followers that copy it. The
						followers that are up to date form the <strong>ISR</strong> (in-sync replicas). If the leader's broker dies, an
						in-sync follower is elected leader within seconds. A common production setup is
						<code>replication.factor=3</code> with <code>min.insync.replicas=2</code>: you can lose one broker without
						losing data or stopping writes.
					</p>
				</div>
				<div>
					<h3>Producer <code>acks</code></h3>
					<table>
						<thead><tr><th>Setting</th><th>Producer waits for</th><th>Risk</th></tr></thead>
						<tbody>
							<tr><td><code>acks=0</code></td><td>nothing</td><td>fastest, messages can be lost</td></tr>
							<tr><td><code>acks=1</code></td><td>the leader only</td><td>lost if the leader dies before followers copy it</td></tr>
							<tr><td><code>acks=all</code></td><td>all in-sync replicas</td><td>safest; the default since Kafka 3.0</td></tr>
						</tbody>
					</table>
					<h3>Delivery semantics</h3>
					<ul>
						<li><strong>At most once</strong>: commit the offset, then process. A crash in between loses the message.</li>
						<li><strong>At least once</strong> (most common): process, then commit. A crash in between means the message is read again, so make your processing <em>idempotent</em> (safe to repeat, e.g. "skip if order 1001 was already emailed").</li>
						<li><strong>Exactly once</strong>: idempotent producer + transactions. Works within Kafka (read from a topic → write to a topic, as in Kafka Streams).</li>
					</ul>
				</div>
			</div>
		</section>

		<!-- 6. Storage -->
		<section id="k-storage" class="card">
			<h2>6. How long are messages kept?</h2>
			<p>
				Reading a message does <strong>not</strong> delete it. Each topic has a <code>cleanup.policy</code>:
			</p>
			<div class="two-col">
				<div>
					<h3><code>delete</code> (default): retention by time or size</h3>
					<p>
						Old data is removed when it is older than <code>retention.ms</code> (default 7 days) or the partition exceeds
						<code>retention.bytes</code>. Until then, any consumer can re-read it: handy to fix a bug and replay, or to start a
						new service from old data.
					</p>
				</div>
				<div>
					<h3><code>compact</code>: keep the latest value per key</h3>
					<p>Kafka keeps at least the last message for each key, like a table that is always up to date:</p>
					<div class="compact">
						<div class="row">
							<span class="tag">before</span>
							<span v-for="(m, i) in COMPACT_BEFORE" :key="i" :class="['mini', `k-${m[0]}`, { gone: !m[2] }]">{{ m[0] }}={{ m[1] }}</span>
						</div>
						<div class="row">
							<span class="tag">after</span>
							<span v-for="(m, i) in COMPACT_BEFORE.filter((x) => x[2])" :key="i" :class="['mini', `k-${m[0]}`]">{{ m[0] }}={{ m[1] }}</span>
						</div>
					</div>
					<p class="muted small">Used for things like "current address per customer" or "latest price per product".</p>
				</div>
			</div>
		</section>

		<!-- 7. Hands-on -->
		<section id="k-code" class="card">
			<h2>7. Hands-on: run Kafka and write Java code</h2>
			<h3>Start a single broker with Docker</h3>
			<p>Since Kafka 4.0, Kafka runs without ZooKeeper (it uses its own <em>KRaft</em> controllers), so one container is enough:</p>
			<div v-for="block in CODE" :key="block.title" class="code-wrap">
				<h4 v-if="block.title">{{ block.title }}</h4>
				<p v-if="block.note" class="muted small">{{ block.note }}</p>
				<div class="code-block">
					<pre><code class="hljs" v-html="highlight(block)"></code></pre>
					<button class="copy-btn" @click="copy(block, $event)">Copy</button>
				</div>
			</div>
		</section>

		<!-- 8. Comparison -->
		<section id="k-compare" class="card">
			<h2>8. Kafka or a classic message queue?</h2>
			<p>Kafka is often compared with queues such as RabbitMQ. They overlap, but they are built on different ideas:</p>
			<div class="table-wrap">
				<table>
					<thead><tr><th></th><th>Kafka</th><th>Classic queue (RabbitMQ, SQS...)</th></tr></thead>
					<tbody>
						<tr v-for="row in COMPARE" :key="row[0]"><th>{{ row[0] }}</th><td>{{ row[1] }}</td><td>{{ row[2] }}</td></tr>
					</tbody>
				</table>
			</div>
			<p class="small">
				<strong>Pick Kafka</strong> for high-volume event streams, several independent readers, replay, or stream processing.
				<strong>Pick a queue</strong> for task distribution (jobs, emails to send) with per-message routing, retries and
				priorities, at modest volume.
			</p>

			<h3>The Kafka ecosystem</h3>
			<div class="concepts">
				<div v-for="e in ECOSYSTEM" :key="e.name" class="concept">
					<h4>{{ e.name }}</h4>
					<p>{{ e.text }}</p>
				</div>
			</div>
		</section>

		<!-- 9. Pitfalls -->
		<section id="k-tips" class="card">
			<h2>9. Best practices and common mistakes</h2>
			<ul class="tips">
				<li v-for="t in TIPS" :key="t[0]"><strong>{{ t[0] }}</strong> {{ t[1] }}</li>
			</ul>
		</section>

		<!-- 10. Quiz -->
		<section id="k-quiz" class="card">
			<h2>10. Check yourself</h2>
			<p class="muted">{{ score }} / {{ QUIZ.length }} correct</p>
			<div v-for="(q, qi) in QUIZ" :key="qi" class="question">
				<h4>{{ qi + 1 }}. {{ q.q }}</h4>
				<div class="answers">
					<button
						v-for="(a, ai) in q.answers"
						:key="ai"
						:class="answerClass(qi, ai)"
						:disabled="answers[qi] !== undefined"
						@click="answers = { ...answers, [qi]: ai }"
					>
						{{ a }}
					</button>
				</div>
				<p v-if="answers[qi] !== undefined" :class="['explain', answers[qi] === q.correct ? 'right' : 'wrong']">
					{{ answers[qi] === q.correct ? '✓ Correct.' : '✕ Not quite.' }} {{ q.why }}
				</p>
			</div>
			<button v-if="Object.keys(answers).length" @click="answers = {}">Try again</button>
		</section>
	</article>
</template>

<script>
import hljs from 'highlight.js/lib/core';
import java from 'highlight.js/lib/languages/java';
import bash from 'highlight.js/lib/languages/bash';
import xml from 'highlight.js/lib/languages/xml';
import yaml from 'highlight.js/lib/languages/yaml';
import KafkaSimulator from './KafkaSimulator.vue';

hljs.registerLanguage('java', java);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('yaml', yaml);

const SECTIONS = [
	{ id: 'k-what', label: 'What is Kafka' },
	{ id: 'k-concepts', label: 'Building blocks' },
	{ id: 'k-flow', label: 'Step by step' },
	{ id: 'k-sim', label: 'Simulator' },
	{ id: 'k-guarantees', label: 'Guarantees' },
	{ id: 'k-storage', label: 'Retention' },
	{ id: 'k-code', label: 'Java code' },
	{ id: 'k-compare', label: 'Kafka vs queues' },
	{ id: 'k-tips', label: 'Best practices' },
	{ id: 'k-quiz', label: 'Quiz' },
	{ id: 'k-news', label: 'Kafka news' }
];

const SIDES = [
	{ y: 20, left: 'Orders', right: 'Email' },
	{ y: 65, left: 'Payments', right: 'Search' },
	{ y: 110, left: 'Website', right: 'Analytics' },
	{ y: 155, left: 'Mobile', right: 'Warehouse' }
];

const CONCEPTS = [
	{ name: 'Event / message / record', text: 'One fact that happened. Has a key (optional), a value (the data, often JSON), a timestamp and headers.', example: 'key=customer-42, value={"orderId":1001,"total":59.90}' },
	{ name: 'Producer', text: 'An application that writes events to a topic.', example: 'the checkout service' },
	{ name: 'Topic', text: 'A named stream of events of the same kind, like a table or a folder.', example: 'orders, payments, page-views' },
	{ name: 'Partition', text: 'A topic is split into partitions: ordered logs that can live on different servers. This is how Kafka scales.', example: 'orders has partitions P0, P1, P2' },
	{ name: 'Offset', text: 'The position of a message inside a partition: 0, 1, 2... Unique per partition, never reused.', example: 'P1 offset 7' },
	{ name: 'Broker', text: 'One Kafka server. It stores partitions and answers producers and consumers.', example: 'broker-1, broker-2, broker-3' },
	{ name: 'Cluster', text: 'A group of brokers working together. Controllers (KRaft) keep track of which broker leads which partition.' },
	{ name: 'Consumer', text: 'An application that reads events. It pulls them (poll) at its own pace; Kafka does not push.' },
	{ name: 'Consumer group', text: 'Consumers sharing the work for one application. Each partition is read by exactly one consumer of the group. Different groups read independently.', example: 'email-service, analytics' },
	{ name: 'Replication', text: 'Each partition is copied to several brokers. One copy is the leader, the others are followers ready to take over.', example: 'replication factor 3' }
];

const BROKERS = [
	{ name: 'Broker 1', y: 50 },
	{ name: 'Broker 2', y: 170 },
	{ name: 'Broker 3', y: 290 }
];

const STEPS = [
	{
		title: 'The big picture',
		text: 'Three brokers form the cluster. Each partition has a <strong>leader</strong> (solid) on one broker and <strong>followers</strong> (dashed) on the others. Leaders are spread out so every broker shares the work. Click <strong>Next</strong> to follow one order.',
		hl: []
	},
	{
		title: 'The producer creates an event',
		text: 'A customer pays. <code>order-service</code> builds a record: key <code>customer-42</code>, value <code>{orderId: 1001}</code>, and hands it to the Kafka client library.',
		hl: ['producer']
	},
	{
		title: 'The key picks the partition',
		text: 'The client computes <code>hash("customer-42") % 3</code>, which gives 1 in this example, so the record goes to <strong>P1</strong>. The client knows from the cluster metadata that P1\'s leader is on <strong>Broker 2</strong> and sends it there. Every order of customer-42 will go to P1, so they stay in order.',
		hl: ['producer', 'b1p1'],
		arrows: ['produce']
	},
	{
		title: 'The leader appends, followers copy',
		text: 'Broker 2 appends the record at the end of P1\'s log and gives it the next offset, <strong>7</strong>. The followers of P1 on Broker 1 and Broker 3 fetch it, so the record now exists on 3 machines.',
		hl: ['b1p1', 'b0p1', 'b2p1'],
		arrows: ['replicate']
	},
	{
		title: 'The producer gets an acknowledgement',
		text: 'With <code>acks=all</code>, the leader answers only once every in-sync replica has the record: "stored in partition 1 at offset 7". If something fails, the producer retries automatically, and its idempotence stops a retry from creating a duplicate.',
		hl: ['producer', 'b1p1'],
		arrows: ['ack']
	},
	{
		title: 'email-service reads it',
		text: 'In the group <code>email-service</code>, consumer 2 is assigned P1. Its next <code>poll()</code> returns offset 7. It sends the confirmation email, then <strong>commits offset 8</strong> ("next time, start at 8"). If it crashes, the consumer that takes over P1 restarts from the last committed offset.',
		hl: ['b1p1', 'email-c2'],
		arrows: ['email']
	},
	{
		title: 'analytics reads the same message',
		text: 'The group <code>analytics</code> has its own offsets, so it receives the same record and updates its dashboards, at its own speed. Reading did not delete anything: the record stays in P1 until retention removes it (7 days by default). A new group created tomorrow could read it from the start.',
		hl: ['b1p1', 'analytics-c1'],
		arrows: ['analytics']
	},
	{
		title: 'What if a broker crashes?',
		text: 'Say Broker 2 dies. The controller sees it and makes an in-sync follower, here P1 on Broker 1, the <strong>new leader</strong>. Producers and consumers find the new leader automatically. Offset 7 was already copied, so nothing is lost. When Broker 2 comes back, it catches up as a follower.',
		hl: ['b0p1'],
		arrows: []
	}
];

const COMPACT_BEFORE = [
	['alice', 'Paris', false],
	['bob', 'Hanoi', false],
	['alice', 'Lyon', true],
	['carol', 'Rome', true],
	['bob', 'Hue', true]
];

const CODE = [
	{
		lang: 'bash',
		code: `# start Kafka (KRaft mode, no ZooKeeper)
docker run -d --name broker -p 9092:9092 apache/kafka:latest

# open a shell in the container, where the Kafka CLI tools live
docker exec -it -w /opt/kafka/bin broker sh

# create a topic with 3 partitions
./kafka-topics.sh --bootstrap-server localhost:9092 --create --topic orders --partitions 3

# terminal 1: type messages as key:value, e.g.  customer-42:{"orderId":1001}
./kafka-console-producer.sh --bootstrap-server localhost:9092 --topic orders \\
  --property parse.key=true --property key.separator=:

# terminal 2: read them, showing key, partition and offset
./kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic orders \\
  --group email-service --from-beginning \\
  --property print.key=true --property print.partition=true --property print.offset=true

# see each partition's committed offset and lag for a group
./kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group email-service`
	},
	{
		title: 'Maven dependency',
		note: 'Use the latest kafka-clients version from Maven Central.',
		lang: 'xml',
		code: `<dependency>
    <groupId>org.apache.kafka</groupId>
    <artifactId>kafka-clients</artifactId>
    <version>4.1.0</version>
</dependency>`
	},
	{
		title: 'Producer in plain Java',
		lang: 'java',
		code: `import org.apache.kafka.clients.producer.*;
import org.apache.kafka.common.serialization.StringSerializer;
import java.util.Properties;

public class OrderProducer {
    public static void main(String[] args) {
        Properties props = new Properties();
        props.put(ProducerConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:9092");
        props.put(ProducerConfig.KEY_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());
        props.put(ProducerConfig.VALUE_SERIALIZER_CLASS_CONFIG, StringSerializer.class.getName());
        props.put(ProducerConfig.ACKS_CONFIG, "all");               // wait for all in-sync replicas
        props.put(ProducerConfig.ENABLE_IDEMPOTENCE_CONFIG, true);  // retries never create duplicates

        try (KafkaProducer<String, String> producer = new KafkaProducer<>(props)) {
            // same key => same partition => orders of one customer stay in order
            ProducerRecord<String, String> record =
                new ProducerRecord<>("orders", "customer-42", "{\\"orderId\\":1001,\\"total\\":59.90}");

            producer.send(record, (metadata, error) -> {   // asynchronous: returns immediately
                if (error != null) {
                    error.printStackTrace();
                } else {
                    System.out.printf("Stored in partition %d at offset %d%n",
                        metadata.partition(), metadata.offset());
                }
            });
        } // close() sends anything still buffered
    }
}`
	},
	{
		title: 'Consumer in plain Java',
		note: 'Start this program twice with the same group id: Kafka splits the 3 partitions between the two instances.',
		lang: 'java',
		code: `import org.apache.kafka.clients.consumer.*;
import org.apache.kafka.common.serialization.StringDeserializer;
import java.time.Duration;
import java.util.List;
import java.util.Properties;

public class EmailConsumer {
    public static void main(String[] args) {
        Properties props = new Properties();
        props.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, "localhost:9092");
        props.put(ConsumerConfig.GROUP_ID_CONFIG, "email-service");      // the consumer group
        props.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class.getName());
        props.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class.getName());
        props.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");  // new group: start from the oldest message
        props.put(ConsumerConfig.ENABLE_AUTO_COMMIT_CONFIG, false);      // we commit ourselves, after processing

        try (KafkaConsumer<String, String> consumer = new KafkaConsumer<>(props)) {
            consumer.subscribe(List.of("orders"));
            while (true) {
                ConsumerRecords<String, String> records = consumer.poll(Duration.ofMillis(500));
                for (ConsumerRecord<String, String> r : records) {
                    System.out.printf("P%d offset %d key=%s value=%s%n",
                        r.partition(), r.offset(), r.key(), r.value());
                    // sendConfirmationEmail(r.value());  must be safe to run twice (at-least-once)
                }
                consumer.commitSync(); // "processed up to here": at-least-once delivery
            }
        }
    }
}`
	},
	{
		title: 'The same with Spring Boot (spring-kafka)',
		lang: 'yaml',
		code: `# application.yml
spring:
  kafka:
    bootstrap-servers: localhost:9092
    consumer:
      group-id: email-service
      auto-offset-reset: earliest`
	},
	{
		lang: 'java',
		code: `@Service
public class OrderEvents {
    private final KafkaTemplate<String, String> kafka;

    public OrderEvents(KafkaTemplate<String, String> kafka) {
        this.kafka = kafka;
    }

    public void orderPlaced(String customerId, String orderJson) {
        kafka.send("orders", customerId, orderJson);
    }

    @KafkaListener(topics = "orders", groupId = "email-service")
    public void onOrder(ConsumerRecord<String, String> record) {
        // Spring polls, calls this method for each record and commits the offsets for you
        System.out.println("New order from " + record.key() + ": " + record.value());
    }
}`
	}
];

const COMPARE = [
	['Model', 'A log: messages are kept and read by position (offset)', 'A queue: the broker hands each message to a consumer'],
	['After reading', 'Message stays, until retention removes it', 'Message is deleted once acknowledged'],
	['Several readers', 'Any number of groups, each reads everything', 'Needs one queue per reader (fan-out exchange)'],
	['Replay', 'Yes: rewind the offset', 'No (once acknowledged, it is gone)'],
	['Ordering', 'Per partition', 'Per queue, weakened by retries and multiple consumers'],
	['Throughput', 'Very high (millions of messages/s per cluster)', 'Moderate (tens of thousands/s)'],
	['Routing', 'Simple: by topic and key', 'Rich: routing keys, headers, priorities, delays']
];

const ECOSYSTEM = [
	{ name: 'Kafka Connect', text: 'Ready-made connectors that copy data between Kafka and databases, S3, Elasticsearch... without writing code.' },
	{ name: 'Kafka Streams', text: 'A Java library to transform, join and aggregate topics in real time (e.g. "revenue per minute").' },
	{ name: 'Schema Registry', text: 'Stores the schema (Avro, Protobuf, JSON Schema) of each topic so producers cannot break consumers.' },
	{ name: 'KRaft', text: 'Kafka\'s built-in consensus for cluster metadata. It replaced ZooKeeper, which Kafka 4.0 removed entirely.' }
];

const TIPS = [
	['Choose the key on purpose.', 'Use the ID whose events must stay in order (orderId, accountId). Avoid keys where one value gets most of the traffic: one partition would do all the work ("hot partition").'],
	['Plan the partition count.', 'Partitions limit parallelism: 6 partitions = at most 6 busy consumers per group. You can add partitions later but not remove them, and adding them changes which partition a key maps to.'],
	['Make consumers idempotent.', 'With at-least-once delivery, a message can arrive twice after a crash or rebalance. Store what you processed, or use upserts.'],
	['Watch consumer lag.', 'Lag = latest offset − committed offset. Growing lag means consumers cannot keep up: add consumers (up to the partition count) or make processing faster.'],
	['Keep messages small.', 'The default limit is about 1 MB. Store big files elsewhere (e.g. S3) and send a link.'],
	['Use replication factor 3 in production.', 'With min.insync.replicas=2 and acks=all, losing one broker loses no data.'],
	['Define a schema.', 'Agree on the message format with a Schema Registry, and only make backward-compatible changes.'],
	['Do not use Kafka for request/response.', 'It is for events ("this happened"). For "give me X now", use an HTTP or gRPC call.'],
	['Handle poison messages.', 'If a message always fails, do not block the partition forever: log it and send it to a dead-letter topic.']
];

const QUIZ = [
	{
		q: 'The email service reads an order message. What happens to that message in Kafka?',
		answers: ['It is deleted', 'It stays until the retention period ends', 'It moves to a "done" topic'],
		correct: 1,
		why: 'Reading only moves the group\'s offset. Other groups can still read it, and it is removed only by retention or compaction.'
	},
	{
		q: 'A topic has 4 partitions. A consumer group runs 6 consumers. How many consumers sit idle?',
		answers: ['0', '2', '4'],
		correct: 1,
		why: 'Each partition goes to exactly one consumer of a group, so only 4 consumers get work.'
	},
	{
		q: 'All events of the same order must be processed in order. What do you do?',
		answers: ['Use the order ID as the message key', 'Use acks=0', 'Create one topic per order'],
		correct: 0,
		why: 'The same key always goes to the same partition, and order is guaranteed inside a partition.'
	},
	{
		q: 'Two different services both need every message of a topic. How do you set them up?',
		answers: ['Same consumer group', 'A different consumer group for each service', 'Two producers'],
		correct: 1,
		why: 'Inside one group, messages are split between consumers. Each group gets the full stream with its own offsets.'
	},
	{
		q: 'Which producer setting gives the strongest protection against data loss?',
		answers: ['acks=0', 'acks=1', 'acks=all'],
		correct: 2,
		why: 'With acks=all, the write is acknowledged only after all in-sync replicas have it.'
	},
	{
		q: 'Your consumer\'s lag keeps growing. What is a good first step?',
		answers: ['Delete the topic', 'Add consumers to the group (up to the number of partitions)', 'Switch to acks=0'],
		correct: 1,
		why: 'More consumers in the group share the partitions, so the group reads faster. Beyond the partition count they would sit idle.'
	}
];

// For "Why Kafka": every left service wired to every right service
const spaghetti = [];
SIDES.forEach((a) => SIDES.forEach((b) => spaghetti.push([90, a.y + 15, 210, b.y + 15])));

export default {
	name: 'KafkaGuide',
	components: { KafkaSimulator },
	data() {
		return {
			SECTIONS,
			SIDES,
			CONCEPTS,
			BROKERS,
			STEPS,
			COMPACT_BEFORE,
			CODE,
			COMPARE,
			ECOSYSTEM,
			TIPS,
			QUIZ,
			spaghetti,
			step: 0,
			answers: {}
		};
	},
	computed: {
		arrows() {
			const list = this.STEPS[this.step].arrows || [];
			return Object.fromEntries(['produce', 'replicate', 'ack', 'email', 'analytics'].map((a) => [a, list.includes(a)]));
		},
		score() {
			return Object.entries(this.answers).filter(([q, a]) => this.QUIZ[q].correct === a).length;
		}
	},
	methods: {
		active(id) {
			return this.STEPS[this.step].hl.includes(id);
		},
		// leader of P0 is on broker 1, P1 on broker 2, P2 on broker 3; in the crash step broker 1 takes over P1
		isLeader(broker, partition) {
			if (this.step === 7 && partition === 1) return broker === 0;
			return broker === partition;
		},
		highlight(block) {
			return hljs.highlight(block.code, { language: block.lang }).value;
		},
		async copy(block, event) {
			const btn = event.currentTarget;
			try {
				await navigator.clipboard.writeText(block.code);
				btn.textContent = 'Copied!';
			} catch (e) {
				btn.textContent = 'Failed';
			}
			setTimeout(() => (btn.textContent = 'Copy'), 1500);
		},
		answerClass(qi, ai) {
			const picked = this.answers[qi];
			if (picked === undefined) return '';
			if (ai === this.QUIZ[qi].correct) return 'right';
			return ai === picked ? 'wrong' : '';
		},
		scrollTo(id) {
			// scroll without touching the URL hash (it holds the selected news topic)
			const el = document.getElementById(id);
			if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 140, behavior: 'smooth' });
		}
	}
};
</script>

<style scoped>
.guide { display: grid; gap: 18px; }

.toc {
	position: sticky;
	top: 64px;
	z-index: 5;
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	padding: 10px 12px;
	background: var(--nav-bg);
	backdrop-filter: blur(14px);
	border: 1px solid var(--border);
	border-radius: var(--radius);
}
.chip {
	padding: 3px 12px;
	font-size: 13px;
	color: var(--muted);
	border-radius: 999px;
}
.chip:hover { color: var(--text); }

.card {
	padding: 22px 24px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
	scroll-margin-top: 140px;
}
.card h2 { margin: 0 0 10px; font-size: 22px; }
.card h3 { margin: 20px 0 8px; font-size: 17px; }
.card h4 { margin: 0 0 6px; font-size: 15px; }
.card p, .card li { max-width: 110ch; }
.lead { font-size: 17px; }
.small { font-size: 14px; }
.muted { color: var(--muted); }
code {
	padding: 1px 6px;
	font-size: 0.9em;
	color: var(--code-text);
	background: var(--code-bg);
	border-radius: 6px;
}

.analogy {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
	gap: 16px;
	padding: 16px;
	background: var(--code-bg);
	border-radius: 12px;
}
.analogy p { margin: 0; }
.facts { margin: 0; padding-left: 18px; display: grid; gap: 6px; }

.before-after {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
	gap: 16px;
}
figure { margin: 0; }
figcaption { margin-top: 6px; font-size: 13px; color: var(--muted); text-align: center; }

/* ---------- SVG diagrams (colors from theme tokens) ---------- */
.diagram { display: block; width: 100%; height: auto; }
.diagram text { fill: var(--text); }
.t-small { font-size: 12px; }
.t-bold { font-size: 14px; font-weight: 700; }
.muted-fill { fill: var(--muted) !important; }
.danger-fill { fill: var(--danger) !important; font-weight: 700; }
.node { fill: var(--popover); stroke: var(--border); stroke-width: 1.5; }
.node.kafka { fill: var(--accent); stroke: none; }
.node.kafka + text { fill: var(--on-accent); }
.wire { stroke-width: 1.5; }
.wire.bad { stroke: var(--danger); opacity: 0.55; }
.wire.good { stroke: var(--accent-2); }

.cluster { fill: none; stroke: var(--border); stroke-width: 1.5; stroke-dasharray: 6 5; }
.broker { fill: var(--code-bg); stroke: var(--border); }
.part.leader { fill: var(--accent); stroke: var(--accent); }
.part.leader + text, .part.leader + text + text { fill: var(--on-accent); }
.part.follower { fill: transparent; stroke: var(--accent); stroke-dasharray: 5 4; stroke-width: 1.5; }
.group { fill: none; stroke-width: 1.5; }
.group.g-email { stroke: var(--accent); }
.group.g-analytics { stroke: var(--accent-2); }

.el { transition: opacity 0.3s; }
.flow:not(.step-0) .pel:not(.hl) .part,
.flow:not(.step-0) .el:not(.hl) > .node { opacity: 0.45; }
.el.hl > rect { stroke: var(--hl-type); stroke-width: 3; stroke-dasharray: none; }
.el.down .broker { stroke: var(--danger); stroke-width: 2; }
.el.down { opacity: 0.4; }

.bubble rect { fill: var(--popover); stroke: var(--hl-type); stroke-width: 2; }
.bubble.ok rect { stroke: var(--hl-string); }
.flow-line {
	fill: none;
	stroke: var(--hl-type);
	stroke-width: 3;
	stroke-dasharray: 8 6;
	animation: flow 0.8s linear infinite;
}
.flow-line.ack { stroke: var(--hl-string); }
.arrow-head { fill: var(--hl-type); }
@keyframes flow { to { stroke-dashoffset: -14; } }

/* ---------- Stepper ---------- */
.stepper {
	display: grid;
	gap: 14px;
	padding: 14px;
	background: var(--code-bg);
	border-radius: 12px;
}
.step-head { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; }
.step-head h4 { margin: 0; font-size: 17px; }
.step-no { font-size: 13px; color: var(--accent-2); font-weight: 600; }
.step-text p { min-height: 4.8em; }
.step-nav { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.dots { display: flex; gap: 6px; }
.dot {
	width: 10px;
	height: 10px;
	padding: 0;
	border-radius: 50%;
	background: var(--border);
	border: none;
}
.dot.on { background: var(--accent); }

.tries { display: grid; gap: 4px; margin: 0 0 16px; }

/* ---------- Concepts ---------- */
.concepts {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
	gap: 10px;
}
.concept {
	padding: 12px 14px;
	background: var(--code-bg);
	border-radius: 12px;
}
.concept p { margin: 0; font-size: 14px; }
.concept .example { margin-top: 6px; color: var(--accent-2); font-size: 13px; overflow-wrap: anywhere; }

.log-demo { display: grid; gap: 8px; padding: 14px; background: var(--code-bg); border-radius: 12px; }
.log-label { font-size: 13px; color: var(--muted); }
.log-cells { display: flex; flex-wrap: wrap; gap: 6px; }
.log-cell {
	display: grid;
	place-items: center;
	min-width: 40px;
	height: 40px;
	padding: 0 6px;
	font-weight: 600;
	border: 1.5px solid var(--border);
	border-radius: 8px;
}
.log-cell.read { color: var(--muted); }
.log-cell.next { color: var(--on-accent); background: var(--accent); border-color: var(--accent); }
.log-cell.new { color: var(--hl-string); border: 1.5px dashed var(--hl-string); }
.log-notes { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; color: var(--muted); }
.log-notes span { display: flex; align-items: center; gap: 6px; }
.sw { display: inline-block; width: 14px; height: 14px; border-radius: 4px; border: 1.5px solid var(--border); }
.sw.next { background: var(--accent); border-color: var(--accent); }
.sw.new { border: 1.5px dashed var(--hl-string); }

/* ---------- Layout helpers, tables ---------- */
.two-col {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
	gap: 8px 28px;
}
.two-col h3:first-child { margin-top: 4px; }
.table-wrap { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 8px 10px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--border); }
thead th { color: var(--muted); font-weight: 600; }
tbody th { white-space: nowrap; }

.compact { display: grid; gap: 8px; padding: 12px; background: var(--code-bg); border-radius: 12px; }
.compact .row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.tag { width: 54px; font-size: 12px; color: var(--muted); }
.mini {
	padding: 3px 8px;
	font-size: 12px;
	font-weight: 600;
	color: var(--on-accent);
	background: var(--k);
	border-radius: 6px;
}
.mini.gone { opacity: 0.3; text-decoration: line-through; }
.k-alice { --k: var(--hl-title); }
.k-bob { --k: var(--hl-string); }
.k-carol { --k: var(--hl-number); }

/* ---------- Code ---------- */
.code-wrap h4 { margin-top: 18px; }
.code-block { position: relative; margin: 8px 0; }
.code-block pre {
	margin: 0;
	padding: 14px 16px;
	overflow-x: auto;
	font-size: 13px;
	line-height: 1.55;
	background: var(--code-bg);
	border: 1px solid var(--border);
	border-radius: 12px;
}
.code-block code { padding: 0; color: var(--code-text); background: none; }
.copy-btn {
	position: absolute;
	top: 8px;
	right: 8px;
	padding: 3px 10px;
	font-size: 12px;
	opacity: 0;
}
.code-block:hover .copy-btn, .copy-btn:focus-visible { opacity: 1; }
.code-block :deep(.hljs-keyword),
.code-block :deep(.hljs-literal),
.code-block :deep(.hljs-meta) { color: var(--hl-keyword); }
.code-block :deep(.hljs-string) { color: var(--hl-string); }
.code-block :deep(.hljs-number),
.code-block :deep(.hljs-attr),
.code-block :deep(.hljs-attribute),
.code-block :deep(.hljs-variable) { color: var(--hl-number); }
.code-block :deep(.hljs-comment) { color: var(--hl-comment); font-style: italic; }
.code-block :deep(.hljs-title),
.code-block :deep(.hljs-built_in),
.code-block :deep(.hljs-name),
.code-block :deep(.hljs-tag) { color: var(--hl-title); }
.code-block :deep(.hljs-type),
.code-block :deep(.hljs-params) { color: var(--hl-type); }

/* ---------- Tips, quiz ---------- */
.tips { display: grid; gap: 8px; padding-left: 20px; }
.question { margin-bottom: 16px; }
.answers { display: flex; flex-wrap: wrap; gap: 8px; }
.answers button:disabled { opacity: 1; cursor: default; }
.answers button.right { color: var(--on-accent); background: var(--hl-string); border-color: transparent; }
.answers button.wrong { color: var(--on-accent); background: var(--danger); border-color: transparent; }
.explain { margin: 8px 0 0; font-size: 14px; }
.explain.right { color: var(--hl-string); }
.explain.wrong { color: var(--danger); }

@media (max-width: 600px) {
	.toc { position: static; }
	.card { padding: 16px; }
}
</style>
