import { reactive } from 'vue';

// The current path, kept up to date by App.vue (pushState and the back/forward buttons).
// Components that show more than one URL (TechNotes: /notes and /note/<id>-<slug>) watch it.
export const route = reactive({ path: window.location.pathname });
