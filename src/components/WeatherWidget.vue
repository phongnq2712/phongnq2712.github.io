<template>
  <div class="weather">
    <!-- Only logged-in users manage their own list -->
    <div v-if="auth.session" class="toolbar">
      <button class="primary" @click="openForm()">+ Add city</button>
    </div>

    <form v-if="formOpen" class="city-form" @submit.prevent="saveCity">
      <input ref="nameInput" v-model.trim="form.name" placeholder="City (e.g. Paris)" maxlength="80" required />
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
      <p>You haven't added any cities yet.</p>
      <button class="primary" :disabled="saving" @click="addDefaults">Start with the default cities</button>
    </div>

    <transition-group name="card" tag="div" class="grid" appear>
      <article v-for="(city, i) in cities" :key="city.id" class="weather-item" :style="{ '--i': i }">
        <div v-if="auth.session" class="card-actions">
          <button class="icon-btn" title="Edit" aria-label="Edit city" @click="openForm(city)">
            <svg viewBox="0 0 24 24"><path d="M12 20h9 M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></svg>
          </button>
          <button class="icon-btn" title="Delete" aria-label="Delete city" @click="removeCity(city)">
            <svg viewBox="0 0 24 24"><path d="M3 6h18 M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6 M10 11v6 M14 11v6 M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
          </button>
        </div>

        <div class="city-info">
          <span class="city-flag">{{ flag(city.country) }}</span>
          <span class="city-name">{{ city.name }}</span>
        </div>

        <template v-if="weather[cityKey(city)] && !weather[cityKey(city)].failed">
          <div class="weather-main">
            <span class="temp-current">{{ weather[cityKey(city)].temp }}°C</span>
            <img
              class="weather-icon"
              :src="`https://openweathermap.org/img/wn/${weather[cityKey(city)].icon}@2x.png`"
              :alt="weather[cityKey(city)].description"
            />
          </div>
          <div class="weather-desc">{{ weather[cityKey(city)].description }}</div>
          <div class="weather-forecast">Next days: {{ weather[cityKey(city)].forecast }}</div>
        </template>
        <p v-else-if="weather[cityKey(city)]" class="muted">Weather unavailable</p>
        <p v-else class="muted">Loading...</p>
      </article>
    </transition-group>
  </div>
</template>

<script>
import { supabase } from '../supabase';
import { auth } from '../auth';

// Shown to visitors who are not logged in
const DEFAULT_CITIES = [
  { name: 'Nha Trang', country: 'VN' },
  { name: 'Ho Chi Minh', country: 'VN' },
  { name: 'Toronto', country: 'CA' },
  { name: 'New York', country: 'US' },
  { name: 'San Diego', country: 'US' },
  { name: 'Auckland', country: 'NZ' },
  { name: 'Sydney', country: 'AU' }
];

const emptyForm = () => ({ id: null, name: '', country: '' });

export default {
  name: 'WeatherWidget',
  data() {
    return {
      auth,
      cities: [],
      weather: {}, // cache by "name,country"
      loading: true,
      saving: false,
      message: '',
      formOpen: false,
      form: emptyForm(),
      weatherAPIKey: '7a6fcb24abbfed747d57e54dbb9d1906'
    };
  },
  computed: {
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
        this.closeForm();
        this.loadCities();
      }
    }
  },
  methods: {
    cityKey(city) {
      return `${city.name},${city.country}`.toLowerCase();
    },
    flag(country) {
      if (!/^[A-Za-z]{2}$/.test(country)) return '🌍';
      return String.fromCodePoint(...[...country.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
    },

    async loadCities() {
      this.message = '';
      if (!auth.session) {
        this.cities = DEFAULT_CITIES.map((c, i) => ({ ...c, id: `default-${i}` }));
      } else {
        const { data, error } = await supabase.from('user_cities').select('*').order('id');
        if (error) {
          this.message = `Could not load your cities: ${error.message}`;
          this.cities = [];
        } else {
          this.cities = data;
        }
      }
      this.loading = false;
      this.cities.forEach((city) => this.loadWeather(city));
    },

    async requestWeather(name, country) {
      const q = country ? `${name},${country}` : name;
      const url = `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(q)}&units=metric&appid=${this.weatherAPIKey}`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('City not found');
      const data = await response.json();
      return {
        temp: Math.round(data.list[0].main.temp),
        description: data.list[0].weather[0].description,
        icon: data.list[0].weather[0].icon,
        forecast: data.list
          .filter((_, i) => i % 8 === 0)
          .slice(1, 4)
          .map((f) => `${Math.round(f.main.temp)}°C`)
          .join(' | ')
      };
    },

    async loadWeather(city) {
      const key = this.cityKey(city);
      if (this.weather[key]) return;
      try {
        this.weather[key] = await this.requestWeather(city.name, city.country);
      } catch (error) {
        this.weather[key] = { failed: true };
      }
    },

    openForm(city) {
      this.message = '';
      this.form = city ? { id: city.id, name: city.name, country: city.country } : emptyForm();
      this.formOpen = true;
      this.$nextTick(() => this.$refs.nameInput && this.$refs.nameInput.focus());
    },
    closeForm() {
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
        this.message = `Couldn't find "${fields.name}". Check the spelling or the country code.`;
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
.toolbar { display: flex; justify-content: flex-end; margin-bottom: 16px; }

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
  text-align: left;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  backdrop-filter: blur(10px);
  transition: transform 0.25s, background 0.2s, border-color 0.2s;
}
.weather-item:hover {
  background: var(--surface-hover);
  border-color: rgba(124, 140, 255, 0.5);
  transform: translateY(-4px);
}

/* Cards fade in one after another */
.card-enter-active { transition: opacity 0.5s ease-out, transform 0.5s ease-out; transition-delay: calc(var(--i) * 60ms); }
.card-leave-active { transition: opacity 0.2s; }
.card-enter-from { opacity: 0; transform: translateY(14px); }
.card-leave-to { opacity: 0; }

.card-actions {
  position: absolute;
  top: 10px;
  right: 10px;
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

.city-info { display: flex; align-items: center; gap: 10px; padding-right: 70px; }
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
.weather-icon { width: 64px; height: 64px; filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.4)); }
.weather-desc { color: var(--muted); text-transform: capitalize; }
.weather-forecast { padding-top: 10px; color: var(--muted); font-size: 13px; border-top: 1px solid var(--border); }
</style>
