import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Navigation,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  REGION_PROFILES,
  inferRegionFromContext,
  type SpiritualRegionId,
} from '../data/spiritualEmotionalStories.ts';
import type {
  FamilyCareSponsorship,
  SponsorshipPackageType,
  SponsorshipRegionId,
  StaffMember,
  UserProfile,
} from '../types/grow-life.ts';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { AppLanguage } from '../utils/i18n.ts';
import {
  buildLiveEtaShareUrl,
  buildWhatsAppEtaShareHref,
} from '../utils/familyEtaShare.ts';

export interface CreateSponsorshipInput {
  packageType: SponsorshipPackageType;
  parentName: string;
  parentCity: string;
  sponsorCity: string;
  familyMemberId?: string;
  region: SponsorshipRegionId;
  blessingTitle: string;
  blessingNote: string;
  paymentMode: 'upi' | 'wallet';
}

interface CareFromAfarSponsorPanelProps {
  currentUser: UserProfile | null;
  staffList: StaffMember[];
  sponsorships: FamilyCareSponsorship[];
  onCreateSponsorship: (input: CreateSponsorshipInput) => Promise<FamilyCareSponsorship | null>;
  onPreviewLiveEta: (shareToken: string) => void;
  onOpenAuth: (portal?: 'patient' | 'staff') => void;
}

const PACKAGE_CARDS: Array<{
  id: SponsorshipPackageType;
  title: string;
  priceInr: number;
  cadence: string;
  summary: string;
  accentBorder: string;
}> = [
  {
    id: 'monthly_care_pass',
    title: 'Monthly Care Pass',
    priceInr: 49,
    cadence: '30-Day Parent Access',
    summary: '24×7 booking readiness, doctor video calls, live arrival GPS & pill alerts.',
    accentBorder: 'border-emerald-300 dark:border-emerald-700',
  },
  {
    id: 'weekly_nursing_checkup',
    title: 'Weekly Nursing Checkup',
    priceInr: 1149,
    cadence: '3 Doorstep Visits / 7d',
    summary: 'BP, blood sugar, SpO2 checks, wound/IV care & geriatric nursing notes.',
    accentBorder: 'border-sky-300 dark:border-sky-700',
  },
  {
    id: 'weekly_physio_checkup',
    title: 'Weekly Physio Checkup',
    priceInr: 1499,
    cadence: '3 Doorstep Visits / 7d',
    summary: 'Knee, back & post-stroke mobility rehab at your parent’s doorstep.',
    accentBorder: 'border-amber-300 dark:border-amber-700',
  },
];

function buildRegionBlessingText(
  region: SpiritualRegionId,
  lang: AppLanguage,
): { title: string; note: string } {
  const profile = REGION_PROFILES[region] || REGION_PROFILES.universal;
  return {
    title: profile.sharedPrayerTitle[lang] || profile.sharedPrayerTitle.English,
    note: `${profile.dailyGreeting[lang] || profile.dailyGreeting.English} (${profile.sharedPrayerLine})`,
  };
}

export const CareFromAfarSponsorPanel: React.FC<CareFromAfarSponsorPanelProps> = ({
  currentUser,
  staffList,
  sponsorships,
  onCreateSponsorship,
  onPreviewLiveEta,
  onOpenAuth,
}) => {
  const { language } = useLanguage();
  const parentProfiles = useMemo(
    () =>
      (currentUser?.familyMembers || []).filter(
        (m) => m.relationship === 'parent' || m.relationship === 'elder_relative',
      ),
    [currentUser?.familyMembers],
  );

  const initialRegion = useMemo(
    () => inferRegionFromContext(currentUser?.address, language).region,
    [currentUser?.address, language],
  );

  const [selectedPackage, setSelectedPackage] =
    useState<SponsorshipPackageType>('weekly_nursing_checkup');
  const [selectedFamilyId, setSelectedFamilyId] = useState<string>(
    parentProfiles[0]?.id || 'custom',
  );
  const [parentName, setParentName] = useState<string>(
    parentProfiles[0]?.name || 'Kamala Sharma',
  );
  const [parentCity, setParentCity] = useState<string>('Bengaluru');
  const [sponsorCity, setSponsorCity] = useState<string>('Mumbai');
  const [region, setRegion] = useState<SpiritualRegionId>(initialRegion);
  const [blessingLang, setBlessingLang] = useState<AppLanguage>(language);
  const [blessingTitle, setBlessingTitle] = useState<string>(
    () => buildRegionBlessingText(initialRegion, language).title,
  );
  const [blessingNote, setBlessingNote] = useState<string>(
    () => buildRegionBlessingText(initialRegion, language).note,
  );
  const [paymentMode, setPaymentMode] = useState<'upi' | 'wallet'>('upi');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedPackageMeta = useMemo(
    () => PACKAGE_CARDS.find((c) => c.id === selectedPackage) || PACKAGE_CARDS[1],
    [selectedPackage],
  );

  const applyRegionalBlessing = (nextRegion: SpiritualRegionId, nextLang: AppLanguage) => {
    setRegion(nextRegion);
    setBlessingLang(nextLang);
    const nextText = buildRegionBlessingText(nextRegion, nextLang);
    setBlessingTitle(nextText.title);
    setBlessingNote(nextText.note);
  };

  const handleSelectParentProfile = (profileId: string) => {
    setSelectedFamilyId(profileId);
    const matched = parentProfiles.find((p) => p.id === profileId);
    if (matched) {
      setParentName(matched.name);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth('patient');
      return;
    }
    setFormError(null);
    if (parentName.trim().length < 2) {
      setFormError('Enter your parent or elder’s name (at least 2 characters).');
      return;
    }
    if (parentCity.trim().length < 2 || sponsorCity.trim().length < 2) {
      setFormError('Enter both your current city and your parent’s city.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await onCreateSponsorship({
        packageType: selectedPackage,
        parentName: parentName.trim(),
        parentCity: parentCity.trim(),
        sponsorCity: sponsorCity.trim(),
        familyMemberId:
          selectedFamilyId !== 'custom' ? selectedFamilyId : undefined,
        region,
        blessingTitle: blessingTitle.trim(),
        blessingNote: blessingNote.trim(),
        paymentMode,
      });
      if (!created) {
        setFormError('Unable to complete parent sponsorship right now.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyShareLink = async (sponsorshipId: string, shareToken: string) => {
    const shareUrl = buildLiveEtaShareUrl(shareToken);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopiedId(sponsorshipId);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === sponsorshipId ? null : prev));
      }, 2400);
    } catch {
      setCopiedId(sponsorshipId);
    }
  };

  return (
    <section
      id="home-care-from-afar"
      aria-label="Care From Afar parent sponsorship"
      className="rounded-3xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6 scroll-mt-4 shadow-xs"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="space-y-1 max-w-2xl">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
            <HeartHandshake className="w-4 h-4 shrink-0" />
            Care From Afar · Cross-City Elder Support
          </p>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Sponsor Your Parents’ Care Pass or Weekly Nursing &amp; Physio Checkup
          </h2>
          <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            Living in another city? Gift your mother or father a ₹49 Monthly Care Pass or a 3-visit Weekly Nursing / Physio Checkup pack—complete with a WhatsApp-shareable live doctor ETA link and a personalized regional blessing card.
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 dark:border-amber-700/70 bg-amber-50/80 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs">
          <span className="block font-bold text-amber-950 dark:text-amber-200">
            {sponsorships.length} Active Parent Plan{sponsorships.length === 1 ? '' : 's'}
          </span>
          <span className="block text-[11px] text-amber-800 dark:text-amber-300">
            Non-PHI WhatsApp Live ETA Ready
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Configure & Sponsor Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/50 p-4 sm:p-5 space-y-4"
        >
          <div>
            <span className="block text-xs font-bold text-slate-900 dark:text-white mb-2">
              1. Choose Parent Care Package
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {PACKAGE_CARDS.map((card) => {
                const selected = selectedPackage === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setSelectedPackage(card.id)}
                    aria-pressed={selected}
                    className={`rounded-2xl border p-3 text-left transition-all grow-life-press ${
                      selected
                        ? `${card.accentBorder} bg-white dark:bg-slate-900 ring-2 ring-emerald-500/40 shadow-xs`
                        : 'border-[#DCE5DF] dark:border-slate-700 bg-white/80 dark:bg-slate-900/60 hover:bg-white dark:hover:bg-slate-900'
                    }`}
                  >
                    <span className="block text-xs font-bold text-slate-900 dark:text-white leading-tight">
                      {card.title}
                    </span>
                    <span className="mt-1 block font-mono text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                      ₹{card.priceInr}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-slate-600 dark:text-slate-300">
                      {card.cadence}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedPackageMeta.summary}
            </p>
          </div>

          {/* Parent & City Fields */}
          <div className="space-y-3 pt-1">
            <span className="block text-xs font-bold text-slate-900 dark:text-white">
              2. Parent Details &amp; Cities
            </span>

            {parentProfiles.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {parentProfiles.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectParentProfile(p.id)}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors min-h-[36px] ${
                      selectedFamilyId === p.id
                        ? 'border-emerald-600 bg-emerald-700 text-white'
                        : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {p.name} ({p.relationship === 'parent' ? 'Parent' : 'Elder'})
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedFamilyId('custom')}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors min-h-[36px] ${
                    selectedFamilyId === 'custom'
                      ? 'border-emerald-600 bg-emerald-700 text-white'
                      : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  Other Parent Name
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Parent Name
                </span>
                <input
                  type="text"
                  value={parentName}
                  onChange={(e) => setParentName(e.target.value)}
                  placeholder="Kamala Sharma"
                  maxLength={60}
                  className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[42px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Parent’s City
                </span>
                <input
                  type="text"
                  value={parentCity}
                  onChange={(e) => setParentCity(e.target.value)}
                  placeholder="Bengaluru / Jaipur"
                  maxLength={60}
                  className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[42px]"
                />
              </label>

              <label className="block space-y-1">
                <span className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                  Your City (Sponsoring From)
                </span>
                <input
                  type="text"
                  value={sponsorCity}
                  onChange={(e) => setSponsorCity(e.target.value)}
                  placeholder="Mumbai / London"
                  maxLength={60}
                  className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white focus:border-emerald-600 focus:outline-none min-h-[42px]"
                />
              </label>
            </div>
          </div>

          {/* Regional Blessing Composer */}
          <div className="space-y-2.5 pt-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                3. Personalized Regional Blessing Note
              </span>
              <div className="flex items-center gap-1">
                {(['English', 'Hindi', 'Haryanvi'] as AppLanguage[]).map((langOpt) => (
                  <button
                    key={langOpt}
                    type="button"
                    onClick={() => applyRegionalBlessing(region, langOpt)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors min-h-[30px] ${
                      blessingLang === langOpt
                        ? 'bg-amber-700 text-white'
                        : 'bg-white dark:bg-slate-900 border border-[#DCE5DF] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {langOpt}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(REGION_PROFILES) as SpiritualRegionId[]).map((regId) => (
                <button
                  key={regId}
                  type="button"
                  onClick={() => applyRegionalBlessing(regId, blessingLang)}
                  className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors min-h-[34px] ${
                    region === regId
                      ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-950 dark:text-amber-200'
                      : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {REGION_PROFILES[regId].label}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              maxLength={320}
              value={blessingNote}
              onChange={(e) => setBlessingNote(e.target.value)}
              aria-label="Personalized regional blessing note"
              placeholder="Write a personal note or regional blessing for your parents..."
              className="w-full rounded-xl border border-amber-200 dark:border-amber-700/70 bg-white dark:bg-slate-900 px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-white focus:border-amber-600 focus:outline-none"
            />
          </div>

          {/* Payment Mode + Submit */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setPaymentMode('upi')}
                className={`rounded-xl border px-3 py-2 font-semibold min-h-[40px] ${
                  paymentMode === 'upi'
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                UPI Sponsor
              </button>
              <button
                type="button"
                onClick={() => setPaymentMode('wallet')}
                className={`rounded-xl border px-3 py-2 font-semibold min-h-[40px] ${
                  paymentMode === 'wallet'
                    ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                    : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                }`}
              >
                Wallet ({currentUser ? `₹${currentUser.walletBalanceInr}` : '₹0'})
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 px-5 py-2.5 text-xs font-bold text-white shadow-xs disabled:opacity-60 whitespace-nowrap shrink-0 min-h-[44px] grow-life-press"
            >
              {submitting
                ? 'Activating Sponsorship…'
                : currentUser
                  ? `Sponsor ₹${selectedPackageMeta.priceInr} & Create WhatsApp ETA Link`
                  : 'Sign In to Sponsor Parent'}
            </button>
          </div>

          {formError && (
            <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
              {formError}
            </p>
          )}
        </form>

        {/* Right: Active Sponsored Parent Cards & WhatsApp Share */}
        <div className="lg:col-span-6 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Active Sponsored Parent Plans &amp; Live ETA Links
            </h3>
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Instant WhatsApp sharing
            </span>
          </div>

          {!currentUser ? (
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/50 p-6 text-center space-y-3">
              <ShieldCheck className="mx-auto w-7 h-7 text-emerald-700 dark:text-emerald-400" />
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                Sign in to manage &amp; share your parent sponsorships
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Every sponsorship creates a secure live doctor ETA card you can forward to family on WhatsApp.
              </p>
              <button
                type="button"
                onClick={() => onOpenAuth('patient')}
                className="rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white min-h-[44px]"
              >
                Sign In as Patient / Family
              </button>
            </div>
          ) : sponsorships.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/50 p-6 text-center space-y-2">
              <p className="text-sm font-bold text-slate-900 dark:text-white">
                No parent sponsorships created yet
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Use the form on the left to sponsor your parents’ Care Pass or weekly nursing/physio checkups.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {sponsorships.map((spon) => {
                const matchedStaff = staffList.find(
                  (s) => s.id === spon.assignedStaffId,
                );
                const liveEtaMinutes =
                  spon.etaSnapshot?.clinician.etaMinutes ??
                  matchedStaff?.currentLocation?.etaMinutes ??
                  14;
                const liveDistanceKm =
                  spon.etaSnapshot?.clinician.distanceKm ?? 2.1;
                const clinicianName =
                  spon.etaSnapshot?.clinician.name ||
                  matchedStaff?.name ||
                  spon.assignedStaffName;
                const clinicianStatus =
                  spon.etaSnapshot?.clinician.statusLabel ||
                  matchedStaff?.currentLocation?.statusLabel ||
                  'Clinician assigned & ready';
                const whatsAppHref = buildWhatsAppEtaShareHref({
                  sponsorName: spon.sponsorName,
                  sponsorCity: spon.sponsorCity,
                  parentName: spon.parentName,
                  parentCity: spon.parentCity,
                  packageTitle: spon.packageTitle,
                  clinicianName,
                  etaMinutes: liveEtaMinutes,
                  blessingNote: spon.blessingNote,
                  shareToken: spon.shareToken,
                });

                return (
                  <article
                    key={spon.id}
                    className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900/90 p-4 space-y-3 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                          {spon.sponsorCity} → {spon.parentCity} · {spon.packageTitle}
                        </p>
                        <h4 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white truncate">
                          For {spon.parentName}
                        </h4>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="block font-mono text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                          ₹{spon.amountInr}
                        </span>
                        <span className="block font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
                          {spon.packageType === 'monthly_care_pass'
                            ? '30-Day Pass Active'
                            : `${spon.sessionsCompleted}/${spon.sessionsTotal} Weekly Visits`}
                        </span>
                      </div>
                    </div>

                    {/* Live Clinician ETA Row */}
                    <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Navigation className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span className="font-semibold text-slate-900 dark:text-white truncate">
                          {clinicianName}
                        </span>
                        <span className="text-slate-600 dark:text-slate-300 truncate hidden sm:inline">
                          · {clinicianStatus}
                        </span>
                      </div>
                      <span className="font-mono font-bold tabular-nums text-emerald-800 dark:text-emerald-300 shrink-0 flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        {liveEtaMinutes} min · {liveDistanceKm.toFixed(1)} km
                      </span>
                    </div>

                    {/* Personalized Regional Blessing Preview */}
                    <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2.5 text-xs space-y-1">
                      <p className="font-bold text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                        {spon.blessingTitle}
                      </p>
                      <p className="text-slate-700 dark:text-slate-200 leading-relaxed line-clamp-2">
                        “{spon.blessingNote}”
                      </p>
                    </div>

                    {/* WhatsApp Share, Copy & Live Preview */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <a
                        href={whatsAppHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[44px]"
                      >
                        <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                        Share Live ETA on WhatsApp
                      </a>

                      <button
                        type="button"
                        onClick={() => void handleCopyShareLink(spon.id, spon.shareToken)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 min-h-[44px]"
                      >
                        {copiedId === spon.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            Copied ETA Link
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 shrink-0" />
                            Copy Link
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onPreviewLiveEta(spon.shareToken)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/40 px-3 py-2 text-xs font-semibold text-sky-900 dark:text-sky-200 hover:bg-sky-100 dark:hover:bg-sky-900/50 whitespace-nowrap shrink-0 min-h-[44px]"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        Preview Live ETA
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
