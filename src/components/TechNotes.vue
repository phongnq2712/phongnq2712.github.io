<template>
	<div class="notes-all">
		<div class="search">
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35" /></svg>
			<input v-model.trim="query" type="search" placeholder="Search notes, code, or #tags..." aria-label="Search notes" />
		</div>

		<div v-if="!filtering" class="tabs">
			<button
				v-for="tab in tabs"
				:key="tab"
				:class="{ active: activeTab === tab }"
				@click="selectTab(tab)"
			>
				{{ tab }}
			</button>
		</div>

		<div v-if="filtering" class="filter-bar">
			<span>{{ visibleNotes.length }} {{ visibleNotes.length === 1 ? 'result' : 'results' }}</span>
			<button v-if="activeTag" class="chip active" @click="activeTag = ''">#{{ activeTag }} ✕</button>
			<button v-if="query" class="chip active" @click="query = ''">"{{ query }}" ✕</button>
		</div>

		<p v-if="loading" class="muted">Loading...</p>
		<p v-if="error" class="error">{{ error }}</p>
		<p v-if="!loading && !error && !visibleNotes.length" class="muted">
			{{ filtering ? 'No notes match your search.' : 'No notes yet.' }}
		</p>

		<ul class="note-list">
			<li v-for="note in visibleNotes" :key="note.id">
				<h4 class="collapsible-header" @click="toggle(note.id)">
					<span>{{ openIds[note.id] ? '➖' : '➕' }}</span>
					{{ note.title }}
				</h4>
				<div class="meta">
					<span v-if="filtering" class="chip category">{{ note.category }}</span>
					<button v-for="tag in tagsOf(note)" :key="tag" class="chip" @click="activeTag = tag">#{{ tag }}</button>
					<span class="read-time">{{ readTime(note) }} min read</span>
				</div>
				<div v-if="openIds[note.id]">
					<div class="note-body" @click="onBodyClick" v-html="render(note.content)"></div>
					<div v-if="auth.isAdmin" class="actions">
						<button @click="edit(note)">Edit</button>
						<button @click="remove(note)">Delete</button>
					</div>
				</div>
			</li>
		</ul>

		<!-- Only admins see this. Supabase RLS enforces it on the server too (is_admin). -->
		<div v-if="auth.isAdmin" class="admin">
			<form @submit.prevent="save">
				<h3>{{ form.id ? 'Edit note' : 'New note' }}</h3>
				<input v-model.trim="form.category" list="categories" placeholder="Category" required />
				<datalist id="categories">
					<option v-for="tab in tabs" :key="tab" :value="tab" />
				</datalist>
				<input v-model.trim="form.title" placeholder="Title" required />
				<input v-if="hasTags" v-model="form.tagsText" placeholder="Tags, separated by commas (e.g. java, oop)" />
				<textarea v-model="form.content" rows="12" placeholder="Content (Markdown)" required></textarea>
				<div class="actions">
					<button type="submit" :disabled="saving">{{ form.id ? 'Update' : 'Post' }}</button>
					<button v-if="form.id" type="button" @click="resetForm">Cancel</button>
				</div>
			</form>
		</div>
	</div>
</template>

<script>
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/core';
import java from 'highlight.js/lib/languages/java';
import php from 'highlight.js/lib/languages/php';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import sql from 'highlight.js/lib/languages/sql';
import bash from 'highlight.js/lib/languages/bash';
import xml from 'highlight.js/lib/languages/xml';
import json from 'highlight.js/lib/languages/json';
import css from 'highlight.js/lib/languages/css';
import python from 'highlight.js/lib/languages/python';
import yaml from 'highlight.js/lib/languages/yaml';
import { supabase } from '../supabase';
import { auth } from '../auth';

hljs.registerLanguage('java', java);
hljs.registerLanguage('php', php);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('json', json);
hljs.registerLanguage('css', css);
hljs.registerLanguage('python', python);
hljs.registerLanguage('yaml', yaml);

const escapeHtml = (text) =>
	text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Code blocks: syntax highlighting + a Copy button
const renderer = new marked.Renderer();
renderer.code = (code, infostring) => {
	const lang = ((infostring || '').match(/\S*/) || [''])[0].toLowerCase();
	const known = lang && hljs.getLanguage(lang) ? lang : '';
	const html = known ? hljs.highlight(code, { language: known }).value : escapeHtml(code);
	return (
		'<div class="code-block">' +
		'<button type="button" class="copy-btn">Copy</button>' +
		`<pre><code class="hljs${known ? ` language-${known}` : ''}">${html}</code></pre>` +
		'</div>'
	);
};

const DEFAULT_TABS = ['Java', 'Magento', 'LeetCode'];

// "Spring Boot" -> "spring-boot", used in links like /notes#spring-boot
const slug = (text) => text.toLowerCase().trim().replace(/\s+/g, '-');

const emptyForm = (category) => ({ id: null, category, title: '', tagsText: '', content: '' });

const parseTags = (text) =>
	[...new Set(text.split(',').map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 8);

export default {
	name: 'TechNotes',
	data() {
		return {
			notes: [],
			activeTab: 'Java',
			query: '',
			activeTag: '',
			openIds: {},
			loading: true,
			saving: false,
			error: '',
			auth,
			form: emptyForm('Java')
		};
	},
	computed: {
		tabs() {
			return [...new Set([...DEFAULT_TABS, ...this.notes.map((n) => n.category)])];
		},
		filtering() {
			return !!(this.query || this.activeTag);
		},
		// Only send tags once the database has the column (see supabase/notes-tags.sql)
		hasTags() {
			return !this.notes.length || 'tags' in this.notes[0];
		},
		visibleNotes() {
			if (!this.filtering) return this.notes.filter((n) => n.category === this.activeTab);

			const q = this.query.toLowerCase();
			// "#java" searches tags only; plain text searches everything
			const tagSearch = q.startsWith('#') ? q.slice(1) : null;
			return this.notes.filter((n) => {
				if (this.activeTag && !this.tagsOf(n).includes(this.activeTag)) return false;
				if (tagSearch !== null) return this.tagsOf(n).some((t) => t.includes(tagSearch));
				if (!q) return true;
				return `${n.title}\n${n.category}\n${this.tagsOf(n).join(' ')}\n${n.content}`.toLowerCase().includes(q);
			});
		}
	},
	watch: {
		activeTab(tab) {
			if (!this.form.id) this.form.category = tab;
		},
		'auth.isAdmin'(isAdmin) {
			if (!isAdmin) this.resetForm();
		}
	},
	async created() {
		await this.loadNotes();
	},
	// The page is kept alive between tabs, so listen only while it is visible
	activated() {
		window.addEventListener('hashchange', this.applyHash);
		this.applyHash();
	},
	deactivated() {
		window.removeEventListener('hashchange', this.applyHash);
	},
	methods: {
		// URL -> tab. /notes#magento opens the Magento tab.
		applyHash() {
			if (window.location.pathname.replace(/\/+$/, '') !== '/notes') return; // another tab is showing
			const wanted = decodeURIComponent(window.location.hash.slice(1)).toLowerCase();
			const tab = this.tabs.find((t) => slug(t) === wanted);
			if (tab) {
				this.activeTab = tab;
			} else if (!wanted) {
				// no category in the link yet: show which one is open
				window.history.replaceState(null, '', `${window.location.pathname}#${slug(this.activeTab)}`);
			}
		},
		// tab -> URL
		selectTab(tab) {
			this.activeTab = tab;
			window.location.hash = slug(tab);
		},
		async loadNotes() {
			const { data, error } = await supabase.from('notes').select('*').order('id');
			this.loading = false;
			this.error = error ? `Could not load notes: ${error.message}` : '';
			if (!error) {
				this.notes = data;
				this.applyHash(); // categories from the database are known now
			}
		},
		tagsOf(note) {
			return note.tags || [];
		},
		readTime(note) {
			const words = note.content.split(/\s+/).filter(Boolean).length;
			return Math.max(1, Math.round(words / 180));
		},
		render(markdown) {
			return DOMPurify.sanitize(marked.parse(markdown, { breaks: true, renderer }));
		},
		toggle(id) {
			this.openIds[id] = !this.openIds[id];
		},
		async onBodyClick(e) {
			const button = e.target.closest('.copy-btn');
			if (!button) return;
			const code = button.parentElement.querySelector('code').textContent;
			try {
				await navigator.clipboard.writeText(code);
				button.textContent = 'Copied!';
			} catch (error) {
				button.textContent = 'Press Ctrl+C';
			}
			setTimeout(() => (button.textContent = 'Copy'), 1600);
		},
		resetForm() {
			this.form = emptyForm(this.activeTab);
		},
		edit(note) {
			this.form = {
				id: note.id,
				category: note.category,
				title: note.title,
				tagsText: this.tagsOf(note).join(', '),
				content: note.content
			};
			this.$nextTick(() => this.$el.querySelector('.admin').scrollIntoView({ behavior: 'smooth' }));
		},
		async save() {
			this.saving = true;
			this.error = '';
			const { id, category, title, content, tagsText } = this.form;
			const fields = { category, title, content };
			if (this.hasTags) fields.tags = parseTags(tagsText);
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
			this.query = '';
			this.activeTag = '';
			this.selectTab(data[0].category);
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
	width: 100%;
	text-align: left;
}

.search { position: relative; margin-bottom: 18px; }
.search svg {
	position: absolute;
	top: 50%;
	left: 14px;
	width: 18px;
	height: 18px;
	transform: translateY(-50%);
	fill: none;
	stroke: var(--muted);
	stroke-width: 2;
	stroke-linecap: round;
	stroke-linejoin: round;
}
.search input { width: 100%; padding: 12px 14px 12px 42px; border-radius: 999px; }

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
	color: var(--on-accent);
	font-weight: 600;
	border-color: transparent;
	background: var(--gradient);
}

.filter-bar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
	margin-bottom: 16px;
	color: var(--muted);
}

.chip {
	padding: 2px 10px;
	font-size: 12px;
	color: var(--accent-2);
	background: transparent;
	border: 1px solid var(--border);
	border-radius: 999px;
}
.chip.category { color: var(--text); background: var(--surface); }
.chip.active { color: var(--on-accent); background: var(--gradient); border-color: transparent; }

.muted { color: var(--muted); }

.note-list {
	list-style: none;
	margin: 0;
	padding: 0;
	display: grid;
	grid-template-columns: minmax(0, 1fr); /* long code lines scroll inside the card */
	gap: 12px;
}
.note-list li {
	padding: 4px 20px 12px;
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
	margin: 12px 0 6px;
	font-size: 17px;
	cursor: pointer;
	user-select: none;
}
.meta {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
}
.read-time { margin-left: auto; color: var(--muted); font-size: 12px; }

.note-body {
	padding-bottom: 4px;
	animation: reveal 0.25s ease;
}
@keyframes reveal {
	from { opacity: 0; transform: translateY(-6px); }
	to { opacity: 1; transform: none; }
}
.note-body :deep(p),
.note-body :deep(ul),
.note-body :deep(ol) { max-width: 110ch; } /* keep prose readable; code blocks use the full width */
.note-body :deep(h3) {
	margin: 20px 0 6px;
	color: var(--accent-2);
	font-size: 1em;
}

/* Code blocks */
.note-body :deep(.code-block) { position: relative; margin: 12px 0; }
.note-body :deep(pre) {
	margin: 0;
	overflow-x: auto;
	padding: 14px;
	font-size: 13px;
	line-height: 1.5;
	background: var(--code-bg);
	border: 1px solid var(--border);
	border-radius: 10px;
}
.note-body :deep(code.hljs) { color: var(--code-text); background: none; }
.note-body :deep(.copy-btn) {
	position: absolute;
	top: 8px;
	right: 8px;
	padding: 3px 10px;
	font-size: 12px;
	color: var(--muted);
	background: var(--popover);
	border-radius: 6px;
	opacity: 0;
	transition: opacity 0.2s;
}
.note-body :deep(.code-block:hover .copy-btn),
.note-body :deep(.copy-btn:focus-visible) { opacity: 1; }
@media (hover: none) { .note-body :deep(.copy-btn) { opacity: 1; } }

.note-body :deep(.hljs-keyword),
.note-body :deep(.hljs-literal),
.note-body :deep(.hljs-selector-tag),
.note-body :deep(.hljs-meta) { color: var(--hl-keyword); }
.note-body :deep(.hljs-string),
.note-body :deep(.hljs-regexp),
.note-body :deep(.hljs-symbol) { color: var(--hl-string); }
.note-body :deep(.hljs-number),
.note-body :deep(.hljs-attr),
.note-body :deep(.hljs-attribute),
.note-body :deep(.hljs-variable),
.note-body :deep(.hljs-template-variable) { color: var(--hl-number); }
.note-body :deep(.hljs-comment),
.note-body :deep(.hljs-quote) { color: var(--hl-comment); font-style: italic; }
.note-body :deep(.hljs-title),
.note-body :deep(.hljs-section),
.note-body :deep(.hljs-built_in),
.note-body :deep(.hljs-name) { color: var(--hl-title); }
.note-body :deep(.hljs-type),
.note-body :deep(.hljs-class .hljs-title),
.note-body :deep(.hljs-params) { color: var(--hl-type); }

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
	margin: 8px 0 4px;
}
.error { color: var(--danger); }
</style>
