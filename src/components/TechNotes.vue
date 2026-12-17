<template>
	<div class="notes-all">
		<h2>📝 Tech Notes</h2>

		<div class="tabs">
			<button
				v-for="tab in tabs"
				:key="tab"
				:class="{ active: activeTab === tab }"
				@click="activeTab = tab"
			>
				{{ tab }}
			</button>
		</div>

		<p v-if="loading">Loading...</p>
		<p v-if="error" class="error">{{ error }}</p>
		<p v-if="!loading && !error && !visibleNotes.length">No notes yet.</p>

		<ul class="note-list">
			<li v-for="note in visibleNotes" :key="note.id">
				<h4 class="collapsible-header" @click="toggle(note.id)">
					<span>{{ openIds[note.id] ? '➖' : '➕' }}</span>
					{{ note.title }}
				</h4>
				<div v-if="openIds[note.id]">
					<div class="note-body" v-html="render(note.content)"></div>
					<div v-if="session" class="actions">
						<button @click="edit(note)">Edit</button>
						<button @click="remove(note)">Delete</button>
					</div>
				</div>
			</li>
		</ul>

		<!-- Admin: only logged-in users see the form. Supabase RLS enforces who can write. -->
		<div class="admin">
			<template v-if="session">
				<form @submit.prevent="save">
					<h3>{{ form.id ? 'Edit note' : 'New note' }}</h3>
					<input v-model.trim="form.category" list="categories" placeholder="Category" required />
					<datalist id="categories">
						<option v-for="tab in tabs" :key="tab" :value="tab" />
					</datalist>
					<input v-model.trim="form.title" placeholder="Title" required />
					<textarea v-model="form.content" rows="12" placeholder="Content (Markdown)" required></textarea>
					<div class="actions">
						<button type="submit" :disabled="saving">{{ form.id ? 'Update' : 'Post' }}</button>
						<button v-if="form.id" type="button" @click="resetForm">Cancel</button>
						<button type="button" @click="logout">Log out</button>
					</div>
				</form>
			</template>

			<form v-else-if="showLogin" @submit.prevent="login">
				<input v-model.trim="email" type="email" placeholder="Email" autocomplete="username" required />
				<input v-model="password" type="password" placeholder="Password" autocomplete="current-password" required />
				<div class="actions">
					<button type="submit">Log in</button>
					<button type="button" @click="showLogin = false">Cancel</button>
				</div>
			</form>

			<button v-else class="link" @click="showLogin = true">Admin login</button>
		</div>
	</div>
</template>

<script>
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { supabase } from '../supabase';

const DEFAULT_TABS = ['Java', 'Magento', 'LeetCode'];

const emptyForm = (category) => ({ id: null, category, title: '', content: '' });

export default {
	name: 'TechNotes',
	data() {
		return {
			notes: [],
			activeTab: 'Java',
			openIds: {},
			loading: true,
			saving: false,
			error: '',
			session: null,
			showLogin: false,
			email: '',
			password: '',
			form: emptyForm('Java')
		};
	},
	computed: {
		tabs() {
			return [...new Set([...DEFAULT_TABS, ...this.notes.map((n) => n.category)])];
		},
		visibleNotes() {
			return this.notes.filter((n) => n.category === this.activeTab);
		}
	},
	watch: {
		activeTab(tab) {
			if (!this.form.id) this.form.category = tab;
		}
	},
	async created() {
		const { data } = supabase.auth.onAuthStateChange((event, session) => {
			this.session = session;
		});
		this.authListener = data.subscription;
		await this.loadNotes();
	},
	beforeUnmount() {
		this.authListener.unsubscribe();
	},
	methods: {
		async loadNotes() {
			const { data, error } = await supabase.from('notes').select('*').order('id');
			this.loading = false;
			this.error = error ? `Could not load notes: ${error.message}` : '';
			if (!error) this.notes = data;
		},
		render(markdown) {
			return DOMPurify.sanitize(marked.parse(markdown, { breaks: true }));
		},
		toggle(id) {
			this.openIds[id] = !this.openIds[id];
		},
		async login() {
			this.error = '';
			const { error } = await supabase.auth.signInWithPassword({
				email: this.email,
				password: this.password
			});
			if (error) {
				this.error = `Login failed: ${error.message}`;
				return;
			}
			this.password = '';
			this.showLogin = false;
		},
		async logout() {
			await supabase.auth.signOut();
			this.resetForm();
		},
		resetForm() {
			this.form = emptyForm(this.activeTab);
		},
		edit(note) {
			this.form = {
				id: note.id,
				category: note.category,
				title: note.title,
				content: note.content
			};
			this.$nextTick(() => this.$el.querySelector('.admin').scrollIntoView({ behavior: 'smooth' }));
		},
		async save() {
			this.saving = true;
			this.error = '';
			const { id, ...fields } = this.form;
			const table = supabase.from('notes');
			const query = id ? table.update(fields).eq('id', id) : table.insert(fields);
			const { data, error } = await query.select();
			this.saving = false;

			// RLS makes a forbidden update return no rows instead of an error
			if (error || !data.length) {
				this.error = `Could not save: ${error ? error.message : 'not allowed'}`;
				return;
			}
			this.openIds[data[0].id] = true;
			this.activeTab = data[0].category;
			this.resetForm();
			await this.loadNotes();
		},
		async remove(note) {
			if (!window.confirm(`Delete "${note.title}"?`)) return;
			const { data, error } = await supabase.from('notes').delete().eq('id', note.id).select();
			if (error || !data.length) {
				this.error = `Could not delete: ${error ? error.message : 'not allowed'}`;
				return;
			}
			if (this.form.id === note.id) this.resetForm();
			await this.loadNotes();
		}
	}
};
</script>

<style scoped>
.notes-all {
	max-width: 860px;
	margin: 0 auto;
	text-align: left;
}
.notes-all > h2 { display: none; }

.tabs {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
	margin-bottom: 20px;
}
.tabs button {
	border-radius: 999px;
	padding: 8px 18px;
	color: var(--muted);
}
.tabs button.active {
	color: #08101f;
	font-weight: 600;
	border-color: transparent;
	background: var(--gradient);
}

.note-list {
	list-style: none;
	margin: 0;
	padding: 0;
	display: grid;
	gap: 12px;
}
.note-list li {
	padding: 4px 20px;
	background: var(--surface);
	border: 1px solid var(--border);
	border-radius: var(--radius);
	transition: border-color 0.2s, background 0.2s;
}
.note-list li:hover { border-color: rgba(124, 140, 255, 0.45); }

.collapsible-header {
	display: flex;
	align-items: center;
	gap: 10px;
	margin: 12px 0;
	font-size: 17px;
	cursor: pointer;
	user-select: none;
}
.note-body {
	padding-bottom: 12px;
	animation: reveal 0.25s ease;
}
@keyframes reveal {
	from { opacity: 0; transform: translateY(-6px); }
	to { opacity: 1; transform: none; }
}
.note-body :deep(h3) {
	margin: 20px 0 6px;
	color: var(--accent-2);
	font-size: 1em;
}
.note-body :deep(pre) {
	overflow-x: auto;
	padding: 14px;
	font-size: 13px;
	line-height: 1.5;
	color: #d6defa;
	background: rgba(0, 0, 0, 0.35);
	border: 1px solid var(--border);
	border-radius: 10px;
}

.admin {
	margin-top: 36px;
	padding-top: 20px;
	border-top: 1px solid var(--border);
}
.admin input,
.admin textarea {
	display: block;
	width: 100%;
	margin-bottom: 10px;
	padding: 10px 12px;
}
.actions {
	display: flex;
	gap: 10px;
	margin: 8px 0 12px;
}
.link {
	border: none;
	background: none;
	color: var(--muted);
	padding: 0;
}
.link:hover { background: none; color: var(--text); }
.error { color: var(--danger); }
</style>
