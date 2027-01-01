import type { CareAppTab } from '../hooks/useRealtimeCareSync.ts';
import type {
  MedicationPlan,
  ServiceCategoryId,
  VisitRecord,
} from '../types/grow-life.ts';
import type { AppLanguage } from './i18n.ts';
import {
  buildMedicationScheduleSpeechText,
  resolveSpeechLocale,
  speakTextInLanguage,
} from './speechReader.ts';

export const VOICE_ASSIST_STORAGE_KEY = 'grow_life_voice_assist_v1';

export type VoiceSpeedMode = 'slow' | 'normal';

export interface VoiceAssistantPreferences {
  voiceGuideEnabled: boolean;
  voiceSpeed: VoiceSpeedMode;
}

const DEFAULT_PREFERENCES: VoiceAssistantPreferences = {
  voiceGuideEnabled: false,
  voiceSpeed: 'slow',
};

export function loadVoiceAssistantPreferences(): VoiceAssistantPreferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES;
  try {
    const raw = window.localStorage.getItem(VOICE_ASSIST_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<VoiceAssistantPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PREFERENCES;
    return {
      voiceGuideEnabled: Boolean(parsed.voiceGuideEnabled),
      voiceSpeed: parsed.voiceSpeed === 'normal' ? 'normal' : 'slow',
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function saveVoiceAssistantPreferences(prefs: VoiceAssistantPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_ASSIST_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

export function resolveVoiceSpeechRate(
  speed: VoiceSpeedMode,
  language: AppLanguage | string,
): number {
  if (speed === 'slow') {
    return language === 'English' ? 0.82 : 0.78;
  }
  return language === 'English' ? 0.94 : 0.9;
}

export interface VoiceAssistantUiCopy {
  buttonLabel: string;
  buttonTitle: string;
  modalTitle: string;
  modalSubtitle: string;
  tapMicToSpeak: string;
  listeningNow: string;
  micHint: string;
  micUnsupported: string;
  readPageBtn: string;
  readMedsBtn: string;
  stopVoiceBtn: string;
  slowVoiceLabel: string;
  autoReadLabel: string;
  easyBigTextLabel: string;
  quickActionsHeading: string;
  hearButtonHint: string;
  heardLabel: string;
  typeOrAskLabel: string;
  typeOrAskPlaceholder: string;
  runCommandBtn: string;
  unrecognizedReply: string;
  welcomeGreeting: string;
}

export function getVoiceAssistantCopy(language: AppLanguage | string): VoiceAssistantUiCopy {
  if (language === 'Hindi') {
    return {
      buttonLabel: 'बोलें / सुनें',
      buttonTitle: 'बोलकर मदद लें या स्क्रीन सुनें (बुजुर्गों के लिए आसान)',
      modalTitle: 'बोलकर व सुनकर मदद लें',
      modalSubtitle: 'पढ़ने में दिक्कत हो तो बस सुनें या बोलें — हम आपकी मदद करेंगे',
      tapMicToSpeak: 'बोलने के लिए बड़ा माइक दबाएं',
      listeningNow: 'सुन रहे हैं… आराम से बोलिए',
      micHint: 'जैसे बोलें: "डॉक्टर बुलाओ", "एम्बुलेंस", "दवाई बताओ", "दांत में दर्द"',
      micUnsupported: 'इस फ़ोन पर माइक उपलब्ध नहीं है — नीचे बड़े चित्र वाले बटन दबाएं या लिखें।',
      readPageBtn: 'यह स्क्रीन पढ़कर सुनाएं',
      readMedsBtn: 'आज की दवाइयां सुनें',
      stopVoiceBtn: 'आवाज़ रोकें',
      slowVoiceLabel: 'धीमी व साफ़ आवाज़ (बुजुर्गों के लिए)',
      autoReadLabel: 'हर नई स्क्रीन अपने आप पढ़कर सुनाएं',
      easyBigTextLabel: 'बड़े अक्षर व आसान बटन मोड',
      quickActionsHeading: 'बड़े चित्र वाले आसान बटन (छूकर सीधा खोलें)',
      hearButtonHint: 'सुनें',
      heardLabel: 'आपने कहा',
      typeOrAskLabel: 'या आसान शब्दों में लिखें',
      typeOrAskPlaceholder: 'जैसे: बुखार, डॉक्टर, दवाई, एम्बुलेंस, दांत...',
      runCommandBtn: 'खोलें',
      unrecognizedReply:
        'माफ़ कीजिए, समझ नहीं आया। कृपया नीचे दिए बड़े चित्र वाले बटन दबाएं या फिर से बोलें।',
      welcomeGreeting:
        'नमस्ते। ग्रो-लाइफ़ आवाज़ मदद में आपका स्वागत है। डॉक्टर बुलाने, एम्बुलेंस, या दवाई सुनने के लिए बड़ा बटन दबाएं या माइक पर बोलें।',
    };
  }

  if (language === 'Haryanvi') {
    return {
      buttonLabel: 'बोलो / सुणो',
      buttonTitle: 'बोल कै मदद लो या स्क्रीन सुणो (बड़यां खातर आसान)',
      modalTitle: 'बोल कै अर सुण कै मदद लो',
      modalSubtitle: 'पढ़ण में दिक्कत हो तो बस सुणो या बोलो — थारी मदद हो ज्यागी',
      tapMicToSpeak: 'बोलण खातर बड्डा माइक दबाओ',
      listeningNow: 'सुणण लाग रए हां… आराम ते बोलो',
      micHint: 'इस तरियां बोलो: "डॉक्टर बुलाओ", "गाड़ी बुलाओ", "दवाई बताओ", "दांत में दर्द"',
      micUnsupported: 'इस फोन पै माइक ना चाल रा — नीचे बड्डे बटन दबाओ या लिख दो।',
      readPageBtn: 'यो पेज पढ़ कै सुणाओ',
      readMedsBtn: 'आज की दवाई सुणो',
      stopVoiceBtn: 'आवाज रोको',
      slowVoiceLabel: 'हौले अर साफ आवाज (बड़यां खातर)',
      autoReadLabel: 'हर नवा पेज आपे पढ़ कै सुणाओ',
      easyBigTextLabel: 'बड्डे अक्षर अर आसान बटन मोड',
      quickActionsHeading: 'बड्डे चित्र वाले आसान बटन (सीधे खोलो)',
      hearButtonHint: 'सुणो',
      heardLabel: 'थामनै बोल्या',
      typeOrAskLabel: 'या आसान शब्द लिख दो',
      typeOrAskPlaceholder: 'ज्यूं: बुखार, डॉक्टर, दवाई, एम्बुलेंस, दांत...',
      runCommandBtn: 'खोलो',
      unrecognizedReply:
        'माफ करो, बात समझ ना आई। नीचे बड्डे बटन दबाओ या फेर ते बोलो।',
      welcomeGreeting:
        'राम राम। ग्रो-लाइफ आवाज मदद में स्वागत सै। डॉक्टर बुलाण, एम्बुलेंस, या दवाई सुणण खातर नीचे बड्डा बटन दबाओ।',
    };
  }

  return {
    buttonLabel: 'Voice Help',
    buttonTitle: 'Listen to screen aloud or speak simple commands (Elder-friendly)',
    modalTitle: 'Voice Helper — Listen & Speak',
    modalSubtitle: 'No reading needed — tap the microphone to speak, or tap any big picture button to listen and open',
    tapMicToSpeak: 'Tap Big Mic & Speak',
    listeningNow: 'Listening… Please speak calmly',
    micHint: 'Say things like: "Call doctor", "Ambulance", "Read my medicines", "Tooth pain", "Help"',
    micUnsupported: 'Microphone voice input is unavailable here — tap any big picture button below or type a simple word.',
    readPageBtn: 'Read This Screen Aloud',
    readMedsBtn: 'Hear Today’s Medicines',
    stopVoiceBtn: 'Stop Voice',
    slowVoiceLabel: 'Slow & Clear Voice (For Seniors)',
    autoReadLabel: 'Auto-Speak Screens & Confirmations',
    easyBigTextLabel: 'Big High-Contrast Easy Buttons',
    quickActionsHeading: 'Big Easy Picture Buttons (Tap to Open, or Tap Speaker to Hear First)',
    hearButtonHint: 'Hear',
    heardLabel: 'You said',
    typeOrAskLabel: 'Or type a simple word',
    typeOrAskPlaceholder: 'e.g. fever, doctor, medicine, ambulance, tooth...',
    runCommandBtn: 'Go',
    unrecognizedReply:
      'I did not catch that clearly. Please tap one of the big picture buttons below or tap the mic again.',
    welcomeGreeting:
      'Welcome to Grow-Life Voice Helper. Tap the big microphone to speak what you need, or tap any large picture button below.',
  };
}

export type VoiceTileAction =
  | { kind: 'book_service'; serviceId: ServiceCategoryId }
  | { kind: 'open_tab'; tab: CareAppTab }
  | { kind: 'read_medications' }
  | { kind: 'emergency_108' };

export interface VoiceQuickTile {
  id: string;
  title: string;
  subtitle: string;
  spokenDescription: string;
  spokenConfirm: string;
  tone: 'emerald' | 'rose' | 'amber' | 'sky' | 'violet' | 'teal' | 'indigo' | 'slate';
  action: VoiceTileAction;
}

export function getVoiceQuickTiles(language: AppLanguage | string): VoiceQuickTile[] {
  if (language === 'Hindi') {
    return [
      {
        id: 'tile-doctor',
        title: 'घर पर डॉक्टर बुलाएं',
        subtitle: 'बुखार, कमज़ोरी, बीपी या शुगर जांच',
        spokenDescription: 'यह बटन दबाने से आपके घर पर जांच करने के लिए डॉक्टर बुलाने का फ़ॉर्म खुलेगा।',
        spokenConfirm: 'घर पर डॉक्टर बुलाने की सेवा खोल रहे हैं।',
        tone: 'emerald',
        action: { kind: 'book_service', serviceId: 'doctor-visit' },
      },
      {
        id: 'tile-ambulance',
        title: '24×7 एम्बुलेंस / 108',
        subtitle: 'आपातकाल में तुरंत एम्बुलेंस व ऑक्सीजन',
        spokenDescription: 'यह लाल बटन दबाने से आप तुरंत एम्बुलेंस बुक कर सकते हैं या 108 पर कॉल कर सकते हैं।',
        spokenConfirm: 'तुरंत एम्बुलेंस सेवा खोल रहे हैं। बहुत गंभीर स्थिति में 108 दबाएं।',
        tone: 'rose',
        action: { kind: 'book_service', serviceId: 'ambulance-service' },
      },
      {
        id: 'tile-meds',
        title: 'आज की दवाई सुनें व लिखें',
        subtitle: 'कौन सी गोली कब खानी है सुनकर जानें',
        spokenDescription: 'यह बटन आपकी आज की सभी दवाइयों का समय और खुराक बोलकर सुनाएगा।',
        spokenConfirm: 'आपकी दवाइयों की सूची खोलकर सुना रहे हैं।',
        tone: 'amber',
        action: { kind: 'read_medications' },
      },
      {
        id: 'tile-dental',
        title: 'दांत दर्द / डेंटिस्ट',
        subtitle: 'दांत, मसूड़े या नकली दांत की जांच',
        spokenDescription: 'दांत में दर्द, सूजन या मसूड़ों की तकलीफ़ के लिए घर पर डेंटिस्ट बुलाएं।',
        spokenConfirm: 'दांत जांच सेवा खोल रहे हैं।',
        tone: 'sky',
        action: { kind: 'book_service', serviceId: 'dental-health' },
      },
      {
        id: 'tile-nurse',
        title: 'नर्स / इंजेक्शन / पट्टी',
        subtitle: 'दवाई चढ़ाना, पट्टी या बुजुर्ग देखभाल',
        spokenDescription: 'घर पर इंजेक्शन लगाने, घाव की पट्टी बदलने या बुजुर्गों की देखभाल के लिए नर्स बुलाएं।',
        spokenConfirm: 'घर पर नर्स सेवा खोल रहे हैं।',
        tone: 'teal',
        action: { kind: 'book_service', serviceId: 'nursing-care' },
      },
      {
        id: 'tile-lab',
        title: 'खून व शुगर जांच (घर से)',
        subtitle: 'घर आकर सैंपल लेना, कहीं जाना नहीं',
        spokenDescription: 'खून, शुगर या थायराइड की जांच के लिए टेक्नीशियन घर से सैंपल ले जाएगा।',
        spokenConfirm: 'घर से खून व लैब जांच खोल रहे हैं।',
        tone: 'indigo',
        action: { kind: 'book_service', serviceId: 'lab-test' },
      },
      {
        id: 'tile-track',
        title: 'डॉक्टर कहाँ पहुंचे?',
        subtitle: 'मैप पर लाइव रास्ता व आने का समय देखें',
        spokenDescription: 'इससे पता चलेगा कि आपके बुक किए हुए डॉक्टर या एम्बुलेंस अभी कितनी दूर हैं।',
        spokenConfirm: 'लाइव लोकेशन व आने का समय दिखा रहे हैं।',
        tone: 'violet',
        action: { kind: 'open_tab', tab: 'track' },
      },
      {
        id: 'tile-support',
        title: 'सहायक से फ़ोन पर बात करें',
        subtitle: 'सीधे इंसान से मदद लें, कोई मशीन नहीं',
        spokenDescription: 'यह बटन ग्रो-लाइफ़ के मदद केंद्र को खोलेगा जहाँ आप सीधे किसी व्यक्ति से बात कर सकते हैं।',
        spokenConfirm: 'मदद केंद्र खोल रहे हैं जहाँ आप फ़ोन पर बात कर सकते हैं।',
        tone: 'slate',
        action: { kind: 'open_tab', tab: 'support' },
      },
    ];
  }

  if (language === 'Haryanvi') {
    return [
      {
        id: 'tile-doctor',
        title: 'घर पै डॉक्टर बुलाओ',
        subtitle: 'बुखार, कमजोरी, बीपी या शुगर जांच',
        spokenDescription: 'यो बटन दबाए ते थारे घर पै जांच करण खातर डॉक्टर बुलाण का पेज खुलैगा।',
        spokenConfirm: 'घर पै डॉक्टर बुलाण की सेवा खोल रए हां।',
        tone: 'emerald',
        action: { kind: 'book_service', serviceId: 'doctor-visit' },
      },
      {
        id: 'tile-ambulance',
        title: '24×7 एम्बुलेंस / 108',
        subtitle: 'जरूरी टेम पै तुरंत गाड़ी व ऑक्सीजन',
        spokenDescription: 'यो लाल बटन दबा कै थाम तुरंत एम्बुलेंस बुला सको सो।',
        spokenConfirm: 'तुरंत एम्बुलेंस सेवा खोल रए हां।',
        tone: 'rose',
        action: { kind: 'book_service', serviceId: 'ambulance-service' },
      },
      {
        id: 'tile-meds',
        title: 'आज की दवाई सुणो',
        subtitle: 'कुणसी गोली कद खाणी सै सुणो',
        spokenDescription: 'यो बटन थारी आज की सारी दवाइयां का टेम बोल कै सुणावेगा।',
        spokenConfirm: 'थारी दवाइयां का टेम खोल कै सुणा रए हां।',
        tone: 'amber',
        action: { kind: 'read_medications' },
      },
      {
        id: 'tile-dental',
        title: 'दांत दर्द / डेंटिस्ट',
        subtitle: 'दांत या मसूड़े की घर बैठे जांच',
        spokenDescription: 'दांत में दर्द हो तो घर पै दांत के डॉक्टर नैं बुलाओ।',
        spokenConfirm: 'दांत के इलाज की सेवा खोल रए हां।',
        tone: 'sky',
        action: { kind: 'book_service', serviceId: 'dental-health' },
      },
      {
        id: 'tile-nurse',
        title: 'नर्स / सूई / पट्टी',
        subtitle: 'सूई लगवाणा, पट्टी अर बड़यां की सेवा',
        spokenDescription: 'घर पै सूई लगवाण या पट्टी बंधवाण खातर नर्स बुलाओ।',
        spokenConfirm: 'घर पै नर्स सेवा खोल रए हां।',
        tone: 'teal',
        action: { kind: 'book_service', serviceId: 'nursing-care' },
      },
      {
        id: 'tile-lab',
        title: 'खून अर शुगर जांच',
        subtitle: 'घर ते ही सैंपल ले जावेंगे',
        spokenDescription: 'खून या शुगर जांच खातर घर ते ही सैंपल लेण वाला आवैगा।',
        spokenConfirm: 'घर ते जांच सेवा खोल रए हां।',
        tone: 'indigo',
        action: { kind: 'book_service', serviceId: 'lab-test' },
      },
      {
        id: 'tile-track',
        title: 'डॉक्टर कित पहोंच्ये?',
        subtitle: 'लाइव रस्ता अर आण का टेम देखो',
        spokenDescription: 'इसते बेरा लागैगा के डॉक्टर या गाड़ी इब कितनी दूर सै।',
        spokenConfirm: 'लाइव रस्ता अर टेम दिखा रए हां।',
        tone: 'violet',
        action: { kind: 'open_tab', tab: 'track' },
      },
      {
        id: 'tile-support',
        title: 'मदद खातर बात करो',
        subtitle: 'सीधे आदमी ते फोन पै बात करो',
        spokenDescription: 'यो बटन दबा कै सीधे मदद करण वाले आदमी ते बात करो।',
        spokenConfirm: 'मदद केंद्र खोल रए हां।',
        tone: 'slate',
        action: { kind: 'open_tab', tab: 'support' },
      },
    ];
  }

  return [
    {
      id: 'tile-doctor',
      title: 'Call Doctor Home',
      subtitle: 'Fever, BP, sugar or general check-up',
      spokenDescription: 'This button opens home doctor booking so a verified doctor comes to your home.',
      spokenConfirm: 'Opening home doctor visit booking.',
      tone: 'emerald',
      action: { kind: 'book_service', serviceId: 'doctor-visit' },
    },
    {
      id: 'tile-ambulance',
      title: '24×7 Ambulance / 108',
      subtitle: 'Emergency vehicle with oxygen support',
      spokenDescription: 'Tap this red button to request an urgent ambulance or dial 108 emergency help.',
      spokenConfirm: 'Opening 24 by 7 ambulance booking.',
      tone: 'rose',
      action: { kind: 'book_service', serviceId: 'ambulance-service' },
    },
    {
      id: 'tile-meds',
      title: 'Today’s Medicines',
      subtitle: 'Hear your pill times & mark taken',
      spokenDescription: 'This button opens your daily medicines and reads aloud when to take each dose.',
      spokenConfirm: 'Opening your daily medicines and reading your schedule.',
      tone: 'amber',
      action: { kind: 'read_medications' },
    },
    {
      id: 'tile-dental',
      title: 'Toothache & Dental',
      subtitle: 'Tooth pain, gums or denture care',
      spokenDescription: 'Book a dentist at home for toothache, swelling, cleaning, or denture help.',
      spokenConfirm: 'Opening home dental care booking.',
      tone: 'sky',
      action: { kind: 'book_service', serviceId: 'dental-health' },
    },
    {
      id: 'tile-nurse',
      title: 'Nurse / Injection',
      subtitle: 'Drip, wound dressing or elder care',
      spokenDescription: 'Book a home nurse for injections, bandage dressing, or daily elder care.',
      spokenConfirm: 'Opening home nursing care booking.',
      tone: 'teal',
      action: { kind: 'book_service', serviceId: 'nursing-care' },
    },
    {
      id: 'tile-lab',
      title: 'Blood & Sugar Test',
      subtitle: 'Home sample pickup — no travel',
      spokenDescription: 'Book a lab blood or sugar test right from your home without travelling.',
      spokenConfirm: 'Opening home lab test booking.',
      tone: 'indigo',
      action: { kind: 'book_service', serviceId: 'lab-test' },
    },
    {
      id: 'tile-track',
      title: 'Where is My Doctor?',
      subtitle: 'Live arrival map & minutes left',
      spokenDescription: 'See on the map where your doctor or ambulance is and how soon they arrive.',
      spokenConfirm: 'Opening live visit arrival tracking.',
      tone: 'violet',
      action: { kind: 'open_tab', tab: 'track' },
    },
    {
      id: 'tile-support',
      title: 'Talk to a Helper',
      subtitle: 'Call a real person anytime for help',
      spokenDescription: 'Open human helpline so a friendly care coordinator can call or guide you.',
      spokenConfirm: 'Opening human helpline and support.',
      tone: 'slate',
      action: { kind: 'open_tab', tab: 'support' },
    },
  ];
}

export type ParsedVoiceIntent =
  | {
      type: 'book_service';
      serviceId: ServiceCategoryId;
      spokenReply: string;
    }
  | {
      type: 'open_tab';
      tab: CareAppTab;
      spokenReply: string;
    }
  | {
      type: 'read_screen';
      spokenReply: string;
    }
  | {
      type: 'read_medications';
      spokenReply: string;
    }
  | {
      type: 'toggle_senior_mode';
      spokenReply: string;
    }
  | {
      type: 'emergency_108';
      spokenReply: string;
    }
  | {
      type: 'change_language';
      targetLanguage: AppLanguage;
      spokenReply: string;
    }
  | {
      type: 'unknown';
      spokenReply: string;
    };

function pickReply(
  language: AppLanguage | string,
  en: string,
  hi: string,
  bgc: string,
): string {
  if (language === 'Hindi') return hi;
  if (language === 'Haryanvi') return bgc;
  return en;
}

export function parseVoiceCommand(
  rawText: string,
  language: AppLanguage | string,
): ParsedVoiceIntent {
  const normalized = rawText.trim().toLowerCase();
  const copy = getVoiceAssistantCopy(language);

  if (!normalized) {
    return { type: 'unknown', spokenReply: copy.unrecognizedReply };
  }

  // Language switch commands
  if (/(^|\s)(hindi|हिंदी|हिन्दी)(\s|$)/i.test(normalized) && /bol|language|bhasha|switch|change|hindi/i.test(normalized)) {
    return {
      type: 'change_language',
      targetLanguage: 'Hindi',
      spokenReply: 'ठीक है, अब हिंदी भाषा चालू कर रहे हैं।',
    };
  }
  if (/(haryanvi|हरियाणवी)/i.test(normalized)) {
    return {
      type: 'change_language',
      targetLanguage: 'Haryanvi',
      spokenReply: 'ठीक सै, इब हरियाणवी भाषा चालू कर रए हां।',
    };
  }
  if (/(english|अंग्रेजी|अंग्रेज़ी)/i.test(normalized) && /speak|language|switch|change|english/i.test(normalized)) {
    return {
      type: 'change_language',
      targetLanguage: 'English',
      spokenReply: 'Switching language to English.',
    };
  }

  // Direct 108 / 112 emergency call intent
  if (/\b(108|112)\b|dial 108|call 108|108 par/i.test(normalized)) {
    return {
      type: 'emergency_108',
      spokenReply: pickReply(
        language,
        'Opening 108 emergency ambulance call and booking options right away.',
        'तुरंत 108 आपातकालीन एम्बुलेंस कॉल व सेवा खोल रहे हैं।',
        'तुरंत 108 एम्बुलेंस कॉल अर सेवा खोल रए हां।',
      ),
    };
  }

  // Track Visit (check before generic doctor/ambulance words so "doctor kahan pahunche" opens live tracking)
  if (/track|eta|where|location|kahan|pahunch|kitni dur|कहां|कहाँ|पहुंचे|कितनी दूर|रास्ता|कब तक/.test(normalized)) {
    return {
      type: 'open_tab',
      tab: 'track',
      spokenReply: pickReply(
        language,
        'Opening live tracking map to check arrival time.',
        'लाइव ट्रैकिंग खोल रहे हैं ताकि आने का समय देख सकें।',
        'लाइव रस्ता दिखा रए हां के डॉक्टर कित पहोंच्ये।',
      ),
    };
  }

  // Ambulance
  if (/ambulance|ambulans|gadi|emergency|emargency|accident|chest pain|heart attack|breath|एम्बुलेंस|एंबुलेंस|गाड़ी|आपात|सांस|छाती/.test(normalized)) {
    return {
      type: 'book_service',
      serviceId: 'ambulance-service',
      spokenReply: pickReply(
        language,
        'Opening 24 by 7 Ambulance booking right now.',
        'तुरंत 24 घंटे एम्बुलेंस सेवा खोल रहे हैं।',
        'तुरंत एम्बुलेंस सेवा खोल रए हां।',
      ),
    };
  }

  // Dental
  if (/dent|tooth|teeth|daant|dant|gum|masuda|jaw|दांत|दाँत|मसूड़|डेंटिस्ट/.test(normalized)) {
    return {
      type: 'book_service',
      serviceId: 'dental-health',
      spokenReply: pickReply(
        language,
        'Opening home dental care for toothache and gums.',
        'दांत और मसूड़ों की जांच के लिए डेंटिस्ट सेवा खोल रहे हैं।',
        'दांत के इलाज की सेवा खोल रए हां।',
      ),
    };
  }

  // Mental Health / Stress / Sleep
  if (/mental|stress|tension|depress|anxi|sad|sleep|neend|mind|psycholog|दिमाग|चिंता|तनाव|नींद|मन|घबराहट/.test(normalized)) {
    return {
      type: 'book_service',
      serviceId: 'psychology-therapy',
      spokenReply: pickReply(
        language,
        'Opening calm mental health and counseling support.',
        'मन की शांति और तनाव सलाह के लिए मानसिक स्वास्थ्य सेवा खोल रहे हैं।',
        'मन की शांति अर सलाह खातर सेवा खोल रए हां।',
      ),
    };
  }

  // Nurse / Injection / Bandage / Elder Care
  if (/nurse|nars|inject|sui|drip|bandage|patti|wound|elder care|नर्स|इंजेक्शन|सुई|सूई|पट्टी|बोतल/.test(normalized)) {
    return {
      type: 'book_service',
      serviceId: 'nursing-care',
      spokenReply: pickReply(
        language,
        'Opening home nursing care booking.',
        'घर पर नर्स व इंजेक्शन सेवा खोल रहे हैं।',
        'घर पै नर्स अर सूई सेवा खोल रए हां।',
      ),
    };
  }

  // Lab / Blood / Sugar Test
  if (/lab|blood|sugar|urine|thyroid|cbc|test|sample|khoon|janch|jaanch|खून|शुगर|जांच|टेस्ट/.test(normalized)) {
    return {
      type: 'book_service',
      serviceId: 'lab-test',
      spokenReply: pickReply(
        language,
        'Opening home blood and lab test booking.',
        'घर से खून व शुगर जांच सेवा खोल रहे हैं।',
        'घर ते खून अर शुगर जांच खोल रए हां।',
      ),
    };
  }

  // Physiotherapy / Joint / Back / Knee pain
  if (/physio|joint|back pain|knee|shoulder|neck|ghutna|kamar|dard|मालिश|घुटने|कमर|जोड़ों/.test(normalized)) {
    return {
      type: 'book_service',
      serviceId: 'physiotherapy',
      spokenReply: pickReply(
        language,
        'Opening home physiotherapy for joint and muscle pain.',
        'जोड़ों और कमर दर्द के लिए फिजियोथेरेपी खोल रहे हैं।',
        'कमर अर घुटणे के दर्द की सेवा खोल रए हां।',
      ),
    };
  }

  // Ayurveda / Panchakarma
  if (/ayurved|panchakarma|shirodhara|herbal|massage|आयुर्वेद|पंचकर्म/.test(normalized)) {
    return {
      type: 'book_service',
      serviceId: 'panchakarma',
      spokenReply: pickReply(
        language,
        'Opening Ayurveda and Panchakarma care.',
        'आयुर्वेद व पंचकर्म सेवा खोल रहे हैं।',
        'आयुर्वेद अर पंचकर्म सेवा खोल रए हां।',
      ),
    };
  }

  // Doctor Home Visit
  if (/doctor|doc|dr|fever|bukhar|bukhaar|cold|cough|bp|checkup|bimar|beemar|tabiyat|डॉक्टर|डाक्टर|बुखार|खांसी|बीमार|तबीयत/.test(normalized)) {
    return {
      type: 'book_service',
      serviceId: 'doctor-visit',
      spokenReply: pickReply(
        language,
        'Opening home doctor visit booking.',
        'घर पर डॉक्टर बुलाने की सेवा खोल रहे हैं।',
        'घर पै डॉक्टर बुलाण की सेवा खोल रए हां।',
      ),
    };
  }

  // Read / Open Medicines
  if (/med|pill|tablet|dawai|dawa|goli|dose|दवाई|दवा|गोली|खुराक/.test(normalized)) {
    return {
      type: 'read_medications',
      spokenReply: pickReply(
        language,
        'Reading your medicine reminders now.',
        'आपकी आज की दवाइयों का समय पढ़कर सुना रहे हैं।',
        'थारी आज की दवाई अर टेम सुणा रए हां।',
      ),
    };
  }

  // Video Consult
  if (/video|camera|वीडियो/.test(normalized)) {
    return {
      type: 'open_tab',
      tab: 'video',
      spokenReply: pickReply(
        language,
        'Opening doctor video call screen.',
        'डॉक्टर से वीडियो कॉल की स्क्रीन खोल रहे हैं।',
        'डॉक्टर ते वीडियो कॉल खोल रए हां।',
      ),
    };
  }

  // Health Vault / Reports
  if (/report|record|vault|parcha|history|रिपोर्ट|पर्चा/.test(normalized)) {
    return {
      type: 'open_tab',
      tab: 'vault',
      spokenReply: pickReply(
        language,
        'Opening your health reports and prescriptions.',
        'आपकी जांच रिपोर्ट और पर्चे खोल रहे हैं।',
        'थारी रिपोर्ट अर पर्चे खोल रए हां।',
      ),
    };
  }

  // Soul / Bhajan / Religion Reels
  if (/soul|religion|bhajan|prayer|shanti|god|bhagwan|mantra|stories|video feed|भजन|भगवान|प्रार्थना|शांति|सत्संग/.test(normalized)) {
    return {
      type: 'open_tab',
      tab: 'reels',
      spokenReply: pickReply(
        language,
        'Opening soul prayers, bhajans, and care stories.',
        'भजन, प्रार्थना और शांति वीडियो खोल रहे हैं।',
        'भजन अर शांति के वीडियो खोल रए हां।',
      ),
    };
  }

  // Support / Helpline
  if (/help|support|call|helpline|madad|sahayata|phone|complaint|मदद|सहायता|कॉल|बात/.test(normalized)) {
    return {
      type: 'open_tab',
      tab: 'support',
      spokenReply: pickReply(
        language,
        'Opening human support desk so you can call a helper.',
        'सहायता केंद्र खोल रहे हैं जहाँ आप फ़ोन पर मदद ले सकते हैं।',
        'मदद केंद्र खोल रए हां।',
      ),
    };
  }

  // Easy Elder Mode / Big Text
  if (/big|large|elder|senior|easy|zoom|bada|motey|बड़ा|बड़े|मोठे|आसान/.test(normalized)) {
    return {
      type: 'toggle_senior_mode',
      spokenReply: pickReply(
        language,
        'Toggling Easy Big-Button Mode.',
        'बड़े अक्षर और आसान बटन मोड बदल रहे हैं।',
        'बड्डे अक्षर अर आसान बटन मोड बदल रए हां।',
      ),
    };
  }

  // Read Current Screen
  if (/read|speak|listen|padho|batao|sunao|what is on|explain|पढ़ो|सुनाओ|बताओ|समझाओ/.test(normalized)) {
    return {
      type: 'read_screen',
      spokenReply: '',
    };
  }

  return {
    type: 'unknown',
    spokenReply: copy.unrecognizedReply,
  };
}

export function buildScreenSummarySpeech(params: {
  activeTab: CareAppTab;
  language: AppLanguage | string;
  userName?: string | null;
  activeVisit?: VisitRecord | null;
  pendingMedsCount: number;
  medications: MedicationPlan[];
  helplinePhone?: string;
}): string {
  const {
    activeTab,
    language,
    userName,
    activeVisit,
    pendingMedsCount,
    medications,
    helplinePhone = '+91-80-4568-9101',
  } = params;

  const greetingName = userName ? userName.split(' ')[0] : '';

  const tabDescription: Record<CareAppTab, { en: string; hi: string; bgc: string }> = {
    overview: {
      en: 'You are on the Home screen. Here you can call a doctor home, request an ambulance, check tooth or nurse care, or view your bookings.',
      hi: 'आप मुख्य होम स्क्रीन पर हैं। यहाँ से आप घर पर डॉक्टर बुला सकते हैं, एम्बुलेंस मंगा सकते हैं, या नर्स व दांत की जांच बुक कर सकते हैं।',
      bgc: 'थाम मुख्य होम स्क्रीन पै सो। अड़े ते घर पै डॉक्टर, एम्बुलेंस, दांत या नर्स की सेवा बुला सको सो।',
    },
    track: {
      en: 'You are on the Live Tracking screen, which shows your clinician or ambulance location and arrival minutes.',
      hi: 'आप लाइव ट्रैकिंग स्क्रीन पर हैं, जहाँ डॉक्टर या एम्बुलेंस के आने का समय और लोकेशन दिखती है।',
      bgc: 'थाम लाइव ट्रैकिंग पै सो, अड़े डॉक्टर या गाड़ी कित पहोंची वो दिखै सै।',
    },
    medications: {
      en: 'You are on the Daily Medicines screen where you can hear pill timings and mark doses taken.',
      hi: 'आप दैनिक दवाई स्क्रीन पर हैं जहाँ आप अपनी गोलियों का समय सुन सकते हैं और ली गई दवाई दर्ज कर सकते हैं।',
      bgc: 'थाम दवाई वाली स्क्रीन पै सो, अड़े गोली खाण का टेम सुण सको सो।',
    },
    facilities: {
      en: 'You are on Care Facilities where extra medical equipment and nursing add-ons are listed.',
      hi: 'आप देखभाल सुविधाओं की स्क्रीन पर हैं जहाँ अतिरिक्त मेडिकल उपकरण और नर्सिंग सेवाएं हैं।',
      bgc: 'थाम मेडिकल सामान अर सुविधा वाली स्क्रीन पै सो।',
    },
    video: {
      en: 'You are on Video Call Consult where you can talk face to face with a verified doctor.',
      hi: 'आप वीडियो कॉल स्क्रीन पर हैं जहाँ आप डॉक्टर से सीधे फ़ोन के कैमरे पर बात कर सकते हैं।',
      bgc: 'थाम वीडियो कॉल स्क्रीन पै सो, अड़े डॉक्टर ते आमने-सामने बात होवै सै।',
    },
    reels: {
      en: 'You are on Soul and Care Stories with calming bhajans, prayers, and real patient recovery videos.',
      hi: 'आप शांति, भजन और मरीजों के अनुभव वाली स्क्रीन पर हैं।',
      bgc: 'थाम भजन अर शांति वाले वीडियो पै सो।',
    },
    chat: {
      en: 'You are on Care Chat where you can message or send quick replies to your doctor.',
      hi: 'आप डॉक्टर चैट स्क्रीन पर हैं जहाँ आप अपने डॉक्टर को संदेश भेज सकते हैं।',
      bgc: 'थाम चैट स्क्रीन पै सो, अड़े डॉक्टर ते बात लिख कै भेज सको सो।',
    },
    support: {
      en: `You are on the Human Helpline screen. You can tap Call Support to speak with our helpline at ${helplinePhone}.`,
      hi: `आप मदद केंद्र स्क्रीन पर हैं। सीधे बात करने के लिए कॉल बटन दबाएं, नंबर है ${helplinePhone}।`,
      bgc: `थाम मदद केंद्र पै सो। सीधे बात करण खातर नंबर ${helplinePhone} पै कॉल करो।`,
    },
    vault: {
      en: 'You are on the Health Reports Vault where prescriptions, lab reports, and health records are safely saved.',
      hi: 'आप स्वास्थ्य रिपोर्ट लॉकर स्क्रीन पर हैं जहाँ आपके पर्चे और जांच रिपोर्ट सुरक्षित रहते हैं।',
      bgc: 'थाम रिपोर्ट लॉकर पै सो, अड़े थारे सारे पर्चे अर जांच सुरक्षित सैं।',
    },
    verify: {
      en: 'You are on the Clinician and Ambulance Fleet portal.',
      hi: 'आप डॉक्टर, स्टाफ व एम्बुलेंस पोर्टल स्क्रीन पर हैं।',
      bgc: 'थाम डॉक्टर अर एम्बुलेंस पोर्टल पै सो।',
    },
    admin: {
      en: 'You are on the Admin Control Center.',
      hi: 'आप एडमिन कंट्रोल सेंटर पर हैं।',
      bgc: 'थाम एडमिन कंट्रोल सेंटर पै सो।',
    },
    policies: {
      en: 'You are on Privacy and Care Safety Policies.',
      hi: 'आप गोपनीयता और सुरक्षा नियमों की स्क्रीन पर हैं।',
      bgc: 'थाम नियम अर सुरक्षा वाली स्क्रीन पै सो।',
    },
  };

  const screenPart = tabDescription[activeTab] || tabDescription.overview;
  const activeEta = activeVisit?.routeMetrics?.etaMinutes ?? null;

  if (language === 'Hindi') {
    const parts = [
      greetingName ? `नमस्ते ${greetingName} जी।` : 'नमस्ते।',
      screenPart.hi,
      activeVisit
        ? activeEta != null
          ? `आपकी एक सेवा ${activeVisit.staffName} के साथ चल रही है, आने में लगभग ${activeEta} मिनट हैं।`
          : `आपकी एक सेवा ${activeVisit.staffName} के साथ चल रही है, वे जल्द ही पहुंचेंगे।`
        : '',
      pendingMedsCount > 0
        ? `आज आपकी ${pendingMedsCount} दवाई लेनी बाकी है।`
        : medications.length > 0
          ? 'आज की दवाइयां दर्ज हो चुकी हैं।'
          : '',
    ];
    return parts.filter(Boolean).join(' ');
  }

  if (language === 'Haryanvi') {
    const parts = [
      greetingName ? `राम राम ${greetingName} जी।` : 'राम राम।',
      screenPart.bgc,
      activeVisit
        ? activeEta != null
          ? `थारे डॉक्टर ${activeVisit.staffName} आण लाग रए सैं, करीब ${activeEta} मिनट लागैंगी।`
          : `थारे डॉक्टर ${activeVisit.staffName} आण लाग रए सैं, झट पहोंचज्यांगे।`
        : '',
      pendingMedsCount > 0
        ? `आज थारी ${pendingMedsCount} दवाई लेणी बाकी सै।`
        : medications.length > 0
          ? 'आज की सारी दवाई ले ली सैं।'
          : '',
    ];
    return parts.filter(Boolean).join(' ');
  }

  const parts = [
    greetingName ? `Hello ${greetingName}.` : 'Hello.',
    screenPart.en,
    activeVisit
      ? activeEta != null
        ? `You have an active visit with ${activeVisit.staffName}, arriving in about ${activeEta} minutes.`
        : `You have an active visit scheduled with ${activeVisit.staffName}.`
      : '',
    pendingMedsCount > 0
      ? `You have ${pendingMedsCount} pending medicine${pendingMedsCount === 1 ? '' : 's'} for today.`
      : medications.length > 0
        ? 'Your scheduled medicines for today are all marked taken.'
        : '',
  ];
  return parts.filter(Boolean).join(' ');
}

export interface VoiceRecognizerHandlers {
  onListeningChange?: (listening: boolean) => void;
  onResult: (transcript: string, isFinal: boolean) => void;
  onError: (friendlyMessage: string) => void;
  onEnd?: () => void;
}

export interface VoiceRecognizerController {
  start: () => boolean;
  stop: () => void;
  abort: () => void;
}

interface BrowserSpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> & { [index: number]: { isFinal?: boolean; [alt: number]: { transcript: string } } } }) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognitionLike;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isVoiceRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

export function createVoiceRecognizer(
  language: AppLanguage | string,
  handlers: VoiceRecognizerHandlers,
): VoiceRecognizerController | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) return null;

  let recognition: BrowserSpeechRecognitionLike | null = null;
  try {
    recognition = new Ctor();
  } catch {
    return null;
  }

  recognition.lang = resolveSpeechLocale(language);
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 3;

  recognition.onstart = () => {
    handlers.onListeningChange?.(true);
  };

  recognition.onresult = (event) => {
    try {
      const results = event?.results;
      if (!results || results.length === 0) return;
      let combined = '';
      let anyFinal = false;
      for (let i = 0; i < results.length; i += 1) {
        const resItem = results[i];
        const phrase = resItem?.[0]?.transcript || '';
        if (phrase) {
          combined = combined ? `${combined} ${phrase}` : phrase;
        }
        if (resItem?.isFinal) {
          anyFinal = true;
        }
      }
      if (combined.trim()) {
        handlers.onResult(combined.trim(), anyFinal);
      }
    } catch {
      // Ignore malformed browser speech payloads
    }
  };

  recognition.onerror = (event) => {
    handlers.onListeningChange?.(false);
    const code = event?.error || 'unknown';
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      handlers.onError(
        pickReply(
          language,
          'Microphone permission is blocked. Please allow microphone access or tap any big picture button below.',
          'माइक की अनुमति बंद है। कृपया माइक अनुमति दें या नीचे बड़े चित्र वाले बटन दबाएं।',
          'माइक की इजाजत बंद सै। नीचे बड्डे बटन दबा कै काम चलाओ।',
        ),
      );
      return;
    }
    if (code === 'no-speech') {
      handlers.onError(
        pickReply(
          language,
          'No voice heard. Tap the big mic and speak close to your phone.',
          'आवाज़ नहीं सुनाई दी। माइक दबाकर थोड़ा पास से बोलिए।',
          'आवाज ना सुणी। माइक दबा कै थोड़ा पास ते बोलो।',
        ),
      );
      return;
    }
    if (code === 'aborted') {
      return;
    }
    handlers.onError(
      pickReply(
        language,
        'Could not hear clearly. Please try again or tap any big button below.',
        'आवाज़ साफ़ नहीं मिली। फिर कोशिश करें या नीचे बड़े बटन दबाएं।',
        'आवाज साफ ना आई। फेर कोशिश करो या नीचे बड्डे बटन दबाओ।',
      ),
    );
  };

  recognition.onend = () => {
    handlers.onListeningChange?.(false);
    handlers.onEnd?.();
  };

  return {
    start: () => {
      try {
        recognition?.start();
        return true;
      } catch {
        handlers.onListeningChange?.(false);
        return false;
      }
    },
    stop: () => {
      try {
        recognition?.stop();
      } catch {
        // Ignore stop error if not started
      }
    },
    abort: () => {
      try {
        recognition?.abort();
      } catch {
        // Ignore abort error
      }
    },
  };
}

export function speakMedicationSummary(
  medications: MedicationPlan[],
  language: AppLanguage | string,
  voiceSpeed: VoiceSpeedMode,
  callbacks?: { onEnd?: () => void; onError?: () => void },
): boolean {
  const appLang: AppLanguage =
    language === 'Hindi' || language === 'Haryanvi' ? language : 'English';
  const script = buildMedicationScheduleSpeechText(medications, appLang);
  return speakTextInLanguage(script, language, {
    rate: resolveVoiceSpeechRate(voiceSpeed, language),
    onEnd: callbacks?.onEnd,
    onError: callbacks?.onError,
  });
}
