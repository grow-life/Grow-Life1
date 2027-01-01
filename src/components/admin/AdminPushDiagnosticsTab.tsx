import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Clipboard,
  Code2,
  Eye,
  KeyRound,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Trash2,
  XCircle,
} from 'lucide-react';
import { MotionSection } from '../MotionCard.tsx';
import type { AppNotification, UserProfile } from '../../types/grow-life.ts';
import type {
  FcmOAuthVerifyResponse,
  PushDeliveryLogEntry,
  PushDiagnosticsSnapshot,
  PushDiagnosticTestResponse,
  PushTargetChannel,
} from '../../types/pushDiagnostics.ts';

interface AdminPushDiagnosticsTabProps {
  authToken: string | null;
  currentUser: UserProfile | null;
  canRunActions: boolean;
  onShowToast?: (msg: string) => void;
}

const TEST_PRESETS: Array<{
  label: string;
  category: AppNotification['category'];
  title: string;
  body: string;
}> = [
  {
    label: 'Medicine Dose',
    category: 'medication',
    title: 'Medication Reminder — Evening Dose',
    body: 'Time for your scheduled evening prescription with water. Tap to mark taken.',
  },
  {
    label: 'Nurse ETA',
    category: 'tracking',
    title: 'Specialist Arriving in 6 Minutes',
    body: 'Your assigned home-care nurse is nearby. Open live map to track arrival.',
  },
  {
    label: 'Care Chat',
    category: 'chat',
    title: 'New Message from Care Team',
    body: 'Dr. Sharma replied with updated recovery guidance for your visit.',
  },
  {
    label: 'General Ping',
    category: 'reminder',
    title: 'Grow-Life Push Delivery Check',
    body: 'Verifying lock-screen notification channel and deep-link routing.',
  },
];

const CATEGORIES: Array<{ value: AppNotification['category']; label: string }> = [
  { value: 'reminder', label: 'Reminder (Normal)' },
  { value: 'tracking', label: 'Tracking ETA (High)' },
  { value: 'medication', label: 'Medication (High)' },
  { value: 'chat', label: 'Care Chat (High)' },
  { value: 'support', label: 'Support (Normal)' },
  { value: 'payment', label: 'Payment (Normal)' },
  { value: 'verification', label: 'Verification (Normal)' },
  { value: 'refund', label: 'Refund (Normal)' },
];

type LogFilter = 'all' | 'webpush' | 'fcm' | 'failed' | 'dry_run';

function formatShortTime(iso: string | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function outcomeBadgeClass(outcome: PushDeliveryLogEntry['outcome']): string {
  if (outcome === 'delivered') {
    return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300';
  }
  if (outcome === 'dry_run') {
    return 'bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300';
  }
  if (outcome === 'expired') {
    return 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300';
  }
  return 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300';
}

function prettyJson(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export const AdminPushDiagnosticsTab: React.FC<AdminPushDiagnosticsTabProps> = ({
  authToken,
  currentUser,
  canRunActions,
  onShowToast,
}) => {
  const [snapshot, setSnapshot] = useState<PushDiagnosticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Test composer state
  const [channel, setChannel] = useState<PushTargetChannel>('both');
  const [targetUserId, setTargetUserId] = useState<string>(currentUser?.id || '');
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [category, setCategory] = useState<AppNotification['category']>('tracking');
  const [title, setTitle] = useState(TEST_PRESETS[1].title);
  const [body, setBody] = useState(TEST_PRESETS[1].body);
  const [dryRun, setDryRun] = useState(true);

  const [testing, setTesting] = useState(false);
  const [lastTest, setLastTest] = useState<PushDiagnosticTestResponse | null>(null);
  const [verifyingFcm, setVerifyingFcm] = useState(false);
  const [fcmVerifyResult, setFcmVerifyResult] = useState<FcmOAuthVerifyResponse | null>(null);
  const [busyDeviceId, setBusyDeviceId] = useState<string | null>(null);
  const [clearingLogs, setClearingLogs] = useState(false);
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [copiedPayload, setCopiedPayload] = useState<'webpush' | 'fcm' | null>(null);

  // Client browser capability snapshot
  const [browserState, setBrowserState] = useState<{
    supported: boolean;
    permission: string;
    swRegistered: boolean;
    pushSubscribed: boolean;
  }>({
    supported: false,
    permission: 'unsupported',
    swRegistered: false,
    pushSubscribed: false,
  });

  const loadSnapshot = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/push-diagnostics', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as Partial<PushDiagnosticsSnapshot> & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Unable to load push diagnostics.');
      }
      const next = json as PushDiagnosticsSnapshot;
      setSnapshot(next);
      setTargetUserId((prev) => prev || currentUser?.id || next.targetUsers[0]?.id || '');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load push diagnostics.');
    } finally {
      setLoading(false);
    }
  }, [authToken, currentUser?.id]);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    let active = true;
    const inspectBrowser = async () => {
      if (typeof window === 'undefined') return;
      const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window;
      const permission = 'Notification' in window ? Notification.permission : 'unsupported';
      if (!supported) {
        if (active) setBrowserState({ supported: false, permission, swRegistered: false, pushSubscribed: false });
        return;
      }
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        if (active) {
          setBrowserState({
            supported: true,
            permission,
            swRegistered: Boolean(reg),
            pushSubscribed: Boolean(sub),
          });
        }
      } catch {
        if (active) setBrowserState({ supported: true, permission, swRegistered: false, pushSubscribed: false });
      }
    };
    void inspectBrowser();
    return () => {
      active = false;
    };
  }, []);

  const devicesForSelectedUser = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.devices.filter((d) => {
      if (targetUserId && d.userId !== targetUserId) return false;
      if (channel !== 'both' && d.channel !== channel) return false;
      return true;
    });
  }, [snapshot, targetUserId, channel]);

  useEffect(() => {
    if (selectedDeviceId && !devicesForSelectedUser.some((d) => d.id === selectedDeviceId)) {
      setSelectedDeviceId('');
    }
  }, [devicesForSelectedUser, selectedDeviceId]);

  const filteredLogs = useMemo(() => {
    if (!snapshot) return [];
    return snapshot.logs.filter((entry) => {
      if (logFilter === 'webpush') return entry.channel === 'webpush';
      if (logFilter === 'fcm') return entry.channel === 'fcm';
      if (logFilter === 'failed') return entry.outcome === 'failed' || entry.outcome === 'expired';
      if (logFilter === 'dry_run') return entry.outcome === 'dry_run';
      return true;
    });
  }, [snapshot, logFilter]);

  const handleRunTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !canRunActions) return;
    setTesting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/admin/push-diagnostics/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          channel,
          targetUserId: targetUserId || undefined,
          deviceId: selectedDeviceId || undefined,
          category,
          title,
          body,
          dryRun,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as PushDiagnosticTestResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Push diagnostic test failed.');
      }
      setLastTest(json);
      if (json.dryRun) {
        onShowToast?.('Generated live Web Push & FCM payload preview (dry run).');
      } else if (json.summary.delivered > 0) {
        onShowToast?.(`Delivered ${json.summary.delivered}/${json.summary.attempted} push test(s).`);
      } else if (json.warning) {
        onShowToast?.('No registered device tokens matched — review preview below.');
      } else {
        onShowToast?.(`Push test completed with ${json.summary.failed} failure(s).`);
      }
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to execute push diagnostic test.');
    } finally {
      setTesting(false);
    }
  };

  const handleVerifyFcmAuth = async () => {
    if (!authToken || !canRunActions) return;
    setVerifyingFcm(true);
    setFcmVerifyResult(null);
    try {
      const res = await fetch('/api/admin/push-diagnostics/verify-fcm-auth', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as FcmOAuthVerifyResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || 'Could not verify FCM OAuth2 handshake.');
      }
      setFcmVerifyResult(json);
      onShowToast?.(json.ok ? 'FCM OAuth2 handshake verified.' : 'FCM auth check returned an issue.');
      await loadSnapshot();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'FCM OAuth2 check failed.');
    } finally {
      setVerifyingFcm(false);
    }
  };

  const handlePruneDevice = async (ch: 'webpush' | 'fcm', deviceId: string) => {
    if (!authToken || !canRunActions) return;
    setBusyDeviceId(deviceId);
    try {
      const res = await fetch(
        `/api/admin/push-diagnostics/device/${encodeURIComponent(ch)}/${encodeURIComponent(deviceId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${authToken}` },
        },
      );
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        snapshot?: PushDiagnosticsSnapshot;
      };
      if (!res.ok) throw new Error(json.error || 'Could not remove device.');
      if (json.snapshot) setSnapshot(json.snapshot);
      else await loadSnapshot();
      onShowToast?.(`Removed stale ${ch.toUpperCase()} device registration.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to prune device.');
    } finally {
      setBusyDeviceId(null);
    }
  };

  const handleClearLogs = async () => {
    if (!authToken || !canRunActions) return;
    setClearingLogs(true);
    try {
      const res = await fetch('/api/admin/push-diagnostics/logs', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        snapshot?: PushDiagnosticsSnapshot;
      };
      if (!res.ok) throw new Error(json.error || 'Could not clear delivery logs.');
      if (json.snapshot) setSnapshot(json.snapshot);
      else await loadSnapshot();
      onShowToast?.('Cleared push diagnostic delivery log.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to clear delivery log.');
    } finally {
      setClearingLogs(false);
    }
  };

  const handleCopyPayload = async (kind: 'webpush' | 'fcm', raw: string) => {
    try {
      await navigator.clipboard.writeText(prettyJson(raw));
      setCopiedPayload(kind);
      setTimeout(() => setCopiedPayload(null), 1600);
    } catch {
      onShowToast?.('Clipboard access unavailable in this browser.');
    }
  };

  if (loading && !snapshot) {
    return (
      <MotionSection className="rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
        <RefreshCw className="w-5 h-5 animate-spin text-emerald-700 dark:text-emerald-400 mx-auto mb-2" />
        <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
          Loading push notification channel diagnostics…
        </p>
      </MotionSection>
    );
  }

  const vapid = snapshot?.vapid;
  const fcm = snapshot?.fcm;
  const summary = snapshot?.summary;

  return (
    <MotionSection className="space-y-5">
      {/* Header Bar */}
      <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <BellRing className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Push Notification Diagnostics (FCM &amp; Web Push VAPID)
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Inspect server credentials, preview exact payload JSON &amp; byte budgets, verify FCM OAuth2 signing, and trace per-device delivery latency.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D5E2DA] dark:border-slate-700 bg-[#F5F8F6] dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void handleVerifyFcmAuth()}
            disabled={verifyingFcm || !canRunActions}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-60"
          >
            <KeyRound className={`w-3.5 h-3.5 ${verifyingFcm ? 'animate-pulse' : ''}`} />
            {verifyingFcm ? 'Checking OAuth2…' : 'Verify FCM Auth'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {fcmVerifyResult && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
            fcmVerifyResult.ok
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {fcmVerifyResult.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            )}
            <span>{fcmVerifyResult.message}</span>
          </div>
          <span className="font-mono text-[11px] opacity-80">
            {fcmVerifyResult.latencyMs > 0 ? `${fcmVerifyResult.latencyMs} ms` : fcmVerifyResult.errorCode || 'local check'}
          </span>
        </div>
      )}

      {/* Channel Health Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* VAPID Card */}
        <div
          className={`rounded-2xl border p-4 space-y-2 ${
            vapid?.configuredFromEnv
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20'
              : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Web Push VAPID
            </span>
            <span className="font-mono text-[10px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
              {vapid?.configuredFromEnv ? 'ENV ACTIVE' : 'EPHEMERAL'}
            </span>
          </div>
          <div className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300 font-mono">
            <div>Key: {vapid?.publicKeyPreview || '—'} ({vapid?.publicKeyLength || 0}c)</div>
            <div className="truncate">Subject: {vapid?.subject || '—'}</div>
            <div>Devices: {vapid?.activeSubscriptions ?? 0} browser sub(s)</div>
          </div>
        </div>

        {/* FCM Server Card */}
        <div
          className={`rounded-2xl border p-4 space-y-2 ${
            fcm?.configured
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20'
              : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              FCM HTTP v1 Server
            </span>
            <span
              className={`font-mono text-[10px] font-bold uppercase ${
                fcm?.configured
                  ? 'text-emerald-800 dark:text-emerald-300'
                  : 'text-amber-900 dark:text-amber-300'
              }`}
            >
              {fcm?.configured ? 'READY' : 'PENDING'}
            </span>
          </div>
          <div className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300 font-mono">
            <div className="truncate">Project: {fcm?.projectId || 'Not set'}</div>
            <div className="truncate">Account: {fcm?.clientEmailMasked || 'Missing'}</div>
            <div>OAuth Cache: {fcm?.tokenCached ? 'Warm' : 'Cold'} · {fcm?.activeTokens ?? 0} token(s)</div>
          </div>
        </div>

        {/* Android google-services.json Card */}
        <div
          className={`rounded-2xl border p-4 space-y-2 ${
            fcm?.googleServicesJsonPresent && fcm.googleServicesPackageMatch
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/40 dark:bg-emerald-950/20'
              : 'border-amber-200 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/20'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Android Config
            </span>
            <span
              className={`font-mono text-[10px] font-bold uppercase ${
                fcm?.googleServicesJsonPresent && fcm.googleServicesPackageMatch
                  ? 'text-emerald-800 dark:text-emerald-300'
                  : 'text-amber-900 dark:text-amber-300'
              }`}
            >
              {fcm?.googleServicesJsonPresent
                ? fcm.googleServicesPackageMatch
                  ? 'MATCHED'
                  : 'PKG MISMATCH'
                : 'MISSING'}
            </span>
          </div>
          <div className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300 font-mono">
            <div>File: google-services.json</div>
            <div className="truncate">Pkg: {fcm?.expectedPackage || 'health.growlife.app'}</div>
            <div>
              This Browser: {browserState.permission} · SW {browserState.swRegistered ? 'ON' : 'OFF'}
            </div>
          </div>
        </div>

        {/* Delivery Telemetry Card */}
        <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Delivery Metrics
            </span>
            <span className="font-mono text-[10px] font-bold tabular-nums text-slate-600 dark:text-slate-300">
              {summary?.totalLogged ?? 0} EVENTS
            </span>
          </div>
          <div className="space-y-1 text-[11px] text-slate-700 dark:text-slate-300 font-mono tabular-nums">
            <div>
              Delivered: {summary?.deliveredCount ?? 0} ({summary?.successRatePct ?? 0}%)
            </div>
            <div>
              Failed: {summary?.failedCount ?? 0} · Expired: {summary?.expiredPrunedCount ?? 0}
            </div>
            <div>
              Avg Latency: {summary?.avgLatencyMs ? `${summary.avgLatencyMs} ms` : '—'} · Dry: {summary?.dryRunCount ?? 0}
            </div>
          </div>
        </div>
      </div>

      {/* Missing FCM Setup Callout */}
      {fcm && fcm.missingRequirements.length > 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 px-4 py-3 text-xs text-amber-950 dark:text-amber-200 space-y-1">
          <div className="font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            Pending FCM Native Android Requirements
          </div>
          <p className="text-[11px] leading-relaxed">
            Missing: <span className="font-mono">{fcm.missingRequirements.join(' · ')}</span>. You can still test live Web Push VAPID delivery and inspect FCM HTTP v1 dry-run JSON payloads below.
          </p>
        </div>
      )}

      {/* Interactive Test & Payload Console */}
      <form
        onSubmit={(e) => void handleRunTest(e)}
        className="rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Send className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Test Payload Dispatcher &amp; Dry-Run Console
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
              Dry-run builds exact serialized payloads and checks the 4 KB limit without contacting FCM or browser push servers.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {TEST_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setCategory(preset.category);
                  setTitle(preset.title);
                  setBody(preset.body);
                }}
                className="rounded-lg border border-[#D5E2DA] dark:border-slate-700 bg-[#F5F8F6] dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-colors"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Channel</span>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as PushTargetChannel)}
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F5F8F6] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="both">Both (Web Push + FCM)</option>
              <option value="webpush">Web Push VAPID Only</option>
              <option value="fcm">FCM HTTP v1 Only</option>
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Target Account</span>
            <select
              value={targetUserId}
              onChange={(e) => setTargetUserId(e.target.value)}
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F5F8F6] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {(snapshot?.targetUsers || []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role}) — {u.webPushCount}W / {u.fcmCount}F
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Device Scope</span>
            <select
              value={selectedDeviceId}
              onChange={(e) => setSelectedDeviceId(e.target.value)}
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F5F8F6] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              <option value="">All matching devices ({devicesForSelectedUser.length})</option>
              {devicesForSelectedUser.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.channel.toUpperCase()}] {d.deviceLabel} ({d.targetPreview})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Alert Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as AppNotification['category'])}
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F5F8F6] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Notification Title ({title.length}/80)
            </span>
            <input
              type="text"
              maxLength={80}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F5F8F6] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              Notification Body ({body.length}/220)
            </span>
            <input
              type="text"
              maxLength={220}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F5F8F6] dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={dryRun}
              onChange={(e) => setDryRun(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            Dry-Run Preview Only (inspect JSON &amp; byte budget without dispatching)
          </label>

          <button
            type="submit"
            disabled={testing || !canRunActions}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-xs font-bold transition-colors disabled:opacity-60"
          >
            {dryRun ? <Eye className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
            {testing ? 'Running…' : dryRun ? 'Generate Payload Preview' : 'Send Live Test Push'}
          </button>
        </div>

        {lastTest?.warning && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
            {lastTest.warning}
          </div>
        )}
      </form>

      {/* Payload Inspector (Shown After Preview or Test) */}
      {lastTest && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {lastTest.payloadPreviews.webpush && (() => {
            const p = lastTest.payloadPreviews.webpush;
            const pct = Math.min(100, Math.round((p.bytes / p.maxBytes) * 100));
            return (
              <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      Web Push VAPID Payload
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyPayload('webpush', p.json)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D5E2DA] dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {copiedPayload === 'webpush' ? <Check className="w-3 h-3 text-emerald-600" /> : <Clipboard className="w-3 h-3" />}
                    {copiedPayload === 'webpush' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  <span>urgency={p.urgency} · link={p.deepLink}</span>
                  <span>{p.bytes} / {p.maxBytes} B ({pct}%)</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${pct > 85 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <pre className="rounded-xl bg-[#070B12] text-emerald-200 p-3 text-[11px] font-mono overflow-x-auto max-h-60">
                  {prettyJson(p.json)}
                </pre>
              </div>
            );
          })()}

          {lastTest.payloadPreviews.fcm && (() => {
            const p = lastTest.payloadPreviews.fcm;
            const pct = Math.min(100, Math.round((p.bytes / p.maxBytes) * 100));
            return (
              <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      FCM HTTP v1 Payload
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyPayload('fcm', p.json)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D5E2DA] dark:border-slate-700 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {copiedPayload === 'fcm' ? <Check className="w-3 h-3 text-emerald-600" /> : <Clipboard className="w-3 h-3" />}
                    {copiedPayload === 'fcm' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  <span>priority={p.priority} · ch={p.channelId}</span>
                  <span>{p.bytes} / {p.maxBytes} B ({pct}%)</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${pct > 85 ? 'bg-amber-500' : 'bg-emerald-600'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <pre className="rounded-xl bg-[#070B12] text-emerald-200 p-3 text-[11px] font-mono overflow-x-auto max-h-60">
                  {prettyJson(p.json)}
                </pre>
              </div>
            );
          })()}
        </div>
      )}

      {/* Registered Devices Table */}
      <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Registered Push Devices ({snapshot?.devices.length ?? 0})
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Tokens and endpoints are masked server-side.
          </span>
        </div>

        {(snapshot?.devices.length ?? 0) === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No Web Push subscriptions or Android FCM tokens registered yet. Enable notifications from a signed-in device to test live delivery.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-[#DCE5DF] dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Channel</th>
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Device &amp; Masked Target</th>
                  <th className="py-2 pr-3">Last Delivered</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {snapshot!.devices.map((dev) => (
                  <tr key={dev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span className="font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">
                        {dev.channel}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-slate-900 dark:text-white font-medium">
                      {dev.userName}{' '}
                      <span className="text-[11px] font-normal text-slate-500">({dev.userRole})</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {dev.deviceLabel}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {dev.targetPreview}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {formatShortTime(dev.lastDeliveredAt)}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyDeviceId === dev.id || !canRunActions}
                        onClick={() => void handlePruneDevice(dev.channel, dev.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-800/70 px-2 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50"
                      >
                        <Trash2 className="w-3 h-3" />
                        Prune
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delivery Log */}
      <div className="rounded-2xl border border-[#D5E2DA] dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Recent Delivery Log ({filteredLogs.length})
            </h3>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'webpush', label: 'Web Push' },
                  { id: 'fcm', label: 'FCM' },
                  { id: 'failed', label: 'Failed / Expired' },
                  { id: 'dry_run', label: 'Dry Run' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLogFilter(tab.id)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    logFilter === tab.id
                      ? 'bg-emerald-700 text-white'
                      : 'bg-[#F5F8F6] dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={clearingLogs || !canRunActions || (snapshot?.logs.length ?? 0) === 0}
            onClick={() => void handleClearLogs()}
            className="inline-flex items-center gap-1 rounded-lg border border-[#D5E2DA] dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            Clear Log
          </button>
        </div>

        {filteredLogs.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            No matching delivery attempts logged yet. Run a Dry-Run Preview or Send Live Test Push above.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 border-b border-[#DCE5DF] dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Source / Channel</th>
                  <th className="py-2 pr-3">Target</th>
                  <th className="py-2 pr-3">Size / HTTP</th>
                  <th className="py-2 pr-3">Latency</th>
                  <th className="py-2">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatShortTime(log.timestamp)}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span className="font-mono text-[10px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
                        {log.channel}
                      </span>
                      <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {log.source.replace('_', '-')}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {log.userName} · <span className="text-slate-500 font-normal">{log.category}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {log.targetPreview}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {log.payloadBytes} B · {log.httpStatus ?? '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {log.latencyMs > 0 ? `${log.latencyMs} ms` : '—'}
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`inline-block font-mono text-[10px] font-bold uppercase px-2 py-0.5 rounded ${outcomeBadgeClass(log.outcome)}`}
                      >
                        {log.outcome.replace('_', ' ')}
                      </span>
                      {log.errorMessage && (
                        <div className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5 max-w-xs truncate" title={log.errorMessage}>
                          {log.errorCode ? `${log.errorCode}: ` : ''}
                          {log.errorMessage}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </MotionSection>
  );
};
