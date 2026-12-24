// Note URLs, shared by the app (TechNotes.vue, App.vue) and the build (scripts/seo-pages.mjs),
// so both always agree. A note lives at /note/<id>-<title-slug>, e.g. /note/3-solid-design-principles.
// The id is what identifies the note; the slug is only for readers and search engines, so
// renaming a note keeps old links working (the app corrects the slug in the address bar).
// It is /note/, not /notes/: a notes/ folder in dist would make GitHub Pages redirect /notes to /notes/.

// "SOLID Design Principles 🚀" -> "solid-design-principles", "Đồng bộ dữ liệu" -> "dong-bo-du-lieu"
export function titleSlug(title) {
	return title
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[đĐ]/g, 'd')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60)
		.replace(/-+$/, '');
}

export function notePath(note) {
	const s = titleSlug(note.title);
	return `/note/${note.id}${s ? `-${s}` : ''}`;
}

// "/note/3-solid-design-principles" -> 3; anything else -> null
export function noteIdFromPath(pathname) {
	const m = /^\/note\/(\d+)(?:-[^/]*)?\/?$/.exec(pathname);
	return m ? Number(m[1]) : null;
}

// Plain-text summary of a note's Markdown, for the meta description
export function noteExcerpt(markdown, max = 155) {
	const text = markdown
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/`([^`]*)`/g, '$1')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/^\s*(?:[-+*]|\d+\.)\s+/gm, ' ') // list markers
		.replace(/-{2,}|[#>*_~|]+/g, ' ') // headings, quotes, emphasis, tables, rules
		.replace(/\s+/g, ' ')
		.trim();
	if (text.length <= max) return text;
	return `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}
