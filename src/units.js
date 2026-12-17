// Temperatures are stored in °C and converted only when displayed.
export function formatTemp(celsius, unit, withUnit = false) {
  const value = Math.round(unit === 'F' ? (celsius * 9) / 5 + 32 : celsius);
  return withUnit ? `${value}°${unit}` : `${value}°`;
}

// OpenWeatherMap icon code (e.g. "10n") -> visual condition used for card effects
export function conditionOf(icon) {
  const night = icon.endsWith('n');
  switch (icon.slice(0, 2)) {
    case '01': return night ? 'clear-night' : 'clear-day';
    case '09':
    case '10': return 'rain';
    case '11': return 'thunder';
    case '13': return 'snow';
    case '50': return 'mist';
    default: return 'clouds'; // 02, 03, 04
  }
}
