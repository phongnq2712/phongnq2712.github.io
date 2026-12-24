<template>
  <div class="weather">
    <div class="toolbar">
      <span v-if="updatedText" class="updated">{{ updatedText }}</span>
      <div class="unit-switch" role="group" aria-label="Temperature unit">
        <button :class="{ active: unit === 'C' }" :aria-pressed="unit === 'C'" @click="setUnit('C')">°C</button>
        <button :class="{ active: unit === 'F' }" :aria-pressed="unit === 'F'" @click="setUnit('F')">°F</button>
      </div>
      <!-- Only logged-in users manage their own list -->
      <button v-if="auth.session" class="primary" @click="openForm()">+ Add city</button>
    </div>

    <form v-if="formOpen" class="city-form" @submit.prevent="saveCity">
      <div class="combo">
        <input
          ref="nameInput"
          v-model.trim="form.name"
          placeholder="Start typing a city (e.g. Paris)"
          maxlength="80"
          autocomplete="off"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="suggestOpen && suggestions.length > 0"
          required
          @input="onNameInput"
          @keydown="onNameKeydown"
          @blur="suggestOpen = false"
        />
        <ul v-if="suggestOpen && suggestions.length" class="suggestions" role="listbox">
          <li
            v-for="(item, i) in suggestions"
            :key="item.id"
            role="option"
            :aria-selected="i === activeIdx"
            :class="{ active: i === activeIdx }"
            @mousedown.prevent="pickSuggestion(item)"
            @mouseenter="activeIdx = i"
          >
            <span class="s-flag">{{ flag(item.country) }}</span>
            <span class="s-name">{{ item.name }}</span>
            <span class="s-meta">{{ [item.region, item.countryName].filter(Boolean).join(', ') }}</span>
          </li>
        </ul>
      </div>
      <input
        v-model.trim="form.country"
        class="country"
        placeholder="Country (FR)"
        maxlength="2"
        pattern="[A-Za-z]{2}"
        title="2-letter country code, e.g. FR"
      />
      <button type="submit" :disabled="saving">{{ form.id ? 'Update' : 'Add' }}</button>
      <button type="button" @click="closeForm">Cancel</button>
    </form>
    <p v-if="message" class="error">{{ message }}</p>

    <p v-if="loading" class="muted">Loading cities...</p>

    <div v-else-if="!cities.length" class="empty">
      <p>Your list is empty.</p>
      <button class="primary" :disabled="saving" @click="addDefaults">Restore the default cities</button>
    </div>

    <p v-if="cities.length > 1" class="hint">
      Drag a card to move it<span class="touch-only"> (hold the ⠿ handle)</span>.
    </p>
    <p class="sr-only" aria-live="polite">{{ moveStatus }}</p>

    <transition-group ref="grid" name="card" tag="div" class="grid" appear>
      <article
        v-for="(city, i) in cities"
        :key="city.id"
        :class="['weather-item', conditionClass(city), { clickable: ready(city), placeholder: dragId === city.id }]"
        :style="{ '--i': i }"
        :tabindex="ready(city) ? 0 : -1"
        :role="ready(city) ? 'button' : null"
        :aria-label="ready(city) ? `Open 5-day forecast for ${city.name}` : null"
        @click="openForecast(city)"
        @keydown.enter.self="openForecast(city)"
        @pointerdown="onPointerDown($event, city)"
        @dragstart.prevent
      >
        <div class="card-actions">
          <button
            v-if="cities.length > 1"
            class="icon-btn grip"
            title="Drag to move (or use the arrow keys)"
            :aria-label="`Move ${city.name}. Use the arrow keys`"
            @click.stop
            @keydown="onGripKeydown($event, city)"
          >
            <svg viewBox="0 0 24 24"><path d="M9 5h.01 M15 5h.01 M9 12h.01 M15 12h.01 M9 19h.01 M15 19h.01" /></svg>
          </button>
          <button v-if="auth.session" class="icon-btn" title="Edit" aria-label="Edit city" @click.stop="openForm(city)">
            <svg viewBox="0 0 24 24"><path d="M12 20h9 M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
          </button>
          <button v-if="auth.session" class="icon-btn" title="Delete" aria-label="Delete city" @click.stop="removeCity(city)">
            <svg viewBox="0 0 24 24"><path d="M3 6h18 M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6 M10 11v6 M14 11v6 M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
          </button>
        </div>

        <div class="city-info">
          <span class="city-flag">{{ flag(city.country) }}</span>
          <span class="city-name">{{ city.name }}</span>
        </div>

        <template v-if="ready(city)">
          <div class="weather-main">
            <span class="temp-current">{{ temp(weatherOf(city).temp, true) }}</span>
            <img
              class="weather-icon"
              :src="`https://openweathermap.org/img/wn/${weatherOf(city).icon}@2x.png`"
              :alt="weatherOf(city).description"
            />
          </div>
          <div class="weather-desc">{{ weatherOf(city).description }}</div>
          <div class="weather-forecast">
            Next days: {{ weatherOf(city).days.slice(1, 4).map((d) => temp(d.max)).join(' | ') }}
          </div>
        </template>
        <p v-else-if="weatherOf(city)" class="muted">Weather unavailable</p>
        <p v-else class="muted">Loading...</p>
      </article>
    </transition-group>

    <ForecastModal
      v-if="selected"
      :city="selected"
      :data="weatherOf(selected)"
      :unit="unit"
      :flag="flag(selected.country)"
      @close="selected = null"
    />
  </div>
</template>

<script>
import { supabase } from '../supabase';
import { auth } from '../auth';
import { formatTemp, conditionOf } from '../units';
import ForecastModal from './ForecastModal.vue';
import { DEFAULT_CITIES, OWM_KEY, fetchCurrent } from '../weather';
import { sortCities, saveCityOrder } from '../cityOrder';

const REFRESH_MS = 10 * 60 * 1000; // OpenWeatherMap updates about this often
const TICK_MS = 60 * 1000; // how often to look for old or failed weather

const DRAG_START_PX = 6; // a smaller movement is still a click
const EDGE_PX = 80; // dragging this close to the top or bottom scrolls the page

const emptyForm = () => ({ id: null, name: '', country: '' });

function savedUnit() {
  try {
    return localStorage.getItem('unit') === 'F' ? 'F' : 'C';
  } catch (e) {
    return 'C';
  }
}

// Turn the 3-hourly API list into one row per day, in the city's own time zone
function summarizeDays(list, timezone) {
  const groups = {};
  list.forEach((item) => {
    const local = new Date((item.dt + timezone) * 1000);
    const key = local.toISOString().slice(0, 10);
    if (!groups[key]) groups[key] = [];
    groups[key].push({ item, hour: local.getUTCHours() });
  });

  return Object.keys(groups)
    .sort()
    .slice(0, 5)
    .map((key, i) => {
      const entries = groups[key];
      const temps = entries.map((e) => e.item.main.temp);
      // the reading closest to early afternoon represents the day
      const midday = entries.reduce((best, e) => (Math.abs(e.hour - 13) < Math.abs(best.hour - 13) ? e : best));
      return {
        key,
        label:
          i === 0
            ? 'Today'
            : new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
                timeZone: 'UTC'
              }),
        min: Math.min(...temps),
        max: Math.max(...temps),
        icon: midday.item.weather[0].icon.replace('n', 'd'),
        description: midday.item.weather[0].description,
        pop: Math.round(Math.max(...entries.map((e) => e.item.pop || 0)) * 100)
      };
    });
}

export default {
  name: 'WeatherWidget',
  components: { ForecastModal },
  data() {
    return {
      auth,
      unit: savedUnit(),
      cities: [],
      weather: {}, // cache by "name,country"
      now: Date.now(), // moves every minute, for "Updated 5 min ago"
      selected: null,
      dragId: null, // the city being dragged
      moveStatus: '', // read out by screen readers
      loading: true,
      saving: false,
      message: '',
      formOpen: false,
      form: emptyForm(),
      suggestions: [],
      suggestOpen: false,
      activeIdx: -1,
      suggestSeq: 0,
      suggestTimer: null,
      weatherAPIKey: OWM_KEY
    };
  },
  computed: {
    // Age of the oldest weather on the page
    updatedText() {
      const times = this.cities.filter(this.ready).map((city) => this.weatherOf(city).at);
      if (!times.length) return '';
      const minutes = Math.floor((this.now - Math.min(...times)) / 60000);
      if (minutes < 1) return 'Updated just now';
      return minutes < 60 ? `Updated ${minutes} min ago` : `Updated ${Math.floor(minutes / 60)} h ago`;
    },
    // Changes when the login state is known or the user changes
    authKey() {
      if (!auth.ready) return null;
      return auth.session ? auth.session.user.id : 'guest';
    }
  },
  watch: {
    authKey: {
      immediate: true,
      handler(key) {
        if (!key) return;
        this.endDrag(false);
        this.closeForm();
        this.selected = null;
        this.loadCities();
      }
    }
  },
  // Kept alive between tabs, so refresh only while this one is showing
  activated() {
    this.refreshWeather();
    this.refreshTimer = setInterval(this.refreshWeather, TICK_MS);
    document.addEventListener('visibilitychange', this.refreshWeather);
  },
  deactivated() {
    this.endDrag(false);
    this.stopRefresh();
  },
  beforeUnmount() {
    this.endDrag(false);
    this.stopRefresh();
  },
  methods: {
    // ---------- Drag and drop ----------
    // Pointer events, because HTML5 drag and drop does not work on touch screens. A mouse
    // can drag the whole card; a finger drags the handle, so swiping a card still scrolls.
    // A copy of the card follows the pointer while the real one marks the free place.
    onPointerDown(e, city) {
      const onGrip = !!e.target.closest('.grip');
      if (this.drag || e.button !== 0 || !e.isPrimary || this.cities.length < 2) return;
      if (!onGrip && (e.pointerType !== 'mouse' || e.target.closest('button'))) return;

      const card = e.currentTarget;
      const listeners = new AbortController();
      const options = { signal: listeners.signal };
      // not reactive on purpose: it changes on every pointer move
      this.drag = {
        city,
        card,
        listeners,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        x: e.clientX,
        y: e.clientY,
        before: this.cities.slice(),
        ghost: null,
        frame: 0
      };
      window.addEventListener('pointermove', this.onPointerMove, options);
      window.addEventListener('pointerup', (ev) => ev.pointerId === this.drag.pointerId && this.endDrag(true), options);
      window.addEventListener('pointercancel', (ev) => ev.pointerId === this.drag.pointerId && this.endDrag(false), options);
      window.addEventListener('keydown', (ev) => ev.key === 'Escape' && this.endDrag(false), options);
    },
    onPointerMove(e) {
      const d = this.drag;
      if (e.pointerId !== d.pointerId) return;
      d.x = e.clientX;
      d.y = e.clientY;
      if (!d.ghost) {
        if (Math.hypot(d.x - d.startX, d.y - d.startY) < DRAG_START_PX) return;
        this.liftCard();
      }
      this.followPointer();
    },
    liftCard() {
      const d = this.drag;
      const box = d.card.getBoundingClientRect();
      const ghost = d.card.cloneNode(true);
      ghost.classList.add('ghost');
      ghost.setAttribute('aria-hidden', 'true');
      Object.assign(ghost.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
      document.body.appendChild(ghost);
      document.body.style.cursor = 'grabbing';
      d.ghost = ghost;
      this.dragId = d.city.id;
      const scroll = () => {
        // the part of the page on screen: on a phone it can be smaller than the window, and shifted
        const { offsetTop: top, height } = window.visualViewport;
        const speed = d.y < top + EDGE_PX ? -10 : d.y > top + height - EDGE_PX ? 10 : 0;
        if (speed) {
          window.scrollBy({ top: speed, behavior: 'instant' });
          this.followPointer();
        }
        d.frame = requestAnimationFrame(scroll);
      };
      d.frame = requestAnimationFrame(scroll);
    },
    followPointer() {
      const d = this.drag;
      d.ghost.style.transform = `translate(${d.x - d.startX}px, ${d.y - d.startY}px) rotate(1.5deg)`;
      // offset* ignores the cards' move animation, so the target does not flicker
      const grid = this.$refs.grid.$el;
      const box = grid.getBoundingClientRect();
      const x = d.x - box.left;
      const y = d.y - box.top;
      const to = [...grid.children].findIndex(
        (el) => x >= el.offsetLeft && x < el.offsetLeft + el.offsetWidth && y >= el.offsetTop && y < el.offsetTop + el.offsetHeight
      );
      if (to !== -1) this.moveCity(d.city, to);
    },
    endDrag(keep) {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      d.listeners.abort();
      if (!d.ghost) return; // it was a click
      cancelAnimationFrame(d.frame);
      d.ghost.remove();
      document.body.style.cursor = '';
      this.dragId = null;
      // the browser may send a click after the drop: don't open the forecast
      const stopClick = (e) => e.stopPropagation();
      window.addEventListener('click', stopClick, true);
      setTimeout(() => window.removeEventListener('click', stopClick, true), 0);

      if (!keep) this.cities = d.before;
      else if (d.before.some((c, i) => c.id !== this.cities[i].id)) this.saveOrder(d.city);
    },
    moveCity(city, to) {
      const from = this.cities.findIndex((c) => c.id === city.id);
      if (from === -1 || from === to || to < 0 || to >= this.cities.length) return false;
      const cities = this.cities.slice();
      cities.splice(to, 0, cities.splice(from, 1)[0]);
      this.cities = cities;
      return true;
    },
    async onGripKeydown(e, city) {
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
      if (!step || this.drag) return;
      e.preventDefault();
      const grip = e.currentTarget;
      if (!this.moveCity(city, this.cities.findIndex((c) => c.id === city.id) + step)) return;
      this.saveOrder(city);
      await this.$nextTick();
      grip.focus(); // moving the card in the page can drop the focus
    },
    async saveOrder(city) {
      const place = this.cities.findIndex((c) => c.id === city.id) + 1;
      this.moveStatus = `${city.name} moved to position ${place} of ${this.cities.length}`;
      this.message = '';
      try {
        await saveCityOrder(this.cities);
      } catch (error) {
        this.message = `Could not save the new order: ${error.message}`;
      }
    },

    setUnit(unit) {
      this.unit = unit;
      try {
        localStorage.setItem('unit', unit);
      } catch (e) {
        // not saved, still works for this visit
      }
    },
    temp(celsius, withUnit = false) {
      return formatTemp(celsius, this.unit, withUnit);
    },
    cityKey(city) {
      return `${city.name},${city.country}`.toLowerCase();
    },
    weatherOf(city) {
      return this.weather[this.cityKey(city)];
    },
    ready(city) {
      const w = this.weatherOf(city);
      return !!w && !w.failed;
    },
    conditionClass(city) {
      return this.ready(city) ? `cond-${conditionOf(this.weatherOf(city).icon)}` : '';
    },
    openForecast(city) {
      if (this.ready(city)) this.selected = city;
    },
    flag(country) {
      if (!/^[A-Za-z]{2}$/.test(country)) return '🌍';
      return String.fromCodePoint(...[...country.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
    },

    async loadCities() {
      this.message = '';
      if (!auth.session) {
        this.cities = sortCities(DEFAULT_CITIES.map((c, i) => ({ ...c, id: `default-${i}` })));
      } else {
        let { data, error } = await supabase.from('user_cities').select('*').order('id');
        if (error) {
          this.message = `Could not load your cities: ${error.message}`;
          data = [];
        } else if (!auth.session.user.user_metadata?.cities_seeded) {
          // First visit: start every member with the default cities (once only,
          // so cities they delete later don't come back).
          if (!data.length) {
            const seeded = await supabase.from('user_cities').insert(DEFAULT_CITIES).select();
            if (seeded.error) this.message = `Could not add the default cities: ${seeded.error.message}`;
            else data = seeded.data;
          }
          await supabase.auth.updateUser({ data: { cities_seeded: true } });
        }
        this.cities = sortCities(data);
      }
      this.loading = false;
      this.cities.forEach((city) => this.loadWeather(city));
    },

    async requestWeather(name, country) {
      const q = country ? `${name},${country}` : name;
      const url = `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(q)}&units=metric&appid=${this.weatherAPIKey}`;
      const [current, response] = await Promise.all([fetchCurrent(name, country), fetch(url)]);
      if (response.status === 404) throw new Error('City not found');
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      const at = Date.now();
      // The forecast starts at the next 3-hour step, which late in the evening is already
      // tomorrow. Counting the current weather too makes the first day always today.
      const now = { dt: Math.floor(at / 1000), main: { temp: current.temp }, weather: [current] };
      return {
        at,
        ...current,
        days: summarizeDays([now, ...data.list], data.city.timezone || 0)
      };
    },

    async loadWeather(city) {
      const key = this.cityKey(city);
      const known = this.weather[key];
      if (known && (known.failed ? known.notFound : Date.now() - known.at < REFRESH_MS)) return;
      this.requested = this.requested || new Set();
      if (this.requested.has(key)) return;
      this.requested.add(key);
      try {
        this.weather[key] = await this.requestWeather(city.name, city.country);
        this.now = Date.now();
      } catch (error) {
        // keep showing the last weather we have; it is tried again on the next tick
        if (!this.ready(city)) this.weather[key] = { failed: true, notFound: error.message === 'City not found' };
      } finally {
        this.requested.delete(key);
      }
    },
    // Loads weather that is old or failed. Skipped while the browser tab is in the background.
    refreshWeather() {
      if (document.hidden) return;
      this.now = Date.now();
      this.cities.forEach((city) => this.loadWeather(city));
    },
    stopRefresh() {
      clearInterval(this.refreshTimer);
      document.removeEventListener('visibilitychange', this.refreshWeather);
    },

    onNameInput() {
      clearTimeout(this.suggestTimer);
      const q = this.form.name;
      if (q.length < 2) {
        this.suggestions = [];
        return;
      }
      this.suggestTimer = setTimeout(() => this.fetchSuggestions(q), 250);
    },
    async fetchSuggestions(q) {
      const seq = ++this.suggestSeq;
      try {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`;
        const response = await fetch(url);
        const data = await response.json();
        if (seq !== this.suggestSeq) return; // a newer search replaced this one
        this.suggestions = (data.results || [])
          .filter((r) => r.country_code)
          .map((r) => ({
            id: r.id,
            name: r.name,
            country: r.country_code,
            region: r.admin1 || '',
            countryName: r.country || ''
          }));
        this.activeIdx = -1;
        this.suggestOpen = true;
      } catch (error) {
        this.suggestions = []; // typing still works without suggestions
      }
    },
    pickSuggestion(item) {
      this.form.name = item.name;
      this.form.country = item.country;
      this.suggestions = [];
      this.suggestOpen = false;
    },
    onNameKeydown(e) {
      const n = this.suggestions.length;
      if (!this.suggestOpen || !n) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.activeIdx = (this.activeIdx + 1) % n;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.activeIdx = (this.activeIdx - 1 + n) % n;
      } else if (e.key === 'Enter' && this.activeIdx >= 0) {
        e.preventDefault(); // pick the highlighted city instead of submitting
        this.pickSuggestion(this.suggestions[this.activeIdx]);
      } else if (e.key === 'Escape') {
        this.suggestOpen = false;
      }
    },

    openForm(city) {
      this.message = '';
      this.form = city ? { id: city.id, name: city.name, country: city.country } : emptyForm();
      this.formOpen = true;
      this.$nextTick(() => this.$refs.nameInput && this.$refs.nameInput.focus());
    },
    closeForm() {
      clearTimeout(this.suggestTimer);
      this.suggestions = [];
      this.suggestOpen = false;
      this.formOpen = false;
      this.form = emptyForm();
    },

    async saveCity() {
      this.saving = true;
      this.message = '';
      const fields = { name: this.form.name, country: this.form.country.toUpperCase() };

      try {
        // Make sure the weather service knows this city before saving it
        this.weather[this.cityKey(fields)] = await this.requestWeather(fields.name, fields.country);
      } catch (error) {
        this.saving = false;
        this.message =
          error.message === 'City not found'
            ? `The weather service doesn't know "${fields.name}". Pick a city from the suggestions.`
            : `Could not reach the weather service: ${error.message}`;
        return;
      }

      const table = supabase.from('user_cities');
      const query = this.form.id ? table.update(fields).eq('id', this.form.id) : table.insert(fields);
      const { data, error } = await query.select();
      this.saving = false;

      if (error || !data.length) {
        this.message = `Could not save: ${error ? error.message : 'not allowed'}`;
        return;
      }
      this.closeForm();
      await this.loadCities();
    },

    async removeCity(city) {
      if (!window.confirm(`Remove ${city.name}?`)) return;
      const { data, error } = await supabase.from('user_cities').delete().eq('id', city.id).select();
      if (error || !data.length) {
        this.message = `Could not remove: ${error ? error.message : 'not allowed'}`;
        return;
      }
      await this.loadCities();
    },

    async addDefaults() {
      this.saving = true;
      const { error } = await supabase.from('user_cities').insert(DEFAULT_CITIES);
      this.saving = false;
      if (error) {
        this.message = `Could not add cities: ${error.message}`;
        return;
      }
      await this.loadCities();
    }
  }
};
</script>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  margin-bottom: 16px;
}
.updated { color: var(--muted); font-size: 13px; }

.unit-switch {
  display: inline-flex;
  padding: 3px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 999px;
}
.unit-switch button {
  padding: 5px 14px;
  color: var(--muted);
  background: transparent;
  border: none;
  border-radius: 999px;
}
.unit-switch button.active { color: var(--on-accent); font-weight: 600; background: var(--gradient); }

.city-form {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 16px;
  padding: 16px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
}
.city-form input { padding: 10px 12px; flex: 1; min-width: 160px; }
.combo { position: relative; flex: 1; min-width: 200px; display: flex; }
.combo input { width: 100%; }
.suggestions {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 5;
  margin: 6px 0 0;
  padding: 6px;
  list-style: none;
  text-align: left;
  background: var(--popover);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.35);
}
.suggestions li {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 8px 10px;
  cursor: pointer;
  border-radius: 8px;
}
.suggestions li.active { background: rgba(124, 140, 255, 0.2); }
.s-name { font-weight: 600; }
.s-meta { overflow: hidden; color: var(--muted); font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.city-form .country { flex: 0 0 120px; min-width: 0; text-transform: uppercase; }

.muted { color: var(--muted); }
.error { color: var(--danger); }
.empty { padding: 40px 0; text-align: center; color: var(--muted); }

.grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 16px;
}

.weather-item {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 20px;
  overflow: hidden;
  text-align: left;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  backdrop-filter: blur(10px);
  transition: transform 0.25s, background-color 0.2s, border-color 0.2s;
}
.weather-item.clickable { cursor: pointer; }
.weather-item:hover {
  background-color: var(--surface-hover);
  border-color: rgba(124, 140, 255, 0.5);
  transform: translateY(-4px);
}
/* keep content above the weather effect layers */
.weather-item > *:not(.card-actions) { position: relative; z-index: 1; }
.weather-item::before,
.weather-item::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
}

/* ---------- Weather effects (CSS only; off when the visitor prefers reduced motion) ---------- */
.cond-clear-day { background-image: linear-gradient(160deg, rgba(255, 190, 50, 0.2), transparent 65%); }
.cond-clear-day::before {
  background: radial-gradient(circle at 88% 12%, rgba(255, 196, 60, 0.55), transparent 42%);
  animation: sun 4s ease-in-out infinite;
}
@keyframes sun { 0%, 100% { opacity: 0.6; transform: scale(1); } 50% { opacity: 1; transform: scale(1.12); } }

.cond-clear-night { background-image: linear-gradient(160deg, rgba(60, 70, 160, 0.3), transparent 70%); }
.cond-clear-night::before {
  background:
    radial-gradient(circle at 88% 14%, rgba(190, 205, 255, 0.4), transparent 30%),
    radial-gradient(1.5px 1.5px at 20% 25%, #fff, transparent),
    radial-gradient(1.5px 1.5px at 45% 12%, #fff, transparent),
    radial-gradient(1.2px 1.2px at 70% 35%, #fff, transparent),
    radial-gradient(1.2px 1.2px at 30% 60%, #fff, transparent);
  animation: twinkle 3s ease-in-out infinite;
}
@keyframes twinkle { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }

.cond-clouds { background-image: linear-gradient(160deg, rgba(150, 165, 200, 0.16), transparent 65%); }
.cond-clouds::before {
  background:
    radial-gradient(45% 30% at 25% 20%, var(--fx-cloud), transparent),
    radial-gradient(40% 28% at 80% 55%, var(--fx-cloud), transparent);
  background-size: 200% 100%;
  animation: drift 16s ease-in-out infinite alternate;
}
@keyframes drift { from { background-position: 0 0; } to { background-position: 60% 0; } }

.cond-rain,
.cond-thunder { background-image: linear-gradient(160deg, rgba(70, 110, 190, 0.28), transparent 70%); }
.cond-rain::before,
.cond-thunder::before {
  background-image:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='64'%3E%3Cpath d='M8 4l-3 12M28 30l-3 12M18 50l-3 12' stroke='%238fb4ff' stroke-opacity='.5' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E"),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='60' height='96'%3E%3Cpath d='M10 10l-3 14M40 50l-3 14M24 80l-3 14' stroke='%238fb4ff' stroke-opacity='.3' stroke-width='1.5' stroke-linecap='round'/%3E%3C/svg%3E");
  background-size: 40px 64px, 60px 96px;
  animation: rain 0.7s linear infinite;
}
@keyframes rain {
  from { background-position: 0 0, 0 0; }
  to { background-position: -6px 64px, -9px 96px; }
}
.cond-thunder::after { background: #fff; opacity: 0; animation: flash 6s infinite; }
@keyframes flash {
  0%, 92%, 96%, 100% { opacity: 0; }
  93% { opacity: 0.35; }
  94% { opacity: 0.05; }
  95% { opacity: 0.3; }
}

.cond-snow { background-image: linear-gradient(160deg, rgba(170, 195, 245, 0.22), transparent 70%); }
.cond-snow::before {
  background-image:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='56'%3E%3Cg fill='%23b4c8f5'%3E%3Ccircle cx='10' cy='12' r='1.8'/%3E%3Ccircle cx='34' cy='30' r='2.2'/%3E%3Ccircle cx='48' cy='50' r='1.5'/%3E%3Ccircle cx='22' cy='46' r='1.2'/%3E%3C/g%3E%3C/svg%3E"),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='90'%3E%3Cg fill='%23b4c8f5' fill-opacity='.7'%3E%3Ccircle cx='20' cy='20' r='2.6'/%3E%3Ccircle cx='65' cy='45' r='2'/%3E%3Ccircle cx='40' cy='78' r='3'/%3E%3C/g%3E%3C/svg%3E");
  background-size: 56px 56px, 90px 90px;
  animation: snow 6s linear infinite;
}
@keyframes snow {
  from { background-position: 0 0, 0 0; }
  to { background-position: 14px 56px, -20px 90px; }
}

.cond-mist { background-image: linear-gradient(160deg, rgba(160, 170, 185, 0.2), transparent 65%); }
.cond-mist::before {
  background: repeating-linear-gradient(180deg, transparent 0, var(--fx-cloud) 12px, transparent 24px);
  background-size: 200% 100%;
  opacity: 0.8;
  animation: drift 10s ease-in-out infinite alternate;
}

/* Cards fade in one after another */
.card-enter-active { transition: opacity 0.5s ease-out, transform 0.5s ease-out; transition-delay: calc(var(--i) * 60ms); }
.card-leave-active { transition: opacity 0.2s; }
.card-enter-from { opacity: 0; transform: translateY(14px); }
.card-leave-to { opacity: 0; }
.card-move { transition: transform 0.25s ease; }

/* Drag and drop */
.hint { margin: 0 0 12px; color: var(--muted); font-size: 13px; text-align: right; }
.touch-only { display: none; }
@media (hover: none) { .touch-only { display: inline; } }
.sr-only { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.weather-item { user-select: none; -webkit-user-select: none; }
.grip { cursor: grab; touch-action: none; }
.grip svg { stroke-width: 3; }
.weather-item.placeholder { opacity: 0.35; border-style: dashed; border-color: var(--accent); }
.weather-item.ghost {
  position: fixed;
  z-index: 100;
  margin: 0;
  pointer-events: none;
  background-color: var(--popover);
  border-color: var(--accent);
  transition: none;
}

.card-actions {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  display: flex;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.2s;
}
.weather-item:hover .card-actions,
.card-actions:focus-within { opacity: 1; }
@media (hover: none) { .card-actions { opacity: 1; } }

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

.city-info { display: flex; align-items: center; gap: 10px; padding-right: 100px; }
.city-flag { font-size: 28px; }
.city-name { font-weight: 600; font-size: 18px; }

.weather-main { display: flex; align-items: center; justify-content: space-between; }
.temp-current {
  font-size: 40px;
  font-weight: 700;
  line-height: 1;
  background: var(--gradient);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.weather-icon { width: 64px; height: 64px; background: var(--icon-bg); border-radius: 50%; }
.weather-desc { color: var(--muted); text-transform: capitalize; }
.weather-forecast { padding-top: 10px; color: var(--muted); font-size: 13px; border-top: 1px solid var(--border); }
</style>
