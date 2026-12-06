export type WeatherDay = {
  /** YYYY-MM-DD, en la zona horaria del campo. */
  date: string;
  /** true si es hoy o un día futuro (pronóstico); false si ya pasó. */
  isForecast: boolean;
  precipitationMm: number | null;
  precipitationProbability: number | null;
  tempMaxC: number | null;
  tempMinC: number | null;
  /** Evapotranspiración de referencia FAO (mm). */
  et0Mm: number | null;
  weatherCode: number | null;
  description: string | null;
};

export type CurrentWeather = {
  time: string;
  temperatureC: number | null;
  relativeHumidity: number | null;
  precipitationMm: number | null;
  windSpeedKmh: number | null;
  weatherCode: number | null;
  description: string | null;
};

export type WeatherForecast = {
  timezone: string;
  current: CurrentWeather | null;
  days: WeatherDay[];
};

export type FarmLocation = {
  latitude: number;
  longitude: number;
  /** De dónde salió la ubicación: el centro del campo o los potreros. */
  source: 'farm' | 'paddocks';
};

export type FarmWeather = {
  location: FarmLocation | null;
  timezone: string | null;
  current: CurrentWeather | null;
  /** 7 días pasados + hoy + 6 días de pronóstico. */
  days: WeatherDay[];
  totals: {
    past7DaysMm: number | null;
    next7DaysMm: number | null;
  };
  /** Mensaje para mostrar cuando no hay datos (por ejemplo, sin ubicación). */
  message: string | null;
};
