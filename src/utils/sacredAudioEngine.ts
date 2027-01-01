import { useEffect, useState } from 'react';
import type { AppLanguage } from './i18n.ts';
import type { SpiritualRegionId } from '../data/spiritualEmotionalStories.ts';

export interface RegionalChantTrack {
  id: string;
  region: SpiritualRegionId;
  traditionLabel: string;
  title: Record<AppLanguage, string>;
  chantLine: string;
  speechText: string;
  speechLang: 'hi-IN';
  meaning: Record<AppLanguage, string>;
  acousticsLabel: string;
  durationSec: number;
  rootHz: number;
  scaleRatios: number[];
  bellIntervalMs: number;
  accentGradient: string;
}

export const REGIONAL_CHANT_TRACKS: RegionalChantTrack[] = [
  {
    id: 'chant-north-shanti-mantra',
    region: 'north',
    traditionLabel: 'सनातन संध्या · भूपाली राग नाद',
    title: {
      English: 'Sarve Bhavantu Sukhinah · Hindi Peace Chant',
      Hindi: 'सर्वे भवन्तु सुखिनः · शांति मंत्र',
      Haryanvi: 'सर्वे भवन्तु सुखिनः · घर-सुख मंत्र',
    },
    chantLine: 'ॐ सर्वे भवन्तु सुखिनः, सर्वे सन्तु निरामयाः · ॐ शान्तिः शान्तिः शान्तिः',
    speechText:
      'ॐ सर्वे भवन्तु सुखिनः, सर्वे सन्तु निरामयाः। सर्वे भद्राणि पश्यन्तु, मा कश्चित् दुःखभाग्भवेत्। ॐ शान्तिः शान्तिः शान्तिः।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'May all beings live in peace, wholeness, and freedom from illness.',
      Hindi: 'सभी सुखी हों, सभी रोगमुक्त रहें, और हर ओर शांति का वास हो।',
      Haryanvi: 'सारे जीव सुखी रहवैं, निरोग रहवैं अर हर घर में शांति बसी रहवे।',
    },
    acousticsLabel: 'Bansuri + Warm Tanpura · 432 Hz',
    durationSec: 300,
    rootHz: 216,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.667, 2],
    bellIntervalMs: 3400,
    accentGradient: 'from-amber-700 via-orange-600 to-rose-600',
  },
  {
    id: 'chant-north-sufi-sukun',
    region: 'north',
    traditionLabel: 'कबीर वाणी व सुकून प्रार्थना',
    title: {
      English: 'Sukun & Karuna · Quiet Heart Hindi Chant',
      Hindi: 'सुकून व करुणा · शांत हृदय प्रार्थना',
      Haryanvi: 'सुकून अर करुणा · मन का चैन',
    },
    chantLine: 'दिल में सुकून, हर घर में अमन और करुणा बनी रहे · सबका भला हो',
    speechText:
      'हे प्रभु, हमारे दिल में सुकून रहे, हर घर में अमन और करुणा बनी रहे। धीरे धीरे रे मना, धीरे सब कुछ होय। ॐ शान्तिः।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'Invoking stillness of the heart, gentle mercy, and harmony for every neighbor.',
      Hindi: 'मन के सुकून, दया और हर पड़ोसी के लिए अमन की शांति भरी पुकार।',
      Haryanvi: 'दिल के चैन, दया अर पूरे मोहल्ले की सलामती खातिर शांत अरदास।',
    },
    acousticsLabel: 'Soft Flute + Bowl Harmonic · 256 Hz',
    durationSec: 240,
    rootHz: 192,
    scaleRatios: [1, 1.125, 1.2, 1.5, 1.667, 2],
    bellIntervalMs: 3900,
    accentGradient: 'from-emerald-700 via-teal-600 to-amber-600',
  },
  {
    id: 'chant-south-lokah-samastah',
    region: 'south',
    traditionLabel: 'दक्षिण प्रभात · हंसध्वनि राग',
    title: {
      English: 'Lokah Samastah Sukhino Bhavantu · Hindi Voice',
      Hindi: 'लोकाः समस्ताः सुखिनो भवन्तु · प्रभात मंत्र',
      Haryanvi: 'लोकाः समस्ताः सुखिनो भवन्तु · सुबह की दुआ',
    },
    chantLine: 'ॐ लोकाः समस्ताः सुखिनो भवन्तु · ॐ शान्तिः शान्तिः शान्तिः',
    speechText:
      'ॐ लोकाः समस्ताः सुखिनो भवन्तु। असतो मा सद्गमय, तमसो मा ज्योतिर्गमय। ॐ शान्तिः शान्तिः शान्तिः।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'May our words, thoughts, and healing actions bring joy to all beings everywhere.',
      Hindi: 'हमारी वाणी, विचार और कर्म समस्त संसार के लिए सुख व शांति लाएँ।',
      Haryanvi: 'हमारी बोली, विचार अर काम पूरी दुनिया खातिर सुख-चैन ल्यावैं।',
    },
    acousticsLabel: 'Carnatic Tanpura + Brass Bell · 329 Hz',
    durationSec: 300,
    rootHz: 247,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.875, 2],
    bellIntervalMs: 3200,
    accentGradient: 'from-emerald-700 via-teal-600 to-sky-700',
  },
  {
    id: 'chant-south-dhanvantari-healing',
    region: 'south',
    traditionLabel: 'आयुर्वेद एवं आरोग्य मंत्र',
    title: {
      English: 'Dhanvantari Healing Mantra · Hindi Chanting',
      Hindi: 'धन्वंतरि आरोग्य एवं शांति मंत्र',
      Haryanvi: 'धन्वंतरि सेहत अर शांति मंत्र',
    },
    chantLine: 'ॐ नमो भगवते वासुदेवाय धन्वन्तरये · आरोग्यम् सुखसम्पदा',
    speechText:
      'ॐ नमो भगवते महासुदर्शनाय वासुदेवाय धन्वन्तरये। अमृतकलश हस्ताय सर्वभय विनाशाय, सर्वरोग निवारणाय। ॐ शान्तिः।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'Traditional Ayurvedic invocation for steady recovery, calm breath, and vital strength.',
      Hindi: 'स्वास्थ्य लाभ, शांत साँस और जीवन-ऊर्जा के लिए पावन आयुर्वेदिक प्रार्थना।',
      Haryanvi: 'जल्दी ठीक होणे, शांत सांस अर देह में ताकत खातिर पवित्र अरदास।',
    },
    acousticsLabel: 'Ayurvedic Bowl + Flute Harmonic · 293 Hz',
    durationSec: 240,
    rootHz: 220,
    scaleRatios: [1, 1.125, 1.25, 1.333, 1.5, 1.667],
    bellIntervalMs: 3600,
    accentGradient: 'from-teal-700 via-emerald-600 to-cyan-700',
  },
  {
    id: 'chant-west-ik-onkar-simran',
    region: 'west',
    traditionLabel: 'गुरुबाणी सिमरन व सेवा भाव',
    title: {
      English: 'Ik Onkar Satnam · Sarbat da Bhala (Hindi Voice)',
      Hindi: 'एक ओंकार सतनाम · वाहेगुरु सिमरन',
      Haryanvi: 'एक ओंकार सतनाम · वाहेगुरु सिमरन',
    },
    chantLine: 'एक ओंकार सतनाम, करता पुरख निरभउ निरवैर · नानक नाम चढ़दी कला, तेरे भाणे सरबत दा भला',
    speechText:
      'एक ओंकार सतनाम, करता पुरख, निरभउ निरवैर, अकाल मूरत। नानक नाम चढ़दी कला, तेरे भाणे सरबत दा भला।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'One Creator pervades all; dwell without fear or enmity and wish welfare for all.',
      Hindi: 'एक ईश्वर सर्वत्र है; निर्भय व बैर-रहित होकर सबके भले की अरदास करें।',
      Haryanvi: 'एक परमात्मा हर जगह सै; बिन डर अर बिना बैर सबका भला मांगो।',
    },
    acousticsLabel: 'Harmonium Fifth Drone + Soft Chime · 220 Hz',
    durationSec: 300,
    rootHz: 196,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.667, 2],
    bellIntervalMs: 3700,
    accentGradient: 'from-indigo-700 via-sky-600 to-teal-600',
  },
  {
    id: 'chant-west-ahimsa-grace',
    region: 'west',
    traditionLabel: 'वारकरी व जैन मैत्री प्रार्थना',
    title: {
      English: 'Maitri & Ahimsa · Gentle Hindi Hymn',
      Hindi: 'मैत्री एवं अहिंसा · करुणा स्तुति',
      Haryanvi: 'दया अर प्रेम · शांत भजन धुन',
    },
    chantLine: 'मैत्री भाव का निर्झर बहे · मिच्छामि दुक्कड़म् · सब जीवों से मित्रता',
    speechText:
      'मैत्री भाव का पावन झरना हर मन में बहे। क्षमा, अहिंसा और प्रेम सब जीवों के प्रति बना रहे। ॐ शान्तिः।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'Let a quiet stream of forgiveness, non-harming, and friendship flow toward every living soul.',
      Hindi: 'क्षमा, अहिंसा और मैत्री का शांत झरना हर जीव के प्रति प्रवाहित हो।',
      Haryanvi: 'माफी, दया अर प्यार की धारा हर जीव खातिर बहती रहवे।',
    },
    acousticsLabel: 'Velvet Pad + Acoustic Plucked Bell · 261 Hz',
    durationSec: 240,
    rootHz: 261.63,
    scaleRatios: [1, 1.125, 1.333, 1.5, 1.778, 2],
    bellIntervalMs: 3400,
    accentGradient: 'from-sky-700 via-indigo-600 to-violet-600',
  },
  {
    id: 'chant-east-buddhist-metta',
    region: 'east',
    traditionLabel: 'हिमालयी मैत्री व तिब्बती बाउल नाद',
    title: {
      English: 'Sabbe Satta Sukhi Hontu · Hindi Metta Chant',
      Hindi: 'सब्वे सत्ता सुखि होंतु · मैत्री मंत्र',
      Haryanvi: 'सब्वे सत्ता सुखि होंतु · करुणा मंत्र',
    },
    chantLine: 'सब्वे सत्ता सुखि होंतु · ॐ मणि पद्मे हूँ · सभी प्राणी सुखी और सुरक्षित रहें',
    speechText:
      'सब्वे सत्ता सुखि होंतु। ॐ मणि पद्मे हूँ। सभी प्राणी सुखी रहें, शांत रहें और हर दुख से मुक्त रहें।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'Ancient loving-kindness chant radiating calm shelter across mountains, homes, and hearts.',
      Hindi: 'प्राचीन करुणा व मैत्री मंत्र जो मन और घर में शांत आश्रय भरता है।',
      Haryanvi: 'पुराणा दया-मंत्र जो मन अर पूरे घर में शांति अर ठंडक भर दे सै।',
    },
    acousticsLabel: 'Himalayan Singing Bowl + Flute · 277 Hz',
    durationSec: 300,
    rootHz: 207.65,
    scaleRatios: [1, 1.2, 1.333, 1.5, 1.8, 2],
    bellIntervalMs: 3900,
    accentGradient: 'from-violet-700 via-indigo-600 to-emerald-600',
  },
  {
    id: 'chant-east-prabhati-dawn',
    region: 'east',
    traditionLabel: 'प्रभाती नदी व प्रकृति ध्यान',
    title: {
      English: 'Morning Mist Prabhati · Hindi Dawn Chant',
      Hindi: 'प्रभाती नदी और भोर की प्रार्थना',
      Haryanvi: 'सुबह की नदी अर भजन धुन',
    },
    chantLine: 'आनन्दलोके मङ्गलालोके विराज सत्यसुन्दर · हर सुबह नई शांति लाए',
    speechText:
      'आनन्दलोके मङ्गलालोके विराज सत्यसुन्दर। हर भोर आपके घर और मन में नया उजाला और सुख लाए।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'A serene dawn reflection welcoming joy, stillness, and strength for the new day.',
      Hindi: 'नए दिन के लिए आनंद, स्थिरता और भीतर के उजाले का स्वागत करती प्रभाती।',
      Haryanvi: 'नये दिन खातिर खुशी, शांति अर मन के चैन का स्वागत करती धुन।',
    },
    acousticsLabel: 'Warm Bansuri Flute + Tanpura · 293 Hz',
    durationSec: 210,
    rootHz: 233.08,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.667, 2],
    bellIntervalMs: 3500,
    accentGradient: 'from-emerald-700 via-teal-600 to-violet-700',
  },
  {
    id: 'chant-universal-om-shanti',
    region: 'universal',
    traditionLabel: 'सार्वभौमिक श्वास व 432 Hz विश्राम',
    title: {
      English: 'Om Shanti · Deep Breath & Healing Hindi Chant',
      Hindi: 'ॐ शान्तिः · गहरी साँस व विश्राम मंत्र',
      Haryanvi: 'ॐ शान्तिः · गहरी सांस अर आराम मंत्र',
    },
    chantLine: 'ॐ शान्तिः शान्तिः शान्तिः · तन में स्वास्थ्य, मन में धीरज और घर में सुख रहे',
    speechText:
      'ॐ शान्तिः शान्तिः शान्तिः। गहरी साँस लें और मन को शांत होने दें। तन में स्वास्थ्य और घर में प्रेम बना रहे।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'Grounding acoustic resonance designed to slow the heartbeat before sleep or after a visit.',
      Hindi: 'विश्राम, नींद या ध्यान से पहले हृदय और श्वास को शांत करने वाला नाद।',
      Haryanvi: 'सौण सूं पहलां या थकान में दिल अर सांस ने शांत करण आळी मधुर धुन।',
    },
    acousticsLabel: '432 Hz Tanpura Drone + Singing Bowl',
    durationSec: 360,
    rootHz: 216,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.667, 2],
    bellIntervalMs: 4100,
    accentGradient: 'from-violet-700 via-indigo-600 to-emerald-600',
  },
  {
    id: 'chant-universal-grace-gratitude',
    region: 'universal',
    traditionLabel: 'मातृ-पितृ व प्रकृति आभार प्रार्थना',
    title: {
      English: 'Family & Nature Gratitude · Hindi Evening Mantra',
      Hindi: 'कृतज्ञता व करुणा · संध्या प्रार्थना मंत्र',
      Haryanvi: 'शुक्रिया अर प्रेम · सांझ की शांति मंत्र',
    },
    chantLine: 'मातृदेवो भव, पितृदेवो भव · वसुधैव कुटुम्बकम् · हर जीवन के प्रति करुणा और आभार',
    speechText:
      'मातृदेवो भव, पितृदेवो भव। वसुधैव कुटुम्बकम्। माता पिता, चिकित्सक, प्रकृति और हर जीव के प्रति सच्चा आभार। ॐ शान्तिः।',
    speechLang: 'hi-IN',
    meaning: {
      English: 'An inclusive evening blessing honoring parents, neighbors, doctors, animals, and Earth.',
      Hindi: 'माता-पिता, पड़ोसियों, चिकित्सकों, प्राणियों और धरती के प्रति संध्या आभार।',
      Haryanvi: 'माँ-बाबू, पड़ोसियां, डाक्टरां, जीवां अर धरती माता के प्रति सांझ का धन्यवाद।',
    },
    acousticsLabel: 'Warm Bansuri Pad + Sanctuary Bell',
    durationSec: 270,
    rootHz: 261.63,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.667, 2],
    bellIntervalMs: 3600,
    accentGradient: 'from-rose-700 via-amber-600 to-emerald-700',
  },
];

/**
 * Selects the clearest warm Hindi voice available on the user's browser/OS.
 */
export function pickBestHindiVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const hindiVoices = voices.filter((v) => {
    const lang = v.lang.toLowerCase();
    const name = v.name.toLowerCase();
    return lang.startsWith('hi') || name.includes('hindi') || name.includes('हिन्दी');
  });

  if (hindiVoices.length === 0) return null;

  const preferredKeywords = [
    'natural',
    'swara',
    'google हिन्दी',
    'google hindi',
    'lekha',
    'aditi',
    'kalpana',
    'madhur',
    'hemant',
    'raveena',
    'female',
  ];

  const scored = [...hindiVoices].sort((a, b) => {
    const aName = a.name.toLowerCase();
    const bName = b.name.toLowerCase();
    const aScore =
      preferredKeywords.reduce((acc, kw, idx) => (aName.includes(kw) ? acc + (20 - idx) : acc), 0) +
      (a.localService ? 3 : 0);
    const bScore =
      preferredKeywords.reduce((acc, kw, idx) => (bName.includes(kw) ? acc + (20 - idx) : acc), 0) +
      (b.localService ? 3 : 0);
    return bScore - aScore;
  });

  return scored[0] || hindiVoices[0];
}

export function cancelHindiSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancellation failures
  }
}

export function speakHindiMantraText(
  hindiText: string,
  options?: { volume?: number; rate?: number; pitch?: number; onEnd?: () => void },
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !hindiText.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(hindiText);
    const bestVoice = pickBestHindiVoice();
    if (bestVoice) {
      utter.voice = bestVoice;
      utter.lang = bestVoice.lang || 'hi-IN';
    } else {
      utter.lang = 'hi-IN';
    }
    utter.rate = options?.rate ?? 0.74;
    utter.pitch = options?.pitch ?? 0.96;
    utter.volume = Math.min(0.9, Math.max(0.2, options?.volume ?? 0.72));
    if (options?.onEnd) {
      utter.onend = options.onEnd;
    }
    window.speechSynthesis.speak(utter);
  } catch {
    // Speech synthesis skipped cleanly if unavailable
  }
}

export interface SacredAudioSnapshot {
  activeTrackId: string;
  isPlaying: boolean;
  elapsedSec: number;
  volume: number;
  timerMinutes: number | null;
  remainingTimerSec: number | null;
  voiceGuided: boolean;
}

class SacredAudioSingleton {
  private state: SacredAudioSnapshot = {
    activeTrackId: REGIONAL_CHANT_TRACKS[0].id,
    isPlaying: false,
    elapsedSec: 0,
    volume: 0.7,
    timerMinutes: null,
    remainingTimerSec: null,
    voiceGuided: true,
  };

  private listeners = new Set<() => void>();
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private tickTimer: number | null = null;
  private melodyTimer: number | null = null;
  private mantraVoiceTimer: number | null = null;
  private phraseIndex = 0;

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  getSnapshot(): SacredAudioSnapshot {
    return this.state;
  }

  private emit() {
    this.listeners.forEach((fn) => fn());
  }

  getActiveTrack(): RegionalChantTrack {
    return (
      REGIONAL_CHANT_TRACKS.find((t) => t.id === this.state.activeTrackId) ||
      REGIONAL_CHANT_TRACKS[0]
    );
  }

  private speakChantLineIfEnabled(track: RegionalChantTrack) {
    if (!this.state.voiceGuided) return;
    speakHindiMantraText(track.speechText, {
      volume: Math.min(0.88, Math.max(0.28, this.state.volume * 0.85)),
      rate: 0.74,
      pitch: 0.96,
    });
  }

  private stopWebAudio() {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.melodyTimer !== null) {
      window.clearInterval(this.melodyTimer);
      this.melodyTimer = null;
    }
    if (this.mantraVoiceTimer !== null) {
      window.clearInterval(this.mantraVoiceTimer);
      this.mantraVoiceTimer = null;
    }
    try {
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.14);
      }
      const oldOscs = this.droneOscs;
      this.droneOscs = [];
      window.setTimeout(() => {
        oldOscs.forEach((osc) => {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
            // Ignore cleanup
          }
        });
      }, 220);
    } catch {
      // Ignore audio cleanup issues
    }
    cancelHindiSpeech();
  }

  private triggerMeditativeFluteAndBowl(track: RegionalChantTrack) {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master || ctx.state !== 'running') return;
    try {
      const pattern = [0, 2, 3, 4, 2, 1, 0, 5];
      const ratio =
        track.scaleRatios[pattern[this.phraseIndex % pattern.length] % track.scaleRatios.length] || 1;
      const counterRatio =
        track.scaleRatios[
          pattern[(this.phraseIndex + 2) % pattern.length] % track.scaleRatios.length
        ] || 1.5;
      this.phraseIndex += 1;

      const freq = track.rootHz * ratio * 1.5;
      const now = ctx.currentTime;

      // Soft warm flute-like phrasing with lowpass warmth
      const fluteOsc = ctx.createOscillator();
      const fluteFilter = ctx.createBiquadFilter();
      const fluteGain = ctx.createGain();
      fluteOsc.type = 'sine';
      fluteOsc.frequency.setValueAtTime(freq, now);
      fluteOsc.frequency.exponentialRampToValueAtTime(freq * 1.004, now + 0.6);

      fluteFilter.type = 'lowpass';
      fluteFilter.frequency.setValueAtTime(1150, now);

      fluteGain.gain.setValueAtTime(0.0001, now);
      fluteGain.gain.linearRampToValueAtTime(0.18, now + 0.35);
      fluteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.75);

      fluteOsc.connect(fluteFilter);
      fluteFilter.connect(fluteGain);
      fluteGain.connect(master);
      fluteOsc.start(now);
      fluteOsc.stop(now + 2.85);

      // Gentle bronze singing bowl overtone staggered 1.2s later
      const bowlAt = now + 1.15;
      const bowlOsc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const bowlGain = ctx.createGain();
      const harmGain = ctx.createGain();

      bowlOsc.type = 'sine';
      bowlOsc.frequency.setValueAtTime(track.rootHz * counterRatio, bowlAt);
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(track.rootHz * counterRatio * 2.002, bowlAt);
      harmGain.gain.setValueAtTime(0.16, bowlAt);

      bowlGain.gain.setValueAtTime(0.0001, bowlAt);
      bowlGain.gain.linearRampToValueAtTime(0.14, bowlAt + 0.14);
      bowlGain.gain.exponentialRampToValueAtTime(0.0001, bowlAt + 2.6);

      bowlOsc.connect(bowlGain);
      harmonic.connect(harmGain);
      harmGain.connect(bowlGain);
      bowlGain.connect(master);

      bowlOsc.start(bowlAt);
      harmonic.start(bowlAt);
      bowlOsc.stop(bowlAt + 2.7);
      harmonic.stop(bowlAt + 2.7);
    } catch {
      // Ignore audio scheduling error
    }
  }

  private startWebAudio(track: RegionalChantTrack) {
    this.stopWebAudio();
    if (typeof window === 'undefined') return;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      if (!this.ctx || this.ctx.state === 'closed') {
        this.ctx = new AudioCtor();
      }
      const ctx = this.ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }

      const master = ctx.createGain();
      const targetGain = Math.max(0.0001, this.state.volume * 0.25);
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(targetGain, ctx.currentTime + 0.9);
      master.connect(ctx.destination);
      this.masterGain = master;

      const warmthFilter = ctx.createBiquadFilter();
      warmthFilter.type = 'lowpass';
      warmthFilter.frequency.setValueAtTime(920, ctx.currentTime);
      warmthFilter.connect(master);

      // Subtle breathing LFO so the tanpura drone shimmers gently instead of staying static
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.14, ctx.currentTime);
      lfoGain.gain.setValueAtTime(0.04, ctx.currentTime);

      const droneBus = ctx.createGain();
      droneBus.gain.setValueAtTime(0.82, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(droneBus.gain);
      droneBus.connect(warmthFilter);
      lfo.start();

      // Warm Tanpura Drone: Sa (0.5x), Sa (1x), Pa (1.498x), Upper Sa (2x)
      const droneConfig: Array<{ mult: number; type: OscillatorType; gain: number }> = [
        { mult: 0.5, type: 'sine', gain: 0.42 },
        { mult: 1.0, type: 'sine', gain: 0.34 },
        { mult: 1.498, type: 'triangle', gain: 0.14 },
        { mult: 2.0, type: 'sine', gain: 0.09 },
      ];

      const oscs = droneConfig.map(({ mult, type, gain }) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(track.rootHz * mult, ctx.currentTime);
        g.gain.setValueAtTime(gain, ctx.currentTime);
        osc.connect(g);
        g.connect(droneBus);
        osc.start();
        return osc;
      });
      this.droneOscs = [lfo, ...oscs];

      this.phraseIndex = 0;
      window.setTimeout(() => {
        if (this.state.isPlaying) {
          this.triggerMeditativeFluteAndBowl(track);
        }
      }, 350);

      this.melodyTimer = window.setInterval(() => {
        if (this.state.isPlaying) {
          this.triggerMeditativeFluteAndBowl(this.getActiveTrack());
        }
      }, track.bellIntervalMs);

      this.speakChantLineIfEnabled(track);
      this.mantraVoiceTimer = window.setInterval(() => {
        if (this.state.isPlaying && this.state.voiceGuided) {
          if (typeof window !== 'undefined' && 'speechSynthesis' in window && !window.speechSynthesis.speaking) {
            this.speakChantLineIfEnabled(this.getActiveTrack());
          }
        }
      }, 15000);
    } catch {
      // Proceed cleanly with visual timer even if Web Audio is blocked
    }

    this.tickTimer = window.setInterval(() => {
      if (!this.state.isPlaying) return;
      const active = this.getActiveTrack();
      const nextElapsed = this.state.elapsedSec + 1;
      const nextRemaining =
        this.state.remainingTimerSec !== null
          ? Math.max(0, this.state.remainingTimerSec - 1)
          : null;

      if (nextRemaining === 0) {
        this.state = {
          ...this.state,
          isPlaying: false,
          elapsedSec: 0,
          remainingTimerSec: null,
          timerMinutes: null,
        };
        this.stopWebAudio();
        this.emit();
        return;
      }

      if (nextElapsed >= active.durationSec) {
        this.state = {
          ...this.state,
          elapsedSec: 0,
          remainingTimerSec: nextRemaining,
        };
        if (this.state.voiceGuided) {
          this.speakChantLineIfEnabled(active);
        }
        this.emit();
        return;
      }

      this.state = {
        ...this.state,
        elapsedSec: nextElapsed,
        remainingTimerSec: nextRemaining,
      };
      this.emit();
    }, 1000);
  }

  playTrack(trackId: string) {
    const target =
      REGIONAL_CHANT_TRACKS.find((t) => t.id === trackId) || REGIONAL_CHANT_TRACKS[0];
    this.state = {
      ...this.state,
      activeTrackId: target.id,
      isPlaying: true,
      elapsedSec: 0,
    };
    this.startWebAudio(target);
    this.emit();
  }

  selectTrackWithoutAutoplay(trackId: string) {
    const target =
      REGIONAL_CHANT_TRACKS.find((t) => t.id === trackId) || REGIONAL_CHANT_TRACKS[0];
    if (this.state.activeTrackId === target.id) return;
    const wasPlaying = this.state.isPlaying;
    this.state = {
      ...this.state,
      activeTrackId: target.id,
      elapsedSec: 0,
    };
    if (wasPlaying) {
      this.startWebAudio(target);
    }
    this.emit();
  }

  togglePlay() {
    if (this.state.isPlaying) {
      this.state = { ...this.state, isPlaying: false };
      this.stopWebAudio();
      this.emit();
      return;
    }
    const track = this.getActiveTrack();
    this.state = { ...this.state, isPlaying: true };
    this.startWebAudio(track);
    this.emit();
  }

  stepTrack(delta: 1 | -1, poolIds?: string[]) {
    const pool =
      poolIds && poolIds.length > 0
        ? REGIONAL_CHANT_TRACKS.filter((t) => poolIds.includes(t.id))
        : REGIONAL_CHANT_TRACKS;
    if (pool.length === 0) return;
    const idx = pool.findIndex((t) => t.id === this.state.activeTrackId);
    const nextIdx =
      idx === -1 ? 0 : (idx + delta + pool.length) % pool.length;
    const nextTrack = pool[nextIdx];
    const shouldPlay = this.state.isPlaying;
    this.state = {
      ...this.state,
      activeTrackId: nextTrack.id,
      elapsedSec: 0,
    };
    if (shouldPlay) {
      this.startWebAudio(nextTrack);
    }
    this.emit();
  }

  seekTo(seconds: number) {
    const track = this.getActiveTrack();
    const clamped = Math.max(0, Math.min(track.durationSec - 1, Math.round(seconds)));
    this.state = { ...this.state, elapsedSec: clamped };
    this.emit();
  }

  setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.state = { ...this.state, volume: clamped };
    if (this.masterGain && this.ctx) {
      try {
        this.masterGain.gain.setTargetAtTime(
          Math.max(0.0001, clamped * 0.25),
          this.ctx.currentTime,
          0.1,
        );
      } catch {
        // Ignore gain update failure
      }
    }
    this.emit();
  }

  setTimerMinutes(minutes: number | null) {
    this.state = {
      ...this.state,
      timerMinutes: minutes,
      remainingTimerSec: minutes ? minutes * 60 : null,
    };
    this.emit();
  }

  toggleVoiceGuided() {
    const next = !this.state.voiceGuided;
    this.state = { ...this.state, voiceGuided: next };
    if (!next) {
      cancelHindiSpeech();
    } else if (next && this.state.isPlaying) {
      this.speakChantLineIfEnabled(this.getActiveTrack());
    }
    this.emit();
  }
}

export const sacredAudioController = new SacredAudioSingleton();

export function useSacredAudioState(): SacredAudioSnapshot {
  const [snap, setSnap] = useState<SacredAudioSnapshot>(() => sacredAudioController.getSnapshot());
  useEffect(() => {
    setSnap(sacredAudioController.getSnapshot());
    return sacredAudioController.subscribe(() => {
      setSnap(sacredAudioController.getSnapshot());
    });
  }, []);
  return snap;
}

