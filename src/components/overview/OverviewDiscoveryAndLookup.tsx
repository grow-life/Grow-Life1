import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  Heart,
  MessageSquare,
  Search,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.tsx';
import {
  buildReferralSharePayload,
  type ChoiceEventKind,
  type PatientChoiceProfile,
  type PersonalizedDiscoveryPick,
} from '../../utils/patientRecommendationEngine.ts';
import type {
  ClinicianDiscipline,
  NursingCareDuration,
  ServiceCategoryId,
  StaffMember,
  UserIdLookupResult,
  UserProfile,
  VisitRecord,
} from '../../types/grow-life.ts';
import { MotionSection } from '../MotionCard.tsx';
import { DISCOVERY_FALLBACK_IMAGES } from './overviewConstants.tsx';

interface OverviewDiscoveryAndLookupProps {
  currentUser: UserProfile | null;
  staffList: StaffMember[];
  personalVisits: VisitRecord[];
  selectedFacilityIds: string[];
  favoriteStaffIds: string[];
  favoriteClinicians: StaffMember[];
  discoveryPicks: PersonalizedDiscoveryPick[];
  choiceProfile?: PatientChoiceProfile;
  topDoctor?: StaffMember;
  imgFailed: Record<string, boolean>;
  onMarkImgFailed: (key: string) => void;
  onLookupUserId?: (userId: string) => Promise<UserIdLookupResult | null>;
  onToggleFavoriteStaff?: (staffId: string) => Promise<void> | void;
  onMessageStaff: (staffId: string, visitId?: string, patientId?: string) => void;
  onBookService: (serviceId: ServiceCategoryId, nursingPlan?: NursingCareDuration) => void;
  onBookSpecialist: (
    serviceId: ServiceCategoryId,
    staffId: string,
    facilityIds: string[],
    nursingPlan?: NursingCareDuration,
  ) => void;
  onBookFacilityItem?: (
    serviceId: ServiceCategoryId,
    staffId: string,
    procedureId: string,
    nursingPlan?: NursingCareDuration,
  ) => void;
  onOpenVideoConsult: (staffId?: string) => void;
  onShareReferral?: () => Promise<void>;
  onTrackChoice?: (event: {
    kind: ChoiceEventKind;
    discipline?: ClinicianDiscipline;
    serviceId?: ServiceCategoryId;
    staffId?: string;
    topicLabel?: string;
  }) => void;
  onBrowseSpecialists: () => void;
}

export const OverviewDiscoveryAndLookup: React.FC<OverviewDiscoveryAndLookupProps> = ({
  currentUser,
  staffList,
  personalVisits,
  selectedFacilityIds,
  favoriteStaffIds,
  favoriteClinicians,
  discoveryPicks,
  choiceProfile,
  topDoctor,
  imgFailed,
  onMarkImgFailed,
  onLookupUserId,
  onToggleFavoriteStaff,
  onMessageStaff,
  onBookService,
  onBookSpecialist,
  onBookFacilityItem,
  onOpenVideoConsult,
  onShareReferral,
  onTrackChoice,
  onBrowseSpecialists,
}) => {
  const { t } = useLanguage();
  const [quickUserIdInput, setQuickUserIdInput] = useState('');
  const [quickLookupBusy, setQuickLookupBusy] = useState(false);
  const [quickLookupError, setQuickLookupError] = useState<string | null>(null);
  const [quickLookupMatch, setQuickLookupMatch] = useState<UserIdLookupResult | null>(null);
  const [heartBurstPickId, setHeartBurstPickId] = useState<string | null>(null);
  const heartBurstTimerRef = useRef<number | null>(null);
  const [savedPickIds, setSavedPickIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem('grow_life_saved_discovery_picks');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    return () => {
      if (heartBurstTimerRef.current !== null) {
        window.clearTimeout(heartBurstTimerRef.current);
      }
    };
  }, []);

  const referralInfo = buildReferralSharePayload(currentUser?.name);

  const toggleSavedPick = (pickId: string) => {
    setSavedPickIds((prev) => {
      const exists = prev.includes(pickId);
      const next = exists ? prev.filter((id) => id !== pickId) : [...prev, pickId];
      if (!exists) {
        setHeartBurstPickId(pickId);
        if (heartBurstTimerRef.current !== null) {
          window.clearTimeout(heartBurstTimerRef.current);
        }
        heartBurstTimerRef.current = window.setTimeout(() => {
          heartBurstTimerRef.current = null;
          setHeartBurstPickId((cur) => (cur === pickId ? null : cur));
        }, 700);
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('grow_life_saved_discovery_picks', JSON.stringify(next));
        } catch {
          // Ignore storage quota limits
        }
      }
      return next;
    });
  };

  const handleQuickLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickUserIdInput.trim();
    if (!cleaned) return;
    setQuickLookupError(null);
    if (!onLookupUserId) {
      const local = staffList.find(
        (s) => (s.growLifeUserId || '').toUpperCase() === cleaned.toUpperCase(),
      );
      if (!local) {
        setQuickLookupMatch(null);
        setQuickLookupError(`No verified clinician found for "${cleaned.toUpperCase()}".`);
        return;
      }
      setQuickLookupMatch({
        kind: 'staff',
        growLifeUserId: local.growLifeUserId || local.id,
        priorVisitCount: personalVisits.filter((v) => v.staffId === local.id).length,
        isFavorite: favoriteStaffIds.includes(local.id),
        staff: local,
      });
      return;
    }
    setQuickLookupBusy(true);
    try {
      const result = await onLookupUserId(cleaned);
      if (!result) {
        setQuickLookupMatch(null);
        setQuickLookupError(`No Grow-Life profile found for "${cleaned.toUpperCase()}".`);
      } else {
        setQuickLookupMatch(result);
      }
    } catch (err) {
      setQuickLookupMatch(null);
      setQuickLookupError(err instanceof Error ? err.message : 'User ID lookup failed.');
    } finally {
      setQuickLookupBusy(false);
    }
  };

  return (
    <div className="border-t border-slate-100 dark:border-slate-800 p-4 sm:p-5 space-y-6">
      <div aria-label="User ID revisit and favorite clinicians" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {t.overview.userIdKicker}
            </p>
            <h2 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white">
              {currentUser?.role === 'staff'
                ? t.overview.userIdTitleStaff
                : t.overview.userIdTitlePatient}
            </h2>
          </div>
          {currentUser?.growLifeUserId && (
            <div className="text-xs font-mono font-bold text-emerald-950 dark:text-emerald-300">
              My ID: {currentUser.growLifeUserId}
            </div>
          )}
        </div>

        <form onSubmit={handleQuickLookupSubmit} className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={quickUserIdInput}
              onChange={(e) => setQuickUserIdInput(e.target.value)}
              placeholder={t.overview.lookupPlaceholder}
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 pl-8 pr-3 py-2 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 focus:bg-white dark:focus:bg-slate-900 focus:outline-none min-h-[40px]"
            />
          </div>
          <button
            type="submit"
            disabled={quickLookupBusy}
            className="rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2 text-xs font-semibold text-white hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 whitespace-nowrap min-h-[40px]"
          >
            {quickLookupBusy ? t.overview.searching : t.overview.lookupButton}
          </button>
          <button
            type="button"
            onClick={onBrowseSpecialists}
            className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap min-h-[40px]"
          >
            {t.overview.allSpecialists}
          </button>
        </form>

        {quickLookupError && (
          <p className="text-xs font-medium text-rose-700 dark:text-rose-300">{quickLookupError}</p>
        )}

        {quickLookupMatch?.staff && (
          <div className="overflow-hidden rounded-2xl border border-emerald-200 dark:border-emerald-700/70 bg-emerald-50/55 dark:bg-emerald-950/45 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 basis-[210px]">
              <p className="text-xs font-bold text-slate-900 dark:text-white break-words">
                <span className="font-mono text-emerald-900 dark:text-emerald-300 mr-1.5">
                  {quickLookupMatch.growLifeUserId}
                </span>
                · {quickLookupMatch.staff.name}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                {quickLookupMatch.staff.roleTitle} · ★ {quickLookupMatch.staff.rating.toFixed(1)}
                {quickLookupMatch.priorVisitCount > 0
                  ? ` · Revisit (${quickLookupMatch.priorVisitCount} prior visits)`
                  : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {onToggleFavoriteStaff && (
                <button
                  type="button"
                  onClick={() => void onToggleFavoriteStaff(quickLookupMatch.staff!.id)}
                  className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-xs font-semibold min-h-[40px] ${
                    favoriteStaffIds.includes(quickLookupMatch.staff.id)
                      ? 'border-rose-200 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                      : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 shrink-0 ${
                      favoriteStaffIds.includes(quickLookupMatch.staff.id)
                        ? 'fill-rose-500 text-rose-500'
                        : ''
                    }`}
                  />
                  {favoriteStaffIds.includes(quickLookupMatch.staff.id) ? 'Saved' : 'Save'}
                </button>
              )}
              <button
                type="button"
                onClick={() => onMessageStaff(quickLookupMatch.staff!.id)}
                className="inline-flex items-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap min-h-[40px]"
              >
                <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                Chat
              </button>
              <button
                type="button"
                onClick={() =>
                  onBookSpecialist(
                    quickLookupMatch.staff!.serviceIds[0] || 'doctor-visit',
                    quickLookupMatch.staff!.id,
                    selectedFacilityIds,
                  )
                }
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap min-h-[40px]"
              >
                Rebook Visit
              </button>
            </div>
          </div>
        )}

        {favoriteClinicians.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {favoriteClinicians.map((fav) => {
              const priorCount = personalVisits.filter((v) => v.staffId === fav.id).length;
              const bookSvc = fav.serviceIds[0] || 'doctor-visit';
              return (
                <div
                  key={`fav-care-${fav.id}`}
                  className="overflow-hidden min-w-0 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 p-4 flex flex-col justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold text-emerald-900 dark:text-emerald-300 truncate">
                        {fav.growLifeUserId || fav.id}
                      </span>
                      <span className="font-mono tabular-nums text-amber-700 dark:text-amber-400 font-semibold shrink-0">
                        ★ {fav.rating.toFixed(1)}
                        {priorCount > 0 ? ` · ${priorCount}× visited` : ''}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-white truncate">
                      {fav.name}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {fav.roleTitle}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => onBookSpecialist(bookSvc, fav.id, selectedFacilityIds)}
                      className="flex-1 min-w-[100px] rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-500 min-h-[40px] truncate"
                    >
                      Rebook
                    </button>
                    <button
                      type="button"
                      onClick={() => onMessageStaff(fav.id)}
                      aria-label={`Chat with ${fav.name}`}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-slate-50 dark:hover:bg-slate-700 min-h-[40px] shrink-0"
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                      Chat
                    </button>
                    {onToggleFavoriteStaff && (
                      <button
                        type="button"
                        onClick={() => void onToggleFavoriteStaff(fav.id)}
                        aria-label={`Remove ${fav.name} from favorites`}
                        className="inline-flex items-center justify-center rounded-xl border border-rose-200 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 text-rose-700 dark:text-rose-300 min-h-[40px] shrink-0"
                      >
                        <Heart className="w-4 h-4 fill-rose-500 text-rose-500" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.overview.favoriteEmptyHint}
          </p>
        )}
      </div>

      {/* Personalized Care Discovery & Referral Boost */}
      {discoveryPicks.length > 0 && (
        <MotionSection
          delayIndex={2}
          aria-label="Picked for you care recommendations"
          className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                <Sparkles className="w-3.5 h-3.5 text-rose-500" />
                <span>
                  {t.overview.smartDiscoveryFeed}
                  {choiceProfile && choiceProfile.totalInteractions > 0
                    ? ` · ${choiceProfile.totalInteractions}`
                    : ` · ${t.overview.personalizedForYou}`}
                </span>
              </div>
              <h2 className="mt-0.5 text-lg font-bold text-slate-900 dark:text-white">
                {t.overview.pickedForYourCare}
              </h2>
            </div>

            {onShareReferral && (
              <button
                type="button"
                onClick={() => void onShareReferral()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 px-4 py-2.5 text-xs font-semibold text-white hover:from-rose-600 hover:to-amber-600 shadow-xs whitespace-nowrap min-h-[40px]"
              >
                <Share2 className="w-3.5 h-3.5" />
                {t.overview.recommendApp} ({referralInfo.inviteCode})
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {discoveryPicks.map((pick) => {
              const matchedStaff = pick.staffId
                ? staffList.find((s) => s.id === pick.staffId)
                : undefined;
              const pickImageUrl =
                matchedStaff?.avatarUrl ||
                DISCOVERY_FALLBACK_IMAGES[pick.serviceId] ||
                '/src/assets/images/grow_life_hero_care_1795882004620.jpg';
              const isSaved = savedPickIds.includes(pick.id);
              const showHeartBurst = heartBurstPickId === pick.id;

              const eyebrowColor =
                pick.accentTheme === 'teal'
                  ? 'text-teal-800 dark:text-teal-300'
                  : pick.accentTheme === 'amber'
                    ? 'text-amber-800 dark:text-amber-300'
                    : pick.accentTheme === 'coral'
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-emerald-800 dark:text-emerald-300';

              return (
                <article
                  key={pick.id}
                  className="overflow-hidden min-w-0 rounded-3xl border border-[#DCE5DF] dark:border-slate-700/80 bg-white dark:bg-slate-900 flex flex-col justify-between shadow-xs grow-life-card-lift"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="h-7 w-7 rounded-full overflow-hidden ring-2 ring-emerald-500/30 bg-emerald-100 dark:bg-emerald-950 shrink-0">
                          {!imgFailed[`avatar-${pick.id}`] ? (
                            <img
                              src={pickImageUrl}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={() => onMarkImgFailed(`avatar-${pick.id}`)}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-emerald-800 dark:text-emerald-200">
                              GL
                            </span>
                          )}
                        </span>
                        <div className="min-w-0">
                          <span className={`block text-[10px] font-bold truncate ${eyebrowColor}`}>
                            {pick.eyebrow}
                          </span>
                          <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">
                            {pick.title}
                          </span>
                        </div>
                      </div>
                      <BadgeCheck
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                        aria-hidden="true"
                      />
                    </div>

                    <div
                      onDoubleClick={() => toggleSavedPick(pick.id)}
                      className="relative aspect-[16/10] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden select-none cursor-pointer"
                    >
                      {!imgFailed[`card-${pick.id}`] ? (
                        <img
                          src={pickImageUrl}
                          alt={pick.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() => onMarkImgFailed(`card-${pick.id}`)}
                          className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-emerald-500/20 to-sky-500/20 text-xs font-semibold text-slate-800 dark:text-slate-100 px-4 text-center">
                          {pick.title}
                        </div>
                      )}

                      <AnimatePresence>
                        {showHeartBurst && (
                          <motion.div
                            initial={{ scale: 0.4, opacity: 0 }}
                            animate={{ scale: 1.25, opacity: 1 }}
                            exit={{ scale: 0.8, opacity: 0 }}
                            transition={{ duration: 0.35 }}
                            className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15"
                          >
                            <Heart className="w-12 h-12 fill-white text-white drop-shadow-lg" />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    <div className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 pb-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleSavedPick(pick.id)}
                            aria-label={isSaved ? `Unsave ${pick.title}` : `Save ${pick.title}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <Heart
                              className={`w-4 h-4 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`}
                            />
                            <span>{isSaved ? 'Liked' : 'Like'}</span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleSavedPick(pick.id)}
                          aria-label={`Bookmark ${pick.title}`}
                          className="text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-300"
                        >
                          <Bookmark
                            className={`w-4 h-4 ${
                              isSaved
                                ? 'fill-emerald-600 text-emerald-600 dark:fill-emerald-400 dark:text-emerald-400'
                                : ''
                            }`}
                          />
                        </button>
                      </div>

                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                        {pick.subtitle}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {pick.reason}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-t border-slate-100 dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70">
                    <span className="font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:text-white truncate">
                      {pick.priceLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (pick.actionType === 'video_call' && pick.staffId) {
                          onTrackChoice?.({
                            kind: 'video_consult',
                            serviceId: pick.serviceId,
                            staffId: pick.staffId,
                            topicLabel: pick.title,
                          });
                          onOpenVideoConsult(pick.staffId);
                        } else if (
                          pick.actionType === 'book_facility' &&
                          pick.procedureId &&
                          onBookFacilityItem
                        ) {
                          onTrackChoice?.({
                            kind: 'view_facility',
                            serviceId: pick.serviceId,
                            topicLabel: pick.title,
                          });
                          onBookFacilityItem(
                            pick.serviceId,
                            topDoctor?.id || 'staff-doc-1',
                            pick.procedureId,
                          );
                        } else if (pick.staffId) {
                          onTrackChoice?.({
                            kind: 'book_staff',
                            serviceId: pick.serviceId,
                            staffId: pick.staffId,
                            topicLabel: pick.title,
                          });
                          onBookSpecialist(pick.serviceId, pick.staffId, selectedFacilityIds);
                        } else {
                          onBookService(pick.serviceId);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:from-emerald-500 hover:to-teal-500 whitespace-nowrap shrink-0 min-h-[34px]"
                    >
                      {pick.actionType === 'video_call' ? 'Video Call' : 'Book Pick'}
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE5DF] dark:border-slate-700/80 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
            <span>
              Share Grow-Life with family &amp; neighbours for trusted doorstep care.
              {choiceProfile && choiceProfile.referralShares > 0
                ? ` · ${choiceProfile.referralShares} referral${choiceProfile.referralShares === 1 ? '' : 's'} shared`
                : ''}
            </span>
            {choiceProfile && choiceProfile.recentTopics.length > 0 && (
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                Recent interests: {choiceProfile.recentTopics.slice(0, 3).join(' · ')}
              </span>
            )}
          </div>
        </MotionSection>
      )}
    </div>
  );
};
