import { add, closestTo, differenceInCalendarDays, isAfter } from 'date-fns';
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  LucideIcon,
  Moon,
  Sun,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PlaceType } from '../types';
import { InfoRow } from './InfoRow';

/** One entry of OpenWeather's forecast (https://openweathermap.org/forecast5); `dt` is in seconds. */
type Forecast = {
  dt: number;
  main: { temp: number };
  wind: { speed: number };
  weather: { icon: string; description: string }[];
};

/** How far ahead OpenWeather's free forecast reaches. */
const FORECAST_DAYS = 5;

/** The weather forecast for the event, once it is close enough to have one. */
export const EventWeather = ({ place, date }: { place: PlaceType; date: Date | null }) => {
  const { i18n } = useTranslation();
  const [forecast, setForecast] = useState<Forecast | null>(null);

  useEffect(() => {
    if (!import.meta.env.VITE_OPENWEATHER_API_KEY || !date) return;
    if (isAfter(date, add(new Date(), { days: FORECAST_DAYS }))) return;

    const language = i18n.resolvedLanguage === 'en' ? 'en' : 'de';
    fetch(
      `https://api.openweathermap.org/data/2.5/forecast?lat=${place.lat}&lon=${place.lon}&appid=${import.meta.env.VITE_OPENWEATHER_API_KEY}&units=metric&lang=${language}`
    )
      .then((response) => response.json())
      .then((json) => {
        const closest = closestForecast(json?.list ?? [], date);
        if (closest) setForecast(closest);
      });
  }, [place, date, i18n.resolvedLanguage]);

  if (!forecast) return null;

  const [weather] = forecast.weather;
  return (
    <InfoRow
      icon={WEATHER_ICONS[weather.icon] ?? Cloud}
      title={`${Number(forecast.main.temp).toFixed(0)}°C · ${Number(forecast.wind.speed).toFixed(0)} km/h`}
      subtitle={weather.description}
    />
  );
};

/** The forecast nearest to the date, if it is at most a day away. */
const closestForecast = (forecasts: Forecast[], date: Date) => {
  const timeOf = (forecast: Forecast) => new Date(forecast.dt * 1000);
  const closestTime = closestTo(date, forecasts.map(timeOf));
  if (!closestTime || Math.abs(differenceInCalendarDays(closestTime, date)) > 1) return undefined;
  return forecasts.find((forecast) => timeOf(forecast).getTime() === closestTime.getTime());
};

/** OpenWeather's icon codes; "d" is day, "n" is night. */
const WEATHER_ICONS: Record<string, LucideIcon> = {
  '01d': Sun,
  '01n': Moon,
  '02d': CloudSun,
  '02n': CloudMoon,
  '03d': Cloud,
  '03n': Cloud,
  '04d': Cloud,
  '04n': Cloud,
  '09d': CloudRain,
  '09n': CloudRain,
  '10d': CloudRain,
  '10n': CloudRain,
  '11d': CloudLightning,
  '11n': CloudLightning,
  '13d': CloudSnow,
  '13n': CloudSnow,
  '50d': CloudFog,
  '50n': CloudFog,
};
