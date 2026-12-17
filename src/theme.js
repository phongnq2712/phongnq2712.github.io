import { reactive } from 'vue';

const KEY = 'theme';

function saved() {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark';
  } catch (e) {
    return 'dark'; // storage blocked (private mode)
  }
}

export const theme = reactive({ mode: saved() });

function apply() {
  document.documentElement.dataset.theme = theme.mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.mode === 'light' ? '#f3f5fb' : '#0b1020');
}
apply();

export function toggleTheme() {
  theme.mode = theme.mode === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(KEY, theme.mode);
  } catch (e) {
    // not saved, still works for this visit
  }
  apply();
}
