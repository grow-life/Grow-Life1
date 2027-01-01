import type { AppNotification } from '../types/grow-life.ts';

export type AlertSoundMode = 'all' | 'urgent_only' | 'muted';

export type AlertToneKind = 'medication' | 'urgent' | 'default';

export type AlertRuleKey =
  | 'medication'
  | 'visit_delay'
  | 'tracking_visit'
  | 'payment_wallet';

export type AlertSoundCueId =
  | 'soft_chime'
  | 'clinical_pulse'
  | 'urgent_triad'
  | 'gentle_marimba'
  | 'double_beep'
  | 'silent';

export type AlertSoundProfile = Record<AlertRuleKey, AlertSoundCueId>;

export const ALERT_SOUND_CUES: {
  id: AlertSoundCueId;
  label: string;
  description: string;
}[] = [
  { id: 'soft_chime', label: 'Soft Bell', description: 'Warm 2-note gentle chime' },
  { id: 'clinical_pulse', label: 'Calm Harmonic', description: 'Smooth 2-note soothing tone' },
  { id: 'urgent_triad', label: 'Warm Priority Chime', description: 'Gentle 3-note warm chord' },
  { id: 'gentle_marimba', label: 'Gentle Marimba', description: 'Soft 3-note ascending bell' },
  { id: 'double_beep', label: 'Arrival Whisper Bell', description: 'Soft 2-note arrival chime' },
  { id: 'silent', label: 'Silent (Visual Only)', description: 'No audio for this alert type' },
];

export const DEFAULT_ALERT_SOUND_PROFILE: AlertSoundProfile = {
  medication: 'gentle_marimba',
  visit_delay: 'urgent_triad',
  tracking_visit: 'double_beep',
  payment_wallet: 'soft_chime',
};

const STORAGE_KEY = 'grow_life_alert_sound_profile_v1';

let sharedAudioCtx: AudioContext | null = null;
let lastChimeAtMs = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

export function loadAlertSoundProfile(): AlertSoundProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_ALERT_SOUND_PROFILE };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_ALERT_SOUND_PROFILE };
    const parsed = JSON.parse(raw) as Partial<AlertSoundProfile>;
    const validCueIds = new Set<string>(ALERT_SOUND_CUES.map((c) => c.id));
    const merged: AlertSoundProfile = { ...DEFAULT_ALERT_SOUND_PROFILE };
    for (const key of Object.keys(DEFAULT_ALERT_SOUND_PROFILE) as AlertRuleKey[]) {
      const candidate = parsed[key];
      if (candidate && validCueIds.has(candidate)) {
        merged[key] = candidate;
      }
    }
    return merged;
  } catch {
    return { ...DEFAULT_ALERT_SOUND_PROFILE };
  }
}

export function saveAlertSoundProfile(profile: AlertSoundProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function classifyNotificationRuleKey(
  category: AppNotification['category'],
  title = '',
): AlertRuleKey {
  const lower = title.toLowerCase();
  if (category === 'medication') return 'medication';
  if (
    category === 'support' ||
    category === 'refund' ||
    lower.includes('ambulance dispatch') ||
    lower.includes('emergency dispatch') ||
    lower.includes('delay') ||
    lower.includes('schedule update') ||
    lower.includes('updated arrival') ||
    lower.includes('backup') ||
    lower.includes('reassigned') ||
    lower.includes('cancel') ||
    lower.includes('priority') ||
    lower.includes('urgent')
  ) {
    return 'visit_delay';
  }
  if (category === 'tracking' || category === 'reminder' || category === 'chat') {
    return 'tracking_visit';
  }
  return 'payment_wallet';
}

export function classifyNotificationTone(
  category: AppNotification['category'],
  title = '',
): AlertToneKind {
  const rule = classifyNotificationRuleKey(category, title);
  if (rule === 'medication') return 'medication';
  if (rule === 'visit_delay') return 'urgent';
  return 'default';
}

function scheduleTone(
  ctx: AudioContext,
  freqHz: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
) {
  const startAt = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqHz, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(gainPeak, startAt + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + durationSec + 0.03);
}

export function playCueSound(
  cueId: AlertSoundCueId,
  options?: { loud?: boolean; skipCooldown?: boolean },
): boolean {
  if (cueId === 'silent') return false;

  const now = Date.now();
  if (!options?.skipCooldown && now - lastChimeAtMs < 900) {
    return false;
  }
  lastChimeAtMs = now;

  try {
    const ctx = getAudioContext();
    if (!ctx) return false;
    const peak = options?.loud ? 0.15 : 0.095;

    switch (cueId) {
      case 'urgent_triad':
        scheduleTone(ctx, 523.25, 0.0, 0.2, peak, 'sine');
        scheduleTone(ctx, 659.25, 0.16, 0.22, peak, 'sine');
        scheduleTone(ctx, 783.99, 0.34, 0.32, peak * 0.9, 'sine');
        break;
      case 'gentle_marimba':
        scheduleTone(ctx, 523.25, 0.0, 0.2, peak * 0.95, 'sine');
        scheduleTone(ctx, 659.25, 0.14, 0.2, peak * 0.95, 'sine');
        scheduleTone(ctx, 783.99, 0.28, 0.3, peak * 0.9, 'sine');
        break;
      case 'double_beep':
        scheduleTone(ctx, 587.33, 0.0, 0.16, peak * 0.85, 'sine');
        scheduleTone(ctx, 739.99, 0.16, 0.24, peak * 0.85, 'sine');
        break;
      case 'clinical_pulse':
        scheduleTone(ctx, 493.88, 0.0, 0.2, peak * 0.9, 'sine');
        scheduleTone(ctx, 659.25, 0.17, 0.28, peak * 0.85, 'sine');
        break;
      case 'soft_chime':
      default:
        scheduleTone(ctx, 523.25, 0.0, 0.2, peak * 0.8, 'sine');
        scheduleTone(ctx, 659.25, 0.17, 0.28, peak * 0.8, 'sine');
        break;
    }
    return true;
  } catch {
    return false;
  }
}

export function playAlertSound(
  kind: AlertToneKind,
  mode: AlertSoundMode,
  options?: { force?: boolean; loud?: boolean; profile?: AlertSoundProfile },
): boolean {
  if (mode === 'muted' && !options?.force) return false;
  if (mode === 'urgent_only' && kind === 'default' && !options?.force) return false;

  const profile = options?.profile ?? DEFAULT_ALERT_SOUND_PROFILE;
  const cueId: AlertSoundCueId =
    kind === 'urgent'
      ? profile.visit_delay
      : kind === 'medication'
        ? profile.medication
        : profile.payment_wallet;

  return playCueSound(cueId, {
    loud: options?.loud,
    skipCooldown: options?.force,
  });
}

export function playAlertSoundForNotification(
  category: AppNotification['category'],
  title: string,
  mode: AlertSoundMode,
  profile: AlertSoundProfile,
  options?: { force?: boolean; loud?: boolean },
): boolean {
  const lower = title.toLowerCase();
  if (
    (lower.includes('urgent ambulance') || lower.includes('emergency ambulance dispatch')) &&
    mode !== 'muted'
  ) {
    return playAmbulanceSirenBurst({ force: options?.force, loud: true });
  }

  const ruleKey = classifyNotificationRuleKey(category, title);
  const isUrgent = ruleKey === 'visit_delay';

  if (mode === 'muted' && !options?.force) return false;
  if (mode === 'urgent_only' && !isUrgent && !options?.force) return false;

  const cueId = profile[ruleKey];
  return playCueSound(cueId, {
    loud: options?.loud,
    skipCooldown: options?.force,
  });
}

// ============================================================================
// High-Priority EMS Ambulance Dispatch Siren Engine (Hi-Lo + Yelp Sweep)
// ============================================================================
let lastSirenBurstMs = 0;
let activeSirenIntervalId: ReturnType<typeof setInterval> | null = null;
let sirenLoopActive = false;

export function isAmbulanceSirenActive(): boolean {
  return sirenLoopActive;
}

export function playAmbulanceSirenBurst(options?: {
  force?: boolean;
  loud?: boolean;
  vibrate?: boolean;
}): boolean {
  const now = Date.now();
  if (!options?.force && now - lastSirenBurstMs < 1400) {
    return false;
  }
  lastSirenBurstMs = now;

  if (options?.vibrate !== false && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([260, 90, 260, 90, 420]);
    } catch {
      // Ignore vibration permission restrictions
    }
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return false;

    const baseTime = ctx.currentTime;
    const peak = options?.loud === false ? 0.14 : 0.22;

    // Dual-oscillator filtered EMS hi-lo siren (720 Hz -> 1080 Hz -> 720 Hz -> 1080 Hz -> 720 Hz)
    const primaryOsc = ctx.createOscillator();
    const harmonicOsc = ctx.createOscillator();
    const lowpass = ctx.createBiquadFilter();
    const masterGain = ctx.createGain();

    primaryOsc.type = 'sawtooth';
    harmonicOsc.type = 'triangle';
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(2200, baseTime);
    lowpass.Q.setValueAtTime(1.4, baseTime);

    const sequence: Array<{ offset: number; freq: number }> = [
      { offset: 0.0, freq: 720 },
      { offset: 0.06, freq: 1080 },
      { offset: 0.34, freq: 1080 },
      { offset: 0.4, freq: 720 },
      { offset: 0.72, freq: 720 },
      { offset: 0.78, freq: 1080 },
      { offset: 1.08, freq: 1080 },
      { offset: 1.14, freq: 720 },
      { offset: 1.46, freq: 720 },
      { offset: 1.52, freq: 1080 },
      { offset: 1.84, freq: 1080 },
      { offset: 1.9, freq: 720 },
    ];

    primaryOsc.frequency.setValueAtTime(720, baseTime);
    harmonicOsc.frequency.setValueAtTime(720 * 1.5, baseTime);
    for (const step of sequence) {
      primaryOsc.frequency.linearRampToValueAtTime(step.freq, baseTime + step.offset);
      harmonicOsc.frequency.linearRampToValueAtTime(step.freq * 1.5, baseTime + step.offset);
    }

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.32, baseTime);

    masterGain.gain.setValueAtTime(0.0001, baseTime);
    masterGain.gain.exponentialRampToValueAtTime(peak, baseTime + 0.04);
    masterGain.gain.setValueAtTime(peak, baseTime + 1.85);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, baseTime + 2.02);

    primaryOsc.connect(lowpass);
    harmonicOsc.connect(harmonicGain);
    harmonicGain.connect(lowpass);
    lowpass.connect(masterGain);
    masterGain.connect(ctx.destination);

    primaryOsc.start(baseTime);
    harmonicOsc.start(baseTime);
    primaryOsc.stop(baseTime + 2.05);
    harmonicOsc.stop(baseTime + 2.05);

    return true;
  } catch {
    return false;
  }
}

export function stopAmbulanceSirenLoop(): void {
  if (activeSirenIntervalId !== null) {
    clearInterval(activeSirenIntervalId);
    activeSirenIntervalId = null;
  }
  sirenLoopActive = false;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(0);
    } catch {
      // Ignore vibration errors
    }
  }
}

export function startAmbulanceSirenLoop(options?: {
  intervalMs?: number;
  loud?: boolean;
  onCycle?: () => void;
}): () => void {
  stopAmbulanceSirenLoop();
  sirenLoopActive = true;
  playAmbulanceSirenBurst({ force: true, loud: options?.loud ?? true });
  options?.onCycle?.();

  const repeatEveryMs = Math.max(2200, options?.intervalMs ?? 2700);
  activeSirenIntervalId = setInterval(() => {
    if (!sirenLoopActive) return;
    playAmbulanceSirenBurst({ force: true, loud: options?.loud ?? true });
    options?.onCycle?.();
  }, repeatEveryMs);

  return () => {
    stopAmbulanceSirenLoop();
  };
}

