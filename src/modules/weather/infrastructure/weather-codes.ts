/** Códigos WMO que devuelve Open-Meteo, en castellano. */
const WEATHER_CODES: Record<number, string> = {
  0: 'Despejado',
  1: 'Mayormente despejado',
  2: 'Parcialmente nublado',
  3: 'Nublado',
  45: 'Niebla',
  48: 'Niebla con escarcha',
  51: 'Llovizna débil',
  53: 'Llovizna',
  55: 'Llovizna intensa',
  56: 'Llovizna helada',
  57: 'Llovizna helada intensa',
  61: 'Lluvia débil',
  63: 'Lluvia',
  65: 'Lluvia intensa',
  66: 'Lluvia helada',
  67: 'Lluvia helada intensa',
  71: 'Nevada débil',
  73: 'Nevada',
  75: 'Nevada intensa',
  77: 'Granos de nieve',
  80: 'Chaparrones débiles',
  81: 'Chaparrones',
  82: 'Chaparrones fuertes',
  85: 'Chaparrones de nieve',
  86: 'Chaparrones de nieve fuertes',
  95: 'Tormenta',
  96: 'Tormenta con granizo',
  99: 'Tormenta con granizo fuerte',
};

export function describeWeatherCode(code: number | null): string | null {
  if (code === null || code === undefined) return null;
  return WEATHER_CODES[code] ?? null;
}
