import { WeatherForecast } from './weather.types';

export abstract class WeatherProvider {
  /** Pronóstico de 7 días más los 7 días anteriores. */
  abstract getForecast(
    latitude: number,
    longitude: number,
  ): Promise<WeatherForecast>;
}
