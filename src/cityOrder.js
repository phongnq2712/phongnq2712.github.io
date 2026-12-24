import { supabase } from './supabase';
import { auth } from './auth';

// The order a visitor gave their weather cities (drag and drop on the Weather tab).
// Members: `city_order` (city ids) in their Supabase user metadata, next to `cities_seeded`,
// so it follows them across devices without a table change. Guests: localStorage.
const STORAGE_KEY = 'city-order';

const userId = () => (auth.session ? auth.session.user.id : 'guest');
const keyOf = (city) => (auth.session ? city.id : `${city.name},${city.country}`);

const latest = {}; // user id -> order set during this visit (newer than the session's copy)

function readOrder() {
  if (latest[userId()]) return latest[userId()];
  if (auth.session) return auth.session.user.user_metadata?.city_order || [];
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch (e) {
    return [];
  }
}

// Cities without a saved position (just added) keep their order at the end
export function sortCities(cities) {
  const order = readOrder();
  const position = (city) => {
    const i = order.indexOf(keyOf(city));
    return i === -1 ? Infinity : i;
  };
  return cities
    .map((city, i) => ({ city, i, p: position(city) }))
    .sort((a, b) => (a.p === b.p ? a.i - b.i : a.p - b.p))
    .map((entry) => entry.city);
}

let saving = null;

// Throws if a member's order could not be saved. Quick successive moves are sent one at
// a time, and only the newest order is sent, so an older one can never win.
export function saveCityOrder(cities) {
  const user = userId();
  latest[user] = cities.map(keyOf);
  if (!auth.session) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(latest[user]));
    } catch (e) {
      // not saved, still works for this visit
    }
    return Promise.resolve();
  }
  if (!saving) {
    saving = sendLatest(user).finally(() => (saving = null));
  }
  return saving;
}

async function sendLatest(user) {
  let sent;
  while (sent !== latest[user] && userId() === user) {
    sent = latest[user];
    const { error } = await supabase.auth.updateUser({ data: { city_order: sent } });
    if (error) throw error;
  }
}
