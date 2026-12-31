<template>
	<div class="overlay" @click.self="$emit('close')">
		<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="login-title">
			<button class="close" aria-label="Close" @click="$emit('close')">✕</button>

			<h2 id="login-title">{{ signup ? 'Create account' : 'Welcome back' }}</h2>
			<p class="sub">
				{{ signup ? 'Sign up to choose your own weather cities and keep track of your gold.' : 'Log in to manage your weather cities and your gold.' }}
			</p>

			<form @submit.prevent="submit">
				<input ref="email" v-model.trim="emailValue" type="email" placeholder="Email" autocomplete="username" required />
				<input
					v-model="password"
					type="password"
					placeholder="Password"
					:autocomplete="signup ? 'new-password' : 'current-password'"
					minlength="6"
					required
				/>
				<p v-if="error" class="error">{{ error }}</p>
				<p v-if="info" class="info">{{ info }}</p>
				<button type="submit" class="primary" :disabled="busy">
					{{ busy ? 'Please wait...' : signup ? 'Sign up' : 'Log in' }}
				</button>
			</form>

			<p class="switch">
				{{ signup ? 'Already have an account?' : 'New here?' }}
				<button type="button" class="link" @click="toggle">{{ signup ? 'Log in' : 'Create an account' }}</button>
			</p>
		</div>
	</div>
</template>

<script>
import { signIn, signUp } from '../auth';

export default {
	name: 'LoginModal',
	emits: ['close'],
	data() {
		return { signup: false, emailValue: '', password: '', busy: false, error: '', info: '' };
	},
	mounted() {
		this.$refs.email.focus();
		window.addEventListener('keydown', this.onKey);
	},
	beforeUnmount() {
		window.removeEventListener('keydown', this.onKey);
	},
	methods: {
		onKey(e) {
			if (e.key === 'Escape') this.$emit('close');
		},
		toggle() {
			this.signup = !this.signup;
			this.error = this.info = '';
		},
		async submit() {
			this.busy = true;
			this.error = this.info = '';
			const { data, error } = this.signup
				? await signUp(this.emailValue, this.password)
				: await signIn(this.emailValue, this.password);
			this.busy = false;

			if (error) {
				this.error = error.message;
			} else if (this.signup && !data.session) {
				this.info = 'Almost done! Check your email to confirm your account, then log in.';
			} else {
				this.$emit('close');
			}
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
	max-width: 400px;
	padding: 32px 28px 24px;
	background: var(--popover);
	border: 1px solid var(--border);
	border-radius: 20px;
	box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6);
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
h2 { margin: 0 0 4px; font-size: 24px; }
.sub { margin: 0 0 20px; color: var(--muted); }
input {
	display: block;
	width: 100%;
	margin-bottom: 12px;
	padding: 12px 14px;
}
form > button { width: 100%; padding: 12px; margin-top: 4px; }
.error { margin: 0 0 8px; color: var(--danger); font-size: 14px; }
.info { margin: 0 0 8px; color: var(--accent-2); font-size: 14px; }
.switch { margin: 18px 0 0; text-align: center; color: var(--muted); font-size: 14px; }
.link {
	padding: 0;
	color: var(--accent-2);
	background: none;
	border: none;
}
.link:hover { background: none; text-decoration: underline; }
</style>
