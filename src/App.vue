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
          <button
            v-for="tab in tabs"
            :key="tab.id"
            :class="['nav-tab', currentTab === tab.id && 'active']"
            :aria-current="currentTab === tab.id ? 'page' : null"
            @click="currentTab = tab.id"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="tab.icon" /></svg>
            <span>{{ tab.label }}</span>
          </button>
        </nav>
      </div>
    </header>

    <section class="hero">
      <h1>{{ current.title }}</h1>
      <p>{{ current.subtitle }}</p>
    </section>

    <main class="page">
      <transition name="page" mode="out-in">
        <keep-alive>
          <component :is="currentTab" />
        </keep-alive>
      </transition>
    </main>

    <footer class="footer">
      Built with Vue &amp; Supabase · Deployed with GitHub Actions
    </footer>
  </div>
</template>

<script>
import WeatherWidget from './components/WeatherWidget.vue';
import CurrencyConverter from './components/CurrencyConverter.vue';
import TechNotes from './components/TechNotes.vue';

const TABS = [
  {
    id: 'WeatherWidget',
    label: 'Weather',
    title: 'Weather around the world',
    subtitle: 'Live conditions in the cities that matter to me.',
    icon: 'M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z'
  },
  {
    id: 'CurrencyConverter',
    label: 'Currency',
    title: 'Currency converter',
    subtitle: 'Convert CAD, USD, AUD and NZD to Vietnamese dong.',
    icon: 'M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'
  },
  {
    id: 'TechNotes',
    label: 'Notes',
    title: 'Tech notes',
    subtitle: 'Things I learned: Java, PHP, LeetCode and more.',
    icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8'
  }
];

export default {
  components: { WeatherWidget, CurrencyConverter, TechNotes },
  data() {
    return {
      tabs: TABS,
      currentTab: 'WeatherWidget'
    };
  },
  computed: {
    current() {
      return this.tabs.find((t) => t.id === this.currentTab);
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
  background: rgba(11, 16, 32, 0.65);
  backdrop-filter: blur(14px);
  border-bottom: 1px solid var(--border);
}
.nav-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  max-width: 1100px;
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

.tabs-nav { display: flex; gap: 6px; }
.nav-tab {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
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
  max-width: 1100px;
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

/* Page */
.page {
  flex: 1;
  width: 100%;
  max-width: 1100px;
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
@media (max-width: 600px) {
  .brand span { display: none; }
  .nav-inner { justify-content: center; }
  .nav-tab span { display: none; }
  .nav-tab { padding: 10px 14px; }
  .nav-tab.active span { display: inline; }
  .hero { padding-top: 32px; }
}
</style>
