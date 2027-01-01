import type express from 'express';

export interface WeatherAqiResponse {
  lat: number;
  lng: number;
  locationLabel: string;
  tempC: number;
  feelsLikeC: number;
  humidityPct: number;
  windKmh: number;
  weatherCode: number;
  conditionLabel: string;
  isDay: boolean;
  usAqi: number;
  pm25: number;
  pm10: number;
  ozone: number | null;
  aqiCategory: 'Good' | 'Moderate' | 'Sensitive Groups' | 'Unhealthy' | 'Very Unhealthy' | 'Hazardous';
  careAdvisory: string;
  updatedAt: string;
  source: 'open-meteo' | 'fallback';
}

interface CacheEntry {
  expiresAt: number;
  data: WeatherAqiResponse;
}

const WEATHER_AQI_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 5 * 60 * 1000;

const KNOWN_CITY_HUBS: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'New Delhi, NCR', lat: 28.6139, lng: 77.209 },
  { name: 'Gurugram, Haryana', lat: 28.4595, lng: 77.0266 },
  { name: 'Rohtak, Haryana', lat: 28.8955, lng: 76.6066 },
  { name: 'Bengaluru, Karnataka', lat: 12.9716, lng: 77.5946 },
  { name: 'Mumbai, Maharashtra', lat: 19.076, lng: 72.8777 },
  { name: 'Pune, Maharashtra', lat: 18.5204, lng: 73.8567 },
  { name: 'Chennai, Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  { name: 'Hyderabad, Telangana', lat: 17.385, lng: 78.4867 },
  { name: 'Kolkata, West Bengal', lat: 22.5726, lng: 88.3639 },
  { name: 'Jaipur, Rajasthan', lat: 26.9124, lng: 75.7873 },
  { name: 'Chandigarh', lat: 30.7333, lng: 76.7794 },
  { name: 'Kochi, Kerala', lat: 9.9312, lng: 76.2673 },
];

function resolveNearestCityLabel(lat: number, lng: number, explicitLabel?: string): string {
  const trimmed = explicitLabel?.trim();
  if (trimmed && trimmed.length >= 2 && trimmed.length <= 64) {
    return trimmed;
  }

  let bestCity: string | null = null;
  let bestDistSq = Number.POSITIVE_INFINITY;
  for (const hub of KNOWN_CITY_HUBS) {
    const dLat = lat - hub.lat;
    const dLng = lng - hub.lng;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestCity = hub.name;
    }
  }

  // Within ~85 km of a regional hub
  if (bestCity && bestDistSq <= 0.65) {
    return bestCity;
  }
  return `GPS ${lat.toFixed(2)}°, ${lng.toFixed(2)}°`;
}

function mapWmoWeatherLabel(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code === 1) return 'Mainly Clear';
  if (code === 2) return 'Partly Cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Misty Fog';
  if (code >= 51 && code <= 55) return 'Light Drizzle';
  if (code >= 56 && code <= 57) return 'Freezing Drizzle';
  if (code >= 61 && code <= 65) return 'Rain Showers';
  if (code >= 66 && code <= 67) return 'Chilly Rain';
  if (code >= 71 && code <= 77) return 'Snowfall';
  if (code >= 80 && code <= 82) return 'Passing Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Pleasant Sky';
}

function classifyUsAqi(aqi: number): WeatherAqiResponse['aqiCategory'] {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'Sensitive Groups';
  if (aqi <= 200) return 'Unhealthy';
  if (aqi <= 300) return 'Very Unhealthy';
  return 'Hazardous';
}

function buildCareAdvisory(usAqi: number, tempC: number, weatherCode: number): string {
  const aqiPart =
    usAqi <= 50
      ? 'Clean breathable air — open windows briefly and enjoy a gentle morning walk.'
      : usAqi <= 100
        ? 'Moderate air — sensitive elders should keep midday outdoor exertion gentle.'
        : usAqi <= 150
          ? 'Elevated particulates — keep elders indoors, practice calm indoor pranayama.'
          : usAqi <= 200
            ? 'Poor outdoor air — use an N95 mask outdoors; home doctor visits recommended.'
            : 'Hazardous air — keep windows sealed, run purifier, choose doorstep care only.';

  if (weatherCode >= 61) {
    return `${aqiPart} Wet weather outside — doorstep visits prevent travel strain.`;
  }
  if (tempC >= 36) {
    return `${aqiPart} High heat (${Math.round(tempC)}°C) — stay hydrated with ORS/water.`;
  }
  if (tempC <= 11) {
    return `${aqiPart} Cool air (${Math.round(tempC)}°C) — keep joints warm before mobility.`;
  }
  return aqiPart;
}

export function registerEnvironmentRoutes(app: express.Express): void {
  app.get('/api/environment/weather-aqi', async (req, res) => {
    const rawLat = Number(req.query.lat);
    const rawLng = Number(req.query.lng);
    const rawLabel = typeof req.query.label === 'string' ? req.query.label : undefined;

    if (
      !Number.isFinite(rawLat) ||
      !Number.isFinite(rawLng) ||
      rawLat < -90 ||
      rawLat > 90 ||
      rawLng < -180 ||
      rawLng > 180
    ) {
      res.status(400).json({
        error: 'Valid numeric lat (-90..90) and lng (-180..180) query parameters are required.',
      });
      return;
    }

    const lat = Number(rawLat.toFixed(4));
    const lng = Number(rawLng.toFixed(4));
    const locationLabel = resolveNearestCityLabel(lat, lng, rawLabel);
    const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    const now = Date.now();
    const cached = WEATHER_AQI_CACHE.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.json({
        ...cached.data,
        locationLabel,
      });
      return;
    }

    try {
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lng))}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&timezone=auto`;
      const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lng))}&current=us_aqi,pm2_5,pm10,ozone&timezone=auto`;

      const [weatherRes, aqiRes] = await Promise.all([
        fetch(weatherUrl, { signal: AbortSignal.timeout(4500) }),
        fetch(aqiUrl, { signal: AbortSignal.timeout(4500) }),
      ]);

      if (!weatherRes.ok || !aqiRes.ok) {
        throw new Error(
          `Upstream weather/AQI error (weather=${weatherRes.status}, aqi=${aqiRes.status})`,
        );
      }

      const weatherJson = (await weatherRes.json()) as {
        current?: {
          temperature_2m?: number;
          apparent_temperature?: number;
          relative_humidity_2m?: number;
          wind_speed_10m?: number;
          weather_code?: number;
          is_day?: number;
          time?: string;
        };
      };

      const aqiJson = (await aqiRes.json()) as {
        current?: {
          us_aqi?: number;
          pm2_5?: number;
          pm10?: number;
          ozone?: number;
          time?: string;
        };
      };

      const tempC = Number((weatherJson.current?.temperature_2m ?? 26).toFixed(1));
      const feelsLikeC = Number((weatherJson.current?.apparent_temperature ?? tempC).toFixed(1));
      const humidityPct = Math.round(weatherJson.current?.relative_humidity_2m ?? 54);
      const windKmh = Math.round(weatherJson.current?.wind_speed_10m ?? 9);
      const weatherCode = Math.round(weatherJson.current?.weather_code ?? 1);
      const isDay = (weatherJson.current?.is_day ?? 1) === 1;

      const usAqi = Math.max(0, Math.round(aqiJson.current?.us_aqi ?? 62));
      const pm25 = Number((aqiJson.current?.pm2_5 ?? 16.4).toFixed(1));
      const pm10 = Number((aqiJson.current?.pm10 ?? 31.2).toFixed(1));
      const ozone =
        typeof aqiJson.current?.ozone === 'number'
          ? Number(aqiJson.current.ozone.toFixed(1))
          : null;

      const payload: WeatherAqiResponse = {
        lat,
        lng,
        locationLabel,
        tempC,
        feelsLikeC,
        humidityPct,
        windKmh,
        weatherCode,
        conditionLabel: mapWmoWeatherLabel(weatherCode),
        isDay,
        usAqi,
        pm25,
        pm10,
        ozone,
        aqiCategory: classifyUsAqi(usAqi),
        careAdvisory: buildCareAdvisory(usAqi, tempC, weatherCode),
        updatedAt: new Date().toISOString(),
        source: 'open-meteo',
      };

      WEATHER_AQI_CACHE.set(cacheKey, {
        expiresAt: now + CACHE_TTL_MS,
        data: payload,
      });

      res.json(payload);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Unable to reach live weather & AQI service: ${err.message}`
            : 'Unable to reach live weather & AQI service.',
      });
    }
  });
}
