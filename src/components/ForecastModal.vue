<template>
	<teleport to="body">
		<div class="overlay" @click.self="$emit('close')">
			<div class="dialog" role="dialog" aria-modal="true" :aria-label="`5-day forecast for ${city.name}`">
				<button class="close" aria-label="Close" @click="$emit('close')">✕</button>

				<header>
					<span class="flag">{{ flag }}</span>
					<div>
						<h2>{{ city.name }}</h2>
						<p class="now">
							{{ fmt(data.temp, true) }} · <span class="cap">{{ data.description }}</span>
						</p>
					</div>
					<img :src="iconUrl(data.icon)" :alt="data.description" class="now-icon" />
				</header>

				<h3>5-day forecast</h3>
				<ul class="days">
					<li v-for="day in data.days" :key="day.key">
						<span class="label">{{ day.label }}</span>
						<img :src="iconUrl(day.icon)" :alt="day.description" class="day-icon" />
						<span class="desc cap">{{ day.description }}</span>
						<span v-if="day.pop >= 10" class="pop" title="Chance of precipitation">💧 {{ day.pop }}%</span>
						<span v-else class="pop"></span>
						<span class="temp low">{{ fmt(day.min) }}</span>
						<span class="bar">
							<i :style="{ left: barLeft(day) + '%', width: barWidth(day) + '%' }"></i>
						</span>
						<span class="temp">{{ fmt(day.max) }}</span>
					</li>
				</ul>
			</div>
		</div>
	</teleport>
</template>

<script>
import { formatTemp } from '../units';

export default {
	name: 'ForecastModal',
	props: {
		city: { type: Object, required: true },
		data: { type: Object, required: true },
		unit: { type: String, default: 'C' },
		flag: { type: String, default: '🌍' }
	},
	emits: ['close'],
	computed: {
		lowest() {
			return Math.min(...this.data.days.map((d) => d.min));
		},
		highest() {
			return Math.max(...this.data.days.map((d) => d.max));
		}
	},
	mounted() {
		window.addEventListener('keydown', this.onKey);
	},
	beforeUnmount() {
		window.removeEventListener('keydown', this.onKey);
	},
	methods: {
		onKey(e) {
			if (e.key === 'Escape') this.$emit('close');
		},
		fmt(celsius, withUnit = false) {
			return formatTemp(celsius, this.unit, withUnit);
		},
		iconUrl(icon) {
			return `https://openweathermap.org/img/wn/${icon}@2x.png`;
		},
		// Position each day's low-high range on a shared scale
		barLeft(day) {
			const span = this.highest - this.lowest || 1;
			return ((day.min - this.lowest) / span) * 100;
		},
		barWidth(day) {
			const span = this.highest - this.lowest || 1;
			return Math.max(((day.max - day.min) / span) * 100, 6);
		}
	}
};
</script>

<style scoped>
.overlay {
	position: fixed;
	inset: 0;
	z-index: 50;
	display: grid;
	place-items: center;
	padding: 20px;
	background: var(--overlay);
	backdrop-filter: blur(6px);
}
.dialog {
	position: relative;
	width: 100%;
	max-width: 560px;
	max-height: 90vh;
	overflow-y: auto;
	padding: 28px;
	color: var(--text);
	background: var(--popover);
	border: 1px solid var(--border);
	border-radius: 20px;
	box-shadow: 0 30px 80px rgba(0, 0, 0, 0.5);
	animation: pop 0.2s ease;
}
@keyframes pop {
	from { opacity: 0; transform: translateY(10px) scale(0.97); }
	to { opacity: 1; transform: none; }
}
.close {
	position: absolute;
	top: 12px;
	right: 12px;
	width: 32px;
	height: 32px;
	padding: 0;
	color: var(--muted);
	background: transparent;
	border: none;
	border-radius: 50%;
}
header { display: flex; align-items: center; gap: 14px; padding-right: 30px; }
.flag { font-size: 40px; line-height: 1; }
h2 { margin: 0; font-size: 24px; }
.now { margin: 2px 0 0; color: var(--muted); }
.now-icon { width: 72px; height: 72px; margin-left: auto; background: var(--icon-bg); border-radius: 50%; }
.cap { text-transform: capitalize; }
h3 { margin: 20px 0 8px; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }

.days { margin: 0; padding: 0; list-style: none; }
.days li {
	display: grid;
	grid-template-columns: 92px 40px 1fr 54px 34px 70px 34px;
	align-items: center;
	gap: 8px;
	padding: 6px 0;
	border-top: 1px solid var(--border);
}
.label { font-weight: 600; font-size: 14px; }
.day-icon { width: 40px; height: 40px; background: var(--icon-bg); border-radius: 50%; }
.desc { overflow: hidden; color: var(--muted); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.pop { font-size: 12px; color: var(--accent-2); white-space: nowrap; }
.temp { font-weight: 600; text-align: right; }
.temp.low { color: var(--muted); font-weight: 400; }
.bar { position: relative; height: 6px; background: var(--border); border-radius: 999px; }
.bar i { position: absolute; top: 0; bottom: 0; background: var(--gradient); border-radius: 999px; }

@media (max-width: 520px) {
	.days li { grid-template-columns: 70px 36px 34px 1fr 34px; }
	.desc, .pop { display: none; }
}
</style>
