<template>
	<section class="guide" aria-labelledby="practice-title">
		<h2 id="practice-title">Step-by-step practice</h2>
		<p class="muted">
			Start with one server and one database, then fix each problem as it appears. After every change, give the numbers about 10 seconds to settle: requests wait in line first, and only fail when the line is too long.
			They match the default settings, so <strong>Online shop example</strong> is the right place to start.
		</p>

		<ol class="steps">
			<li>
				<h3>Start with a basic system</h3>
				<p>Press <strong>Online shop example</strong>, then <strong>Start</strong>. Move the traffic slider to each value below.</p>
				<pre>Visitors → Server → Database</pre>
				<div class="scroll">
					<table>
						<thead>
							<tr><th>Traffic</th><th>Answered</th><th>Errors</th><th>Response time</th><th>Database</th></tr>
						</thead>
						<tbody>
							<tr><td>100</td><td>100/s</td><td>0%</td><td>30 ms</td><td class="ok">Green, 20% load</td></tr>
							<tr><td>500</td><td>500/s</td><td>0%</td><td>30 ms</td><td class="busy">Yellow, 100% load</td></tr>
							<tr><td>2,000</td><td>500/s</td><td class="over">75%</td><td>2.0 s</td><td class="over">Red, 400% load</td></tr>
						</tbody>
					</table>
				</div>
				<p class="lesson">The database is the bottleneck: the slowest part limits the whole system.</p>
			</li>

			<li>
				<h3>Add a cache</h3>
				<p>Keep the traffic at 2,000. Drag <strong>Cache</strong> onto the line between the server and the database.</p>
				<pre>Visitors → Server → Cache → Database</pre>
				<p>The cache answers 90% of the requests, so the database only gets 200 per second. Errors drop from 75% to <strong>0%</strong>, and the response time falls to 23 ms.</p>
				<p class="lesson">A cache takes repeated reads away from the database.</p>
			</li>

			<li>
				<h3>Raise the traffic to 3,000</h3>
				<p>Now the server turns red. It can handle 2,500 requests per second, so the response time climbs, and after about 10 seconds <strong>17%</strong> of them fail.</p>
				<p class="lesson">When you fix one bottleneck, the next one shows up.</p>
			</li>

			<li>
				<h3>Add a load balancer and a second server</h3>
				<ol class="todo">
					<li>Click the line between the visitors and the server, then choose <strong>Load balancer</strong>.</li>
					<li>Click <strong>Server</strong> in the parts list to add Server 2.</li>
					<li>Drag from the dot on the load balancer to Server 2.</li>
					<li>Drag from the dot on Server 2 to the cache.</li>
				</ol>
				<pre>                          ┌→ Server 1 ─┐
Visitors → Load balancer ─┤            ├→ Cache → Database
                          └→ Server 2 ─┘</pre>
				<p>The system now handles up to <strong>5,000</strong> requests per second without errors. At 6,000, about 17% fail once the servers' waiting lines are full.</p>
				<p class="lesson">Two servers share the work, so together they handle twice as much.</p>
			</li>

			<li>
				<h3>Crash a server</h3>
				<p>Click Server 2, then <strong>Crash it</strong>. Compare two levels of traffic:</p>
				<ul>
					<li>At 2,000: <strong>0% errors</strong>. Server 1 does all the work.</li>
					<li>At 4,000: about <strong>38% errors</strong>. One server is not enough.</li>
				</ul>
				<p class="lesson">A spare server only helps if the others can carry the full load without it.</p>
			</li>

			<li>
				<h3>Try a queue</h3>
				<p>Press <strong>Online shop example</strong> again. Drag <strong>Queue</strong> onto the line between the server and the database, then set the traffic to 2,000.</p>
				<pre>Visitors → Server → Queue → Database</pre>
				<ul>
					<li>After 10 seconds: 0% errors and a 25 ms response time, but about 15,000 jobs are waiting.</li>
					<li>After about 33 seconds: the queue is full, and errors jump to <strong>75%</strong>.</li>
					<li>If you lower the traffic to 100 before the queue is full, the database works through the waiting jobs until none are left.</li>
				</ul>
				<p class="lesson">A queue gets you through a short peak. It does not make the database faster.</p>
			</li>
		</ol>
	</section>
</template>

<script>
export default { name: 'PlaygroundGuide' };
</script>

<style scoped>
.guide {
	padding: 22px 24px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
}
h2 { margin: 0 0 6px; font-size: 22px; }
h3 { margin: 0 0 8px; font-size: 17px; line-height: 30px; }
p, ul, .todo { max-width: 80ch; margin: 0 0 12px; }
ul, .todo { padding-left: 22px; display: grid; gap: 6px; }
.muted { color: var(--muted); }

/* numbered steps joined by a line */
.steps { margin: 22px 0 0; padding: 0; list-style: none; counter-reset: step; }
.steps > li { position: relative; min-width: 0; padding: 0 0 24px 46px; counter-increment: step; }
.steps > li:last-child { padding-bottom: 0; }
.steps > li::before {
	content: counter(step);
	position: absolute;
	top: 0;
	left: 0;
	width: 30px;
	height: 30px;
	line-height: 30px;
	text-align: center;
	font-weight: 700;
	color: var(--on-accent);
	background: var(--gradient);
	border-radius: 50%;
}
.steps > li:not(:last-child)::after {
	content: '';
	position: absolute;
	top: 38px;
	bottom: 8px;
	left: 14px;
	width: 2px;
	background: var(--border);
}

pre {
	margin: 0 0 12px;
	padding: 12px 14px;
	overflow-x: auto;
	font-size: 13px;
	line-height: 1.4;
	color: var(--code-text);
	background: var(--code-bg);
	border-radius: 10px;
}
.scroll { margin-bottom: 12px; overflow-x: auto; }
table { border-collapse: collapse; font-size: 14px; font-variant-numeric: tabular-nums; }
th, td { padding: 8px 18px 8px 0; text-align: left; white-space: nowrap; border-bottom: 1px solid var(--border); }
th { color: var(--muted); font-weight: 600; }
.ok { color: var(--c-tech); }
.busy { color: var(--c-gold); }
.over { color: var(--danger); }
.lesson { margin-bottom: 0; font-weight: 600; }

@media (max-width: 600px) {
	.guide { padding: 18px 16px; }
	/* the text uses the full width under each number */
	.steps > li { padding-left: 0; }
	.steps > li > h3 { padding-left: 42px; }
	.steps > li:not(:last-child)::after { display: none; }
}
</style>
