import React, { useCallback, useEffect, useState } from 'react';
import {
  CloudFog,
  CloudRain,
  CloudSun,
  Crosshair,
  Droplets,
  Leaf,
  MapPin,
  Moon,
  RefreshCw,
  ShieldAlert,
  Sun,
  Wind,
} from 'lucide-react';
import { FloatingMotionWindow } from './AnimatedWords.tsx';
import type { SpiritualRegionId } from '../data/spiritualEmotionalStories.ts';
import type { UserProfile } from '../types/grow-life.ts';
import { requestLocationPermissionAndCoords } from '../utils/nativeAndroidBridge.ts';

interface WeatherAqiData {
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
  aqiCategory:
    | 'Good'
    | 'Moderate'
    | 'Sensitive Groups'
    | 'Unhealthy'
    | 'Very Unhealthy'
    | 'Hazardous';
  careAdvisory: string;
  updatedAt: string;
  source: 'open-meteo' | 'fallback';
}

interface LocationPreset {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

const REGION_DEFAULT_HUBS: Record<SpiritualRegionId, LocationPreset> = {
  north: { id: 'delhi', label: 'New Delhi, NCR', lat: 28.6139, lng: 77.209 },
  south: { id: 'bengaluru', label: 'Bengaluru, Karnataka', lat: 12.9716, lng: 77.5946 },
  west: { id: 'mumbai', label: 'Mumbai, Maharashtra', lat: 19.076, lng: 72.8777 },
  east: { id: 'kolkata', label: 'Kolkata, West Bengal', lat: 22.5726, lng: 88.3639 },
  universal: { id: 'hyderabad', label: 'Hyderabad, Telangana', lat: 17.385, lng: 78.4867 },
};

const QUICK_CITY_PRESETS: LocationPreset[] = [
  { id: 'delhi', label: 'Delhi NCR', lat: 28.6139, lng: 77.209 },
  { id: 'bengaluru', label: 'Bengaluru', lat: 12.9716, lng: 77.5946 },
  { id: 'mumbai', label: 'Mumbai', lat: 19.076, lng: 72.8777 },
  { id: 'jaipur', label: 'Jaipur', lat: 26.9124, lng: 75.7873 },
];

function getAqiBadgeStyle(category: WeatherAqiData['aqiCategory']): {
  badgeClass: string;
  dotClass: string;
  barWidthPct: number;
} {
  switch (category) {
    case 'Good':
      return {
        badgeClass:
          'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200',
        dotClass: 'bg-emerald-600',
        barWidthPct: 22,
      };
    case 'Moderate':
      return {
        badgeClass:
          'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/55 text-amber-900 dark:text-amber-200',
        dotClass: 'bg-amber-500',
        barWidthPct: 44,
      };
    case 'Sensitive Groups':
      return {
        badgeClass:
          'border-orange-300 dark:border-orange-700 bg-orange-50 dark:bg-orange-950/55 text-orange-900 dark:text-orange-200',
        dotClass: 'bg-orange-500',
        barWidthPct: 64,
      };
    case 'Unhealthy':
    case 'Very Unhealthy':
    case 'Hazardous':
      return {
        badgeClass:
          'border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/55 text-rose-900 dark:text-rose-200',
        dotClass: 'bg-rose-600',
        barWidthPct: 88,
      };
  }
}

function WeatherConditionIcon({ code, isDay }: { code: number; isDay: boolean }) {
  if (code >= 61) {
    return <CloudRain className="w-6 h-6 text-sky-700 dark:text-sky-300" aria-hidden="true" />;
  }
  if (code === 45 || code === 48) {
    return <CloudFog className="w-6 h-6 text-slate-600 dark:text-slate-300" aria-hidden="true" />;
  }
  if (code === 2 || code === 3) {
    return <CloudSun className="w-6 h-6 text-amber-600 dark:text-amber-300" aria-hidden="true" />;
  }
  if (!isDay) {
    return <Moon className="w-6 h-6 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />;
  }
  return <Sun className="w-6 h-6 text-amber-600 dark:text-amber-300" aria-hidden="true" />;
}

interface LocationWeatherAqiWidgetProps {
  currentUser: UserProfile | null;
  region: SpiritualRegionId;
}

export const LocationWeatherAqiWidget: React.FC<LocationWeatherAqiWidgetProps> = ({
  currentUser,
  region,
}) => {
  const defaultHub = REGION_DEFAULT_HUBS[region] || REGION_DEFAULT_HUBS.south;
  const initialCoords = currentUser?.coords
    ? {
        lat: currentUser.coords.lat,
        lng: currentUser.coords.lng,
        label: currentUser.address || defaultHub.label,
        isGps: false,
      }
    : {
        lat: defaultHub.lat,
        lng: defaultHub.lng,
        label: defaultHub.label,
        isGps: false,
      };

  const [coords, setCoords] = useState(initialCoords);
  const [data, setData] = useState<WeatherAqiData | null>(null);
  const [loading, setLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [manualOverride, setManualOverride] = useState(false);

  // Sync to regional default hub when region changes unless user pinned GPS or chose a city manually
  useEffect(() => {
    if (manualOverride || coords.isGps) return;
    const hub = REGION_DEFAULT_HUBS[region] || REGION_DEFAULT_HUBS.south;
    setCoords({ lat: hub.lat, lng: hub.lng, label: hub.label, isGps: false });
  }, [region, manualOverride, coords.isGps]);

  const fetchWeatherAqi = useCallback(async (target: typeof coords) => {
    setLoading(true);
    setErrorNote(null);
    try {
      const qs = new URLSearchParams({
        lat: String(target.lat),
        lng: String(target.lng),
        label: target.label,
      });
      const res = await fetch(`/api/environment/weather-aqi?${qs.toString()}`);
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Weather & AQI unavailable (${res.status})`);
      }
      const payload = (await res.json()) as WeatherAqiData;
      setData(payload);
    } catch (err) {
      setErrorNote(
        err instanceof Error ? err.message : 'Unable to refresh live weather and AQI right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchWeatherAqi(coords);
  }, [coords, fetchWeatherAqi]);

  const handleUseMyGps = async () => {
    setGpsLoading(true);
    setErrorNote(null);
    try {
      const result = await requestLocationPermissionAndCoords();
      if (!result.ok || typeof result.lat !== 'number' || typeof result.lng !== 'number') {
        setErrorNote(result.error || 'Could not detect GPS location.');
        return;
      }
      setManualOverride(true);
      setCoords({
        lat: result.lat,
        lng: result.lng,
        label: 'Your Live GPS Location',
        isGps: true,
      });
    } finally {
      setGpsLoading(false);
    }
  };

  const aqiMeta = data ? getAqiBadgeStyle(data.aqiCategory) : null;

  return (
    <FloatingMotionWindow
      amplitudePx={3}
      durationSec={7.0}
      ariaLabel="Live location weather update and AQI index"
      className="relative overflow-hidden rounded-2xl border border-[#C6D6CD] dark:border-slate-600 bg-white dark:bg-slate-900 shadow-sm p-4 space-y-3"
    >
      {/* Top Location & GPS Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-sky-700 text-white shrink-0">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {data?.locationLabel || coords.label}
              {coords.isGps ? ' · Live GPS' : ''}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums truncate">
              {coords.lat.toFixed(2)}°N, {coords.lng.toFixed(2)}°E
              {data?.updatedAt
                ? ` · Updated ${new Date(data.updatedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={gpsLoading}
            onClick={() => void handleUseMyGps()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-700 hover:bg-sky-800 px-3 py-1.5 text-[11px] font-semibold text-white min-h-[36px] whitespace-nowrap disabled:opacity-60 grow-life-press"
          >
            <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            {gpsLoading ? 'Locating…' : 'Use My GPS'}
          </button>

          <button
            type="button"
            disabled={loading}
            aria-label="Refresh live weather and AQI"
            onClick={() => void fetchWeatherAqi(coords)}
            className="inline-flex items-center justify-center rounded-xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-slate-700 dark:text-slate-200 hover:bg-[#F7FAF8] dark:hover:bg-slate-700 min-h-[36px] min-w-[36px] disabled:opacity-50 grow-life-press"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Quick City Switcher */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {QUICK_CITY_PRESETS.map((city) => {
          const active =
            Math.abs(coords.lat - city.lat) < 0.05 && Math.abs(coords.lng - city.lng) < 0.05;
          return (
            <button
              key={city.id}
              type="button"
              onClick={() => {
                setManualOverride(true);
                setCoords({ lat: city.lat, lng: city.lng, label: city.label, isGps: false });
              }}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 min-h-[30px] transition-colors grow-life-press ${
                active
                  ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  : 'border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-[#F7FAF8]'
              }`}
            >
              {city.label}
            </button>
          );
        })}
      </div>

      {errorNote && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50/90 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-950 dark:text-amber-200 flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorNote}</span>
        </div>
      )}

      {/* Dual Floating Sub-Windows: Weather Update + AQI Index */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Floating Weather Card */}
        <FloatingMotionWindow
          amplitudePx={3}
          durationSec={5.1}
          className="rounded-2xl border border-[#C6D6CD] dark:border-slate-600 bg-[#F9FBFA] dark:bg-slate-800/90 p-3.5 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Weather Update
              </p>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {data ? `${Math.round(data.tempC)}°C` : loading ? '…' : '--°C'}
                </span>
                {data && (
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Feels {Math.round(data.feelsLikeC)}°C
                  </span>
                )}
              </div>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-950/60 shrink-0">
              <WeatherConditionIcon
                code={data?.weatherCode ?? 1}
                isDay={data?.isDay ?? true}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-200 border-t border-slate-100 dark:border-slate-800 pt-2">
            <span className="font-semibold">{data?.conditionLabel || 'Fetching sky…'}</span>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Droplets className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              {data ? `${data.humidityPct}%` : '--%'}
            </span>
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Wind className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              {data ? `${data.windKmh} km/h` : '-- km/h'}
            </span>
          </div>
        </FloatingMotionWindow>

        {/* Floating AQI Index Card */}
        <FloatingMotionWindow
          amplitudePx={3}
          durationSec={5.8}
          delaySec={0.4}
          className="rounded-2xl border border-[#C6D6CD] dark:border-slate-600 bg-[#F9FBFA] dark:bg-slate-800/90 p-3.5 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Air Quality (US AQI)
              </p>
              <div className="mt-0.5 flex items-baseline gap-2">
                <span className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {data ? data.usAqi : loading ? '…' : '--'}
                </span>
                {data && aqiMeta && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-bold ${aqiMeta.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${aqiMeta.dotClass}`} />
                    {data.aqiCategory}
                  </span>
                )}
              </div>
            </div>

            <div className="text-right font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
              <div>PM2.5: {data ? `${data.pm25}` : '--'}</div>
              <div>PM10: {data ? `${data.pm10}` : '--'}</div>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-2">
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-600 transition-all duration-500"
                style={{ width: `${aqiMeta?.barWidthPct ?? 25}%` }}
              />
            </div>
            <p className="text-[11px] leading-snug text-slate-700 dark:text-slate-200 flex items-start gap-1.5">
              <Leaf className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{data?.careAdvisory || 'Resolving local air quality health guidance…'}</span>
            </p>
          </div>
        </FloatingMotionWindow>
      </div>
    </FloatingMotionWindow>
  );
};
