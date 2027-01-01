import type { ServiceCategoryId } from '../types/grow-life.ts';

export type IndianCityId =
  | 'bengaluru'
  | 'delhi-ncr'
  | 'mumbai'
  | 'hyderabad'
  | 'chennai'
  | 'kolkata'
  | 'pune'
  | 'jaipur'
  | 'lucknow'
  | 'ahmedabad';

export type SeasonalLensId = 'now' | 'monsoon' | 'summer' | 'winter' | 'festival';

export type SeasonalAlertSeverity = 'active' | 'watch' | 'advisory';

export interface CityClimateProfile {
  id: IndianCityId;
  label: string;
  regionTag: string;
  aliases: string[];
  monsoonNote: string;
  summerNote: string;
  winterNote: string;
  diwaliNote: string;
  holiNote: string;
}

export interface SeasonalHealthAlert {
  id: string;
  cityId: IndianCityId;
  lens: Exclude<SeasonalLensId, 'now'>;
  categoryLabel: string;
  title: string;
  localReason: string;
  severity: SeasonalAlertSeverity;
  preventiveTips: string[];
  recommendedServiceId: ServiceCategoryId;
  ctaLabel: string;
  slotHint: string;
  showVideoOption: boolean;
  iconKey: 'aqi' | 'smoke' | 'rain' | 'sun' | 'sparkle' | 'heart' | 'shield';
  priorityScore: number;
}

export const CITY_CLIMATE_PROFILES: CityClimateProfile[] = [
  {
    id: 'bengaluru',
    label: 'Bengaluru',
    regionTag: 'Deccan Plateau',
    aliases: ['bengaluru', 'bangalore', 'indiranagar', 'koramangala', 'whitefield', 'jayanagar', 'hsr'],
    monsoonNote: 'Evening showers and stagnant balcony water can spike dengue and viral fever cases across low-lying pockets.',
    summerNote: 'Strong afternoon UV and warm dry spells increase dehydration, fatigue, and headache complaints.',
    winterNote: 'Cool misty mornings and urban dust trigger allergic rhinitis, sinus congestion, and asthma flare-ups.',
    diwaliNote: 'Firecracker haze settles in sheltered wards overnight—keep inhalers ready and windows shut after dusk.',
    holiNote: 'Dry chemical colors and bright sun can irritate sensitive eyes and dry skin.',
  },
  {
    id: 'delhi-ncr',
    label: 'Delhi NCR',
    regionTag: 'North Plains',
    aliases: ['delhi', 'gurgaon', 'gurugram', 'noida', 'faridabad', 'ghaziabad', 'ncr'],
    monsoonNote: 'Humid post-rain spells accelerate mosquito breeding, dengue, chikungunya, and stomach infections.',
    summerNote: 'Peak dry heatwaves can push afternoon temperatures past 44°C—high risk of heat exhaustion and low electrolytes.',
    winterNote: 'Severe smog and low-wind days push AQI into poor-to-severe zones, affecting lungs, elders, and kids.',
    diwaliNote: 'Heavy post-Diwali smoke sharply raises PM2.5 overnight—avoid morning walks and monitor SpO2 for asthma patients.',
    holiNote: 'Synthetic colors and dry March air trigger skin rashes, eye burns, and mild respiratory irritation.',
  },
  {
    id: 'mumbai',
    label: 'Mumbai',
    regionTag: 'Konkan Coast',
    aliases: ['mumbai', 'thane', 'navi mumbai', 'bandra', 'andheri', 'dadar', 'powai'],
    monsoonNote: 'Heavy coastal rains and waterlogging raise dengue, malaria, leptospirosis, and viral fever risks.',
    summerNote: 'High coastal humidity amplifies heat stress, sweat loss, and sudden blood-pressure dips.',
    winterNote: 'Moderate morning haze and traffic dust irritate throats and worsen allergic coughs.',
    diwaliNote: 'Sea-breeze traps particulate smoke near dusk—limit prolonged outdoor exposure for seniors and kids.',
    holiNote: 'Humid heat with harsh colors can trap pigments on skin and irritate eyes.',
  },
  {
    id: 'hyderabad',
    label: 'Hyderabad',
    regionTag: 'Deccan Plains',
    aliases: ['hyderabad', 'secunderabad', 'gachibowli', 'banjara hills', 'jubilee hills', 'madhapur'],
    monsoonNote: 'Intermittent downpours raise mosquito-borne fevers and waterborne stomach bugs.',
    summerNote: 'Intense inland heat dries air quickly—watch for heat cramps, dizziness, and urine dehydration signs.',
    winterNote: 'Chilly nights and dusty winds aggravate joint stiffness, wheezing, and seasonal cold.',
    diwaliNote: 'Evening cracker smoke raises indoor dust—run air circulation filters and rinse eyes with clean water.',
    holiNote: 'Warm afternoon sun plus synthetic colors increase skin dryness and eye irritation.',
  },
  {
    id: 'chennai',
    label: 'Chennai',
    regionTag: 'Coromandel Coast',
    aliases: ['chennai', 'adyar', 'velachery', 'anna nagar', 't nagar', 'omr'],
    monsoonNote: 'Late-year northeast monsoon brings standing water, dengue spikes, and fungal skin issues.',
    summerNote: 'Sustained humid heat drains salts fast—electrolyte balance and midday indoor rest are essential.',
    winterNote: 'Mild damp mornings and cooler breezes trigger viral colds, sinus trouble, and elder joint aches.',
    diwaliNote: 'Short bursts of heavy smoke linger in dense neighborhoods—keep saline spray and inhalers handy.',
    holiNote: 'Warm coastal glare and dry colors can aggravate sensitive skin and eyes.',
  },
  {
    id: 'kolkata',
    label: 'Kolkata',
    regionTag: 'Bengal Delta',
    aliases: ['kolkata', 'calcutta', 'salt lake', 'howrah', 'new town', 'ballygunge'],
    monsoonNote: 'Warm humid rains heighten dengue, malaria, and waterborne GI infections.',
    summerNote: 'High heat index drains hydration quickly—prioritize ORS, cool liquids, and light home meals.',
    winterNote: 'Dense morning fog traps fine smoke particles, increasing cough, wheeze, and BP fluctuations.',
    diwaliNote: 'Evening Kali Puja/Diwali smoke thickens over damp air—protect children, seniors, and asthma patients.',
    holiNote: 'Humid spring air with chemical colors can trigger skin allergies and eye redness.',
  },
  {
    id: 'pune',
    label: 'Pune',
    regionTag: 'Sahyadri Foothills',
    aliases: ['pune', 'hinjewadi', 'kothrud', 'baner', 'wakad', 'viman nagar'],
    monsoonNote: 'Continuous drizzle increases vector breeding, viral fevers, and knee/joint stiffness.',
    summerNote: 'Afternoon heat spikes raise fatigue, migraine triggers, and dehydration risks.',
    winterNote: 'Crisp chilly mornings and traffic dust irritate sinuses and trigger asthma symptoms.',
    diwaliNote: 'Cool valley air holds cracker haze late into the night—keep bedrooms closed early.',
    holiNote: 'Dry March air makes skin and eyes more prone to color irritation.',
  },
  {
    id: 'jaipur',
    label: 'Jaipur',
    regionTag: 'Aravalli Belt',
    aliases: ['jaipur', 'vaishali nagar', 'malviya nagar', 'mansarovar', 'c scheme'],
    monsoonNote: 'Short intense rain pools water in coolers and terraces, driving seasonal dengue spikes.',
    summerNote: 'Extreme dry heatwaves bring high heatstroke risk—avoid midday errands and keep ORS ready.',
    winterNote: 'Sharp overnight temperature drops raise cold, chest congestion, and senior blood-pressure spikes.',
    diwaliNote: 'Dry dusty air mixes with cracker smoke—limit outdoor stays and keep drinking warm fluids.',
    holiNote: 'Warm dry winds amplify color rashes and eye dryness.',
  },
  {
    id: 'lucknow',
    label: 'Lucknow',
    regionTag: 'Awadh Plains',
    aliases: ['lucknow', 'gomti nagar', 'hazratganj', 'indira nagar', 'alambagh'],
    monsoonNote: 'Humid monsoon air sparks mosquito-borne fevers, dengue, and digestive upsets.',
    summerNote: 'Harsh hot loo winds increase heatstroke, muscle cramps, and sudden weakness.',
    winterNote: 'Cold fog and high evening particulate levels strain lungs and worsen asthma and coughs.',
    diwaliNote: 'Low wind speeds trap thick smoke across neighborhoods overnight—check SpO2 if breathless.',
    holiNote: 'Harsh pigments and bright sun can cause eye irritation and mild skin burns.',
  },
  {
    id: 'ahmedabad',
    label: 'Ahmedabad',
    regionTag: 'Sabarmati Basin',
    aliases: ['ahmedabad', 'gandhinagar', 'navrangpura', 'bopal', 'sg highway', 'satellite'],
    monsoonNote: 'Warm rain puddles accelerate mosquito breeding, dengue, and viral throat infections.',
    summerNote: 'Severe heatwave alerts demand steady hydration, shade, and cooling rest for outdoor workers and seniors.',
    winterNote: 'Dry breezy mornings trigger dust allergies, cracked skin, and mild respiratory irritation.',
    diwaliNote: 'Fine dust combines with cracker smoke—close windows early and protect vulnerable lungs.',
    holiNote: 'Strong sun and synthetic colors can irritate skin and eyes quickly.',
  },
];

export const SEASONAL_CITY_STORAGE_KEY = 'grow_life_seasonal_city_v1';
export const SEASONAL_DISMISSED_STORAGE_KEY = 'grow_life_seasonal_dismissed_v1';

export function getCityProfile(cityId: IndianCityId): CityClimateProfile {
  return CITY_CLIMATE_PROFILES.find((c) => c.id === cityId) || CITY_CLIMATE_PROFILES[0];
}

export function detectUserCity(address?: string | null): IndianCityId {
  if (address && address.trim()) {
    const lower = address.toLowerCase();
    for (const city of CITY_CLIMATE_PROFILES) {
      if (city.aliases.some((alias) => lower.includes(alias))) {
        return city.id;
      }
    }
  }
  return 'bengaluru';
}

export function loadSavedSeasonalCity(fallbackAddress?: string | null): IndianCityId {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(SEASONAL_CITY_STORAGE_KEY);
      if (raw && CITY_CLIMATE_PROFILES.some((c) => c.id === raw)) {
        return raw as IndianCityId;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return detectUserCity(fallbackAddress);
}

export function saveSeasonalCity(cityId: IndianCityId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEASONAL_CITY_STORAGE_KEY, cityId);
  } catch {
    // Ignore storage access errors
  }
}

export function loadDismissedSeasonalAlertIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SEASONAL_DISMISSED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveDismissedSeasonalAlertIds(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SEASONAL_DISMISSED_STORAGE_KEY, JSON.stringify(ids.slice(-40)));
  } catch {
    // Ignore storage access errors
  }
}

export function getActiveSeasonLabel(date = new Date()): string {
  const month = date.getMonth() + 1; // 1..12
  if (month === 10 || month === 11) return 'Festival & Post-Monsoon';
  if (month === 12 || month === 1 || month === 2) return 'Winter AQI & Cold Care';
  if (month >= 3 && month <= 5) return 'Summer Heat & Hydration';
  return 'Monsoon Immunity & Dengue Watch';
}

export function getSeasonalHealthAlerts(
  cityId: IndianCityId,
  lens: SeasonalLensId = 'now',
  date = new Date(),
): SeasonalHealthAlert[] {
  const city = getCityProfile(cityId);
  const month = date.getMonth() + 1; // 1..12
  const isWinter = month === 12 || month === 1 || month === 2;
  const isSummer = month >= 3 && month <= 5;
  const isMonsoon = month >= 6 && month <= 9;
  const isDiwaliSeason = month === 10 || month === 11;
  const isHoliSeason = month === 2 || month === 3;

  const catalog: SeasonalHealthAlert[] = [
    {
      id: `winter-aqi-${city.id}`,
      cityId: city.id,
      lens: 'winter',
      categoryLabel: 'Winter AQI & Asthma',
      title: `${city.label} AQI & Respiratory Shield`,
      localReason: city.winterNote,
      severity: isWinter ? 'active' : 'watch',
      preventiveTips: [
        'Keep N95 mask ready for morning commutes and smoky junctions',
        'Check baseline SpO2 and keep rescue inhalers within reach for elders',
        'Gargle with warm saline water after dusk outdoor exposure',
      ],
      recommendedServiceId: 'doctor-visit',
      ctaLabel: 'Book Lung Check',
      slotHint: 'Morning home visit slot open',
      showVideoOption: true,
      iconKey: 'aqi',
      priorityScore: isWinter ? 100 : 50,
    },
    {
      id: `winter-cold-${city.id}`,
      cityId: city.id,
      lens: 'winter',
      categoryLabel: 'Seasonal Immunity',
      title: 'Winter Cough, BP & Vitamin D Check',
      localReason: `Cooler ${city.label} nights often raise morning blood-pressure spikes, joint aches, and low Vitamin D levels.`,
      severity: isWinter ? 'watch' : 'advisory',
      preventiveTips: [
        'Warm up joints gently before stepping out in cold air',
        'Track BP in the morning before tea or medicines',
        'Stay hydrated even when you feel less thirsty',
      ],
      recommendedServiceId: 'lab-test',
      ctaLabel: 'Home Blood Panel',
      slotHint: 'Fasting sample from 7:00 AM',
      showVideoOption: false,
      iconKey: 'shield',
      priorityScore: isWinter ? 92 : 42,
    },
    {
      id: `festival-diwali-${city.id}`,
      cityId: city.id,
      lens: 'festival',
      categoryLabel: 'Diwali Smoke Care',
      title: `${city.label} Firecracker Smoke & Eye Care`,
      localReason: city.diwaliNote,
      severity: isDiwaliSeason ? 'active' : 'advisory',
      preventiveTips: [
        'Shut street-facing windows before peak evening crackers',
        'Rinse irritated eyes gently with clean cool water (never rub)',
        'Avoid heavy oil/sweet overload if managing sugar or BP',
      ],
      recommendedServiceId: 'doctor-visit',
      ctaLabel: 'Asthma / Burn Consult',
      slotHint: 'Same-day video or home slot',
      showVideoOption: true,
      iconKey: 'smoke',
      priorityScore: isDiwaliSeason ? 99 : 48,
    },
    {
      id: `festival-holi-${city.id}`,
      cityId: city.id,
      lens: 'festival',
      categoryLabel: 'Festival Skin & Safety',
      title: 'Holi Color, Eye & Hydration Guard',
      localReason: city.holiNote,
      severity: isHoliSeason ? 'active' : 'advisory',
      preventiveTips: [
        'Apply coconut oil or barrier cream before stepping out',
        'Wear plain sunglasses to shield eyes from dry powder',
        'Drink water or nimbu-pani every hour while outdoors',
      ],
      recommendedServiceId: 'doctor-visit',
      ctaLabel: 'Skin & Eye Consult',
      slotHint: 'Quick tele-consult in minutes',
      showVideoOption: true,
      iconKey: 'sparkle',
      priorityScore: isHoliSeason ? 94 : 38,
    },
    {
      id: `monsoon-dengue-${city.id}`,
      cityId: city.id,
      lens: 'monsoon',
      categoryLabel: 'Monsoon Dengue Watch',
      title: `${city.label} Dengue & Fever Alert`,
      localReason: city.monsoonNote,
      severity: isMonsoon ? 'active' : 'watch',
      preventiveTips: [
        'Empty balcony trays, AC drains, and cooler water every 3 days',
        'Wear full sleeves at dawn and dusk; use child-safe repellent',
        'Never self-medicate painkillers if fever lasts beyond 24 hours',
      ],
      recommendedServiceId: 'lab-test',
      ctaLabel: 'Book Dengue NS1 / CBC',
      slotHint: 'Same-day home sample pickup',
      showVideoOption: true,
      iconKey: 'rain',
      priorityScore: isMonsoon ? 100 : 54,
    },
    {
      id: `monsoon-gut-${city.id}`,
      cityId: city.id,
      lens: 'monsoon',
      categoryLabel: 'Water & Recovery',
      title: 'Monsoon Stomach & Viral Recovery',
      localReason: `Humid weather across ${city.label} raises viral throat infections and food/water upset risk.`,
      severity: isMonsoon ? 'watch' : 'advisory',
      preventiveTips: [
        'Use boiled or filtered water and avoid uncovered street cuts',
        'Keep ORS sachets stocked for elders and young children',
        'Wash hands before meals and after wet commutes',
      ],
      recommendedServiceId: 'nursing-care',
      ctaLabel: 'Home Nurse Care',
      slotHint: 'Vitals & hydration visit ready',
      showVideoOption: true,
      iconKey: 'heart',
      priorityScore: isMonsoon ? 88 : 36,
    },
    {
      id: `summer-heat-${city.id}`,
      cityId: city.id,
      lens: 'summer',
      categoryLabel: 'Heatwave Safety',
      title: `${city.label} Heatwave & Electrolyte Alert`,
      localReason: city.summerNote,
      severity: isSummer ? 'active' : 'watch',
      preventiveTips: [
        'Skip direct sun between 12 PM and 4 PM; carry cotton cap & water',
        'Sip ORS, buttermilk, or lemon water before feeling dizzy',
        'Check elders twice daily for dry mouth, low energy, or confusion',
      ],
      recommendedServiceId: 'nursing-care',
      ctaLabel: 'Dehydration Care Slot',
      slotHint: 'Priority home vitals & IV review',
      showVideoOption: true,
      iconKey: 'sun',
      priorityScore: isSummer ? 100 : 52,
    },
    {
      id: `summer-fatigue-${city.id}`,
      cityId: city.id,
      lens: 'summer',
      categoryLabel: 'Cooling Wellness',
      title: 'Summer Fatigue, Migraine & Sleep Reset',
      localReason: `Hot nights in ${city.label} can disturb sleep quality and trigger dehydration migraines.`,
      severity: isSummer ? 'watch' : 'advisory',
      preventiveTips: [
        'Cross-ventilate rooms after sunset and keep curtains drawn midday',
        'Switch evening tea/coffee for cooling fluids or tender coconut',
        'Keep a light cotton sheet and calm bedtime breathing ritual',
      ],
      recommendedServiceId: 'panchakarma',
      ctaLabel: 'Cooling Wellness Care',
      slotHint: 'Evening doorstep session open',
      showVideoOption: false,
      iconKey: 'heart',
      priorityScore: isSummer ? 84 : 34,
    },
  ];

  const filtered =
    lens === 'now'
      ? catalog.sort((a, b) => b.priorityScore - a.priorityScore).slice(0, 3)
      : catalog.filter((a) => a.lens === lens).sort((a, b) => b.priorityScore - a.priorityScore);

  return filtered;
}
