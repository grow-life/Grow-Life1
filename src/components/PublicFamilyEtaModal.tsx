import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  HeartHandshake,
  MapPin,
  MessageCircle,
  Navigation,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { REGION_PROFILES } from '../data/spiritualEmotionalStories.ts';
import type { PublicFamilyEtaSnapshot } from '../types/grow-life.ts';
import {
  buildLiveEtaShareUrl,
  buildWhatsAppEtaShareHref,
} from '../utils/familyEtaShare.ts';

export { buildLiveEtaShareUrl, buildWhatsAppEtaShareHref };

interface PublicFamilyEtaModalProps {
  shareToken: string | null;
  onClose: () => void;
}

export const PublicFamilyEtaModal: React.FC<PublicFamilyEtaModalProps> = ({
  shareToken,
  onClose,
}) => {
  const [snapshot, setSnapshot] = useState<PublicFamilyEtaSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const loadSnapshot = useCallback(async () => {
    if (!shareToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/family-sponsorships/share/${encodeURIComponent(shareToken)}`,
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.etaSnapshot) {
        setErrorMsg(data.error || 'Could not load shared live doctor ETA link.');
        setSnapshot(null);
        return;
      }
      setSnapshot(data.etaSnapshot);
    } catch {
      setErrorMsg('Network error loading live arrival status. Please retry.');
    } finally {
      setLoading(false);
    }
  }, [shareToken]);

  useEffect(() => {
    if (!shareToken) return;
    void loadSnapshot();
    const timer = window.setInterval(() => {
      void loadSnapshot();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [loadSnapshot, shareToken]);

  const whatsAppForwardHref = useMemo(() => {
    if (!snapshot || !shareToken) return 'https://wa.me/';
    return buildWhatsAppEtaShareHref({
      sponsorName: snapshot.sponsorFirstName,
      sponsorCity: snapshot.sponsorCity,
      parentName: snapshot.parentDisplayName,
      parentCity: snapshot.parentCity,
      packageTitle: snapshot.packageTitle,
      clinicianName: snapshot.clinician.name,
      etaMinutes: snapshot.clinician.etaMinutes,
      blessingNote: snapshot.blessingNote,
      shareToken,
    });
  }, [shareToken, snapshot]);

  if (!shareToken) return null;

  const regionLabel =
    snapshot && REGION_PROFILES[snapshot.region]
      ? REGION_PROFILES[snapshot.region].label
      : 'Regional Blessing';

  const progressPct =
    snapshot && snapshot.sessionsTotal > 0
      ? Math.min(
          100,
          Math.round((snapshot.sessionsCompleted / snapshot.sessionsTotal) * 100),
        )
      : 0;

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Live Family Doctor ETA & Regional Blessing"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl"
      >
        {/* Top Banner */}
        <div className="relative overflow-hidden bg-gradient-to-br from-emerald-800 via-teal-800 to-sky-900 p-5 sm:p-6 text-white">
          {/* Subtle top atmospheric glow */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-10 h-40 w-40 rounded-full bg-emerald-400/20 blur-2xl"
            animate={
              prefersReducedMotion
                ? undefined
                : { opacity: [0.35, 0.75, 0.35], scale: [1, 1.12, 1] }
            }
            transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-200">
                <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
                Care From Afar · Live Family Tracker
              </p>
              <h2 className="mt-1.5 text-lg font-bold leading-snug">
                {snapshot
                  ? `${snapshot.packageTitle} for ${snapshot.parentDisplayName}`
                  : 'Loading Family Live ETA…'}
              </h2>
              {snapshot && (
                <p className="mt-1 text-xs text-emerald-100">
                  Sponsored from {snapshot.sponsorCity} by {snapshot.sponsorFirstName} · Home city:{' '}
                  {snapshot.parentCity}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close live family ETA view"
              className="grow-life-press flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {loading && !snapshot && (
            <div className="space-y-3 py-4" aria-label="Loading live clinician arrival ETA">
              <div className="grow-life-skeleton h-28 w-full rounded-2xl" />
              <div className="grow-life-skeleton h-20 w-full rounded-2xl" />
              <p className="text-center text-xs font-medium text-slate-600 dark:text-slate-300">
                Fetching live clinician arrival ETA &amp; family blessing…
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-800 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          {snapshot && (
            <>
              {/* Live Doctor / Nurse ETA Card with smooth radar pulse & dynamic ETA halo */}
              <div
                data-testid="live-eta-card"
                className="relative overflow-hidden rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/75 dark:bg-emerald-950/40 p-4 space-y-3"
              >
                {/* Gentle radial breathing pulse behind card */}
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-4 rounded-3xl bg-[radial-gradient(circle_at_88%_32%,rgba(16,185,129,0.18),transparent_48%),radial-gradient(circle_at_12%_20%,rgba(13,148,136,0.12),transparent_45%)] dark:bg-[radial-gradient(circle_at_88%_32%,rgba(16,185,129,0.22),transparent_48%),radial-gradient(circle_at_12%_20%,rgba(20,184,166,0.16),transparent_45%)]"
                  animate={
                    prefersReducedMotion
                      ? undefined
                      : { opacity: [0.4, 0.9, 0.4], scale: [1, 1.025, 1] }
                  }
                  transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                />

                <div className="relative flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {/* Concentric live GPS telemetry radar beacon */}
                      <span
                        data-testid="live-eta-radar-pulse"
                        aria-hidden="true"
                        className="relative inline-flex h-5 w-5 items-center justify-center shrink-0"
                      >
                        <span className="grow-life-eta-ripple absolute inset-0 rounded-full border border-emerald-500/60 dark:border-emerald-400/60" />
                        <span className="grow-life-eta-ripple-delayed absolute inset-0 rounded-full border border-emerald-500/45 dark:border-emerald-400/45" />
                        <span className="relative inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600/15 dark:bg-emerald-400/20">
                          <Navigation className="w-2.5 h-2.5 text-emerald-700 dark:text-emerald-300" />
                        </span>
                      </span>
                      <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                        Live Clinician Arrival
                      </p>
                    </div>

                    <p className="mt-1.5 text-base font-bold text-slate-900 dark:text-white truncate">
                      {snapshot.clinician.name}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {snapshot.clinician.roleTitle} · ★ {snapshot.clinician.rating.toFixed(1)} ·{' '}
                      {snapshot.clinician.verificationStatus === 'verified'
                        ? 'Council Verified'
                        : 'Verification Pending'}
                    </p>
                  </div>

                  {/* Pulsing ETA readout badge */}
                  <div className="relative shrink-0">
                    <div
                      data-testid="live-eta-badge-pulse"
                      aria-hidden="true"
                      className="grow-life-eta-halo pointer-events-none absolute -inset-1 rounded-[18px] bg-emerald-500/35 dark:bg-emerald-400/30"
                    />
                    <div className="relative rounded-2xl bg-emerald-700 text-white px-3.5 py-2.5 text-center shadow-sm">
                      <span className="block text-[10px] font-semibold uppercase tracking-wide text-emerald-100">
                        Live ETA
                      </span>
                      <AnimatePresence mode="wait">
                        <motion.span
                          key={snapshot.clinician.etaMinutes}
                          initial={prefersReducedMotion ? false : { opacity: 0.4, y: -3 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={prefersReducedMotion ? undefined : { opacity: 0.4, y: 3 }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                          className="block font-mono text-xl font-extrabold tabular-nums"
                        >
                          {snapshot.clinician.etaMinutes} min
                        </motion.span>
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                {/* Smooth animated en-route transit bar */}
                <div className="relative flex items-center gap-2 pt-0.5">
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800/80 dark:text-emerald-300/80 shrink-0">
                    En Route
                  </span>
                  <div
                    data-testid="live-eta-route-pulse"
                    aria-hidden="true"
                    className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-emerald-200/80 dark:bg-emerald-900/70"
                  >
                    <div className="grow-life-eta-route-flow h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-emerald-600 to-teal-400 dark:via-emerald-400 dark:to-teal-300" />
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800/80 dark:text-emerald-300/80 shrink-0">
                    Home
                  </span>
                </div>

                <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/80 dark:border-emerald-800/60 pt-2.5 text-xs text-slate-700 dark:text-slate-200">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <MapPin className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    {snapshot.clinician.statusLabel}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                    {snapshot.clinician.distanceKm.toFixed(1)} km · {snapshot.clinician.trafficCondition} traffic
                  </span>
                </div>
              </div>

              {/* Package Session / Care Pass Progress */}
              <div className="rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                    {snapshot.packageType === 'monthly_care_pass'
                      ? '30-Day Parent Care Pass Status'
                      : 'Weekly Checkup Progress'}
                  </span>
                  <span className="font-mono text-xs font-bold tabular-nums text-emerald-800 dark:text-emerald-300">
                    {snapshot.packageType === 'monthly_care_pass'
                      ? 'Active · Valid 30 Days'
                      : `${snapshot.sessionsCompleted} / ${snapshot.sessionsTotal} Visits`}
                  </span>
                </div>
                {snapshot.packageType !== 'monthly_care_pass' && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-teal-500 transition-all duration-500"
                      style={{ width: `${Math.max(12, progressPct)}%` }}
                    />
                  </div>
                )}
                <p className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>
                    {loading ? 'Refreshing live telemetry… · ' : 'Updated '}
                    {new Date(snapshot.clinician.updatedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    · Non-PHI family view (medical records stay encrypted in Health Vault)
                  </span>
                </p>
              </div>

              {/* Personalized Regional Blessing Card */}
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                className="rounded-2xl border border-amber-200 dark:border-amber-700/70 bg-gradient-to-br from-amber-50/90 via-orange-50/50 to-white dark:from-amber-950/35 dark:via-slate-900 dark:to-slate-900 p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    {regionLabel} · Personal Blessing Note
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {snapshot.blessingTitle}
                </h3>
                <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                  “{snapshot.blessingNote}”
                </p>
                <p className="text-[11px] font-semibold text-amber-900 dark:text-amber-300">
                  — With love from {snapshot.sponsorFirstName} ({snapshot.sponsorCity})
                </p>
              </motion.div>
            </>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void loadSnapshot()}
                disabled={loading}
                className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 min-h-[44px]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh ETA
              </button>

              {snapshot && (
                <a
                  href={whatsAppForwardHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="grow-life-press inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[44px]"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  Share on WhatsApp
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="grow-life-press inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap shrink-0 min-h-[44px]"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              Back to Grow-Life Home
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
