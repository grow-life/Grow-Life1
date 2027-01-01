import type { AppLanguage } from './i18n.ts';
import type { AlertSoundMode } from './alertSoundEngine.ts';
import type { FontScaleId, FontVoiceId } from '../components/FontPersonalizeControl.tsx';

// Constants synced verbatim with firebase-blueprint.json & firestore.rules
export const FIRESTORE_ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const SCHEDULE_TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const ALLOWED_LANGUAGES: readonly AppLanguage[] = ['English', 'Hindi', 'Haryanvi'];
export const ALLOWED_THEMES = ['light', 'dark'] as const;
export const ALLOWED_FONT_VOICES: readonly FontVoiceId[] = ['signature', 'editorial', 'crisp'];
export const ALLOWED_FONT_SCALES: readonly FontScaleId[] = ['standard', 'comfortable'];
export const ALLOWED_ALERT_SOUND_MODES: readonly AlertSoundMode[] = [
  'all',
  'urgent_only',
  'muted',
];
export const ALLOWED_REMINDER_FREQUENCIES = [
  'once_daily',
  'twice_daily',
  'thrice_daily',
  'weekly',
  'as_needed',
] as const;
export const ALLOWED_GOAL_CATEGORIES = [
  'hydration',
  'walking',
  'sleep',
  'breathing',
  'nutrition',
  'checkup',
] as const;
export const ALLOWED_LIFECYCLE_STATUSES = ['active', 'paused', 'completed'] as const;

export type CloudTheme = (typeof ALLOWED_THEMES)[number];
export type ReminderFrequency = (typeof ALLOWED_REMINDER_FREQUENCIES)[number];
export type WellnessGoalCategory = (typeof ALLOWED_GOAL_CATEGORIES)[number];
export type LifecycleStatus = (typeof ALLOWED_LIFECYCLE_STATUSES)[number];

export interface UserPreferencesPayload {
  displayName: string;
  email: string;
  language: AppLanguage;
  theme: CloudTheme;
  fontVoice: FontVoiceId;
  fontScale: FontScaleId;
  elderMode: boolean;
  alertSoundMode: AlertSoundMode;
  welcomeTourSeen: boolean;
}

export interface MedicationReminderPayload {
  name: string;
  dosage: string;
  scheduleTime: string;
  frequency: ReminderFrequency;
  status: LifecycleStatus;
  lastTakenDate?: string;
  notes?: string;
}

export interface WellnessGoalPayload {
  title: string;
  category: WellnessGoalCategory;
  targetCount: number;
  completedCount: number;
  status: LifecycleStatus;
}

export function isValidFirestoreId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && FIRESTORE_ID_PATTERN.test(id);
}

function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function sanitizeUserPreferencesPayload(
  input: UserPreferencesPayload,
): UserPreferencesPayload {
  const displayName = clampText(input.displayName || 'Grow-Life User', 80) || 'Grow-Life User';
  const email = clampText(input.email, 160).toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length < 3) {
    throw new Error('A valid verified email address is required for cloud sync.');
  }

  return {
    displayName,
    email,
    language: ALLOWED_LANGUAGES.includes(input.language) ? input.language : 'English',
    theme: ALLOWED_THEMES.includes(input.theme) ? input.theme : 'light',
    fontVoice: ALLOWED_FONT_VOICES.includes(input.fontVoice) ? input.fontVoice : 'signature',
    fontScale: ALLOWED_FONT_SCALES.includes(input.fontScale) ? input.fontScale : 'standard',
    elderMode: Boolean(input.elderMode),
    alertSoundMode: ALLOWED_ALERT_SOUND_MODES.includes(input.alertSoundMode)
      ? input.alertSoundMode
      : 'all',
    welcomeTourSeen: Boolean(input.welcomeTourSeen),
  };
}

export function sanitizeMedicationReminderPayload(
  input: MedicationReminderPayload,
): MedicationReminderPayload {
  const name = clampText(input.name, 120);
  const dosage = clampText(input.dosage, 60);
  if (!name) throw new Error('Medication name is required (1-120 characters).');
  if (!dosage) throw new Error('Dosage is required (1-60 characters).');
  if (!SCHEDULE_TIME_PATTERN.test(input.scheduleTime)) {
    throw new Error('Schedule time must be in 24-hour HH:mm format.');
  }

  const out: MedicationReminderPayload = {
    name,
    dosage,
    scheduleTime: input.scheduleTime,
    frequency: ALLOWED_REMINDER_FREQUENCIES.includes(input.frequency)
      ? input.frequency
      : 'once_daily',
    status: ALLOWED_LIFECYCLE_STATUSES.includes(input.status) ? input.status : 'active',
  };

  if (input.lastTakenDate !== undefined) {
    if (!ISO_DATE_PATTERN.test(input.lastTakenDate)) {
      throw new Error('Last taken date must use YYYY-MM-DD format.');
    }
    out.lastTakenDate = input.lastTakenDate;
  }

  if (input.notes !== undefined) {
    out.notes = clampText(input.notes, 240);
  }

  return out;
}

export function sanitizeWellnessGoalPayload(input: WellnessGoalPayload): WellnessGoalPayload {
  const title = clampText(input.title, 100);
  if (!title) throw new Error('Goal title is required (1-100 characters).');

  const targetCount = Math.trunc(Number(input.targetCount));
  const completedCount = Math.trunc(Number(input.completedCount));

  if (!Number.isInteger(targetCount) || targetCount < 1 || targetCount > 10000) {
    throw new Error('Target count must be an integer between 1 and 10000.');
  }
  if (!Number.isInteger(completedCount) || completedCount < 0 || completedCount > 10000) {
    throw new Error('Completed count must be an integer between 0 and 10000.');
  }

  return {
    title,
    category: ALLOWED_GOAL_CATEGORIES.includes(input.category) ? input.category : 'hydration',
    targetCount,
    completedCount,
    status: ALLOWED_LIFECYCLE_STATUSES.includes(input.status) ? input.status : 'active',
  };
}
