import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  CloudRain,
  Eye,
  EyeOff,
  Flame,
  HeartPulse,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Sun,
  Video,
  Wind,
  X,
} from 'lucide-react';
import {
  CITY_CLIMATE_PROFILES,
  getActiveSeasonLabel,
  getCityProfile,
  getSeasonalHealthAlerts,
  loadDismissedSeasonalAlertIds,
  loadSavedSeasonalCity,
  saveDismissedSeasonalAlertIds,
  saveSeasonalCity,
  type IndianCityId,
  type SeasonalHealthAlert,
  type SeasonalLensId,
} from '../data/seasonalHealthAlerts.ts';
import type { ServiceCategoryId } from '../types/grow-life.ts';
import {
  DISCOVERY_FALLBACK_IMAGES,
  SERVICE_BUTTON_GRADIENTS,
  SERVICE_FALLBACK_GRADIENTS,
} from './overview/overviewConstants.tsx';
import { MotionServiceCard, MotionServiceGrid } from './MotionCard.tsx';

interface SeasonalHealthAlertsStripProps {
  userAddress?: string | null;
  onBookService: (serviceId: ServiceCategoryId) => void;
  onOpenVideoConsult?: () => void;
}

const LENS_OPTIONS: Array<{ id: SeasonalLensId; label: string }> = [
  { id: 'now', label: 'Right Now' },
  { id: 'monsoon', label: 'Monsoon' },
  { id: 'summer', label: 'Summer' },
  { id: 'winter', label: 'Winter AQI' },
  { id: 'festival', label: 'Festivals' },
];

const ALERT_BADGE_STYLES: Record<SeasonalHealthAlert['iconKey'], string> = {
  aqi: 'bg-sky-700 text-white shadow-sky-700/20',
  smoke: 'bg-amber-700 text-white shadow-amber-700/20',
  rain: 'bg-teal-700 text-white shadow-teal-700/20',
  sun: 'bg-amber-600 text-white shadow-amber-600/20',
  sparkle: 'bg-rose-700 text-white shadow-rose-700/20',
  shield: 'bg-emerald-800 text-white shadow-emerald-800/20',
  heart: 'bg-emerald-700 text-white shadow-emerald-700/20',
};

const SEASONAL_HIDDEN_STORAGE_KEY = 'grow_life_seasonal_alerts_hidden_v1';

function loadSeasonalStripHidden(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SEASONAL_HIDDEN_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveSeasonalStripHidden(hidden: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (hidden) {
      window.localStorage.setItem(SEASONAL_HIDDEN_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(SEASONAL_HIDDEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

function resolveAlertImage(alert: SeasonalHealthAlert): string {
  if (alert.id.startsWith('winter-aqi-')) {
    return '/src/assets/images/seasonal_winter_aqi_1798185296327.jpg';
  }
  if (alert.id.startsWith('winter-cold-')) {
    return '/src/assets/images/seasonal_winter_immunity_1798185297225.jpg';
  }
  if (alert.id.startsWith('festival-diwali-')) {
    return '/src/assets/images/seasonal_diwali_smoke_1798185297649.jpg';
  }
  if (alert.id.startsWith('festival-holi-')) {
    return '/src/assets/images/seasonal_holi_colors_1798185297991.jpg';
  }
  if (alert.id.startsWith('monsoon-dengue-')) {
    return '/src/assets/images/seasonal_monsoon_dengue_1798185296400.jpg';
  }
  if (alert.id.startsWith('monsoon-gut-')) {
    return '/src/assets/images/medical_nutrition_healing_1796134548384.jpg';
  }
  if (alert.id.startsWith('summer-heat-')) {
    return '/src/assets/images/seasonal_summer_heat_1798185296385.jpg';
  }
  if (alert.id.startsWith('summer-fatigue-')) {
    return '/src/assets/images/healing_breathing_wellness_1796134548784.jpg';
  }
  return DISCOVERY_FALLBACK_IMAGES[alert.recommendedServiceId];
}

function renderAlertIcon(iconKey: SeasonalHealthAlert['iconKey']) {
  switch (iconKey) {
    case 'aqi':
      return <Wind className="w-4 h-4 text-white shrink-0" aria-hidden="true" />;
    case 'smoke':
      return <Flame className="w-4 h-4 text-white shrink-0" aria-hidden="true" />;
    case 'rain':
      return <CloudRain className="w-4 h-4 text-white shrink-0" aria-hidden="true" />;
    case 'sun':
      return <Sun className="w-4 h-4 text-white shrink-0" aria-hidden="true" />;
    case 'sparkle':
      return <Sparkles className="w-4 h-4 text-white shrink-0" aria-hidden="true" />;
    case 'shield':
      return <ShieldCheck className="w-4 h-4 text-white shrink-0" aria-hidden="true" />;
    default:
      return <HeartPulse className="w-4 h-4 text-white shrink-0" aria-hidden="true" />;
  }
}

function severityOverlayLabel(severity: SeasonalHealthAlert['severity']): string {
  if (severity === 'active') return 'Active Now';
  if (severity === 'watch') return 'Watch';
  return 'Advisory';
}

function severityOverlayClass(severity: SeasonalHealthAlert['severity']): string {
  if (severity === 'active') return 'text-emerald-200';
  if (severity === 'watch') return 'text-amber-200';
  return 'text-white/90';
}

function severityKickerClass(severity: SeasonalHealthAlert['severity']): string {
  if (severity === 'active') return 'text-emerald-700 dark:text-emerald-400 font-semibold';
  if (severity === 'watch') return 'text-amber-700 dark:text-amber-400 font-semibold';
  return 'text-slate-600 dark:text-slate-300 font-semibold';
}

export const SeasonalHealthAlertsStrip: React.FC<SeasonalHealthAlertsStripProps> = ({
  userAddress,
  onBookService,
  onOpenVideoConsult,
}) => {
  const [cityId, setCityId] = useState<IndianCityId>(() => loadSavedSeasonalCity(userAddress));
  const [lens, setLens] = useState<SeasonalLensId>('now');
  const [dismissedIds, setDismissedIds] = useState<string[]>(() => loadDismissedSeasonalAlertIds());
  const [expandedTipsId, setExpandedTipsId] = useState<string | null>(null);
  const [checkedTips, setCheckedTips] = useState<Record<string, boolean>>({});
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});
  const [isSectionHidden, setIsSectionHidden] = useState<boolean>(() => loadSeasonalStripHidden());

  const cityProfile = useMemo(() => getCityProfile(cityId), [cityId]);
  const activeSeasonLabel = useMemo(() => getActiveSeasonLabel(), []);
  const rawAlerts = useMemo(() => getSeasonalHealthAlerts(cityId, lens), [cityId, lens]);
  const visibleAlerts = useMemo(
    () => rawAlerts.filter((a) => !dismissedIds.includes(a.id)),
    [dismissedIds, rawAlerts],
  );
  const hiddenCount = rawAlerts.length - visibleAlerts.length;

  const handleCityChange = (nextCity: IndianCityId) => {
    setCityId(nextCity);
    saveSeasonalCity(nextCity);
  };

  const handleDismiss = (id: string) => {
    const next = Array.from(new Set([...dismissedIds, id]));
    setDismissedIds(next);
    saveDismissedSeasonalAlertIds(next);
  };

  const handleRestoreAll = () => {
    const idsInLens = new Set(rawAlerts.map((a) => a.id));
    const next = dismissedIds.filter((id) => !idsInLens.has(id));
    setDismissedIds(next);
    saveDismissedSeasonalAlertIds(next);
  };

  const toggleTipCheck = (key: string) => {
    setCheckedTips((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const markImgFailed = (id: string) => {
    setImgFailed((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const handleToggleSectionHidden = (hidden: boolean) => {
    setIsSectionHidden(hidden);
    saveSeasonalStripHidden(hidden);
  };

  if (isSectionHidden) {
    return (
      <section
        aria-label="Festival and seasonal health alerts"
        data-testid="seasonal-health-alerts-strip"
        className="rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex items-center justify-between gap-3 shadow-2xs"
      >
        <div className="flex items-center gap-2 min-w-0">
          <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              Festival &amp; Seasonal Health Alerts
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {cityProfile.label} · {activeSeasonLabel} · Hidden
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="seasonal-show-section-btn"
          aria-label="Show seasonal health alerts"
          onClick={() => handleToggleSectionHidden(false)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-[#EAF1EC] dark:bg-slate-800 hover:bg-emerald-100/70 dark:hover:bg-slate-700 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-300 shrink-0 min-h-[38px] grow-life-press"
        >
          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
          Show
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label="Festival and seasonal health alerts"
      data-testid="seasonal-health-alerts-strip"
      className="space-y-4"
    >
      {/* Section Header matching Home Care Services */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{cityProfile.label} · {activeSeasonLabel}</span>
          </div>
          <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
            Festival &amp; Seasonal Health Alerts
          </h2>
          <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
            Actionable local advisories only—tap any card for preventive tips or a home checkup slot
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px] shadow-2xs">
            <span className="sr-only">Select your city</span>
            <MapPin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <select
              aria-label="Select city for seasonal health alerts"
              data-testid="seasonal-city-select"
              value={cityId}
              onChange={(e) => handleCityChange(e.target.value as IndianCityId)}
              className="bg-transparent text-xs font-semibold text-slate-900 dark:text-white focus:outline-none cursor-pointer"
            >
              {CITY_CLIMATE_PROFILES.map((c) => (
                <option key={c.id} value={c.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">
                  {c.label}
                </option>
              ))}
            </select>
          </label>

          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={handleRestoreAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px] shadow-2xs grow-life-press"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Show {hiddenCount} hidden
            </button>
          )}

          <button
            type="button"
            data-testid="seasonal-hide-section-btn"
            aria-label="Hide seasonal health alerts"
            onClick={() => handleToggleSectionHidden(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 min-h-[40px] shadow-2xs grow-life-press"
          >
            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            Hide
          </button>
        </div>
      </div>

      {/* Segmented Season Filter Rail matching Home Care Services */}
      <div
        role="group"
        aria-label="Filter seasonal alerts"
        className="inline-flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-[#EAF1EC] dark:bg-slate-800/80 p-1"
      >
        {LENS_OPTIONS.map((opt) => {
          const active = lens === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              onClick={() => setLens(opt.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[40px] transition-[transform,background-color,color] duration-150 grow-life-press ${
                active
                  ? 'bg-white text-emerald-900 shadow-xs dark:bg-slate-900 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Alert Cards styled identically to Home Care Services Cards */}
      {visibleAlerts.length === 0 ? (
        <div className="rounded-3xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-2.5 grow-life-bento-card">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            All alerts for this view are dismissed.
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Restore advisories anytime for {cityProfile.label}.
          </p>
          <button
            type="button"
            onClick={handleRestoreAll}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-700 to-emerald-800 hover:brightness-105 px-4 py-2.5 text-xs font-semibold text-white shadow-sm min-h-[42px] grow-life-press"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Restore {cityProfile.label} Alerts
          </button>
        </div>
      ) : (
        <MotionServiceGrid
          key={`seasonal-grid-${cityId}-${lens}`}
          staggerInterval={0.06}
          delayChildren={0.03}
          className={`grid grid-cols-1 gap-5 md:grid-cols-2 ${
            visibleAlerts.length >= 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-2'
          }`}
        >
          {visibleAlerts.map((alert) => {
            const tipsOpen = expandedTipsId === alert.id;
            const imageUrl = resolveAlertImage(alert);
            const badgeStyle = ALERT_BADGE_STYLES[alert.iconKey];
            const buttonGradient = SERVICE_BUTTON_GRADIENTS[alert.recommendedServiceId];
            const fallbackGradient = SERVICE_FALLBACK_GRADIENTS[alert.recommendedServiceId];

            return (
              <MotionServiceCard
                key={alert.id}
                className="group flex flex-col justify-between rounded-3xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grow-life-bento-card grow-life-service-card"
              >
                <div>
                  {/* Photo Hero Header matching Services Card */}
                  <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    {!imgFailed[alert.id] ? (
                      <>
                        <img
                          src={imageUrl}
                          alt={alert.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => markImgFailed(alert.id)}
                          className="h-full w-full object-cover grow-life-media-zoom"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/80 via-slate-950/30 to-transparent transition-opacity duration-300 group-hover:from-slate-950/85"
                        />
                        <div aria-hidden="true" className="grow-life-media-sheen" />
                        <div className="pointer-events-none absolute inset-x-3.5 bottom-3 flex items-end justify-between gap-2 text-white">
                          <span className="text-[11px] font-medium tracking-tight text-white/95 truncate drop-shadow-xs">
                            {alert.categoryLabel}
                          </span>
                          <span
                            className={`font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${severityOverlayClass(alert.severity)}`}
                          >
                            {severityOverlayLabel(alert.severity)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div
                        className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br ${fallbackGradient} px-4 text-center text-white`}
                      >
                        <span
                          className={`flex h-11 w-11 items-center justify-center rounded-2xl ring-2 ring-white/30 ${badgeStyle}`}
                          aria-hidden="true"
                        >
                          {renderAlertIcon(alert.iconKey)}
                        </span>
                        <span className="text-xs font-bold tracking-tight">{alert.title}</span>
                      </div>
                    )}

                    {/* Floating Top-Left Icon Badge */}
                    <span
                      className={`absolute top-3 left-3 flex h-9 w-9 items-center justify-center rounded-xl shadow-md ring-2 ring-white/85 transition-transform duration-200 ease-out group-hover:scale-110 group-hover:-translate-y-0.5 ${badgeStyle}`}
                      aria-hidden="true"
                    >
                      {renderAlertIcon(alert.iconKey)}
                    </span>

                    {/* Subtle Top-Right Dismiss Action */}
                    <button
                      type="button"
                      aria-label={`Dismiss ${alert.title}`}
                      onClick={() => handleDismiss(alert.id)}
                      className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-xl bg-slate-950/45 text-white backdrop-blur-xs transition-colors hover:bg-slate-950/75"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Card Body matching Services Card */}
                  <div className="p-5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span className="truncate">{cityProfile.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`whitespace-nowrap ${severityKickerClass(alert.severity)}`}>
                        {severityOverlayLabel(alert.severity)}
                      </span>
                    </div>

                    <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-white group-hover:text-emerald-800 dark:group-hover:text-emerald-300 transition-colors">
                      {alert.title}
                    </h3>

                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                      {alert.localReason}
                    </p>

                    {!tipsOpen && (
                      <p className="mt-2.5 text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                        {alert.preventiveTips[0]}
                      </p>
                    )}

                    <button
                      type="button"
                      aria-expanded={tipsOpen}
                      onClick={() => setExpandedTipsId(tipsOpen ? null : alert.id)}
                      className="mt-3 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      {tipsOpen ? 'Hide preventive tips' : '3 quick preventive tips →'}
                    </button>

                    {tipsOpen && (
                      <ul className="mt-2.5 space-y-1.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                        {alert.preventiveTips.map((tip, idx) => {
                          const tipKey = `${alert.id}-${idx}`;
                          const done = Boolean(checkedTips[tipKey]);
                          return (
                            <li key={tipKey}>
                              <button
                                type="button"
                                onClick={() => toggleTipCheck(tipKey)}
                                className="w-full flex items-start gap-2 text-left text-xs text-slate-700 dark:text-slate-200 py-0.5"
                              >
                                <span
                                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                    done
                                      ? 'border-emerald-700 bg-emerald-700 text-white'
                                      : 'border-slate-300 dark:border-slate-600'
                                  }`}
                                >
                                  {done && <Check className="w-2.5 h-2.5" aria-hidden="true" />}
                                </span>
                                <span className={done ? 'line-through opacity-65' : ''}>{tip}</span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Footer matching Services Card (#F9FBFA tinted footer bar) */}
                <div className="border-t border-slate-100 dark:border-slate-800 px-5 py-4 bg-[#F9FBFA] dark:bg-slate-800/70 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 min-w-0">
                    <CalendarClock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="truncate font-medium">{alert.slotHint}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onBookService(alert.recommendedServiceId)}
                      className={`flex-1 inline-flex items-center justify-center rounded-xl bg-gradient-to-r ${buttonGradient} px-4 py-2.5 text-xs font-semibold text-white hover:brightness-105 shadow-sm transition-[transform,filter] duration-150 min-h-[44px] whitespace-nowrap grow-life-press`}
                    >
                      {alert.ctaLabel}
                    </button>
                    {alert.showVideoOption && onOpenVideoConsult && (
                      <button
                        type="button"
                        onClick={onOpenVideoConsult}
                        aria-label={`Video consult for ${alert.title}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-emerald-50/70 dark:hover:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap min-h-[44px] transition-colors grow-life-press"
                      >
                        <Video className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                        Video
                      </button>
                    )}
                  </div>
                </div>
              </MotionServiceCard>
            );
          })}
        </MotionServiceGrid>
      )}
    </section>
  );
};

