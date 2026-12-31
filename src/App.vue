<template>
  <div class="app">
    <header class="nav">
      <div class="nav-inner">
        <div class="brand">
          <svg class="logo" viewBox="0 0 32 32" aria-hidden="true">
            <defs>
              <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#7c8cff" />
                <stop offset="1" stop-color="#22d3ee" />
              </linearGradient>
            </defs>
            <rect width="32" height="32" rx="9" fill="url(#lg)" />
            <path d="M13 11l-5 5 5 5M19 11l5 5-5 5" fill="none" stroke="#08101f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span>Phong's Hub</span>
        </div>

        <nav class="tabs-nav" aria-label="Sections">
          <a
            v-for="tab in navTabs"
            :key="tab.id"
            :href="tab.path"
            :class="['nav-tab', openNavId === tab.id && 'active']"
            :aria-current="openNavId === tab.id ? 'page' : null"
            :title="tab.label"
            @click="onNav($event, tab)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="tab.icon" /></svg>
            <span>{{ tab.label }}</span>
          </a>

          <span class="divider" aria-hidden="true"></span>

          <button
            class="nav-tab theme-toggle"
            :title="theme.mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
            :aria-label="theme.mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'"
            @click="toggleTheme"
          >
            <svg v-if="theme.mode === 'dark'" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="5" />
              <path d="M12 1v2 M12 21v2 M4.22 4.22l1.42 1.42 M18.36 18.36l1.42 1.42 M1 12h2 M21 12h2 M4.22 19.78l1.42-1.42 M18.36 5.64l1.42-1.42" />
            </svg>
            <svg v-else viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>
          </button>

          <div ref="account" class="account">
            <button
              v-if="!auth.session"
              class="nav-tab"
              title="Login"
              aria-label="Login"
              @click="showLogin = true"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4 M10 17l5-5-5-5 M15 12H3" /></svg>
              <span>Login</span>
            </button>

            <template v-else>
              <button
                :class="['nav-tab', menuOpen && 'active']"
                title="Account"
                aria-label="Account"
                aria-haspopup="menu"
                :aria-expanded="menuOpen"
                @click="menuOpen = !menuOpen"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8" /></svg>
                <span>Account</span>
                <i class="dot" aria-hidden="true"></i>
              </button>
              <div v-if="menuOpen" class="menu" role="menu">
                <div class="menu-email">{{ auth.session.user.email }}</div>
                <span class="badge">{{ auth.isAdmin ? 'Admin' : 'Member' }}</span>
                <button role="menuitem" @click="logout">Log out</button>
              </div>
            </template>
          </div>
        </nav>
      </div>
    </header>

    <!-- Home draws its own banner, a note page its own title -->
    <section v-if="showHero" :class="['hero', { 'with-link': showMyGold }]">
      <h1>{{ current.title }}</h1>
      <a v-if="showMyGold" class="my-gold-link" href="/my-gold" @click="onNav($event, { path: '/my-gold' })">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="current.icon" /></svg>
        My Gold
      </a>
      <p>{{ current.subtitle }}</p>
    </section>

    <main class="page">
      <transition name="page" mode="out-in">
        <keep-alive>
          <component :is="currentTab" />
        </keep-alive>
      </transition>
    </main>

    <LoginModal v-if="showLogin" @close="showLogin = false" />

    <footer class="footer">
      Built with Vue &amp; Supabase · Deployed with GitHub Actions
    </footer>
  </div>
</template>

<script>
import { defineAsyncComponent } from 'vue';
import LoginModal from './components/LoginModal.vue';
import { auth, signOut } from './auth';
import { theme, toggleTheme } from './theme';
import PAGES from './pages.json';
import { setPageMeta } from './pageMeta';
import { route } from './route';
import { noteIdFromPath } from './notePath.mjs';

const normalize = (pathname) => pathname.replace(/\/+$/, '') || '/';

// Title and description of a tab page. Note pages (/note/...) are set by TechNotes.
function applyPageMeta(pathname) {
  const path = normalize(pathname);
  if (PAGES[path]) setPageMeta({ ...PAGES[path], path });
}

// Each tab is its own JS file, downloaded the first time the tab is opened
// (webpack also prefetches them in the background once the page has loaded).
const TAB_COMPONENTS = {
  HomeDashboard: defineAsyncComponent(() => import(/* webpackChunkName: "home" */ './components/HomeDashboard.vue')),
  WeatherWidget: defineAsyncComponent(() => import(/* webpackChunkName: "weather" */ './components/WeatherWidget.vue')),
  GoldPrice: defineAsyncComponent(() => import(/* webpackChunkName: "gold" */ './components/GoldPrice.vue')),
  MyGold: defineAsyncComponent(() => import(/* webpackChunkName: "my-gold" */ './components/MyGold.vue')),
  DailyNews: defineAsyncComponent(() => import(/* webpackChunkName: "daily" */ './components/DailyNews.vue')),
  TechNews: defineAsyncComponent(() => import(/* webpackChunkName: "tech-news" */ './components/TechNews.vue')),
  TechNotes: defineAsyncComponent(() => import(/* webpackChunkName: "notes" */ './components/TechNotes.vue')),
  SystemPlayground: defineAsyncComponent(() => import(/* webpackChunkName: "playground" */ './components/SystemPlayground.vue'))
};

// `parent`: a page inside another tab. It has no menu item, its parent's is highlighted.
const TABS = [
  {
    id: 'HomeDashboard',
    path: '/',
    label: 'Home',
    title: "Phong's Hub",
    subtitle: 'Weather, gold and the day\'s news at a glance.',
    icon: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'
  },
  {
    id: 'WeatherWidget',
    path: '/weather',
    label: 'Weather',
    title: 'Weather around the world',
    subtitle: 'Live conditions in the cities that matter to me.',
    icon: 'M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z'
  },
  {
    id: 'GoldPrice',
    path: '/gold',
    label: 'Gold price',
    title: 'Gold price',
    subtitle: 'The world gold price, live, in USD or Vietnamese dong.',
    icon: 'M2 20h9l-1.5-5h-6z M13 20h9l-1.5-5h-6z M7.5 13h9L15 8H9z'
  },
  {
    id: 'MyGold',
    path: '/my-gold',
    parent: 'GoldPrice',
    title: 'My gold',
    subtitle: 'What you bought, where, and what it is worth now.'
  },
  {
    id: 'DailyNews',
    path: '/daily',
    label: 'Daily news',
    title: 'Daily news',
    subtitle: 'The latest from Vietnam first, then the rest of the world.',
    icon: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M2 12h20 M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'
  },
  {
    id: 'TechNews',
    path: '/news',
    label: 'Tech news',
    title: 'Tech news',
    subtitle: 'Daily Java, Magento, AI and Kafka news, plus a hands-on Kafka guide.',
    icon: 'M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2 M18 14h-8 M15 18h-5 M10 6h8v4h-8z'
  },
  {
    id: 'TechNotes',
    path: '/notes',
    label: 'Notes',
    title: 'Tech notes',
    subtitle: 'Things I learned: Java, Magento, LeetCode and more.',
    icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8'
  },
  {
    id: 'SystemPlayground',
    path: '/playground',
    parent: 'TechNotes',
    title: 'System design playground',
    subtitle: 'Build a system, send it traffic and see what breaks.'
  }
];

// Each tab has its own address, e.g. phongnq2712.github.io/notes.
// A single note (/note/3-solid-design-principles) belongs to the Notes tab.
const tabForPath = (pathname) => {
  if (noteIdFromPath(pathname) !== null) return TABS.find((t) => t.id === 'TechNotes');
  const path = normalize(pathname);
  return TABS.find((t) => t.path === path) || TABS[0];
};

export default {
  components: { ...TAB_COMPONENTS, LoginModal },
  provide() {
    // lets a tab link to another page (Home dashboard, note links in TechNotes)
    return { navigate: this.goTo };
  },
  data() {
    return {
      tabs: TABS,
      currentTab: tabForPath(window.location.pathname).id,
      auth,
      theme,
      route,
      showLogin: false,
      menuOpen: false
    };
  },
  computed: {
    navTabs() {
      return this.tabs.filter((t) => !t.parent);
    },
    openNavId() {
      return this.current.parent || this.current.id;
    },
    // Home and note pages draw their own heading
    showHero() {
      return this.currentTab !== 'HomeDashboard' && noteIdFromPath(this.route.path) === null;
    },
    // members only: their own gold purchases, next to the title of the Gold tab
    showMyGold() {
      return this.currentTab === 'GoldPrice' && !!this.auth.session;
    },
    current() {
      const tab = this.tabs.find((t) => t.id === this.currentTab);
      if (tab.id === 'WeatherWidget' && this.auth.session) {
        return { ...tab, title: 'My weather', subtitle: 'Your own list of cities. Add, edit or remove them anytime.' };
      }
      return tab;
    }
  },
  watch: {
    'route.path': {
      immediate: true,
      handler(path) {
        applyPageMeta(path);
      }
    }
  },
  mounted() {
    document.addEventListener('click', this.closeMenuOutside);
    window.addEventListener('popstate', this.syncFromUrl); // back / forward buttons
  },
  beforeUnmount() {
    document.removeEventListener('click', this.closeMenuOutside);
    window.removeEventListener('popstate', this.syncFromUrl);
  },
  methods: {
    onNav(event, tab) {
      // let the browser handle Ctrl/Cmd/Shift-click ("open in new tab")
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      this.goTo(tab.path);
    },
    // url: a path, optionally with a hash ('/gold', '/notes#java', '/note/3-solid-design-principles')
    goTo(url) {
      const target = new URL(url, window.location.origin);
      const next = target.pathname + target.hash;
      if (next === window.location.pathname + window.location.hash) return;
      // clicking the open tab again keeps its hash (/notes#java)
      if (!target.hash && normalize(target.pathname) === normalize(window.location.pathname)) return;
      // set the title first, so the page view Google Analytics records on pushState has the new one
      applyPageMeta(target.pathname);
      window.history.pushState(null, '', next);
      route.path = target.pathname;
      this.currentTab = tabForPath(target.pathname).id;
      window.scrollTo(0, 0);
    },
    syncFromUrl() {
      route.path = window.location.pathname;
      this.currentTab = tabForPath(window.location.pathname).id;
    },
    toggleTheme,
    closeMenuOutside(e) {
      if (this.menuOpen && !this.$refs.account.contains(e.target)) this.menuOpen = false;
    },
    async logout() {
      this.menuOpen = false;
      await signOut();
    }
  }
};
</script>

<style scoped>
.app {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

/* Sticky glass navbar */
.nav {
  position: sticky;
  top: 0;
  z-index: 10;
  background: var(--nav-bg);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--border);
}
.nav-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  max-width: 1280px;
  margin: 0 auto;
  padding: 12px 20px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 700;
  font-size: 18px;
  letter-spacing: -0.01em;
  white-space: nowrap;
}
.logo { width: 32px; height: 32px; }

.tabs-nav { display: flex; align-items: center; gap: 6px; }
.divider { width: 1px; height: 22px; margin: 0 4px; background: var(--border); }
.account { position: relative; }
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 8px #34d399;
}
.menu {
  position: absolute;
  top: calc(100% + 10px);
  right: 0;
  z-index: 20;
  min-width: 220px;
  padding: 14px;
  display: grid;
  gap: 10px;
  justify-items: start;
  background: var(--popover);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.55);
  animation: drop 0.15s ease;
}
@keyframes drop {
  from { opacity: 0; transform: translateY(-6px); }
  to { opacity: 1; transform: none; }
}
.menu-email { max-width: 100%; overflow-wrap: anywhere; font-size: 14px; }
.badge {
  padding: 2px 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--on-accent);
  background: var(--gradient);
  border-radius: 999px;
}
.menu button { width: 100%; }
.nav-tab {
  display: flex;
  text-decoration: none;
  cursor: pointer;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  white-space: nowrap;
  color: var(--muted);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 999px;
}
.nav-tab svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.nav-tab:hover { color: var(--text); background: var(--surface); }
.nav-tab.active {
  color: var(--text);
  background: rgba(124, 140, 255, 0.18);
  border-color: rgba(124, 140, 255, 0.5);
  box-shadow: 0 0 20px rgba(124, 140, 255, 0.25);
}

/* Hero */
.hero {
  max-width: 1280px;
  width: 100%;
  margin: 0 auto;
  padding: 48px 20px 24px;
  text-align: center;
}
.hero h1 {
  margin: 0 0 8px;
  font-size: clamp(30px, 5vw, 48px);
  line-height: 1.15;
  letter-spacing: -0.02em;
  background: var(--gradient);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hero p { margin: 0; color: var(--muted); font-size: 18px; }

.hero.with-link { position: relative; }
/* at the right edge of the page, level with the title */
.my-gold-link {
  position: absolute;
  top: 56px;
  right: 20px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  font-weight: 600;
  white-space: nowrap;
  color: var(--on-accent);
  text-decoration: none;
  background: var(--gradient);
  border-radius: 999px;
  transition: transform 0.15s, box-shadow 0.15s;
}
.my-gold-link:hover { transform: translateY(-2px); box-shadow: 0 6px 20px var(--glow-1); }
.my-gold-link svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

/* Page */
.page {
  flex: 1;
  width: 100%;
  max-width: 1280px;
  margin: 0 auto;
  padding: 12px 20px 40px;
}

.footer {
  padding: 24px 20px;
  text-align: center;
  color: var(--muted);
  font-size: 14px;
  border-top: 1px solid var(--border);
}

/* Tab switch animation */
.page-enter-active, .page-leave-active { transition: opacity 0.25s ease, transform 0.25s ease; }
.page-enter-from { opacity: 0; transform: translateY(12px); }
.page-leave-to { opacity: 0; transform: translateY(-8px); }

/* Mobile: icons only in the nav */
/* six tabs do not fit with labels: show icons, and the label of the open tab only */
@media (max-width: 1240px) {
  a.nav-tab span { display: none; }
  a.nav-tab.active span { display: inline; }
}

/* Phones and small tablets: eight equal icons fill the row. A label or the logo would make the page wider than the screen */
@media (max-width: 840px) {
  .brand, .divider { display: none; }
  .nav-inner { padding: 8px 10px; }
  .tabs-nav { flex: 1; gap: 2px; min-width: 0; }
  .tabs-nav > .nav-tab, .account { flex: 1 1 0; min-width: 0; }
  .nav-tab, .account .nav-tab { justify-content: center; padding: 11px 0; }
  .account > .nav-tab { position: relative; width: 100%; }
  .nav-tab span, a.nav-tab.active span { display: none; }
  .dot { position: absolute; top: 6px; right: 20%; }
}

@media (max-width: 600px) {
  .hero { padding-top: 32px; }
}
/* no room beside the title and subtitle: the link gets its own line above them */
@media (max-width: 760px) {
  .hero.with-link { padding-top: 64px; }
  .my-gold-link { top: 12px; }
}
</style>
