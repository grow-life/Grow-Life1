import type {
  ClinicalConsultationSummary,
  MedicationMealTiming,
  MedicationPlan,
  VisitRecord,
} from '../types/grow-life.ts';
import type { AppLanguage } from './i18n.ts';

const SPEECH_LOCALE_BY_LANGUAGE: Record<string, string> = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Haryanvi: 'hi-IN',
  Kannada: 'kn-IN',
  Tamil: 'ta-IN',
  Telugu: 'te-IN',
  Malayalam: 'ml-IN',
  Marathi: 'mr-IN',
  Bengali: 'bn-IN',
};

export function resolveSpeechLocale(language: AppLanguage | string): string {
  return SPEECH_LOCALE_BY_LANGUAGE[language] || 'en-IN';
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function'
  );
}

export function stopSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis?.cancel?.();
  } catch {
    // Ignore browser speech cancellation quirks
  }
}

export function speakTextInLanguage(
  text: string,
  language: AppLanguage | string,
  callbacks?: {
    rate?: number;
    pitch?: number;
    onEnd?: () => void;
    onError?: () => void;
  },
): boolean {
  if (!text.trim() || !isSpeechSynthesisSupported()) {
    return false;
  }

  const locale = resolveSpeechLocale(language);

  try {
    window.speechSynthesis.cancel();

    const UtteranceCtor =
      typeof window !== 'undefined' && 'SpeechSynthesisUtterance' in window
        ? window.SpeechSynthesisUtterance
        : globalThis.SpeechSynthesisUtterance;

    if (!UtteranceCtor) {
      return false;
    }

    const utterance = new UtteranceCtor(text);
    utterance.lang = locale;
    const defaultRate = language === 'English' ? 0.92 : 0.88;
    utterance.rate =
      typeof callbacks?.rate === 'number' && Number.isFinite(callbacks.rate)
        ? Math.min(1.3, Math.max(0.65, callbacks.rate))
        : defaultRate;
    utterance.pitch =
      typeof callbacks?.pitch === 'number' && Number.isFinite(callbacks.pitch)
        ? callbacks.pitch
        : 1;

    if (typeof window.speechSynthesis.getVoices === 'function') {
      const voices = window.speechSynthesis.getVoices() || [];
      const exact = voices.find((v) =>
        v.lang.toLowerCase().startsWith(locale.toLowerCase()),
      );
      const fallback = voices.find((v) =>
        v.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase()),
      );
      if (exact || fallback) {
        utterance.voice = exact || fallback || null;
      }
    }

    utterance.onend = () => {
      callbacks?.onEnd?.();
    };
    utterance.onerror = () => {
      callbacks?.onError?.();
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function buildConsultationSpeechText(
  visit: VisitRecord,
  summary: ClinicalConsultationSummary,
  language: AppLanguage,
): string {
  const rxList =
    summary.prescriptions.length > 0
      ? summary.prescriptions
          .map((rx, idx) => {
            const notesPart = rx.notes ? `, ${rx.notes}` : '';
            if (language === 'Hindi') {
              return `दवाई ${idx + 1}: ${rx.medication}, खुराक ${rx.dosage}, समय ${rx.frequency}, अवधि ${rx.duration}${notesPart}.`;
            }
            if (language === 'Haryanvi') {
              return `दवाई नंबर ${idx + 1}: ${rx.medication}, मात्रा ${rx.dosage}, टेम ${rx.frequency}, दिन ${rx.duration}${notesPart}.`;
            }
            return `Medicine ${idx + 1}: ${rx.medication}, dosage ${rx.dosage}, timing ${rx.frequency}, for ${rx.duration}${notesPart}.`;
          })
          .join(' ')
      : language === 'English'
        ? 'No medicines prescribed.'
        : 'कोई दवाई नहीं लिखी गई है।';

  if (language === 'Hindi') {
    const parts = [
      `${visit.staffName} की जांच रिपोर्ट।`,
      `निदान: ${summary.diagnosis}.`,
      summary.clinicalFindings ? `जांच विवरण: ${summary.clinicalFindings}.` : '',
      `दवाई और समय: ${rxList}`,
      `आगे के निर्देश: ${summary.followUpInstructions}.`,
      summary.warningSigns ? `सावधानी के संकेत: ${summary.warningSigns}.` : '',
    ];
    return parts.filter(Boolean).join(' ');
  }

  if (language === 'Haryanvi') {
    const parts = [
      `${visit.staffName} की सलाह अर जांच रिपोर्ट।`,
      `बीमारी की पहचान: ${summary.diagnosis}.`,
      summary.clinicalFindings ? `जांच की बात: ${summary.clinicalFindings}.` : '',
      `दवाई अर खाण का टेम: ${rxList}`,
      `आगे ध्यान राखण की बात: ${summary.followUpInstructions}.`,
      summary.warningSigns ? `चेतावनी: ${summary.warningSigns}.` : '',
    ];
    return parts.filter(Boolean).join(' ');
  }

  const parts = [
    `Clinical consultation summary from ${visit.staffName}.`,
    `Diagnosis: ${summary.diagnosis}.`,
    summary.clinicalFindings ? `Findings: ${summary.clinicalFindings}.` : '',
    `Medicine timings: ${rxList}`,
    `Follow-up instructions: ${summary.followUpInstructions}.`,
    summary.warningSigns ? `Urgent care signs: ${summary.warningSigns}.` : '',
  ];
  return parts.filter(Boolean).join(' ');
}

function mealTimingLabelForSpeech(
  mealTiming: MedicationMealTiming,
  language: AppLanguage,
): string {
  if (language === 'Hindi') {
    if (mealTiming === 'before_food') return 'खाने से पहले';
    if (mealTiming === 'with_food') return 'खाने के साथ';
    if (mealTiming === 'after_food') return 'खाने के बाद';
    return 'किसी भी समय';
  }
  if (language === 'Haryanvi') {
    if (mealTiming === 'before_food') return 'रोटी ते पहलम';
    if (mealTiming === 'with_food') return 'रोटी के सागे';
    if (mealTiming === 'after_food') return 'रोटी खाण के बाद';
    return 'किसे भी टेम';
  }
  if (mealTiming === 'before_food') return 'before food';
  if (mealTiming === 'with_food') return 'with food';
  if (mealTiming === 'after_food') return 'after food';
  return 'anytime';
}

export function buildSingleMedicationSpeechText(
  med: MedicationPlan,
  language: AppLanguage,
): string {
  const times =
    med.reminderTimes.length > 0
      ? med.reminderTimes.join(', ')
      : language === 'English'
        ? 'as needed'
        : 'जरूरत के अनुसार';
  const meal = mealTimingLabelForSpeech(med.mealTiming, language);

  if (language === 'Hindi') {
    return `दवाई का नाम ${med.medicineName}, खुराक ${med.dosage}, ${meal} लेनी है। समय: ${times}. ${med.instructions ? `निर्देश: ${med.instructions}.` : ''}`;
  }
  if (language === 'Haryanvi') {
    return `दवाई ${med.medicineName}, मात्रा ${med.dosage}, ${meal} लेणी सै। टेम: ${times}. ${med.instructions ? `सलाह: ${med.instructions}.` : ''}`;
  }
  return `Medication reminder: ${med.medicineName}, dosage ${med.dosage}, take ${meal} at ${times}. ${med.instructions ? `Instructions: ${med.instructions}.` : ''}`;
}

export function buildMedicationScheduleSpeechText(
  medications: MedicationPlan[],
  language: AppLanguage,
): string {
  const active = medications.filter((m) => m.active);
  const target = active.length > 0 ? active : medications;
  if (target.length === 0) {
    return language === 'English'
      ? 'You have no active medication reminders scheduled.'
      : 'अभी कोई दैनिक दवाई रिमाइंडर सेट नहीं है।';
  }
  const intro =
    language === 'Hindi'
      ? `आपकी ${target.length} सक्रिय दवाइयों का समय:`
      : language === 'Haryanvi'
        ? `थारी ${target.length} दवाइयां का टेम:`
        : `You have ${target.length} scheduled medication reminder${target.length === 1 ? '' : 's'}.`;
  return `${intro} ${target.map((m) => buildSingleMedicationSpeechText(m, language)).join(' ')}`;
}
