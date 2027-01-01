import React from 'react';
import {
  Activity,
  Ambulance,
  Brain,
  FlaskConical,
  HeartPulse,
  Leaf,
  Smile,
  Stethoscope,
} from 'lucide-react';
import type { ServiceCategoryId, ServiceOffering } from '../../types/grow-life.ts';

export const DISCOVERY_FALLBACK_IMAGES: Record<ServiceCategoryId, string> = {
  'doctor-visit': '/src/assets/images/fresh_care_doctor_visit_1797251001131.jpg',
  'dental-health': '/src/assets/images/fresh_care_dental_health_1797331426656.jpg',
  'nursing-care': '/src/assets/images/fresh_care_nursing_1797251001869.jpg',
  physiotherapy: '/src/assets/images/fresh_care_physiotherapy_1797251001925.jpg',
  'lab-test': '/src/assets/images/fresh_care_lab_diagnostics_1797251001103.jpg',
  panchakarma: '/src/assets/images/fresh_care_panchakarma_1797251001722.jpg',
  'psychology-therapy': '/src/assets/images/fresh_care_psychology_1797251002539.jpg',
  'ambulance-service': '/src/assets/images/fresh_care_ambulance_service_1797331427926.jpg',
};

const LEGACY_SERVICE_IMAGE_PATHS = new Set<string>([
  '/src/assets/images/grow_life_hero_care_1795882004620.jpg',
  '/src/assets/images/service_nursing_care_1795882004927.jpg',
  '/src/assets/images/service_physiotherapy_1795882004843.jpg',
  '/src/assets/images/service_lab_diagnostics_1795882005488.jpg',
  '/src/assets/images/service_panchakarma_1795882004954.jpg',
  '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
]);

export function resolveCareServiceImage(
  service: Pick<ServiceOffering, 'id'> & { imageUrl?: string },
): string {
  const fresh = DISCOVERY_FALLBACK_IMAGES[service.id];
  if (!service.imageUrl || LEGACY_SERVICE_IMAGE_PATHS.has(service.imageUrl)) {
    return fresh;
  }
  return service.imageUrl;
}

export const SERVICE_FALLBACK_GRADIENTS: Record<ServiceCategoryId, string> = {
  'doctor-visit': 'from-emerald-800 via-teal-700 to-emerald-900',
  'dental-health': 'from-cyan-800 via-sky-700 to-teal-900',
  'nursing-care': 'from-teal-800 via-cyan-800 to-slate-900',
  physiotherapy: 'from-slate-800 via-emerald-900 to-slate-900',
  'lab-test': 'from-emerald-900 via-teal-800 to-slate-900',
  panchakarma: 'from-amber-800 via-orange-900 to-stone-900',
  'psychology-therapy': 'from-teal-900 via-emerald-800 to-slate-900',
  'ambulance-service': 'from-rose-900 via-red-800 to-slate-950',
};

export const SERVICE_ICONS: Record<ServiceCategoryId, React.ReactNode> = {
  'doctor-visit': <Stethoscope className="w-4 h-4 text-white" />,
  'dental-health': <Smile className="w-4 h-4 text-white" />,
  'nursing-care': <HeartPulse className="w-4 h-4 text-white" />,
  physiotherapy: <Activity className="w-4 h-4 text-white" />,
  'lab-test': <FlaskConical className="w-4 h-4 text-white" />,
  panchakarma: <Leaf className="w-4 h-4 text-white" />,
  'psychology-therapy': <Brain className="w-4 h-4 text-white" />,
  'ambulance-service': <Ambulance className="w-4 h-4 text-white" />,
};

export const SERVICE_ICON_BADGES: Record<ServiceCategoryId, string> = {
  'doctor-visit': 'bg-emerald-700 text-white shadow-emerald-700/15',
  'dental-health': 'bg-cyan-700 text-white shadow-cyan-700/15',
  'nursing-care': 'bg-teal-700 text-white shadow-teal-700/15',
  physiotherapy: 'bg-slate-800 text-white shadow-slate-800/15 dark:bg-slate-700',
  'lab-test': 'bg-emerald-800 text-white shadow-emerald-800/15',
  panchakarma: 'bg-amber-700 text-white shadow-amber-700/15',
  'psychology-therapy': 'bg-indigo-700 text-white shadow-indigo-700/15',
  'ambulance-service': 'bg-rose-700 text-white shadow-rose-700/20',
};

export const SERVICE_CARD_TINTS: Record<ServiceCategoryId, string> = {
  'doctor-visit':
    'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-600/60 dark:hover:border-emerald-500/60',
  'dental-health':
    'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-cyan-600/60 dark:hover:border-cyan-500/60',
  'nursing-care':
    'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-600/60 dark:hover:border-emerald-500/60',
  physiotherapy:
    'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-600/60 dark:hover:border-emerald-500/60',
  'lab-test':
    'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-600/60 dark:hover:border-emerald-500/60',
  panchakarma:
    'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/60 dark:hover:border-amber-500/60',
  'psychology-therapy':
    'border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500/60 dark:hover:border-indigo-500/60',
  'ambulance-service':
    'border-rose-200/80 dark:border-rose-900/60 bg-white dark:bg-slate-900 hover:border-rose-600/70 dark:hover:border-rose-500/60',
};

export const SERVICE_BUTTON_GRADIENTS: Record<ServiceCategoryId, string> = {
  'doctor-visit': 'from-emerald-700 to-emerald-800 shadow-emerald-700/15',
  'dental-health': 'from-cyan-700 to-teal-700 shadow-cyan-700/15',
  'nursing-care': 'from-emerald-700 to-teal-700 shadow-teal-700/15',
  physiotherapy: 'from-emerald-700 to-emerald-800 shadow-emerald-700/15',
  'lab-test': 'from-emerald-700 to-teal-800 shadow-emerald-800/15',
  panchakarma: 'from-amber-700 to-amber-800 shadow-amber-700/15',
  'psychology-therapy': 'from-indigo-700 to-blue-700 shadow-indigo-700/15',
  'ambulance-service': 'from-rose-700 to-red-700 shadow-rose-700/20',
};

export const PRIORITY_SERVICE_ORDER: ServiceCategoryId[] = [
  'doctor-visit',
  'dental-health',
  'nursing-care',
  'ambulance-service',
];

export function formatShortClinicianName(fullName: string): string {
  const noCreds = fullName.split(',')[0].trim();
  const parts = noCreds.split(/\s+/);
  if (parts[0] === 'Dr.' || parts[0] === 'Vaidya') {
    return parts.slice(0, 2).join(' ');
  }
  return parts[0] || noCreds;
}
