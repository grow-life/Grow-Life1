import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronUp,
  Compass,
  Film,
  Headphones,
  Home,
  Lock,
  Megaphone,
  MessageSquare,
  Package,
  Pill,
  Save,
  Scale,
  Sliders,
  Stethoscope,
  Video,
} from 'lucide-react';
import type { AppTab } from './navigation/appNavigationConfig.tsx';
import type {
  CareFacilityAddon,
  PortalConfigState,
  PortalFeatureKey,
  ServiceOffering,
} from '../types/grow-life.ts';

interface AdminAllPortalsEditorProps {
  fullAdmin: boolean;
  services: ServiceOffering[];
  facilities: CareFacilityAddon[];
  portalConfig?: PortalConfigState;
  busyKey: string | null;
  onRunMutation: (
    key: string,
    url: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    payload?: unknown,
    okToast?: string,
  ) => Promise<void>;
  onSwitchWorkspace?: (tab: AppTab) => void;
}

const FEATURE_META: Array<{
  key: PortalFeatureKey;
  label: string;
  desc: string;
}> = [
  { key: 'homeBooking', label: 'Home & Doorstep Booking', desc: 'Doctor, nursing, lab, physio & dental booking flows' },
  { key: 'liveTracking', label: 'Live GPS Tracking', desc: 'Doorstep clinician route & arrival PIN screen' },
  { key: 'facilities', label: 'Facilities & Procedures', desc: 'Equipment add-ons, home ICU & diagnostic bundles' },
  { key: 'videoConsult', label: 'HD Video Consults', desc: 'Doctor & psychologist live per-minute video rooms' },
  { key: 'reelsCommunity', label: 'Reels & Soul Hub', desc: 'Recovery stories, educational reels & Soul content' },
  { key: 'healthVault', label: 'Encrypted Health Vault', desc: 'Medical records, HIPAA logs & wellness goals' },
  { key: 'medications', label: 'Medication Reminders', desc: 'Daily schedules, meal timing & intake history' },
  { key: 'doctorStaffPortal', label: 'Doctor & Staff Portal', desc: 'Clinician shifts, patient queue & E-consent' },
  { key: 'ambulanceDispatch', label: 'Ambulance Dispatch', desc: 'Emergency booking & live fleet routing' },
  { key: 'growthReferrals', label: 'Referrals Program', desc: 'Invite friends & wallet referral bonus credits' },
  { key: 'askDoctorQna', label: 'Ask-a-Doctor Q&A', desc: 'Public health questions answered by verified doctors' },
  { key: 'careFromAfar', label: 'Care From Afar', desc: 'Parent care sponsorships & session tracking' },
];

const PORTAL_CARDS: Array<{
  tab: AppTab;
  featureKey?: PortalFeatureKey;
  title: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  { tab: 'overview', featureKey: 'homeBooking', title: 'Patient Home & Booking', desc: 'Hero banners, triage, services, wallet & Care Pass', icon: <Home className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> },
  { tab: 'track', featureKey: 'liveTracking', title: 'Live Doorstep Tracker', desc: 'GPS clinician transit, traffic & arrival PIN', icon: <Compass className="w-4 h-4 text-sky-700 dark:text-sky-400" /> },
  { tab: 'facilities', featureKey: 'facilities', title: 'Facilities & Procedures', desc: 'Home ICU setup, portable dental & lab add-ons', icon: <Building2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" /> },
  { tab: 'video', featureKey: 'videoConsult', title: 'Video Consult Clinic', desc: 'Doctor & psychologist HD video rooms', icon: <Video className="w-4 h-4 text-teal-700 dark:text-teal-400" /> },
  { tab: 'vault', featureKey: 'healthVault', title: 'Health Vault & Goals', desc: 'Encrypted medical records & weekly milestones', icon: <Lock className="w-4 h-4 text-slate-700 dark:text-slate-300" /> },
  { tab: 'medications', featureKey: 'medications', title: 'Medication Reminders', desc: 'Dose schedules, photo tags & adherence tracker', icon: <Pill className="w-4 h-4 text-rose-700 dark:text-rose-400" /> },
  { tab: 'reels', featureKey: 'reelsCommunity', title: 'Reels & Soul Hub', desc: 'Recovery stories, Creator Studio & Soul videos', icon: <Film className="w-4 h-4 text-amber-700 dark:text-amber-400" /> },
  { tab: 'chat', title: 'Encrypted Chat Desk', desc: 'Active patient-clinician conversation rooms', icon: <MessageSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> },
  { tab: 'support', title: 'Human Support & Escrow', desc: 'Coordinator callbacks, refunds & escalations', icon: <Headphones className="w-4 h-4 text-amber-700 dark:text-amber-400" /> },
  { tab: 'verify', featureKey: 'doctorStaffPortal', title: 'Doctor, Staff & Ambulance', desc: 'Shifts, fleet map, E-consent & KYC portal', icon: <Stethoscope className="w-4 h-4 text-sky-700 dark:text-sky-400" /> },
  { tab: 'policies', title: 'Legal & DPDP Privacy', desc: 'Charter, grievance officer & data deletion', icon: <Scale className="w-4 h-4 text-slate-700 dark:text-slate-300" /> },
];

const CTA_TAB_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'overview', label: 'Patient Home' },
  { value: 'track', label: 'Live Tracker' },
  { value: 'facilities', label: 'Facilities' },
  { value: 'video', label: 'Video Consults' },
  { value: 'medications', label: 'Medications' },
  { value: 'vault', label: 'Health Vault' },
  { value: 'reels', label: 'Reels & Soul' },
  { value: 'support', label: 'Support Desk' },
  { value: 'verify', label: 'Doctor & Staff Portal' },
  { value: 'policies', label: 'Legal Policies' },
];

const TONE_STYLES: Record<'emerald' | 'amber' | 'sky' | 'rose', string> = {
  emerald: 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-100',
  sky: 'border-sky-300 bg-sky-50 text-sky-950 dark:border-sky-700 dark:bg-sky-950/50 dark:text-sky-100',
  amber: 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100',
  rose: 'border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-700 dark:bg-rose-950/50 dark:text-rose-100',
};

type ServiceDraft = {
  name: string;
  shortName: string;
  tagline: string;
  standardPrice: string;
  memberPrice: string;
  duration: string;
  includesText: string;
  available: boolean;
};

type FacilityDraft = {
  label: string;
  description: string;
  priceInr: string;
  available: boolean;
};

export const AdminAllPortalsEditor: React.FC<AdminAllPortalsEditorProps> = ({
  fullAdmin,
  services,
  facilities,
  portalConfig,
  busyKey,
  onRunMutation,
  onSwitchWorkspace,
}) => {
  const [expandedServiceId, setExpandedServiceId] = useState<string | null>(null);
  const [serviceDrafts, setServiceDrafts] = useState<Record<string, ServiceDraft>>({});
  const [facilityDrafts, setFacilityDrafts] = useState<Record<string, FacilityDraft>>({});

  // Announcement & global config draft
  const [annEnabled, setAnnEnabled] = useState(false);
  const [annTarget, setAnnTarget] = useState<'all' | 'patient' | 'staff'>('all');
  const [annTone, setAnnTone] = useState<'emerald' | 'amber' | 'sky' | 'rose'>('emerald');
  const [annBadge, setAnnBadge] = useState('Live Update');
  const [annTitle, setAnnTitle] = useState('24x7 Doorstep Care & Rapid Ambulance Active');
  const [annMessage, setAnnMessage] = useState(
    'Verified doctors, nurses, and GPS-tracked ambulances are on duty across your city.',
  );
  const [annCtaLabel, setAnnCtaLabel] = useState('Book Care');
  const [annCtaTab, setAnnCtaTab] = useState('overview');

  const [featuresDraft, setFeaturesDraft] = useState<Record<PortalFeatureKey, boolean>>({
    homeBooking: true,
    liveTracking: true,
    facilities: true,
    videoConsult: true,
    reelsCommunity: true,
    healthVault: true,
    medications: true,
    doctorStaffPortal: true,
    ambulanceDispatch: true,
    growthReferrals: true,
    askDoctorQna: true,
    careFromAfar: true,
  });
  const [supportDeskEnabled, setSupportDeskEnabled] = useState(true);
  const [referralBonusInput, setReferralBonusInput] = useState('100');
  const [ambulanceEtaInput, setAmbulanceEtaInput] = useState('12–18 min');
  const [helplineInput, setHelplineInput] = useState('108 / +91 1800-120-4769');

  useEffect(() => {
    if (!portalConfig) return;
    setAnnEnabled(Boolean(portalConfig.announcement.enabled));
    setAnnTarget(portalConfig.announcement.targetPortals);
    setAnnTone(portalConfig.announcement.tone);
    setAnnBadge(portalConfig.announcement.badge);
    setAnnTitle(portalConfig.announcement.title);
    setAnnMessage(portalConfig.announcement.message);
    setAnnCtaLabel(portalConfig.announcement.ctaLabel || '');
    setAnnCtaTab(portalConfig.announcement.ctaTab || 'overview');
    setFeaturesDraft({ ...portalConfig.features });
    setSupportDeskEnabled(portalConfig.supportDeskEnabled);
    setReferralBonusInput(String(portalConfig.referralBonusInr));
    setAmbulanceEtaInput(portalConfig.ambulanceEtaLabel);
    setHelplineInput(portalConfig.emergencyHelpline);
  }, [portalConfig]);

  const getServiceDraft = (svc: ServiceOffering): ServiceDraft =>
    serviceDrafts[svc.id] || {
      name: svc.name,
      shortName: svc.shortName,
      tagline: svc.tagline,
      standardPrice: String(svc.standardPriceInr),
      memberPrice: String(svc.memberPriceInr),
      duration: String(svc.durationMinutes),
      includesText: (svc.includes || []).join('\n'),
      available: svc.available !== false,
    };

  const getFacilityDraft = (fac: CareFacilityAddon): FacilityDraft =>
    facilityDrafts[fac.id] || {
      label: fac.label,
      description: fac.description,
      priceInr: String(fac.priceInr),
      available: fac.available !== false,
    };

  return (
    <div className="space-y-5">
      {/* 1. Direct Access to All APK Portals */}
      {onSwitchWorkspace && (
        <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                All APK Portals &amp; Workspaces
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Open any patient, clinician, or ambulance portal directly with full Admin access.
              </p>
            </div>
            {fullAdmin && (
              <span className="rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                Full Edit Access Active
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {PORTAL_CARDS.map((mod) => {
              const isEnabled = mod.featureKey ? featuresDraft[mod.featureKey] !== false : true;
              return (
                <button
                  key={mod.tab}
                  type="button"
                  onClick={() => onSwitchWorkspace(mod.tab)}
                  className={`rounded-xl border p-3.5 text-left transition-colors flex flex-col justify-between gap-2 min-h-[88px] ${
                    isEnabled
                      ? 'border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 hover:border-emerald-600/60 hover:bg-emerald-50/40 dark:hover:bg-slate-800'
                      : 'border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      {mod.icon}
                      {mod.title}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {mod.desc}
                    </p>
                    {!isEnabled && (
                      <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 shrink-0">
                        Paused
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Live Announcement Banner Editor (Master Admin Only) */}
      {fullAdmin && (
        <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
                <Megaphone className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Live Portal Announcement Banner
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Publish or pause a live announcement bar across Patient, Doctor &amp; Staff, or all portals.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={annEnabled}
              aria-label="Enable live announcement banner"
              onClick={() => setAnnEnabled((prev) => !prev)}
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                annEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  annEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Show On</span>
              <select
                value={annTarget}
                onChange={(e) => setAnnTarget(e.target.value as 'all' | 'patient' | 'staff')}
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="all">All Portals</option>
                <option value="patient">Patient Portal Only</option>
                <option value="staff">Doctor &amp; Staff Portal Only</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Banner Tone</span>
              <select
                value={annTone}
                onChange={(e) =>
                  setAnnTone(e.target.value as 'emerald' | 'amber' | 'sky' | 'rose')
                }
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="emerald">Emerald (Wellness)</option>
                <option value="sky">Sky (Information)</option>
                <option value="amber">Amber (Advisory)</option>
                <option value="rose">Rose (Urgent Alert)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Short Tag</span>
              <input
                type="text"
                value={annBadge}
                onChange={(e) => setAnnBadge(e.target.value)}
                maxLength={40}
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Headline</span>
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                maxLength={120}
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Button Label</span>
                <input
                  type="text"
                  value={annCtaLabel}
                  onChange={(e) => setAnnCtaLabel(e.target.value)}
                  maxLength={40}
                  placeholder="Book Care"
                  className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Opens Portal</span>
                <select
                  value={annCtaTab}
                  onChange={(e) => setAnnCtaTab(e.target.value)}
                  className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                >
                  {CTA_TAB_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-300">Message</span>
            <textarea
              rows={2}
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
              maxLength={320}
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
            />
          </label>

          {/* Live Preview */}
          <div className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${TONE_STYLES[annTone]}`}>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide opacity-80">
                <span>{annBadge || 'Live Update'}</span>
                <span>·</span>
                <span>{annEnabled ? 'Live Preview (Visible)' : 'Preview (Currently Hidden)'}</span>
              </div>
              <div className="text-sm font-bold leading-snug mt-0.5">{annTitle || 'Announcement headline'}</div>
              <p className="text-xs opacity-90">{annMessage || 'Announcement message preview'}</p>
            </div>
            {annCtaLabel.trim() && (
              <span className="rounded-lg bg-slate-900/90 dark:bg-white text-white dark:text-slate-900 px-3 py-1.5 text-xs font-semibold shrink-0">
                {annCtaLabel.trim()}
              </span>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              data-testid="admin-save-announcement-btn"
              disabled={busyKey === 'portal-announcement'}
              onClick={() =>
                void onRunMutation(
                  'portal-announcement',
                  '/api/admin/portal-config',
                  'PATCH',
                  {
                    announcement: {
                      enabled: annEnabled,
                      targetPortals: annTarget,
                      tone: annTone,
                      badge: annBadge,
                      title: annTitle,
                      message: annMessage,
                      ctaLabel: annCtaLabel,
                      ctaTab: annCtaTab,
                    },
                  },
                  annEnabled ? 'Live banner published to portals' : 'Announcement banner saved (hidden)',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 min-h-[40px]"
            >
              <Save className="w-3.5 h-3.5" />
              Save Banner
            </button>
          </div>
        </div>
      )}

      {/* 3. Portal Feature Switches & Global Knobs (Master Admin Only) */}
      {fullAdmin && (
        <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300">
                <Sliders className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  APK Feature Switches &amp; Global Settings
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Turn modules on or off and edit helpline, ETA, and referral bonus values across every portal.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Emergency Helpline</span>
              <input
                type="text"
                value={helplineInput}
                onChange={(e) => setHelplineInput(e.target.value)}
                maxLength={48}
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Ambulance ETA Label</span>
              <input
                type="text"
                value={ambulanceEtaInput}
                onChange={(e) => setAmbulanceEtaInput(e.target.value)}
                maxLength={32}
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 dark:text-slate-300">Referral Bonus (₹)</span>
              <input
                type="number"
                min={0}
                max={2000}
                value={referralBonusInput}
                onChange={(e) => setReferralBonusInput(e.target.value)}
                className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono tabular-nums text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {FEATURE_META.map((item) => {
              const checked = featuresDraft[item.key] !== false;
              return (
                <div
                  key={item.key}
                  className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/40 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.desc}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={`Toggle ${item.label}`}
                    onClick={() =>
                      setFeaturesDraft((prev) => ({
                        ...prev,
                        [item.key]: !checked,
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      checked ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        checked ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              );
            })}
            <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/40 px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  Human Support Desk
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Coordinator callbacks &amp; live ticket desk
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={supportDeskEnabled}
                aria-label="Toggle Human Support Desk"
                onClick={() => setSupportDeskEnabled((prev) => !prev)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  supportDeskEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                    supportDeskEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              data-testid="admin-save-features-btn"
              disabled={busyKey === 'portal-features'}
              onClick={() =>
                void onRunMutation(
                  'portal-features',
                  '/api/admin/portal-config',
                  'PATCH',
                  {
                    features: featuresDraft,
                    supportDeskEnabled,
                    referralBonusInr: Number(referralBonusInput),
                    ambulanceEtaLabel: ambulanceEtaInput,
                    emergencyHelpline: helplineInput,
                  },
                  'Portal feature switches & global settings saved',
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 min-h-[40px]"
            >
              <Save className="w-3.5 h-3.5" />
              Save Portal Settings
            </button>
          </div>
        </div>
      )}

      {/* 4. Full Service Catalog Editor */}
      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Service Catalog Editor ({services.length})
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Edit prices, durations, availability{fullAdmin ? ', titles, taglines, and included highlights' : ''} live across the APK.
          </p>
        </div>
        <div className="space-y-2.5">
          {services.map((svc) => {
            const draft = getServiceDraft(svc);
            const isExpanded = expandedServiceId === svc.id;
            const isBusy = busyKey === `svc-${svc.id}`;
            return (
              <div
                key={svc.id}
                className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/40 overflow-hidden"
              >
                <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {svc.name}
                      </span>
                      <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        ₹{svc.standardPriceInr} · Care Pass ₹{svc.memberPriceInr} · {svc.durationMinutes}m
                      </span>
                      {svc.available === false && (
                        <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300">
                          Paused
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {svc.tagline}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedServiceId(isExpanded ? null : svc.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  >
                    {isExpanded ? 'Hide Editor' : 'Edit Service'}
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {isExpanded && (
                  <div className="border-t border-[#DCE5DF] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
                    {fullAdmin && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="space-y-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Service Name</span>
                          <input
                            type="text"
                            value={draft.name}
                            onChange={(e) =>
                              setServiceDrafts((prev) => ({
                                ...prev,
                                [svc.id]: { ...draft, name: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-white"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">Short Label</span>
                          <input
                            type="text"
                            value={draft.shortName}
                            onChange={(e) =>
                              setServiceDrafts((prev) => ({
                                ...prev,
                                [svc.id]: { ...draft, shortName: e.target.value },
                              }))
                            }
                            className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-white"
                          />
                        </label>
                      </div>
                    )}

                    <label className="block space-y-1">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">Tagline</span>
                      <input
                        type="text"
                        value={draft.tagline}
                        onChange={(e) =>
                          setServiceDrafts((prev) => ({
                            ...prev,
                            [svc.id]: { ...draft, tagline: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-slate-900 dark:text-white"
                      />
                    </label>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Standard Price (₹)</span>
                        <input
                          type="number"
                          value={draft.standardPrice}
                          onChange={(e) =>
                            setServiceDrafts((prev) => ({
                              ...prev,
                              [svc.id]: { ...draft, standardPrice: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono tabular-nums text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Care Pass Price (₹)</span>
                        <input
                          type="number"
                          value={draft.memberPrice}
                          onChange={(e) =>
                            setServiceDrafts((prev) => ({
                              ...prev,
                              [svc.id]: { ...draft, memberPrice: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono tabular-nums text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Duration (min)</span>
                        <input
                          type="number"
                          value={draft.duration}
                          onChange={(e) =>
                            setServiceDrafts((prev) => ({
                              ...prev,
                              [svc.id]: { ...draft, duration: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono tabular-nums text-slate-900 dark:text-white"
                        />
                      </label>
                    </div>

                    {fullAdmin && (
                      <label className="block space-y-1">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          Included Highlights (one per line)
                        </span>
                        <textarea
                          rows={3}
                          value={draft.includesText}
                          onChange={(e) =>
                            setServiceDrafts((prev) => ({
                              ...prev,
                              [svc.id]: { ...draft, includesText: e.target.value },
                            }))
                          }
                          className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                        />
                      </label>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      {fullAdmin ? (
                        <div className="inline-flex items-center gap-2.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={draft.available}
                            aria-label={`Toggle availability for ${svc.name}`}
                            onClick={() =>
                              setServiceDrafts((prev) => ({
                                ...prev,
                                [svc.id]: { ...draft, available: !draft.available },
                              }))
                            }
                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                              draft.available ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                            }`}
                          >
                            <span
                              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                                draft.available ? 'translate-x-6' : 'translate-x-1'
                              }`}
                            />
                          </button>
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {draft.available ? 'Available for booking' : 'Paused in booking flows'}
                          </span>
                        </div>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void onRunMutation(
                            `svc-${svc.id}`,
                            `/api/admin/services/${encodeURIComponent(svc.id)}`,
                            'PATCH',
                            {
                              tagline: draft.tagline,
                              standardPriceInr: Number(draft.standardPrice),
                              memberPriceInr: Number(draft.memberPrice),
                              durationMinutes: Number(draft.duration),
                              ...(fullAdmin
                                ? {
                                    name: draft.name,
                                    shortName: draft.shortName,
                                    includes: draft.includesText
                                      .split('\n')
                                      .map((l) => l.trim())
                                      .filter(Boolean),
                                    available: draft.available,
                                  }
                                : {}),
                            },
                            `Updated ${draft.shortName || svc.shortName} across all portals`,
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Service
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Care Facility Add-ons Editor (Master Admin Only) */}
      {fullAdmin && facilities.length > 0 && (
        <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Care Facility Add-ons Editor ({facilities.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Edit titles, descriptions, fees, and live availability for doorstep equipment add-ons.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {facilities.map((fac) => {
              const draft = getFacilityDraft(fac);
              const isBusy = busyKey === `fac-${fac.id}`;
              return (
                <div
                  key={fac.id}
                  className="rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/40 p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      aria-label={`Facility label for ${fac.id}`}
                      value={draft.label}
                      onChange={(e) =>
                        setFacilityDrafts((prev) => ({
                          ...prev,
                          [fac.id]: { ...draft, label: e.target.value },
                        }))
                      }
                      className="flex-1 min-w-0 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-semibold text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.available}
                      aria-label={`Toggle ${fac.label}`}
                      onClick={() =>
                        setFacilityDrafts((prev) => ({
                          ...prev,
                          [fac.id]: { ...draft, available: !draft.available },
                        }))
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                        draft.available ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                          draft.available ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                  <textarea
                    rows={2}
                    aria-label={`Facility description for ${fac.id}`}
                    value={draft.description}
                    onChange={(e) =>
                      setFacilityDrafts((prev) => ({
                        ...prev,
                        [fac.id]: { ...draft, description: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5">
                      <span className="font-semibold text-slate-600 dark:text-slate-300">Fee (₹)</span>
                      <input
                        type="number"
                        value={draft.priceInr}
                        onChange={(e) =>
                          setFacilityDrafts((prev) => ({
                            ...prev,
                            [fac.id]: { ...draft, priceInr: e.target.value },
                          }))
                        }
                        className="w-24 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void onRunMutation(
                          `fac-${fac.id}`,
                          `/api/admin/facilities/${encodeURIComponent(fac.id)}`,
                          'PATCH',
                          {
                            label: draft.label,
                            description: draft.description,
                            priceInr: Number(draft.priceInr),
                            available: draft.available,
                          },
                          `Updated ${draft.label} add-on`,
                        )
                      }
                      className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
                    >
                      Save Add-on
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
