import React, { useEffect, useMemo, useState } from 'react';
import { SwipeDismissSheet } from './navigation/SwipeDismissSheet.tsx';
import { triggerHapticTap } from '../utils/haptics.ts';
import {
  ArrowRight,
  Bell,
  BellRing,
  Camera,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  MapPin,
  MessageSquare,
  Music,
  Pill,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Target,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ALERT_SOUND_CUES,
  DEFAULT_ALERT_SOUND_PROFILE,
  classifyNotificationTone,
  type AlertRuleKey,
  type AlertSoundCueId,
  type AlertSoundMode,
  type AlertSoundProfile,
  type AlertToneKind,
} from '../utils/alertSoundEngine.ts';
import {
  checkAndroidRuntimePermissions,
  ensureCameraPermission,
  requestLocationPermissionOnly,
  type AndroidRuntimePermissionsSnapshot,
} from '../utils/nativeAndroidBridge.ts';
import type { AppNotification } from '../types/grow-life.ts';

type AlertFilter = 'all' | 'unread' | 'chat' | 'care';

interface NotificationsDrawerProps {
  open: boolean;
  notifications: AppNotification[];
  pushPermission: NotificationPermission | 'unsupported';
  bgPushSupported?: boolean;
  bgPushDeviceCount?: number;
  isAuthenticated?: boolean;
  soundMode: AlertSoundMode;
  soundProfile: AlertSoundProfile;
  onChangeSoundMode: (mode: AlertSoundMode) => void;
  onChangeSoundProfile: (profile: AlertSoundProfile) => void;
  onPreviewCue: (cueId: AlertSoundCueId, label?: string) => void;
  onTestSound: (kind: AlertToneKind) => void;
  onRequestPushPermission: () => Promise<void>;
  onDisableBackgroundPush?: () => Promise<void>;
  onTestLockScreenPush?: (kind: 'medication' | 'arrival' | 'chat') => Promise<void>;
  onMarkOneRead: (id: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onClearRead: () => Promise<void>;
  onSnoozeAlert: (notif: AppNotification) => void;
  onNavigateAction?: (notif: AppNotification) => void;
  onClose: () => void;
}

const SOUND_RULE_ROWS: {
  key: AlertRuleKey;
  title: string;
  severityLabel: string;
  icon: React.ReactNode;
}[] = [
  {
    key: 'medication',
    title: 'Medication Doses',
    severityLabel: 'Daily dose bell',
    icon: <Pill className="w-3.5 h-3.5 text-teal-700" />,
  },
  {
    key: 'visit_delay',
    title: 'Schedule & Care Updates',
    severityLabel: 'Priority calm chime',
    icon: <Clock className="w-3.5 h-3.5 text-sky-700" />,
  },
  {
    key: 'tracking_visit',
    title: 'Live Visit & Arrival',
    severityLabel: 'Doorstep tracking',
    icon: <MapPin className="w-3.5 h-3.5 text-emerald-700" />,
  },
  {
    key: 'payment_wallet',
    title: 'Payments & Account',
    severityLabel: 'Low priority',
    icon: <CreditCard className="w-3.5 h-3.5 text-indigo-700" />,
  },
];

function isPriorityCareNotification(notif: AppNotification): boolean {
  if (classifyNotificationTone(notif.category, notif.title) === 'urgent') {
    return true;
  }
  const combined = `${notif.category} ${notif.title} ${notif.body}`;
  return /\b(urgent|urgency|delay|delayed|updated arrival|schedule update|backup|reassigned|priority|action required|accept|consent)\b/i.test(
    combined,
  );
}

function getAlertVisualMeta(notif: AppNotification) {
  const combined = `${notif.title} ${notif.body}`;
  if (notif.category === 'chat' || notif.roomId) {
    return {
      label: 'Message',
      icon: <MessageSquare className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />,
      iconWrap: 'bg-emerald-50 dark:bg-emerald-950/60',
      actionLabel: 'Open Chat & Reply',
    };
  }
  if (notif.category === 'medication') {
    return {
      label: 'Medication',
      icon: <Pill className="w-4 h-4 text-teal-700 dark:text-teal-300" />,
      iconWrap: 'bg-teal-50 dark:bg-teal-950/60',
      actionLabel: 'Log Dose',
    };
  }
  if (/\b(goal|milestone|wellness)\b/i.test(combined)) {
    return {
      label: 'Wellness Goal',
      icon: <Target className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />,
      iconWrap: 'bg-emerald-50 dark:bg-emerald-950/60',
      actionLabel: 'Update Goal',
    };
  }
  if (notif.category === 'tracking') {
    return {
      label: 'Live Arrival',
      icon: <MapPin className="w-4 h-4 text-sky-700 dark:text-sky-300" />,
      iconWrap: 'bg-sky-50 dark:bg-sky-950/60',
      actionLabel: 'Track Live',
    };
  }
  if (notif.category === 'support' || notif.category === 'refund') {
    return {
      label: notif.category === 'refund' ? 'Auto Refund' : 'Care Support',
      icon: <Clock className="w-4 h-4 text-amber-700 dark:text-amber-300" />,
      iconWrap: 'bg-amber-50 dark:bg-amber-950/60',
      actionLabel: 'Review & Decide',
    };
  }
  if (notif.category === 'payment') {
    return {
      label: 'Wallet & Fee',
      icon: <CreditCard className="w-4 h-4 text-indigo-700 dark:text-indigo-300" />,
      iconWrap: 'bg-indigo-50 dark:bg-indigo-950/60',
      actionLabel: notif.visitId ? 'Review Visit' : 'Open Wallet',
    };
  }
  if (notif.category === 'verification') {
    return {
      label: 'Verification',
      icon: <BellRing className="w-4 h-4 text-sky-700 dark:text-sky-300" />,
      iconWrap: 'bg-sky-50 dark:bg-sky-950/60',
      actionLabel: 'Review & Decide',
    };
  }
  return {
    label: isPriorityCareNotification(notif) ? 'Priority Care' : 'Care Update',
    icon: <Bell className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />,
    iconWrap: 'bg-emerald-50 dark:bg-emerald-950/60',
    actionLabel: notif.visitId ? 'Open Visit & Decide' : 'Open Section',
  };
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  notifications,
  pushPermission,
  bgPushSupported = false,
  bgPushDeviceCount = 0,
  isAuthenticated = false,
  soundMode,
  soundProfile,
  onChangeSoundMode,
  onChangeSoundProfile,
  onPreviewCue,
  onTestSound,
  onRequestPushPermission,
  onDisableBackgroundPush,
  onTestLockScreenPush,
  onMarkOneRead,
  onMarkAllRead,
  onClearRead,
  onSnoozeAlert,
  onNavigateAction,
  onClose,
}) => {
  const [filter, setFilter] = useState<AlertFilter>('all');
  const [showSettingsPanel, setShowSettingsPanel] = useState(false);
  const [showSoundCustomizer, setShowSoundCustomizer] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [sendingTestKind, setSendingTestKind] = useState<'medication' | 'arrival' | 'chat' | null>(null);
  const [runtimePerms, setRuntimePerms] = useState<AndroidRuntimePermissionsSnapshot | null>(null);
  const [requestingPerm, setRequestingPerm] = useState<'location' | 'camera' | 'notifications' | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void checkAndroidRuntimePermissions().then((snap) => {
      if (active) setRuntimePerms(snap);
    });
    return () => {
      active = false;
    };
  }, [open, pushPermission]);

  const refreshPerms = async () => {
    const snap = await checkAndroidRuntimePermissions();
    setRuntimePerms(snap);
  };

  const counts = useMemo(() => {
    let unread = 0;
    let chat = 0;
    let care = 0;
    let read = 0;

    for (const n of notifications) {
      if (!n.read) unread += 1;
      else read += 1;
      if (n.category === 'chat' || n.roomId) chat += 1;
      else care += 1;
    }

    return {
      all: notifications.length,
      unread,
      chat,
      care,
      read,
    };
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'unread') return !n.read;
      if (filter === 'chat') return n.category === 'chat' || Boolean(n.roomId);
      if (filter === 'care') return !(n.category === 'chat' || Boolean(n.roomId));
      return true;
    });
  }, [notifications, filter]);

  if (!open) return null;

  const filterTabs: { id: AlertFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'unread', label: 'Unread', count: counts.unread },
    { id: 'care', label: 'Care & Visits', count: counts.care },
    { id: 'chat', label: 'Messages', count: counts.chat },
  ];

  const soundOptions: { id: AlertSoundMode; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'urgent_only', label: 'Priority' },
    { id: 'muted', label: 'Muted' },
  ];

  const handleAssignCue = (ruleKey: AlertRuleKey, cueId: AlertSoundCueId) => {
    const nextProfile: AlertSoundProfile = {
      ...soundProfile,
      [ruleKey]: cueId,
    };
    onChangeSoundProfile(nextProfile);
    if (cueId !== 'silent') {
      const cueMeta = ALERT_SOUND_CUES.find((c) => c.id === cueId);
      onPreviewCue(cueId, cueMeta?.label);
    }
  };

  const handleResetDefaults = () => {
    onChangeSoundProfile({ ...DEFAULT_ALERT_SOUND_PROFILE });
    onPreviewCue(DEFAULT_ALERT_SOUND_PROFILE.medication, 'Default chimes restored');
  };

  const cueLabelById = Object.fromEntries(ALERT_SOUND_CUES.map((c) => [c.id, c.label]));

  const handleDirectNotificationClick = (item: AppNotification) => {
    if (!item.read) {
      void onMarkOneRead(item.id);
    }
    if (onNavigateAction) {
      onNavigateAction(item);
    } else {
      onClose();
    }
  };

  return (
    <SwipeDismissSheet
      onClose={onClose}
      variant="drawer-right"
      backdropClassName="bg-slate-950/55 backdrop-blur-xs"
      ariaLabel="Care alerts and notifications"
      testId="notifications-sheet"
      handleTestId="notifications-sheet-drag-handle"
      handleBgClassName="bg-white dark:bg-slate-900"
      className="flex h-[90vh] sm:h-full w-full max-w-md flex-col rounded-t-3xl sm:rounded-none border-t sm:border-t-0 sm:border-l border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
    >
      {/* Clean Minimal Header */}
        <div className="flex items-center justify-between border-b border-[#DCE5DF] dark:border-slate-800 px-4 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 shrink-0">
              <Bell className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Care Alerts
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                {counts.unread > 0 ? `${counts.unread} unread · ` : ''}Tap any alert to decide
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSettingsPanel((v) => !v)}
              aria-expanded={showSettingsPanel}
              aria-label="Alert sound and push settings"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-semibold min-h-[38px] transition-colors ${
                showSettingsPanel
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-[#DCE5DF] dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {soundMode === 'muted' ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <SlidersHorizontal className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Sound &amp; Push</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Collapsible Sound & Push Controls (Hidden by default so alerts are front & center) */}
        {showSettingsPanel && (
          <div className="border-b border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                {soundMode === 'muted' ? (
                  <VolumeX className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                )}
                Chime Mode
              </span>

              <div className="inline-flex rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
                {soundOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-ripple="emerald"
                    onClick={() => {
                      triggerHapticTap('selection');
                      onChangeSoundMode(opt.id);
                    }}
                    className={`grow-life-ripple grow-life-press rounded-lg px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors min-h-[30px] ${
                      soundMode === opt.id
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-ripple="emerald"
                  onClick={() => {
                    triggerHapticTap('medium');
                    onTestSound('medication');
                  }}
                  className="grow-life-ripple grow-life-press inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 min-h-[32px]"
                >
                  <Bell className="w-3 h-3" />
                  Test Med
                </button>
                <button
                  type="button"
                  data-ripple="amber"
                  onClick={() => {
                    triggerHapticTap('medium');
                    onTestSound('urgent');
                  }}
                  className="grow-life-ripple grow-life-press inline-flex items-center gap-1 rounded-lg border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-sky-900 dark:text-sky-300 min-h-[32px]"
                >
                  <Clock className="w-3 h-3" />
                  Test Priority
                </button>
                <button
                  type="button"
                  onClick={() => setShowSoundCustomizer((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 dark:text-emerald-300 min-h-[32px]"
                >
                  <Music className="w-3 h-3" />
                  Cues
                  {showSoundCustomizer ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              </div>

              {bgPushDeviceCount > 0 && onDisableBackgroundPush ? (
                <button
                  type="button"
                  data-ripple="neutral"
                  onClick={() => {
                    triggerHapticTap('warning');
                    void onDisableBackgroundPush();
                  }}
                  className="grow-life-ripple grow-life-press rounded-lg border border-[#DCE5DF] dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  Pause Push
                </button>
              ) : (
                <button
                  type="button"
                  data-ripple="emerald"
                  onClick={() => {
                    triggerHapticTap('medium');
                    void onRequestPushPermission();
                  }}
                  className="grow-life-ripple grow-life-press inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white min-h-[32px]"
                >
                  <Smartphone className="w-3 h-3" />
                  {pushPermission === 'granted' ? 'Sync Push' : 'Enable Push'}
                </button>
              )}
            </div>

            {isAuthenticated && onTestLockScreenPush && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/80 dark:border-slate-800">
                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  Test Push:
                </span>
                {(
                  [
                    { kind: 'medication', label: 'Dose' },
                    { kind: 'arrival', label: 'Arrival' },
                    { kind: 'chat', label: 'Chat' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.kind}
                    type="button"
                    disabled={sendingTestKind !== null}
                    onClick={async () => {
                      setSendingTestKind(item.kind);
                      try {
                        await onTestLockScreenPush(item.kind);
                      } finally {
                        setSendingTestKind(null);
                      }
                    }}
                    className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[10px] font-semibold text-emerald-900 dark:text-emerald-300 disabled:opacity-50"
                  >
                    {sendingTestKind === item.kind ? 'Sending…' : item.label}
                  </button>
                ))}
              </div>
            )}

            {showSoundCustomizer && (
              <div className="rounded-xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-900 p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    Chime by Category
                  </span>
                  <button
                    type="button"
                    onClick={handleResetDefaults}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset
                  </button>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {SOUND_RULE_ROWS.map((row) => {
                    const assignedCue = soundProfile[row.key];
                    return (
                      <div key={row.key} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {row.icon}
                            <span className="truncate">{row.title}</span>
                          </div>
                          <p className="text-[10px] text-slate-500 dark:text-slate-400">{row.severityLabel}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <select
                            aria-label={`Audio cue for ${row.title}`}
                            value={assignedCue}
                            onChange={(e) => handleAssignCue(row.key, e.target.value as AlertSoundCueId)}
                            className="rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-[#F9FBFA] dark:bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 min-h-[32px]"
                          >
                            {ALERT_SOUND_CUES.map((cue) => (
                              <option key={cue.id} value={cue.id}>
                                {cue.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={assignedCue === 'silent'}
                            onClick={() => onPreviewCue(assignedCue, `${row.title}: ${cueLabelById[assignedCue]}`)}
                            aria-label={`Preview audio cue for ${row.title}`}
                            className="flex h-[32px] w-[32px] items-center justify-center rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 disabled:opacity-40"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Simple Filter Bar + Mark All Read */}
        <div className="border-b border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[34px] transition-colors ${
                  filter === tab.id
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono tabular-nums opacity-85">{tab.count}</span>
              </button>
            ))}
          </div>

          {(counts.unread > 0 || counts.read > 0) && (
            <div className="flex items-center justify-between gap-3 text-[11px]">
              {counts.unread > 0 ? (
                <button
                  type="button"
                  onClick={() => void onMarkAllRead()}
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark All Read ({counts.unread})
                </button>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">All alerts reviewed</span>
              )}

              {counts.read > 0 && (
                <button
                  type="button"
                  disabled={clearing}
                  onClick={async () => {
                    setClearing(true);
                    try {
                      await onClearRead();
                    } finally {
                      setClearing(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 disabled:opacity-50 whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear Read ({counts.read})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Simple, Click-to-Decide Alert Feed */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {filteredNotifications.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
              <Bell className="w-7 h-7 mx-auto text-emerald-600/60 dark:text-emerald-400/60" />
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                All caught up
              </p>
              <p>
                Doctor arrivals, medication reminders, booking updates, and messages appear here—tap any alert to go straight to that section and decide.
              </p>
            </div>
          ) : (
            filteredNotifications.map((item) => {
              const meta = getAlertVisualMeta(item);
              const canSnooze = item.category === 'medication' || item.category === 'reminder';

              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${item.title} — ${meta.actionLabel}`}
                  onClick={() => handleDirectNotificationClick(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleDirectNotificationClick(item);
                    }
                  }}
                  className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer group ${
                    item.read
                      ? 'bg-white dark:bg-slate-900 hover:bg-slate-100/55 dark:hover:bg-slate-800'
                      : 'bg-emerald-50/45 dark:bg-slate-800/70 hover:bg-emerald-50/80 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${meta.iconWrap}`}
                    >
                      {meta.icon}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                          {meta.label}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!item.read && (
                            <span
                              aria-label="Unread"
                              className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400"
                            />
                          )}
                          <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {new Date(item.createdAt).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>

                      <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300 line-clamp-2">
                        {item.body}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 group-hover:underline">
                          {meta.actionLabel}
                          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>

                        {canSnooze && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSnoozeAlert(item);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 min-h-[30px]"
                          >
                            <Clock className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                            Snooze 15m
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Compact Bottom Permissions Bar (Location, Camera & Alerts) */}
        {runtimePerms && (
          <div className="border-t border-[#DCE5DF] dark:border-slate-800 bg-[#F9FBFA] dark:bg-slate-800/70 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-slate-900 dark:text-white">
                Device Permissions (Location, Camera &amp; Alerts)
              </p>
              <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                {runtimePerms.isNative ? 'Android APK' : 'PWA / Web'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                disabled={requestingPerm !== null}
                onClick={async () => {
                  setRequestingPerm('location');
                  await requestLocationPermissionOnly();
                  await refreshPerms();
                  setRequestingPerm(null);
                }}
                className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors min-h-[34px] ${
                  runtimePerms.location === 'granted'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-1 truncate">
                  <MapPin className="w-3 h-3 shrink-0" />
                  Location
                </span>
                <span className="uppercase">{runtimePerms.location === 'granted' ? 'OK' : 'Allow'}</span>
              </button>

              <button
                type="button"
                disabled={requestingPerm !== null}
                onClick={async () => {
                  setRequestingPerm('camera');
                  await ensureCameraPermission();
                  await refreshPerms();
                  setRequestingPerm(null);
                }}
                className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors min-h-[34px] ${
                  runtimePerms.camera === 'granted'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-1 truncate">
                  <Camera className="w-3 h-3 shrink-0" />
                  Camera
                </span>
                <span className="uppercase">{runtimePerms.camera === 'granted' ? 'OK' : 'Allow'}</span>
              </button>

              <button
                type="button"
                disabled={requestingPerm !== null}
                onClick={async () => {
                  setRequestingPerm('notifications');
                  await onRequestPushPermission();
                  await refreshPerms();
                  setRequestingPerm(null);
                }}
                className={`flex items-center justify-between gap-1 rounded-lg border px-2 py-1.5 text-[10px] font-semibold transition-colors min-h-[34px] ${
                  runtimePerms.notifications === 'granted'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                <span className="inline-flex items-center gap-1 truncate">
                  <Bell className="w-3 h-3 shrink-0" />
                  Alerts
                </span>
                <span className="uppercase">
                  {runtimePerms.notifications === 'granted' ? 'OK' : 'Allow'}
                </span>
              </button>
            </div>
          </div>
        )}
    </SwipeDismissSheet>
  );
};
