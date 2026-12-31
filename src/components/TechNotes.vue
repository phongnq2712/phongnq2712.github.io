<template>
	<div class="notes-all">
		<template v-if="noteId === null">
		<div class="top">
			<div class="search">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.35-4.35" /></svg>
				<input v-model.trim="query" type="search" placeholder="Search notes, code, or #tags..." aria-label="Search notes" />
			</div>
			<a class="playground-link" href="/playground" title="System design playground" aria-label="System design playground" @click="go($event, '/playground')">
				<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v6H9z M2 15h6v6H2z M16 15h6v6h-6z M12 9v3 M5 15v-3h14v3" /></svg>
			</a>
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
		</template>

		<!-- a single note: /note/<id>-<slug> -->
		<a v-else class="back" :href="backHref" @click="go($event, backHref)">← All {{ currentNote ? currentNote.category : '' }} notes</a>

		<p v-if="loading" class="muted">Loading...</p>
		<p v-if="error" class="error">{{ error }}</p>
		<p v-if="!loading && !error && !listedNotes.length" class="muted">
			{{ noteId !== null ? 'This note does not exist, or it is hidden.' : filtering ? 'No notes match your search.' : 'No notes yet.' }}
		</p>

		<ul :class="['note-list', { single: noteId !== null }]">
			<li v-for="note in listedNotes" :key="note.id" :class="{ 'is-disabled': isDisabled(note) }">
				<div class="note-head">
					<h1 v-if="noteId !== null" class="note-title">{{ note.title }}</h1>
					<h4 v-else class="collapsible-header">
						<button
							type="button"
							class="toggle"
							:aria-expanded="!!openIds[note.id]"
							:aria-label="openIds[note.id] ? 'Collapse note' : 'Expand note'"
							@click="toggle(note.id)"
						>
							{{ openIds[note.id] ? '➖' : '➕' }}
						</button>
						<!-- a real link, so search engines find every note page -->
						<a :href="notePath(note)" class="note-link" @click="go($event, notePath(note), note)">{{ note.title }}</a>
					</h4>

					<!-- Admin controls for this note -->
					<div v-if="auth.isAdmin" class="admin-actions">
						<button
							v-if="hasEnabled"
							type="button"
							class="switch"
							role="switch"
							:aria-checked="!isDisabled(note)"
							:title="isDisabled(note) ? 'Hidden from visitors. Click to show it' : 'Visible to everyone. Click to hide it'"
							@click="toggleEnabled(note)"
						>
							<span class="knob"></span>
							{{ isDisabled(note) ? 'Hidden' : 'Visible' }}
						</button>
						<button class="icon-btn" title="Edit note" aria-label="Edit note" @click="edit(note)">
							<svg viewBox="0 0 24 24"><path d="M12 20h9 M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
						</button>
						<button class="icon-btn" title="Delete note" aria-label="Delete note" @click="remove(note)">
							<svg viewBox="0 0 24 24"><path d="M3 6h18 M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6 M10 11v6 M14 11v6 M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
						</button>
					</div>
				</div>
				<div class="meta">
					<span v-if="isDisabled(note)" class="chip hidden-chip">Hidden from visitors</span>
					<span v-if="filtering || noteId !== null" class="chip category">{{ note.category }}</span>
					<button v-for="tag in tagsOf(note)" :key="tag" class="chip" @click="filterTag(tag)">#{{ tag }}</button>
					<span class="read-time">
						<template v-if="noteId !== null && note.created_at">{{ formatDate(note.created_at) }} · </template>{{ readTime(note) }} min read
					</span>
				</div>
				<div v-if="noteId !== null || openIds[note.id]">
					<div class="note-body" @click="onBodyClick" v-html="render(note.content)"></div>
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
				<label v-if="hasEnabled" class="check">
					<input v-model="form.enabled" type="checkbox" /> Visible to visitors
				</label>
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
import { route } from '../route';
import { setPageMeta } from '../pageMeta';
import { notePath, noteIdFromPath, noteExcerpt } from '../notePath.mjs';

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

const emptyForm = (category) => ({ id: null, category, title: '', tagsText: '', content: '', enabled: true });

const parseTags = (text) =>
	[...new Set(text.split(',').map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 8);

export default {
	name: 'TechNotes',
	inject: ['navigate'],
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
			route,
			form: emptyForm('Java')
		};
	},
	computed: {
		// Hidden notes are only shown to admins. The database enforces this too (notes-visibility.sql).
		shownNotes() {
			return this.notes.filter((n) => !this.isDisabled(n) || this.auth.isAdmin);
		},
		tabs() {
			return [...new Set([...DEFAULT_TABS, ...this.shownNotes.map((n) => n.category)])];
		},
		// Only send `enabled` once the database has the column
		hasEnabled() {
			return !this.notes.length || 'enabled' in this.notes[0];
		},
		// set on a single note's page (/note/<id>-<slug>), null on /notes
		noteId() {
			return noteIdFromPath(this.route.path);
		},
		currentNote() {
			return this.noteId === null ? null : this.shownNotes.find((n) => n.id === this.noteId) || null;
		},
		listedNotes() {
			if (this.noteId === null) return this.visibleNotes;
			return this.currentNote ? [this.currentNote] : [];
		},
		backHref() {
			return `/notes#${slug(this.currentNote ? this.currentNote.category : this.activeTab)}`;
		},
		filtering() {
			return !!(this.query || this.activeTag);
		},
		// Only send tags once the database has the column (see supabase/notes-tags.sql)
		hasTags() {
			return !this.notes.length || 'tags' in this.notes[0];
		},
		visibleNotes() {
			if (!this.filtering) return this.shownNotes.filter((n) => n.category === this.activeTab);

			const q = this.query.toLowerCase();
			// "#java" searches tags only; plain text searches everything
			const tagSearch = q.startsWith('#') ? q.slice(1) : null;
			return this.shownNotes.filter((n) => {
				if (this.activeTag && !this.tagsOf(n).includes(this.activeTag)) return false;
				if (tagSearch !== null) return this.tagsOf(n).some((t) => t.includes(tagSearch));
				if (!q) return true;
				return `${n.title}\n${n.category}\n${this.tagsOf(n).join(' ')}\n${n.content}`.toLowerCase().includes(q);
			});
		}
	},
	watch: {
		'route.path'() {
			this.applyHash(); // back on /notes#<category>
			this.syncNotePage();
		},
		currentNote() {
			this.syncNotePage();
		},
		activeTab(tab) {
			if (!this.form.id) this.form.category = tab;
		},
		'auth.isAdmin'(isAdmin) {
			if (!isAdmin) this.resetForm();
			this.loadNotes(); // admins receive hidden notes too, everyone else does not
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
		notePath,
		// in-app link: let Ctrl/Cmd/Shift-click open a new tab, as with any link
		go(event, path, note) {
			if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
			event.preventDefault();
			if (note) this.setNoteMeta(note); // before navigating, so Analytics records the note's title
			this.navigate(path);
		},
		setNoteMeta(note) {
			setPageMeta({
				title: `${note.title} · Phong's Hub`,
				description: noteExcerpt(note.content) || `${note.category} notes`,
				path: notePath(note),
				type: 'article'
			});
		},
		// On a note page: title and description of the note, and the right slug in the
		// address bar (the title may have changed since the link was made)
		syncNotePage() {
			if (this.noteId === null || this.loading) return;
			const note = this.currentNote;
			if (!note) {
				document.title = "Note not found · Phong's Hub";
				return;
			}
			this.activeTab = note.category;
			this.setNoteMeta(note);
			const path = notePath(note);
			if (window.location.pathname !== path) {
				window.history.replaceState(null, '', path);
				this.route.path = path;
			}
		},
		filterTag(tag) {
			this.activeTag = tag;
			if (this.noteId !== null) this.navigate('/notes');
		},
		formatDate(date) {
			return new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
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
				this.syncNotePage();
			}
		},
		isDisabled(note) {
			return note.enabled === false;
		},
		async toggleEnabled(note) {
			this.error = '';
			const { data, error } = await supabase
				.from('notes')
				.update({ enabled: this.isDisabled(note) })
				.eq('id', note.id)
				.select();
			if (error || !data.length) {
				this.error = `Could not change visibility: ${error ? error.message : 'not allowed'}`;
				return;
			}
			await this.loadNotes();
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
				content: note.content,
				enabled: !this.isDisabled(note)
			};
			this.$nextTick(() => this.$el.querySelector('.admin').scrollIntoView({ behavior: 'smooth' }));
		},
		async save() {
			this.saving = true;
			this.error = '';
			const { id, category, title, content, tagsText, enabled } = this.form;
			const fields = { category, title, content };
			if (this.hasTags) fields.tags = parseTags(tagsText);
			if (this.hasEnabled) fields.enabled = enabled;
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
			this.resetForm();
			if (this.noteId !== null) {
				// on a note page: stay on (or go to) the saved note
				await this.loadNotes();
				this.navigate(notePath(data[0]));
				return;
			}
			this.selectTab(data[0].category);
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
			if (this.noteId === note.id) this.navigate(`/notes#${slug(note.category)}`);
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

.top { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
.playground-link {
	flex: none;
	display: grid;
	place-items: center;
	width: 48px;
	height: 48px;
	color: var(--on-accent);
	background: var(--gradient);
	border-radius: 14px;
	transition: transform 0.15s, box-shadow 0.15s;
}
.playground-link:hover { transform: translateY(-2px); box-shadow: 0 6px 20px var(--glow-1); }
.playground-link svg {
	width: 24px;
	height: 24px;
	fill: none;
	stroke: currentColor;
	stroke-width: 2;
	stroke-linecap: round;
	stroke-linejoin: round;
}

.search { position: relative; flex: 1; min-width: 0; }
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

.note-head { display: flex; align-items: center; gap: 12px; }
.note-head .collapsible-header { flex: 1; min-width: 0; }
.is-disabled { border-style: dashed; }
.is-disabled .collapsible-header,
.is-disabled .meta { opacity: 0.6; }
.chip.hidden-chip { color: var(--danger); border-color: var(--danger); }

.admin-actions { display: flex; align-items: center; gap: 6px; margin-top: 4px; }
.icon-btn { width: 30px; height: 30px; padding: 0; display: grid; place-items: center; }
.icon-btn svg {
	width: 15px;
	height: 15px;
	fill: none;
	stroke: currentColor;
	stroke-width: 2;
	stroke-linecap: round;
	stroke-linejoin: round;
}
.switch {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	padding: 3px 12px 3px 3px;
	font-size: 12px;
	color: var(--muted);
	border-radius: 999px;
}
.knob {
	position: relative;
	width: 34px;
	height: 18px;
	background: var(--border);
	border-radius: 999px;
	transition: background 0.2s;
}
.knob::after {
	content: '';
	position: absolute;
	top: 2px;
	left: 2px;
	width: 14px;
	height: 14px;
	background: #fff;
	border-radius: 50%;
	transition: transform 0.2s;
}
.switch[aria-checked='true'] { color: var(--text); }
.switch[aria-checked='true'] .knob { background: var(--gradient); }
.switch[aria-checked='true'] .knob::after { transform: translateX(16px); }

.collapsible-header {
	display: flex;
	align-items: center;
	gap: 10px;
	margin: 12px 0 6px;
	font-size: 17px;
}
.toggle {
	flex: none;
	padding: 0;
	font-size: 15px;
	line-height: 1;
	background: none;
	border: none;
	user-select: none;
}
.toggle:hover { background: none; }
.note-link { color: var(--text); text-decoration: none; }
.note-link:hover { color: var(--accent-2); }

/* a single note's page */
.back {
	display: inline-block;
	margin: 8px 0 16px;
	font-size: 15px;
	text-decoration: none;
}
.back:hover { text-decoration: underline; }
.note-list.single li { padding: 8px 28px 20px; }
.note-title {
	margin: 16px 0 8px;
	font-size: clamp(26px, 4vw, 36px);
	line-height: 1.2;
	letter-spacing: -0.01em;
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
.check {
	display: flex;
	align-items: center;
	gap: 8px;
	margin-bottom: 10px;
	color: var(--muted);
}
.admin .check input { display: inline; width: auto; margin: 0; }
.actions {
	display: flex;
	gap: 10px;
	margin: 8px 0 4px;
}
.error { color: var(--danger); }
</style>
