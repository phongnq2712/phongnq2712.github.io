// Title, description, canonical URL and og:* tags of the current page. The built HTML of
// each page already has them (scripts/seo-pages.mjs); this keeps them right after in-app navigation.
const SITE = 'https://phongnq2712.github.io';

const set = (selector, attr, value) => {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
};

export function setPageMeta({ title, description, path, type = 'website' }) {
  document.title = title;
  set('meta[name="description"]', 'content', description);
  set('link[rel="canonical"]', 'href', SITE + path);
  set('meta[property="og:title"]', 'content', title);
  set('meta[property="og:description"]', 'content', description);
  set('meta[property="og:url"]', 'content', SITE + path);
  set('meta[property="og:type"]', 'content', type);
}
