import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Database,
  Film,
  Headphones,
  Home,
  IndianRupee,
  Lock,
  MessageSquare,
  Pill,
  Rocket,
  Scale,
  Siren,
  Smartphone,
  Stethoscope,
  Users,
  Video,
} from 'lucide-react';
import { MotionSection } from '../MotionCard.tsx';
import type { AppTab } from '../navigation/appNavigationConfig.tsx';
import type { AdminOverviewPayload } from '../../types/grow-life.ts';
import { formatInr, type AdminSubView } from './adminHelpers.ts';

interface AdminCommandOverviewTabProps {
  data: AdminOverviewPayload;
  onSelectSubView: (view: AdminSubView) => void;
  onSwitchWorkspace?: (tab: AppTab) => void;
}

export const AdminCommandOverviewTab: React.FC<AdminCommandOverviewTabProps> = ({
  data,
  onSelectSubView,
  onSwitchWorkspace,
}) => (
  <MotionSection className="space-y-5">
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
          <span>Registered Accounts</span>
          <Users className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
        </div>
        <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
          {data.stats.totalUsers}
        </p>
        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {data.stats.patientsCount} patients · {data.stats.staffAccountsCount} staff · {data.stats.activeSubscribersCount} Care Pass
        </p>
      </div>

      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
          <span>Clinician Directory</span>
          <Stethoscope className="w-4 h-4 text-sky-700 dark:text-sky-400" />
        </div>
        <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
          {data.stats.verifiedStaffCount}/{data.stats.totalStaffDirectory}
        </p>
        <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
          {data.stats.pendingVerificationCount} pending KYC approval
        </p>
      </div>

      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
          <span>Gross Visit Volume</span>
          <IndianRupee className="w-4 h-4 text-teal-700 dark:text-teal-400" />
        </div>
        <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
          {formatInr(data.stats.grossVisitVolumeInr)}
        </p>
        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {data.stats.activeVisitsCount} active · {data.stats.completedVisitsCount} completed
        </p>
      </div>

      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400">
          <span>Support &amp; Readiness</span>
          <Rocket className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
        </div>
        <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
          {data.launchReadiness.readyCount}/{data.launchReadiness.totalChecks}
        </p>
        <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
          {data.stats.openSupportTicketsCount} open tickets · {data.stats.reviewReelsCount + data.stats.socialPostsCount} media posts
        </p>
      </div>
    </div>

    {/* 1-Click User Feature Access Matrix inside Command Overview */}
    {onSwitchWorkspace && (
      <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              All User &amp; Clinician APK Features (1-Click Access)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Open any user-facing screen directly with Admin privileges or configure services inside All APK Features.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectSubView('apk-features')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[38px]"
          >
            Manage APK Modules
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {(
            [
              { tab: 'overview', label: 'Care Home & Booking', meta: `${data.services?.length ?? 8} services`, icon: <Home className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> },
              { tab: 'track', label: 'Live Doorstep GPS', meta: `${data.stats.activeVisitsCount} active visits`, icon: <Compass className="w-4 h-4 text-sky-700 dark:text-sky-400" /> },
              { tab: 'facilities', label: 'Facilities & Procedures', meta: 'Add-on catalog', icon: <Building2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" /> },
              { tab: 'video', label: 'Video Consultations', meta: `${data.videoSessions.length} sessions`, icon: <Video className="w-4 h-4 text-teal-700 dark:text-teal-400" /> },
              { tab: 'vault', label: 'Health Vault & Analytics', meta: `${data.stats.encryptedRecordsCount ?? 0} encrypted files`, icon: <Lock className="w-4 h-4 text-slate-700 dark:text-slate-300" /> },
              { tab: 'medications', label: 'Medications & Goals', meta: `${data.stats.medicationsCount ?? 0} meds · ${data.stats.wellnessGoalsCount ?? 0} goals`, icon: <Pill className="w-4 h-4 text-rose-700 dark:text-rose-400" /> },
              { tab: 'reels', label: 'Reels & Soul Feed', meta: `${data.stats.reviewReelsCount + data.stats.socialPostsCount} posts`, icon: <Film className="w-4 h-4 text-amber-700 dark:text-amber-400" /> },
              { tab: 'chat', label: 'Encrypted Chat Desk', meta: 'All visit rooms', icon: <MessageSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-400" /> },
              { tab: 'support', label: 'Support & Escrow Help', meta: `${data.stats.openSupportTicketsCount} open`, icon: <Headphones className="w-4 h-4 text-amber-700 dark:text-amber-400" /> },
              { tab: 'verify', label: 'Doctor & Staff Portal', meta: `${data.stats.verifiedStaffCount} verified`, icon: <Stethoscope className="w-4 h-4 text-sky-700 dark:text-sky-400" /> },
              { tab: 'policies', label: 'Privacy & DPDP Charter', meta: `${data.stats.pendingDeletionRequestsCount} requests`, icon: <Scale className="w-4 h-4 text-slate-700 dark:text-slate-300" /> },
            ] as Array<{ tab: AppTab; label: string; meta: string; icon: React.ReactNode }>
          ).map((item) => (
            <button
              key={item.tab}
              type="button"
              onClick={() => onSwitchWorkspace(item.tab)}
              className="flex items-start gap-2.5 rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3 text-left hover:border-emerald-500/60 hover:bg-emerald-50/40 dark:hover:bg-slate-800 transition-colors min-h-[56px]"
            >
              <span className="mt-0.5 shrink-0">{item.icon}</span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {item.label}
                </span>
                <span className="block text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                  {item.meta}
                </span>
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onSelectSubView('fleet')}
            className="flex items-start gap-2.5 rounded-xl border border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/50 p-3 text-left hover:border-rose-500/60 hover:bg-rose-50/40 dark:hover:bg-slate-800 transition-colors min-h-[56px]"
          >
            <span className="mt-0.5 shrink-0">
              <Siren className="w-4 h-4 text-rose-600 dark:text-rose-400" />
            </span>
            <span className="min-w-0">
              <span className="block text-xs font-semibold text-slate-900 dark:text-white truncate">
                Live Ambulance Fleet
              </span>
              <span className="block text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                108 &amp; GPS fleet map
              </span>
            </span>
          </button>
        </div>
      </div>
    )}

    {/* Quick Readiness Callout */}
    <div className="rounded-2xl border border-amber-300 dark:border-amber-700/80 bg-amber-50/75 dark:bg-amber-950/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-xs font-bold text-amber-950 dark:text-amber-200">
          <Smartphone className="w-4 h-4 shrink-0" />
          <span>
            Public &amp; Play Store APK Status: {data.launchReadiness.readyCount} of {data.launchReadiness.totalChecks} production checks configured
          </span>
        </div>
        <p className="text-xs text-amber-900 dark:text-amber-100/90 leading-relaxed">
          {data.launchReadiness.verdictSummary}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onSelectSubView('readiness')}
        className="inline-flex items-center gap-1.5 rounded-xl bg-amber-800 hover:bg-amber-900 px-4 py-2.5 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[40px]"
      >
        Inspect Full Audit
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </div>

    {/* Recent HIPAA & Admin Audit Log */}
    <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Live Security &amp; Operations Audit Trail
        </h2>
        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          Latest {Math.min(15, data.auditLogs.length)} events
        </span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-[#DCE5DF] dark:border-slate-800">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <th className="px-3 py-2.5">Timestamp</th>
              <th className="px-3 py-2.5">Actor</th>
              <th className="px-3 py-2.5">Action</th>
              <th className="px-3 py-2.5">Detail</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.auditLogs.slice(0, 15).map((entry) => (
              <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-3 py-2.5 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {new Date(entry.timestamp).toLocaleString('en-IN', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </td>
                <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                  {entry.actorName} ({entry.actorRole})
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px] text-emerald-800 dark:text-emerald-400 whitespace-nowrap">
                  {entry.action}
                </td>
                <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                  {entry.detail}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </MotionSection>
);

interface AdminLaunchReadinessTabProps {
  data: AdminOverviewPayload;
  onOpenPushDiagnostics?: () => void;
}

export const AdminLaunchReadinessTab: React.FC<AdminLaunchReadinessTabProps> = ({
  data,
  onOpenPushDiagnostics,
}) => (
  <MotionSection className="space-y-4">
    <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Live Public &amp; Play Store APK Readiness Audit
          </h2>
        </div>
        <span className="font-mono tabular-nums text-xs font-bold text-slate-900 dark:text-white">
          {data.launchReadiness.readyCount}/{data.launchReadiness.totalChecks} Checks Ready
        </span>
      </div>
      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
        {data.launchReadiness.verdictSummary}
      </p>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      {data.launchReadiness.checks.map((chk) => {
        const ready = chk.status === 'ready';
        return (
          <div
            key={chk.id}
            className={`rounded-2xl border p-4 space-y-2 ${
              ready
                ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/25'
                : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/25'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {ready ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                )}
                <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                  {chk.label}
                </h3>
              </div>
              <span
                className={`font-mono text-[10px] font-bold uppercase shrink-0 ${
                  ready
                    ? 'text-emerald-800 dark:text-emerald-300'
                    : 'text-amber-900 dark:text-amber-300'
                }`}
              >
                {ready ? 'READY' : 'ACTION NEEDED'}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-700 dark:text-slate-300">
              Mode: {chk.currentMode}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {chk.detail}
            </p>
            {chk.id === 'web_push_fcm' && onOpenPushDiagnostics && (
              <button
                type="button"
                onClick={onOpenPushDiagnostics}
                className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300 hover:underline pt-0.5"
              >
                Open Push Diagnostics Console →
              </button>
            )}
          </div>
        );
      })}
    </div>

    <div className="rounded-2xl border border-[#D5E0D9] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2 text-xs text-slate-700 dark:text-slate-300">
      <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
        <Database className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
        <span>Summary Verdict for Public Release</span>
      </div>
      <p className="leading-relaxed">
        <strong>Closed Beta / Pilot Ready Today:</strong> The Android Capacitor 7 wrapper (<span className="font-mono">health.growlife.app</span>), HTTPS-only cleartext protections, AES-256-GCM PHI vault, HMAC session auth, escrow ledger math, Consent QR verification, DPDP account deletion/export, and human support flows are already engineered and working.
      </p>
      <p className="leading-relaxed">
        <strong>Required Before Public Google Play Launch:</strong> (1) Switch <span className="font-mono">OTP_PROVIDER</span> to Twilio/MSG91 and set <span className="font-mono">OTP_ALLOW_SANDBOX_PREVIEW=false</span>; (2) Connect live Razorpay/Cashfree credentials; (3) Move <span className="font-mono">server/store.ts</span> from local JSON file storage to a managed database (PostgreSQL / Firestore); (4) Add <span className="font-mono">google-services.json</span> + FCM/VAPID push keys, supply your Play upload keystore (<span className="font-mono">android/keystore.properties</span> or <span className="font-mono">GROWLIFE_KEYSTORE_*</span>), and set <span className="font-mono">ANDROID_SHA256_FINGERPRINTS</span> + <span className="font-mono">HIPAA_ENCRYPTION_KEY</span>.
      </p>
    </div>
  </MotionSection>
);
