import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SharedCardExpandMotion } from './navigation/SharedCardExpandMotion.tsx';
import {
  Ambulance,
  Eye,
  FlaskConical,
  Gauge,
  HeartHandshake,
  MapPin,
  Mic,
  MicOff,
  PhoneCall,
  Pill,
  Send,
  SmilePlus,
  Square,
  Stethoscope,
  Syringe,
  Volume2,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import type { CareAppTab } from '../hooks/useRealtimeCareSync.ts';
import type {
  MedicationPlan,
  ServiceCategoryId,
  VisitRecord,
} from '../types/grow-life.ts';
import type { AppLanguage } from '../utils/i18n.ts';
import { speakTextInLanguage, stopSpeech } from '../utils/speechReader.ts';
import {
  buildScreenSummarySpeech,
  createVoiceRecognizer,
  getVoiceAssistantCopy,
  getVoiceQuickTiles,
  isVoiceRecognitionSupported,
  parseVoiceCommand,
  resolveVoiceSpeechRate,
  speakMedicationSummary,
  type VoiceQuickTile,
  type VoiceRecognizerController,
  type VoiceSpeedMode,
} from '../utils/voiceAssistantEngine.ts';

interface VoiceAssistantModalProps {
  open: boolean;
  activeTab: CareAppTab;
  userName?: string | null;
  activeVisit?: VisitRecord | null;
  medications: MedicationPlan[];
  pendingMedsCount: number;
  helplinePhone?: string;
  voiceGuideEnabled: boolean;
  voiceSpeed: VoiceSpeedMode;
  onChangeVoiceGuide: (enabled: boolean) => void;
  onChangeVoiceSpeed: (speed: VoiceSpeedMode) => void;
  onBookService: (serviceId: ServiceCategoryId) => void;
  onSelectTab: (tab: CareAppTab) => void;
  onShowToast: (msg: string) => void;
  onClose: () => void;
}

const TILE_TONE_CLASSES: Record<
  VoiceQuickTile['tone'],
  { card: string; iconBox: string }
> = {
  emerald: {
    card: 'border-emerald-300 bg-emerald-50/85 hover:bg-emerald-100/90 text-emerald-950 dark:border-emerald-700/80 dark:bg-emerald-950/45 dark:text-emerald-50',
    iconBox: 'bg-emerald-700 text-white dark:bg-emerald-600',
  },
  rose: {
    card: 'border-rose-300 bg-rose-50/90 hover:bg-rose-100 text-rose-950 dark:border-rose-700/80 dark:bg-rose-950/45 dark:text-rose-50',
    iconBox: 'bg-rose-600 text-white dark:bg-rose-600',
  },
  amber: {
    card: 'border-amber-300 bg-amber-50/90 hover:bg-amber-100 text-amber-950 dark:border-amber-700/80 dark:bg-amber-950/45 dark:text-amber-50',
    iconBox: 'bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950',
  },
  sky: {
    card: 'border-sky-300 bg-sky-50/90 hover:bg-sky-100 text-sky-950 dark:border-sky-700/80 dark:bg-sky-950/45 dark:text-sky-50',
    iconBox: 'bg-sky-700 text-white dark:bg-sky-600',
  },
  teal: {
    card: 'border-teal-300 bg-teal-50/90 hover:bg-teal-100 text-teal-950 dark:border-teal-700/80 dark:bg-teal-950/45 dark:text-teal-50',
    iconBox: 'bg-teal-700 text-white dark:bg-teal-600',
  },
  indigo: {
    card: 'border-indigo-300 bg-indigo-50/90 hover:bg-indigo-100 text-indigo-950 dark:border-indigo-700/80 dark:bg-indigo-950/45 dark:text-indigo-50',
    iconBox: 'bg-indigo-700 text-white dark:bg-indigo-600',
  },
  violet: {
    card: 'border-violet-300 bg-violet-50/90 hover:bg-violet-100 text-violet-950 dark:border-violet-700/80 dark:bg-violet-950/45 dark:text-violet-50',
    iconBox: 'bg-violet-700 text-white dark:bg-violet-600',
  },
  slate: {
    card: 'border-slate-300 bg-slate-100/90 hover:bg-slate-200/80 text-slate-950 dark:border-slate-700 dark:bg-slate-800/85 dark:text-slate-50',
    iconBox: 'bg-slate-800 text-white dark:bg-slate-700',
  },
};

function renderTileIcon(tileId: string) {
  switch (tileId) {
    case 'tile-doctor':
      return <Stethoscope className="w-6 h-6" aria-hidden="true" />;
    case 'tile-ambulance':
      return <Ambulance className="w-6 h-6" aria-hidden="true" />;
    case 'tile-meds':
      return <Pill className="w-6 h-6" aria-hidden="true" />;
    case 'tile-dental':
      return <SmilePlus className="w-6 h-6" aria-hidden="true" />;
    case 'tile-nurse':
      return <Syringe className="w-6 h-6" aria-hidden="true" />;
    case 'tile-lab':
      return <FlaskConical className="w-6 h-6" aria-hidden="true" />;
    case 'tile-track':
      return <MapPin className="w-6 h-6" aria-hidden="true" />;
    default:
      return <HeartHandshake className="w-6 h-6" aria-hidden="true" />;
  }
}

export const VoiceAssistantModal: React.FC<VoiceAssistantModalProps> = ({
  open,
  activeTab,
  userName,
  activeVisit,
  medications,
  pendingMedsCount,
  helplinePhone = '+91-80-4568-9101',
  voiceGuideEnabled,
  voiceSpeed,
  onChangeVoiceGuide,
  onChangeVoiceSpeed,
  onBookService,
  onSelectTab,
  onShowToast,
  onClose,
}) => {
  const { language, setPreferredLanguage, seniorMode, toggleSeniorMode } = useLanguage();
  const copy = useMemo(() => getVoiceAssistantCopy(language), [language]);
  const tiles = useMemo(() => getVoiceQuickTiles(language), [language]);
  const micSupported = useMemo(() => isVoiceRecognitionSupported(), []);

  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [typedCommand, setTypedCommand] = useState('');
  const [assistantMessage, setAssistantMessage] = useState<string>('');
  const [micError, setMicError] = useState<string | null>(null);

  const recognizerRef = useRef<VoiceRecognizerController | null>(null);
  const handledTranscriptRef = useRef<string>('');

  const speakNow = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      setAssistantMessage(text);
      const started = speakTextInLanguage(text, language, {
        rate: resolveVoiceSpeechRate(voiceSpeed, language),
        onEnd: () => setSpeaking(false),
        onError: () => setSpeaking(false),
      });
      setSpeaking(started);
    },
    [language, voiceSpeed],
  );

  const stopAllAudioAndMic = useCallback(() => {
    recognizerRef.current?.abort();
    recognizerRef.current = null;
    setListening(false);
    stopSpeech();
    setSpeaking(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopAllAudioAndMic();
      return;
    }

    setMicError(null);
    setTranscript('');
    setTypedCommand('');
    handledTranscriptRef.current = '';
    setAssistantMessage(copy.welcomeGreeting);

    if (voiceGuideEnabled) {
      speakNow(copy.welcomeGreeting);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopAllAudioAndMic();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      stopAllAudioAndMic();
    };
  }, [copy.welcomeGreeting, onClose, open, speakNow, stopAllAudioAndMic, voiceGuideEnabled]);

  const handleReadScreen = useCallback(() => {
    const summary = buildScreenSummarySpeech({
      activeTab,
      language,
      userName,
      activeVisit,
      pendingMedsCount,
      medications,
      helplinePhone,
    });
    speakNow(summary);
  }, [
    activeTab,
    activeVisit,
    helplinePhone,
    language,
    medications,
    pendingMedsCount,
    speakNow,
    userName,
  ]);

  const handleReadMedicines = useCallback(() => {
    setSpeaking(true);
    const ok = speakMedicationSummary(medications, language, voiceSpeed, {
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    if (!ok) {
      setSpeaking(false);
    }
    setAssistantMessage(
      language === 'Hindi'
        ? 'आज की दवाइयों का समय सुना रहे हैं।'
        : language === 'Haryanvi'
          ? 'आज की दवाई सुणा रए हां।'
          : 'Reading your daily medicine schedule.',
    );
  }, [language, medications, voiceSpeed]);

  const executeSpokenCommand = useCallback(
    (rawCommand: string) => {
      const cleaned = rawCommand.trim();
      if (!cleaned) return;
      const intent = parseVoiceCommand(cleaned, language);

      if (intent.type === 'read_screen') {
        handleReadScreen();
        return;
      }

      if (intent.type === 'read_medications') {
        speakNow(intent.spokenReply);
        onSelectTab('medications');
        onShowToast(intent.spokenReply);
        onClose();
        return;
      }

      if (intent.type === 'toggle_senior_mode') {
        toggleSeniorMode();
        speakNow(intent.spokenReply);
        onShowToast(intent.spokenReply);
        return;
      }

      if (intent.type === 'change_language') {
        void setPreferredLanguage(intent.targetLanguage as AppLanguage);
        speakNow(intent.spokenReply);
        onShowToast(intent.spokenReply);
        return;
      }

      if (intent.type === 'emergency_108') {
        speakNow(intent.spokenReply);
        onBookService('ambulance-service');
        onShowToast(intent.spokenReply);
        onClose();
        return;
      }

      if (intent.type === 'book_service') {
        speakNow(intent.spokenReply);
        onBookService(intent.serviceId);
        onShowToast(intent.spokenReply);
        onClose();
        return;
      }

      if (intent.type === 'open_tab') {
        speakNow(intent.spokenReply);
        onSelectTab(intent.tab);
        onShowToast(intent.spokenReply);
        onClose();
        return;
      }

      speakNow(intent.spokenReply);
    },
    [
      handleReadScreen,
      language,
      onBookService,
      onClose,
      onSelectTab,
      onShowToast,
      setPreferredLanguage,
      speakNow,
      toggleSeniorMode,
    ],
  );

  const handleToggleMic = useCallback(() => {
    setMicError(null);
    if (listening) {
      recognizerRef.current?.stop();
      setListening(false);
      return;
    }

    stopSpeech();
    setSpeaking(false);

    if (!isVoiceRecognitionSupported()) {
      setMicError(copy.micUnsupported);
      speakNow(copy.micUnsupported);
      return;
    }

    handledTranscriptRef.current = '';
    const controller = createVoiceRecognizer(language, {
      onListeningChange: (next) => setListening(next),
      onResult: (heard, isFinal) => {
        setTranscript(heard);
        if (isFinal && handledTranscriptRef.current !== heard) {
          handledTranscriptRef.current = heard;
          recognizerRef.current?.stop();
          setListening(false);
          executeSpokenCommand(heard);
        }
      },
      onError: (friendly) => {
        setMicError(friendly);
        speakNow(friendly);
      },
      onEnd: () => {
        setListening(false);
      },
    });

    if (!controller) {
      setMicError(copy.micUnsupported);
      speakNow(copy.micUnsupported);
      return;
    }

    recognizerRef.current = controller;
    const started = controller.start();
    if (!started) {
      setMicError(copy.micUnsupported);
    }
  }, [copy.micUnsupported, executeSpokenCommand, language, listening, speakNow]);

  const handleTileExecute = (tile: VoiceQuickTile) => {
    recognizerRef.current?.abort();
    setListening(false);
    speakNow(tile.spokenConfirm);

    if (tile.action.kind === 'book_service') {
      onBookService(tile.action.serviceId);
      onShowToast(tile.spokenConfirm);
      onClose();
      return;
    }

    if (tile.action.kind === 'read_medications') {
      onSelectTab('medications');
      handleReadMedicines();
      onShowToast(tile.spokenConfirm);
      onClose();
      return;
    }

    if (tile.action.kind === 'open_tab') {
      onSelectTab(tile.action.tab);
      onShowToast(tile.spokenConfirm);
      onClose();
      return;
    }

    if (tile.action.kind === 'emergency_108') {
      onBookService('ambulance-service');
      onClose();
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-assistant-modal-title"
      data-testid="voice-assistant-modal"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 p-0 sm:p-4 backdrop-blur-xs"
    >
      <SharedCardExpandMotion
        targetWidth={672}
        targetHeight={620}
        placement="bottom"
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-[#F8FAF9] dark:bg-slate-900 p-4 sm:p-6 shadow-2xl space-y-4"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-xs shrink-0">
              <Volume2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="voice-assistant-modal-title"
                className="text-lg sm:text-xl font-bold text-slate-950 dark:text-white leading-tight font-display"
              >
                {copy.modalTitle}
              </h2>
              <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 mt-1 leading-snug">
                {copy.modalSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopAllAudioAndMic();
              onClose();
            }}
            aria-label="Close Voice Helper"
            data-testid="voice-modal-close-btn"
            className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 shrink-0 grow-life-press"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Big Read-Aloud Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={handleReadScreen}
            data-testid="voice-read-screen-btn"
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 hover:bg-emerald-800 px-4 py-3 text-sm font-bold text-white shadow-xs min-h-[52px] grow-life-press"
          >
            <Volume2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{copy.readPageBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleReadMedicines}
            data-testid="voice-read-meds-btn"
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-100/90 hover:bg-amber-200/80 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 px-4 py-3 text-sm font-bold text-amber-950 dark:text-amber-100 min-h-[52px] grow-life-press"
          >
            <Pill className="w-5 h-5 shrink-0 text-amber-800 dark:text-amber-300" aria-hidden="true" />
            <span>{copy.readMedsBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopSpeech();
              setSpeaking(false);
            }}
            data-testid="voice-stop-btn"
            className={`inline-flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-bold min-h-[52px] transition-colors grow-life-press ${
              speaking
                ? 'border-rose-500 bg-rose-600 text-white hover:bg-rose-700'
                : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            <Square className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{copy.stopVoiceBtn}</span>
          </button>
        </div>

        {/* Central Big Tap-to-Speak Microphone Zone */}
        <div className="rounded-3xl border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800/80 p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="relative flex items-center justify-center shrink-0">
              {listening && (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-rose-500/30 grow-life-eta-ripple"
                />
              )}
              <button
                type="button"
                onClick={handleToggleMic}
                aria-pressed={listening}
                aria-label={listening ? copy.listeningNow : copy.tapMicToSpeak}
                data-testid="voice-mic-btn"
                className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full shadow-lg transition-all active:scale-95 ${
                  listening
                    ? 'bg-rose-600 hover:bg-rose-700 text-white ring-4 ring-rose-300 dark:ring-rose-800'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white ring-4 ring-emerald-200 dark:ring-emerald-900'
                }`}
              >
                {listening ? (
                  <MicOff className="w-9 h-9" aria-hidden="true" />
                ) : (
                  <Mic className="w-9 h-9" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="flex-1 text-center sm:text-left space-y-1.5 min-w-0">
              <p className="text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                {listening ? copy.listeningNow : copy.tapMicToSpeak}
              </p>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {copy.micHint}
              </p>
              {!micSupported && (
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  {copy.micUnsupported}
                </p>
              )}
            </div>
          </div>

          {(transcript || assistantMessage || micError) && (
            <div className="space-y-2 border-t border-slate-200 dark:border-slate-700 pt-3">
              {transcript && (
                <div
                  data-testid="voice-transcript-display"
                  className="rounded-2xl bg-slate-100 dark:bg-slate-900 px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:text-white"
                >
                  <span className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400 mr-2">
                    {copy.heardLabel}:
                  </span>
                  “{transcript}”
                </div>
              )}
              {micError && (
                <div
                  role="alert"
                  className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-amber-950 dark:text-amber-200"
                >
                  {micError}
                </div>
              )}
              {assistantMessage && (
                <div
                  data-testid="voice-assistant-reply"
                  className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-emerald-950 dark:text-emerald-100 flex items-start gap-2"
                >
                  <Volume2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{assistantMessage}</span>
                </div>
              )}
            </div>
          )}

          {/* Simple fallback command input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!typedCommand.trim()) return;
              setTranscript(typedCommand.trim());
              executeSpokenCommand(typedCommand.trim());
              setTypedCommand('');
            }}
            className="flex flex-col sm:flex-row gap-2 pt-1"
          >
            <label className="sr-only" htmlFor="voice-command-text-input">
              {copy.typeOrAskLabel}
            </label>
            <input
              id="voice-command-text-input"
              type="text"
              value={typedCommand}
              onChange={(e) => setTypedCommand(e.target.value)}
              placeholder={copy.typeOrAskPlaceholder}
              data-testid="voice-command-input"
              className="flex-1 rounded-2xl border border-[#DCE5DF] dark:border-slate-600 bg-[#F8FAF9] dark:bg-slate-900 px-4 py-3 text-sm font-medium text-slate-950 dark:text-white placeholder:text-slate-500 focus:border-emerald-600 focus:outline-none min-h-[48px]"
            />
            <button
              type="submit"
              data-testid="voice-command-submit"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-5 py-3 text-sm font-bold text-white min-h-[48px] shrink-0 grow-life-press"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{copy.runCommandBtn}</span>
            </button>
          </form>
        </div>

        {/* Senior-Friendly Audio & Readability Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={voiceSpeed === 'slow'}
            data-testid="voice-speed-toggle"
            onClick={() => {
              const nextSpeed: VoiceSpeedMode = voiceSpeed === 'slow' ? 'normal' : 'slow';
              onChangeVoiceSpeed(nextSpeed);
              const confirmText =
                language === 'Hindi'
                  ? nextSpeed === 'slow'
                    ? 'धीमी और साफ़ आवाज़ चालू की गई।'
                    : 'सामान्य आवाज़ गति चालू की गई।'
                  : nextSpeed === 'slow'
                    ? 'Slow and clear elder voice speed enabled.'
                    : 'Normal voice speed selected.';
              speakTextInLanguage(confirmText, language, {
                rate: resolveVoiceSpeechRate(nextSpeed, language),
              });
            }}
            className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold min-h-[52px] transition-colors ${
              voiceSpeed === 'slow'
                ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-100'
                : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Gauge className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span className="leading-snug">{copy.slowVoiceLabel}</span>
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-white/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
              {voiceSpeed === 'slow' ? '0.8×' : '1.0×'}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={voiceGuideEnabled}
            data-testid="voice-guide-toggle"
            onClick={() => {
              const next = !voiceGuideEnabled;
              onChangeVoiceGuide(next);
              const confirmText =
                language === 'Hindi'
                  ? next
                    ? 'स्वतः पढ़कर सुनाने वाला मोड चालू हो गया है।'
                    : 'स्वतः पढ़कर सुनाने वाला मोड बंद किया गया।'
                  : next
                    ? 'Auto-speak voice guide is now on.'
                    : 'Auto-speak voice guide turned off.';
              if (next) {
                speakNow(confirmText);
              } else {
                stopSpeech();
                setSpeaking(false);
                setAssistantMessage(confirmText);
              }
            }}
            className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold min-h-[52px] transition-colors ${
              voiceGuideEnabled
                ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-100'
                : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Volume2 className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span className="leading-snug">{copy.autoReadLabel}</span>
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-white/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shrink-0">
              {voiceGuideEnabled ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={seniorMode}
            data-testid="voice-elder-mode-btn"
            onClick={toggleSeniorMode}
            className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold min-h-[52px] transition-colors ${
              seniorMode
                ? 'border-slate-950 bg-slate-950 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-slate-950'
                : 'border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200'
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="leading-snug">{copy.easyBigTextLabel}</span>
            </span>
            <span className="font-mono text-[11px] px-2 py-0.5 rounded-lg bg-white/20 border border-current/25 shrink-0">
              {seniorMode ? 'ON' : '48px+'}
            </span>
          </button>
        </div>

        {/* Giant Picture-First Spoken Action Tiles */}
        <div className="space-y-2.5">
          <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
            {copy.quickActionsHeading}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {tiles.map((tile) => {
              const tone = TILE_TONE_CLASSES[tile.tone];
              return (
                <div
                  key={tile.id}
                  className={`flex items-stretch rounded-2xl border transition-colors overflow-hidden shadow-xs ${tone.card}`}
                >
                  <button
                    type="button"
                    data-testid={`voice-tile-open-${tile.id}`}
                    onClick={() => handleTileExecute(tile)}
                    className="flex-1 flex items-center gap-3 p-3 text-left min-h-[68px] grow-life-press"
                  >
                    <span
                      className={`flex h-12 w-12 items-center justify-center rounded-xl shrink-0 shadow-xs ${tone.iconBox}`}
                    >
                      {renderTileIcon(tile.id)}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm sm:text-[15px] font-bold leading-snug">
                        {tile.title}
                      </span>
                      <span className="block text-xs opacity-85 leading-snug mt-0.5">
                        {tile.subtitle}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`${copy.hearButtonHint}: ${tile.title}`}
                    title={`${copy.hearButtonHint}: ${tile.title}`}
                    data-testid={`voice-tile-hear-${tile.id}`}
                    onClick={() => speakNow(tile.spokenDescription)}
                    className="flex flex-col items-center justify-center gap-0.5 px-3 border-l border-current/15 hover:bg-black/5 dark:hover:bg-white/10 min-w-[56px] min-h-[68px] shrink-0"
                  >
                    <Volume2 className="w-5 h-5" aria-hidden="true" />
                    <span className="text-[10px] font-bold uppercase tracking-wide">
                      {copy.hearButtonHint}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Direct 108 Hospital Emergency Call Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3">
          <div className="text-xs sm:text-sm font-bold text-rose-950 dark:text-rose-100">
            {language === 'Hindi'
              ? 'गंभीर आपात स्थिति (सीने में दर्द / बेहोशी)? तुरंत फ़ोन करें:'
              : language === 'Haryanvi'
                ? 'ज्यादा गंभीर हालत हो तो तुरंत फोन करो:'
                : 'Serious Emergency? Tap to call directly:'}
          </div>
          <div className="flex items-center gap-2">
            <a
              href="tel:108"
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-4 py-2.5 text-sm font-bold text-white min-h-[48px] shadow-xs"
            >
              <PhoneCall className="w-4 h-4" aria-hidden="true" />
              <span>108 Ambulance</span>
            </a>
            <a
              href={`tel:${helplinePhone.replace(/[^\d+]/g, '')}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-rose-950 dark:text-rose-100 min-h-[48px]"
            >
              <PhoneCall className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span>Helpline</span>
            </a>
          </div>
        </div>
      </SharedCardExpandMotion>
    </div>
  );
};
