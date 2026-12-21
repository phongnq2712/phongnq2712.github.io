// Shared by the Weather tab and the Home dashboard.
export const OWM_KEY = '7a6fcb24abbfed747d57e54dbb9d1906';

// Shown to visitors who are not logged in
export const DEFAULT_CITIES = [
  { name: 'Nha Trang', country: 'VN' },
  { name: 'Ho Chi Minh', country: 'VN' },
  { name: 'Toronto', country: 'CA' },
  { name: 'New York', country: 'US' },
  { name: 'San Diego', country: 'US' },
  { name: 'Auckland', country: 'NZ' },
  { name: 'Sydney', country: 'AU' }
];

// Current conditions only (lighter than the 5-day forecast the Weather tab uses)
export async function fetchCurrent(name, country) {
  const q = country ? `${name},${country}` : name;
  const res = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(q)}&units=metric&appid=${OWM_KEY}`);
  if (!res.ok) throw new Error('City not found');
  const data = await res.json();
  return { temp: data.main.temp, description: data.weather[0].description, icon: data.weather[0].icon };
}
