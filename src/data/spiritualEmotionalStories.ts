import type { AppLanguage } from '../utils/i18n.ts';

export type SpiritualRegionId = 'north' | 'south' | 'west' | 'east' | 'universal';

export type EmotionalPillarId =
  | 'all'
  | 'family_elders'
  | 'nature_creatures'
  | 'spiritual_regional'
  | 'community_service';

export interface StoryVideoScene {
  id: string;
  imageUrl: string;
  durationSec: number;
  motion: 'zoomIn' | 'panRight' | 'zoomOut' | 'panLeft';
  caption: Record<AppLanguage, string>;
  subCaption: Record<AppLanguage, string>;
}

export interface RegionalSpiritualStory {
  id: string;
  region: SpiritualRegionId;
  pillar: Exclude<EmotionalPillarId, 'all'>;
  regionLabel: string;
  traditionTag: string;
  title: Record<AppLanguage, string>;
  subtitle: Record<AppLanguage, string>;
  sacredWisdom: string;
  wisdomMeaning: Record<AppLanguage, string>;
  relationshipReflection: Record<AppLanguage, string>;
  coverImageUrl: string;
  totalDurationSec: number;
  baseToneHz: number;
  scaleRatios: number[];
  hindiMantraVoice: string;
  accentGradient: string;
  scenes: StoryVideoScene[];
}

export interface RegionBlessingProfile {
  id: SpiritualRegionId;
  label: string;
  shortLabel: string;
  statesHint: string;
  dailyGreeting: Record<AppLanguage, string>;
  sharedPrayerTitle: Record<AppLanguage, string>;
  sharedPrayerLine: string;
  faithTraditionsNote: Record<AppLanguage, string>;
}

export const REGION_PROFILES: Record<SpiritualRegionId, RegionBlessingProfile> = {
  north: {
    id: 'north',
    label: 'North & Heartland',
    shortLabel: 'North · Haryana · UP · Delhi',
    statesHint: 'Delhi NCR, Haryana, UP, Rajasthan, Uttarakhand, MP, Bihar',
    dailyGreeting: {
      English: 'May your home courtyard glow with warmth, elder blessings, and quiet peace.',
      Hindi: 'आपके घर-आँगन में बड़ों का आशीर्वाद, सुख-शांति और स्नेह बना रहे।',
      Haryanvi: 'थारे घर-आंगण में बड़े-बूढ़ां का आशीर्वाद, सुख-चैन अर प्रेम बण्या रहवे।',
    },
    sharedPrayerTitle: {
      English: 'Heartland Morning Prayer & Harmony',
      Hindi: 'प्रातःकालीन शांति एवं सद्भाव प्रार्थना',
      Haryanvi: 'सुबह की शांति अर भाईचारे की अरदास',
    },
    sharedPrayerLine:
      'सर्वे भवन्तु सुखिनः · सबके घर सुख, सेहत और दिल में करुणा रहे · Aman & Salaam.',
    faithTraditionsNote: {
      English: 'Sanatan Bhakti, Sufi Dua & Brotherhood, Kabir Harmony, and Elder Care.',
      Hindi: 'भक्ति, सूफ़ी दुआ, कबीर वाणी और बड़े-बुज़ुर्गों का सम्मान।',
      Haryanvi: 'भक्ति, संत-वाणी, भाईचारा अर बड़े-बूढ़ां की सेवा।',
    },
  },
  south: {
    id: 'south',
    label: 'South India',
    shortLabel: 'South · Karnataka · Kerala · TN',
    statesHint: 'Bengaluru, Karnataka, Kerala, Tamil Nadu, Telangana, Andhra',
    dailyGreeting: {
      English: 'Like a dawn brass lamp beside fresh jasmine, may calm light steady every breath.',
      Hindi: 'भोर के पीतल के दीप और चमेली की सुगंध की तरह आपका मन शांत व उज्ज्वल रहे।',
      Haryanvi: 'तड़के के दीवे अर मोगरे की खुशबू जिसा थारा मन शांत अर उजला रहवे।',
    },
    sharedPrayerTitle: {
      English: 'Dawn Lamp Blessing & Inner Stillness',
      Hindi: 'प्रभात दीप आशीर्वाद एवं अंतर्मन शांति',
      Haryanvi: 'तड़के के दीवे का आशीर्वाद अर मन का चैन',
    },
    sharedPrayerLine:
      'लोकाः समस्ताः सुखिनो भवन्तु · May all worlds and living beings live in peace and healing.',
    faithTraditionsNote: {
      English: 'Nilavilakku & Temple Suprabhatam, Church Grace, Dargah Peace, and Ayurveda.',
      Hindi: 'निलविलक्कु दीप, सुप्रभातम्, चर्च करुणा, दरगाह शांति और आयुर्वेद।',
      Haryanvi: 'सुबह का दीवा, करुणा, भाईचारा अर कुदरती इलाज।',
    },
  },
  west: {
    id: 'west',
    label: 'West & Punjab',
    shortLabel: 'West & Punjab · Seva · Grace',
    statesHint: 'Punjab, Chandigarh, Maharashtra, Gujarat, Goa',
    dailyGreeting: {
      English: 'In quiet seva, open palms, and shared bread, we find strength for one another.',
      Hindi: 'निःस्वार्थ सेवा, विनम्र प्रार्थना और साझा स्नेह में ही सच्चा बल बसता है।',
      Haryanvi: 'सेवा, मिल-बाँट के खाणे अर सच्चे दिल की अरदास में ही असली ताकत सै।',
    },
    sharedPrayerTitle: {
      English: 'Ardas, Seva & Compassionate Grace',
      Hindi: 'अरदास, सेवा और सबके भले की कामना',
      Haryanvi: 'अरदास, सेवा अर सबके भले की दुआ',
    },
    sharedPrayerLine:
      'ਨਾਨਕ ਨਾਮ ਚੜ੍ਹਦੀ ਕਲਾ, ਤੇਰੇ ਭਾਣੇ ਸਰਬੱਤ ਦਾ ਭਲਾ · Universal well-being & humble grace.',
    faithTraditionsNote: {
      English: 'Ik Onkar & Sarbat da Bhala, Warkari Abhang, Jain Ahimsa, and Parsi/Christian Grace.',
      Hindi: 'सरबत दा भला, वारकरी अभंग, जैन अहिंसा और करुणामयी प्रार्थना।',
      Haryanvi: 'सबका भला, संत अभंग, अहिंसा अर प्यार भरी दुआ।',
    },
  },
  east: {
    id: 'east',
    label: 'East & Himalayas',
    shortLabel: 'East & Hills · Mindful Dawn',
    statesHint: 'West Bengal, Odisha, Assam, Himachal, Sikkim, Northeast',
    dailyGreeting: {
      English: 'As mountain mist lifts in morning sunlight, may worry melt into gratitude and calm.',
      Hindi: 'पहाड़ों की भोर की धूप में जैसे धुंध छँटती है, वैसे ही हर चिंता शांति में बदल जाए।',
      Haryanvi: 'पहाड़ां की सुबह की धूप ज्यूँ धुंध ने हटा दे, न्यूँ ही थारी हर चिंता दूर होवे।',
    },
    sharedPrayerTitle: {
      English: 'Himalayan Breath & Loving-Kindness',
      Hindi: 'हिमालयी प्रभात एवं मैत्री करुणा',
      Haryanvi: 'पहाड़ी भोर की शांति अर दया-भाव',
    },
    sharedPrayerLine:
      'सब्वे सत्ता सुखि होंतु · May all beings across rivers, forests, and hills be gentle and well.',
    faithTraditionsNote: {
      English: 'Rabindra Sangeet Stillness, Buddhist Karuna & Metta, Shakti Devotion, and Earth Care.',
      Hindi: 'रवींद्र संगीत की शांति, बौद्ध मैत्री-करुणा, शक्ति भक्ति और प्रकृति प्रेम।',
      Haryanvi: 'गीत-भक्ति, दया-करुणा अर कुदरत सूं गहरा लगाव।',
    },
  },
  universal: {
    id: 'universal',
    label: 'All Regions & Humanity',
    shortLabel: 'Universal · All Hearts',
    statesHint: 'Global & All Indian Communities',
    dailyGreeting: {
      English: 'Every creature, tree, neighbor, and elder belongs to one living family of care.',
      Hindi: 'हर प्राणी, वृक्ष, पड़ोसी और बुज़ुर्ग एक ही स्नेह-परिवार का हिस्सा हैं।',
      Haryanvi: 'हर जीव, पेड़-पौधे, पड़ोसी अर बड़े-बूढ़े एक ही प्यारे परिवार का हिस्सा सैं।',
    },
    sharedPrayerTitle: {
      English: 'Vasudhaiva Kutumbakam · One Earth Family',
      Hindi: 'वसुधैव कुटुम्बकम् · संपूर्ण सृष्टि से नाता',
      Haryanvi: 'सारी धरती एक परिवार · सबसे प्रेम अर सम्मान',
    },
    sharedPrayerLine:
      'Vasudhaiva Kutumbakam · May peace embrace our homes, elders, nature, and every stranger.',
    faithTraditionsNote: {
      English: 'Bridging every faith, neighbor, elder, animal companion, and living ecosystem.',
      Hindi: 'सभी धर्मों, पड़ोसियों, बड़ों, जीव-जंतुओं और प्रकृति से जुड़ाव।',
      Haryanvi: 'सब धरमां, पड़ोसियां, बड़े-बूढ़ां, जीव-जंतुओं अर कुदरत सूं रिश्ता।',
    },
  },
};

export function inferRegionFromContext(
  address?: string | null,
  language?: AppLanguage,
): { region: SpiritualRegionId; reason: Record<AppLanguage, string> } {
  const addr = (address || '').toLowerCase();

  if (
    /(bengaluru|bangalore|karnataka|kerala|kochi|chennai|tamil|hyderabad|telangana|mysuru|indiranagar|koramangala|jayanagar|hal\s)/.test(
      addr,
    )
  ) {
    return {
      region: 'south',
      reason: {
        English: 'Matched to your South India address profile',
        Hindi: 'आपके दक्षिण भारत पते के अनुसार चुना गया',
        Haryanvi: 'थारे दक्षिण भारत के पते के हिसाब सूं चुण्या गया',
      },
    };
  }

  if (
    /(punjab|amritsar|chandigarh|ludhiana|mumbai|pune|maharashtra|gujarat|ahmedabad|surat|goa|nagpur)/.test(
      addr,
    )
  ) {
    return {
      region: 'west',
      reason: {
        English: 'Matched to your West & Punjab address profile',
        Hindi: 'आपके पश्चिम व पंजाब क्षेत्र के अनुसार चुना गया',
        Haryanvi: 'थारे पश्चिम अर पंजाब इलाके के हिसाब सूं चुण्या गया',
      },
    };
  }

  if (
    /(kolkata|bengal|odisha|bhubaneswar|assam|guwahati|sikkim|gangtok|shimla|himachal|darjeeling|shillong)/.test(
      addr,
    )
  ) {
    return {
      region: 'east',
      reason: {
        English: 'Matched to your East & Himalayan region',
        Hindi: 'आपके पूर्व व हिमालयी क्षेत्र के अनुसार चुना गया',
        Haryanvi: 'थारे पूर्व अर पहाड़ी इलाके के हिसाब सूं चुण्या गया',
      },
    };
  }

  if (
    /(delhi|haryana|rohtak|hisar|gurgaon|gurugram|faridabad|panipat|karnal|up|uttar pradesh|lucknow|varanasi|jaipur|rajasthan|haridwar|uttarakhand|patna|bihar)/.test(
      addr,
    ) ||
    language === 'Haryanvi' ||
    language === 'Hindi'
  ) {
    return {
      region: 'north',
      reason: {
        English:
          language === 'Haryanvi' || language === 'Hindi'
            ? `Matched to your ${language} cultural preference`
            : 'Matched to your North & Heartland region',
        Hindi: 'आपकी भाषा व उत्तर भारत क्षेत्र के अनुसार चुना गया',
        Haryanvi: 'थारी हरियाणवी/हिंदी पसंद अर इलाके के हिसाब सूं चुण्या गया',
      },
    };
  }

  return {
    region: 'universal',
    reason: {
      English: 'Showing pan-India & universal heartfelt traditions (tap any region to personalize)',
      Hindi: 'सभी क्षेत्रों की भावनात्मक और आध्यात्मिक झलक (अपना क्षेत्र चुनें)',
      Haryanvi: 'सारे देश की प्यारी आध्यात्मिक झलक (अपणा इलाका चुण ल्यो)',
    },
  };
}

export const SPIRITUAL_REGION_CHANGE_EVENT = 'grow-life:spiritual-region-changed';

export function getUserRegionStorageKey(userId?: string): string {
  return `grow_life_user_region_v1_${userId || 'guest'}`;
}

export function loadUserRegionPreference(userId?: string): SpiritualRegionId | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.localStorage.getItem(getUserRegionStorageKey(userId));
    if (saved && saved in REGION_PROFILES) {
      return saved as SpiritualRegionId;
    }
  } catch {
    // Ignore storage access errors
  }
  return null;
}

export function saveUserRegionPreference(
  userId: string | undefined,
  region: SpiritualRegionId,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getUserRegionStorageKey(userId), region);
    window.dispatchEvent(
      new CustomEvent(SPIRITUAL_REGION_CHANGE_EVENT, {
        detail: { userId: userId || 'guest', region },
      }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

const REGION_CHIME_FREQUENCIES: Record<SpiritualRegionId, [number, number]> = {
  north: [256, 384],
  south: [329.63, 493.88],
  west: [220, 329.63],
  east: [277.18, 415.3],
  universal: [261.63, 392.0],
};

export function playGentlePrayerChime(region: SpiritualRegionId): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    const ctx = new AudioCtor();
    const [rootHz, fifthHz] = REGION_CHIME_FREQUENCIES[region] || [261.63, 392.0];
    const notes = [rootHz, fifthHz, rootHz * 2];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = ctx.currentTime + idx * 0.22;
      osc.type = idx === 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.055 / (idx + 1), startAt + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 2.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 2.5);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 3100);
  } catch {
    // Audio skipped cleanly if restricted
  }
}

export const SPIRITUAL_EMOTIONAL_STORIES: RegionalSpiritualStory[] = [
  {
    id: 'story-elders-family-warmth',
    region: 'universal',
    pillar: 'family_elders',
    regionLabel: 'Every Home · Intergenerational Bond',
    traditionTag: 'Family & Elders · Pitru & Matru Seva',
    title: {
      English: 'Warm Hands, Unhurried Chai & Listening to Elders',
      Hindi: 'बड़ों के हाथ थामना, चाय की चुस्की और अनकहा स्नेह',
      Haryanvi: 'बड़े-बूढ़ां के हाथ थामणा, चा अर बिन कहे प्यार',
    },
    subtitle: {
      English: 'True healing begins when generations sit close without checking the clock.',
      Hindi: 'सच्चा सुख तब मिलता है जब पीढ़ियाँ बिना घड़ी देखे एक साथ बैठती हैं।',
      Haryanvi: 'असली चैन उद मिलै सै जब घर के छोटे-बड़े घड़ी देख्या बिना एक साथ बैठैं।',
    },
    sacredWisdom: 'मातृदेवो भव · पितृदेवो भव · Respecting those who carried us first',
    wisdomMeaning: {
      English: 'An unhurried ten-minute listen to a grandparent is medicine no bottle can hold.',
      Hindi: 'दादी-नानी या माता-पिता की बातें धैर्य से सुनना हर दवा से बड़ी मरहम है।',
      Haryanvi: 'माँ-बाबू अर दादा-दादी की बात प्यार सूं सुणणा सब दवाईयाँ सूं बड़ी दवाई सै।',
    },
    relationshipReflection: {
      English: 'Relationship with Elders & Home: Presence heals loneliness more deeply than hurry.',
      Hindi: 'परिवार और बुज़ुर्गों से नाता: समय और अपनापन अकेलेपन की सबसे गहरी दवा है।',
      Haryanvi: 'घर-परिवार सूं नाता: अपणापण अर साथ बैठणा सब दुखां ने हल्का कर दे सै।',
    },
    coverImageUrl: '/src/assets/images/bond_elders_family_warmth_1796844883097.jpg',
    totalDurationSec: 45,
    baseToneHz: 261.63,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.667, 2],
    hindiMantraVoice:
      'ॐ मातृदेवो भव, पितृदेवो भव। हमारे घर में बड़े बुज़ुर्गों का आशीर्वाद, स्नेह और शांति सदा बनी रहे। ॐ शान्तिः शान्तिः शान्तिः।',
    accentGradient: 'from-rose-700 via-amber-600 to-emerald-700',
    scenes: [
      {
        id: 'ef-1',
        imageUrl: '/src/assets/images/bond_elders_family_warmth_1796844883097.jpg',
        durationSec: 15,
        motion: 'zoomIn',
        caption: {
          English: 'Before busy schedules return, sit beside the hands that once held yours.',
          Hindi: 'भागदौड़ से पहले उन हाथों के पास बैठें जिन्होंने कभी आपका हाथ थामा था।',
          Haryanvi: 'काम-धंधे की भागमभाग सूं पहलां उण हाथां के धोरै बैठो जिणां ने थामने पाल्या।',
        },
        subCaption: {
          English: 'Chapter 1 · Courtyard warmth at golden hour',
          Hindi: 'अध्याय 1 · आँगन की सुनहरी साँझ',
          Haryanvi: 'पहली कड़ी · आंगण की मीठी सांझ',
        },
      },
      {
        id: 'ef-2',
        imageUrl: '/src/assets/images/postop_recovery_walk_1796134548842.jpg',
        durationSec: 15,
        motion: 'panRight',
        caption: {
          English: 'Every steady step forward feels lighter when someone walks patiently beside you.',
          Hindi: 'जब कोई धैर्य से साथ चलता है, तो हर कदम हल्का और सुरक्षित लगता है।',
          Haryanvi: 'जब कोई धीरज सूं गैल चालै सै, तो हर डगर आसान लागै सै।',
        },
        subCaption: {
          English: 'Chapter 2 · Walking gently together in care',
          Hindi: 'अध्याय 2 · स्नेह से साथ चलना',
          Haryanvi: 'दूसरी कड़ी · प्यार अर सहारे का साथ',
        },
      },
      {
        id: 'ef-3',
        imageUrl: '/src/assets/images/grow_life_hero_care_1795882004620.jpg',
        durationSec: 15,
        motion: 'zoomOut',
        caption: {
          English: 'Carry gratitude forward to parents, neighbors, and healers in your neighborhood.',
          Hindi: 'माता-पिता, पड़ोसियों और चिकित्सकों के प्रति आभार दिल में संजोए रखें।',
          Haryanvi: 'माँ-बाबू, पड़ोसियां अर सेवा करण आळां का दिल सूं धन्यवाद राखो।',
        },
        subCaption: {
          English: 'Chapter 3 · Living gratitude every evening',
          Hindi: 'अध्याय 3 · हर शाम कृतज्ञता का भाव',
          Haryanvi: 'तीसरी कड़ी · हर सांझ मन सूं शुक्रिया',
        },
      },
    ],
  },
  {
    id: 'story-nature-tulsi-creatures',
    region: 'universal',
    pillar: 'nature_creatures',
    regionLabel: 'Earth & Living Beings',
    traditionTag: 'Nature, Animals & Plants · Prana Kinship',
    title: {
      English: 'Morning Water for Tulsi, Gentle Eyes Beside a Dog',
      Hindi: 'तुलसी को सुबह का जल, और मूक प्राणियों से मूक मित्रता',
      Haryanvi: 'सुबह तुलसी ने पाणी अर बेज़ुबान जीव सूं सच्चा प्यार',
    },
    subtitle: {
      English: 'We are not separate from soil, water, leaves, or the quiet animals resting near us.',
      Hindi: 'हम मिट्टी, जल, वृक्षों और अपने पास विश्राम करते प्राणियों से अलग नहीं हैं।',
      Haryanvi: 'हम माटी, पाणी, रूख-पौधां अर अपणे पास बैठे जीवां सूं अलग कोनी सां।',
    },
    sacredWisdom: 'अहिंसा परमो धर्मः · भूतेषु दया (Compassion to every living creature)',
    wisdomMeaning: {
      English: 'Caring for a plant and offering water to birds/animals softens the whole household.',
      Hindi: 'पौधों को सींचना और पशु-पक्षियों के लिए जल रखना पूरे घर को करुणामय बनाता है।',
      Haryanvi: 'पौधां ने पाणी देणा अर जीव-जंतुआं का ख्याल राखणा पूरे घर ने पावन कर दे सै।',
    },
    relationshipReflection: {
      English: 'Relationship with Nature & Creatures: Every leaf and heartbeat shares one breath.',
      Hindi: 'प्रकृति और जीवों से रिश्ता: हर पत्ता और हर धड़कन एक ही प्राण से जुड़ी है।',
      Haryanvi: 'कुदरत अर जीवां सूं रिश्ता: हर पत्ता अर हर सांस एक ही धागे सूं बंधी सै।',
    },
    coverImageUrl: '/src/assets/images/bond_nature_living_things_1796844884661.jpg',
    totalDurationSec: 45,
    baseToneHz: 293.66,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.667, 2],
    hindiMantraVoice:
      'ॐ द्यौः शान्तिरन्तरिक्षं शान्तिः पृथिवी शान्तिरापः शान्तिः। प्रकृति और सभी जीवों के प्रति दया, प्रेम और शांति बनी रहे।',
    accentGradient: 'from-emerald-700 via-teal-600 to-emerald-600',
    scenes: [
      {
        id: 'nc-1',
        imageUrl: '/src/assets/images/bond_nature_living_things_1796844884661.jpg',
        durationSec: 15,
        motion: 'panLeft',
        caption: {
          English: 'Start the morning by nourishing something green and greeting a gentle creature.',
          Hindi: 'सुबह की शुरुआत किसी हरे पौधे को सींचकर और मूक प्राणी को स्नेह देकर करें।',
          Haryanvi: 'तड़के की शुरुआत पौधे ने पाणी देके अर बेज़ुबान ने प्यार करकै करो।',
        },
        subCaption: {
          English: 'Chapter 1 · Morning sunlight on terrace garden',
          Hindi: 'अध्याय 1 · छत के बगीचे की पहली धूप',
          Haryanvi: 'पहली कड़ी · आंगण-छत की पहली धूप',
        },
      },
      {
        id: 'nc-2',
        imageUrl: '/src/assets/images/medical_nutrition_healing_1796134548384.jpg',
        durationSec: 15,
        motion: 'zoomIn',
        caption: {
          English: 'What the earth grows humbly — grains, herbs, warm spice — becomes strength in our veins.',
          Hindi: 'धरती माँ जो अन्न, जड़ी-बूटियाँ और फल देती है, वही हमारे भीतर शक्ति बनती है।',
          Haryanvi: 'धरती माता जो अन्न अर जड़ी-बूटी दे सै, उणसू ही देह में ताकत आवे सै।',
        },
        subCaption: {
          English: 'Chapter 2 · Thankfulness for wholesome food',
          Hindi: 'अध्याय 2 · सात्विक अन्न के प्रति कृतज्ञता',
          Haryanvi: 'दूसरी कड़ी · रोटी अर अन्न का शुक्रिया',
        },
      },
      {
        id: 'nc-3',
        imageUrl: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
        durationSec: 15,
        motion: 'zoomOut',
        caption: {
          English: 'Breathe out hurry; breathe in the shared stillness of trees, sky, and quiet mornings.',
          Hindi: 'जल्दबाज़ी को छोड़ें और वृक्षों, आकाश व शांत सुबह की लय के साथ साँस लें।',
          Haryanvi: 'जल्दबाज़ी छोड़ो अर पेड़ों, आसमान अर शांत सवेरे के साथ लंबी सांस लो।',
        },
        subCaption: {
          English: 'Chapter 3 · One shared breath with Earth',
          Hindi: 'अध्याय 3 · प्रकृति के साथ एक शांत साँस',
          Haryanvi: 'तीसरी कड़ी · धरती के साथ एक शांत सांस',
        },
      },
    ],
  },
  {
    id: 'story-north-ganga-diyas',
    region: 'north',
    pillar: 'spiritual_regional',
    regionLabel: 'North India · Ganga-Yamuna Heartland',
    traditionTag: 'Dusk Diyas, Aarti & Inner Light',
    title: {
      English: 'Twilight Diyas Along Quiet Waters: Light When Hearts Feel Heavy',
      Hindi: 'संध्या के दीप और शांत जल: जब मन भारी हो तब भीतर की लौ',
      Haryanvi: 'सांझ के दीवे अर शांत पाणी: जब मन भारी हो तो भीतर का उजाला',
    },
    subtitle: {
      English: 'Across Haryana, UP, Delhi, and Rajasthan, an earthen lamp whispers that darkness never wins.',
      Hindi: 'उत्तर भारत के हर आँगन और घाट पर एक मिट्टी का दीप सिखाता है कि उजाला हमेशा रहता है।',
      Haryanvi: 'हरियाणा, दिल्ली अर उत्तर भारत में माटी का दीवा सिखावे सै कि अंधेरा कदे नी टिकता।',
    },
    sacredWisdom: 'तमसो मा ज्योतिर्गमय · Lead us from heaviness into gentle light',
    wisdomMeaning: {
      English: 'A single lamp lit in prayer asks for peace in our home and gentleness in every neighbor’s heart.',
      Hindi: 'प्रार्थना का एक दीप अपने घर की शांति के साथ हर पड़ोसी के सुख की कामना करता है।',
      Haryanvi: 'एक दीवा अपणे घर के चैन के साथ पूरे गाम-मोहल्ले के सुख की अरदास करे सै।',
    },
    relationshipReflection: {
      English: 'Spiritual Connection: Like marigolds carried gently by river water, hand your worries over.',
      Hindi: 'आध्यात्मिक जुड़ाव: शांत नदी में बहते फूलों की तरह अपनी चिंता ईश्वर को सौंप दें।',
      Haryanvi: 'भगवान सूं नाता: शांत पाणी में तैरते फूलां ज्यूँ अपणी चिंता ऊपर आळे ने सौंप दो।',
    },
    coverImageUrl: '/src/assets/images/spiritual_north_ganga_aarti_1796844884876.jpg',
    totalDurationSec: 48,
    baseToneHz: 246.94,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.667, 2],
    hindiMantraVoice:
      'ॐ असतो मा सद्गमय, तमसो मा ज्योतिर्गमय। सर्वे भवन्तु सुखिनः, सर्वे सन्तु निरामयाः। ॐ शान्तिः शान्तिः शान्तिः।',
    accentGradient: 'from-amber-700 via-orange-600 to-rose-600',
    scenes: [
      {
        id: 'ng-1',
        imageUrl: '/src/assets/images/spiritual_north_ganga_aarti_1796844884876.jpg',
        durationSec: 16,
        motion: 'zoomIn',
        caption: {
          English: 'At dusk, golden diya flames reflect softly — reminding us nothing true is ever lost.',
          Hindi: 'संध्या समय जलते दीप हमें याद दिलाते हैं कि प्रेम और आशा कभी नहीं बुझते।',
          Haryanvi: 'सांझ के बळते दीवे याद दिलावैं सैं कि प्रेम अर आस कदे कोनी बुझती।',
        },
        subCaption: {
          English: 'Chapter 1 · Twilight lamps & marigold offering',
          Hindi: 'अध्याय 1 · संध्या आरती और गेंदे के पुष्प',
          Haryanvi: 'पहली कड़ी · सांझ के दीवे अर फूल',
        },
      },
      {
        id: 'ng-2',
        imageUrl: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
        durationSec: 16,
        motion: 'panRight',
        caption: {
          English: 'Close your eyes for three calm breaths; whisper gratitude for those who stood by you.',
          Hindi: 'तीन शांत साँसों के लिए आँखें बंद करें और अपनों के साथ के लिए धन्यवाद कहें।',
          Haryanvi: 'तीन लंबी सांस लेकै आंख्यां मीचो अर अपण्यां के साथ खातिर शुक्र मनाओ।',
        },
        subCaption: {
          English: 'Chapter 2 · Silent Sandhya stillness',
          Hindi: 'अध्याय 2 · संध्या ध्यान और मौन प्रार्थना',
          Haryanvi: 'दूसरी कड़ी · चुपचाप अरदास अर ध्यान',
        },
      },
      {
        id: 'ng-3',
        imageUrl: '/src/assets/images/bond_elders_family_warmth_1796844883097.jpg',
        durationSec: 16,
        motion: 'zoomOut',
        caption: {
          English: 'Carry that calm river-light back into your living room when speaking to your loved ones.',
          Hindi: 'घाट की यही शांति घर लौटकर अपनों से मीठे शब्दों में बाँटें।',
          Haryanvi: 'इस शांत भाव ने घर ल्याकै अपणे घरआळां सूं मीठे बोलां में बांटो।',
        },
        subCaption: {
          English: 'Chapter 3 · Peace carried home to family',
          Hindi: 'अध्याय 3 · घर-परिवार में शांति का प्रकाश',
          Haryanvi: 'तीसरी कड़ी · घर आंगण में मीठा उजाला',
        },
      },
    ],
  },
  {
    id: 'story-south-dawn-lamp',
    region: 'south',
    pillar: 'spiritual_regional',
    regionLabel: 'South India · Karnataka, Kerala, TN & Telugu',
    traditionTag: 'Nilavilakku, Jasmine & Dawn Suprabhatam',
    title: {
      English: 'The First Brass Lamp & Scent of Jasmine Before Sunrise',
      Hindi: 'सूर्योदय से पहले का पीतल दीप, चमेली और शांत आँगन',
      Haryanvi: 'सूरज उगण सूं पहलां पीतळ का दीवा, मोगरा अर शांत आंगण',
    },
    subtitle: {
      English: 'A serene South Indian morning ritual of clarity, Ayurvedic gratitude, and sacred stillness.',
      Hindi: 'दक्षिण भारतीय भोर की पावन परंपरा — स्वच्छता, सुगंध और अंतर्मन की स्पष्टता।',
      Haryanvi: 'दक्षिण भारत की प्यारी सुबह — पाक-साफ़ मन, फूलां की खुशबू अर चैन।',
    },
    sacredWisdom: 'लोकाः समस्ताः सुखिनो भवन्तु · May every heart in every home dwell in peace',
    wisdomMeaning: {
      English: 'Lighting a lamp before the noise of the day aligns our speech, work, and kindness.',
      Hindi: 'दिन की व्यस्तता से पहले दीप जलाना हमारे विचारों और वाणी में मधुरता लाता है।',
      Haryanvi: 'दिन के कामां सूं पहलां दीवा जगाणा हमारे बोलां अर कामां में मिठास ल्यावे सै।',
    },
    relationshipReflection: {
      English: 'Sacred Stewardship: Even stone steps, banana leaves, and morning dew deserve reverence.',
      Hindi: 'सृष्टि से सम्मान: आँगन के पत्थर, केले के पत्ते और ओस की बूँद भी पावन हैं।',
      Haryanvi: 'सब सूं आदर: आंगण का पत्थर, हर पत्ता अर सुबह की ओस भी पूजनीय सै।',
    },
    coverImageUrl: '/src/assets/images/spiritual_south_temple_lamp_1796844885703.jpg',
    totalDurationSec: 46,
    baseToneHz: 329.63,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.875, 2],
    hindiMantraVoice:
      'ॐ लोकाः समस्ताः सुखिनो भवन्तु। भोर के उजाले की तरह हमारा मन शांत, पवित्र और निरोग रहे। ॐ शान्तिः।',
    accentGradient: 'from-emerald-700 via-teal-600 to-amber-600',
    scenes: [
      {
        id: 'sl-1',
        imageUrl: '/src/assets/images/spiritual_south_temple_lamp_1796844885703.jpg',
        durationSec: 16,
        motion: 'zoomIn',
        caption: {
          English: 'Fresh jasmine and a steady flame turn an ordinary doorstep into a temple of calm.',
          Hindi: 'ताज़ी चमेली और शांत लौ एक साधारण आँगन को भी शांति का मंदिर बना देती है।',
          Haryanvi: 'ताजा मोगरा अर शांत लौ एक सादे आंगण ने भी पवित्र मंदिर बणा दे सै।',
        },
        subCaption: {
          English: 'Chapter 1 · Dawn courtyard & nilavilakku',
          Hindi: 'अध्याय 1 · भोर का आँगन व दीप आराधना',
          Haryanvi: 'पहली कड़ी · सुबह का दीवा अर फूल',
        },
      },
      {
        id: 'sl-2',
        imageUrl: '/src/assets/images/bond_nature_living_things_1796844884661.jpg',
        durationSec: 15,
        motion: 'panLeft',
        caption: {
          English: 'Step outside into cool palm-filtered air; offer gentleness to every creature you cross.',
          Hindi: 'ताज़ी हवा में बाहर कदम रखें और राह में मिले हर प्राणी के प्रति स्नेह रखें।',
          Haryanvi: 'ताज़ी हवा में बाहर निकळो अर हर जीव-जंतु खातिर दिल में दया राखो।',
        },
        subCaption: {
          English: 'Chapter 2 · Morning air & living kinship',
          Hindi: 'अध्याय 2 · प्रातःकालीन वायु व जीव-दया',
          Haryanvi: 'दूसरी कड़ी · सुबह की हवा अर सब सूं प्यार',
        },
      },
      {
        id: 'sl-3',
        imageUrl: '/src/assets/images/doctor_ayurveda_portrait_1795966765856.jpg',
        durationSec: 15,
        motion: 'zoomOut',
        caption: {
          English: 'True Ayurveda honors mind, body, spirit, and season as one harmonious rhythm.',
          Hindi: 'सच्चा स्वास्थ्य शरीर, मन, आत्मा और ऋतुओं के सुंदर संतुलन में निहित है।',
          Haryanvi: 'असली सेहत देह, मन, आत्मा अर मौसम के सही मेल में बसै सै।',
        },
        subCaption: {
          English: 'Chapter 3 · Balanced body & grateful spirit',
          Hindi: 'अध्याय 3 · संतुलित तन व शांत मन',
          Haryanvi: 'तीसरी कड़ी · सेहतमंद देह अर शांत आत्मा',
        },
      },
    ],
  },
  {
    id: 'story-west-seva-water',
    region: 'west',
    pillar: 'community_service',
    regionLabel: 'West & Punjab · Seva, Sarovar & Shared Table',
    traditionTag: 'Seva, Sarbat da Bhala & Neighborly Love',
    title: {
      English: 'Still Water, Open Arches & Serving With Humble Hands',
      Hindi: 'शांत सरोवर, खुले द्वार और विनम्र सेवा का भाव',
      Haryanvi: 'शांत सरोवर, खुले दरवाजे अर निस्वार्थ सेवा की भावना',
    },
    subtitle: {
      English: 'Inspired by Punjab’s Sarbat da Bhala, Maharashtra’s Warkari fellowship, and West India’s community grace.',
      Hindi: 'पंजाब की सेवा व अरदास, महाराष्ट्र के अभंग और पश्चिम भारत के भाईचारे से प्रेरित।',
      Haryanvi: 'पंजाब की सेवा-अरदास अर पश्चिम भारत के सच्चे भाईचारे सूं प्रेरित।',
    },
    sacredWisdom: 'सरबत्त दा भला · Sabka Bhala · Hands that serve become prayers in motion',
    wisdomMeaning: {
      English: 'Helping one stranger, checking on an ill neighbor, or sharing a meal heals our own heart too.',
      Hindi: 'किसी अनजान की मदद करना या बीमार पड़ोसी का हाल पूछना हमारे मन को भी स्वस्थ करता है।',
      Haryanvi: 'किसे जरूरतमंद की मदद करणा या बीमार पड़ोसी ने पूछणा अपणे दिल ने भी चैन दे सै।',
    },
    relationshipReflection: {
      English: 'Community Bond: When we pray for everyone’s welfare, fear gently loosens its grip.',
      Hindi: 'समाज से रिश्ता: जब हम सबके भले की अरदास करते हैं, तब मन का भय मिट जाता है।',
      Haryanvi: 'समाज सूं रिश्ता: जब हम सबका भला मांगां सां, तो डर अपणे-आप दूर भाग जा सै।',
    },
    coverImageUrl: '/src/assets/images/spiritual_west_punjab_seva_1796844885655.jpg',
    totalDurationSec: 44,
    baseToneHz: 220,
    scaleRatios: [1, 1.125, 1.25, 1.5, 1.667, 2],
    hindiMantraVoice:
      'एक ओंकार सतनाम। नानक नाम चढ़दी कला, तेरे भाणे सरबत दा भला। सेवा, क्षमा और सबके कल्याण की प्रार्थना।',
    accentGradient: 'from-indigo-700 via-sky-600 to-teal-600',
    scenes: [
      {
        id: 'ws-1',
        imageUrl: '/src/assets/images/spiritual_west_punjab_seva_1796844885655.jpg',
        durationSec: 15,
        motion: 'panRight',
        caption: {
          English: 'Look into still morning water: notice how quiet humility reflects the whole sky.',
          Hindi: 'भोर के शांत जल को देखें — विनम्रता भी पूरे आकाश को अपने भीतर समेट लेती है।',
          Haryanvi: 'सुबह के शांत पाणी ने देखो — सादापन भी पूरे आसमान ने अपणे भीतर समा ले सै।',
        },
        subCaption: {
          English: 'Chapter 1 · Morning reflection & Ardas',
          Hindi: 'अध्याय 1 · प्रातः चिंतन व अरदास',
          Haryanvi: 'पहली कड़ी · सुबह का ध्यान अर अरदास',
        },
      },
      {
        id: 'ws-2',
        imageUrl: '/src/assets/images/bond_elders_family_warmth_1796844883097.jpg',
        durationSec: 15,
        motion: 'zoomIn',
        caption: {
          English: 'A phone call, warm tea, or sharing help turns neighbors into lifelong kin.',
          Hindi: 'एक अपनापन भरा संवाद या छोटी-सी मदद पड़ोसियों को परिवार बना देती है।',
          Haryanvi: 'एक मीठा बोल अर छोटी-सी मदद पड़ोसियां ने भी सगा परिवार बणा दे सै।',
        },
        subCaption: {
          English: 'Chapter 2 · Seva & community warmth',
          Hindi: 'अध्याय 2 · निस्वार्थ सेवा व मिलनसार मन',
          Haryanvi: 'दूसरी कड़ी · सेवा अर भाईचारे की गर्माहट',
        },
      },
      {
        id: 'ws-3',
        imageUrl: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
        durationSec: 14,
        motion: 'zoomOut',
        caption: {
          English: 'Breathe softly with gratitude: ask peace for your household and peace for the whole street.',
          Hindi: 'कृतज्ञ साँस लें — अपने घर के साथ पूरी गली व नगर की कुशलता की कामना करें।',
          Haryanvi: 'शुक्रिया की सांस लो — अपणे घर के साथ पूरे मोहल्ले की सलामती मांगो।',
        },
        subCaption: {
          English: 'Chapter 3 · Blessing for all',
          Hindi: 'अध्याय 3 · सरबत्त दा भला',
          Haryanvi: 'तीसरी कड़ी · सबके भले की दुआ',
        },
      },
    ],
  },
  {
    id: 'story-east-himalayan-mist',
    region: 'east',
    pillar: 'spiritual_regional',
    regionLabel: 'East & Himalayas · Bengal, Odisha & Mountain Valleys',
    traditionTag: 'Butter Lamps, Mountain Wind & Karuna',
    title: {
      English: 'Mist Over Green Hills & Quiet Prayer Flags in the Wind',
      Hindi: 'हरी पहाड़ियों पर भोर की धुंध और हवा में प्रार्थना की गूँज',
      Haryanvi: 'हरे पहाड़ां पै भोर की धुंध अर हवा में बसती शांति',
    },
    subtitle: {
      English: 'From Bengal’s quiet morning songs to Himalayan monasteries and Eastern reverence for nature.',
      Hindi: 'बंगाल के शांत प्रभाती गीतों से लेकर हिमालय के मठों और प्रकृति प्रेम की अनुभूति।',
      Haryanvi: 'बंगाल के प्रभाती गीतां सूं लेकै हिमालय की शांति अर पहाड़ां के प्यार तलक।',
    },
    sacredWisdom: 'सब्वे सत्ता सुखि होंतु · May wind carry healing across every valley',
    wisdomMeaning: {
      English: 'Like mist clearing softly from valleys, inner turmoil passes when met with patience.',
      Hindi: 'जैसे वादियों से धुंध धीरे-धीरे छँटती है, वैसे ही धैर्य से मन की बेचैनी भी शांत होती है।',
      Haryanvi: 'ज्यूँ पहाड़ां सूं धुंध छंट जा सै, न्यूँ ही धीरज सूं मन की बेचैनी भी मिट जा सै।',
    },
    relationshipReflection: {
      English: 'Earth & Spirit Bond: Listen to birdsong and breeze — creation is breathing with you.',
      Hindi: 'प्रकृति और आत्मा का नाता: हवा और पंछियों के गीत सुनें — सृष्टि आपके साथ साँस ले रही है।',
      Haryanvi: 'धरती अर मन का नाता: हवा अर पंछियां की आवाज़ सुणो — पूरी कुदरत थारे संग सै।',
    },
    coverImageUrl: '/src/assets/images/spiritual_east_hills_prayer_1796844886091.jpg',
    totalDurationSec: 45,
    baseToneHz: 277.18,
    scaleRatios: [1, 1.2, 1.333, 1.5, 1.8, 2],
    hindiMantraVoice:
      'सब्वे सत्ता सुखि होंतु, ॐ मणि पद्मे हूँ। पहाड़ों की ठंडी हवा की तरह मन में करुणा, धैर्य और शांति का वास हो।',
    accentGradient: 'from-violet-700 via-indigo-600 to-emerald-600',
    scenes: [
      {
        id: 'eh-1',
        imageUrl: '/src/assets/images/spiritual_east_hills_prayer_1796844886091.jpg',
        durationSec: 15,
        motion: 'zoomIn',
        caption: {
          English: 'Sit quietly facing the horizon; let every passing cloud remind you that troubles also pass.',
          Hindi: 'क्षितिज की ओर शांत बैठें — हर गुजरता बादल याद दिलाता है कि कठिनाई भी गुजर जाती है।',
          Haryanvi: 'सुबह की शांत पहाड़ां ने देखो — हर बादल की तरियाँ मुश्किल बखत भी कट जा सै।',
        },
        subCaption: {
          English: 'Chapter 1 · Morning butter lamps on cedar balcony',
          Hindi: 'अध्याय 1 · पहाड़ी आँगन के भोर के दीप',
          Haryanvi: 'पहली कड़ी · पहाड़ी घर के सुबह के दीवे',
        },
      },
      {
        id: 'eh-2',
        imageUrl: '/src/assets/images/bond_nature_living_things_1796844884661.jpg',
        durationSec: 15,
        motion: 'panLeft',
        caption: {
          English: 'Care for nearby green life and stray creatures — kindness travels farther than words.',
          Hindi: 'अपने आस-पास के पौधों और प्राणियों का ध्यान रखें — करुणा शब्दों से आगे जाती है।',
          Haryanvi: 'आस-पास के रूखां अर बेज़ुबान जीवां का ध्यान राखो — दया बोलां सूं बड़ी होवे सै।',
        },
        subCaption: {
          English: 'Chapter 2 · Gentle stewardship of living things',
          Hindi: 'अध्याय 2 · जीवन के हर रूप से स्नेह',
          Haryanvi: 'दूसरी कड़ी · हर जीव सूं मोहब्बत अर दया',
        },
      },
      {
        id: 'eh-3',
        imageUrl: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
        durationSec: 15,
        motion: 'zoomOut',
        caption: {
          English: 'Inhale peace like cool pine air; exhale goodwill toward everyone you know and have yet to meet.',
          Hindi: 'देवदार की ठंडी हवा जैसी शांति भीतर लें, और संसार के हर जीव के लिए मंगलकामना छोड़ें।',
          Haryanvi: 'ठंडी हवा जिसी शांति भीतर भरो अर दुनिया के हर जीव खातिर भला मांगो।',
        },
        subCaption: {
          English: 'Chapter 3 · Metta & boundless loving-kindness',
          Hindi: 'अध्याय 3 · मैत्री व असीम करुणा',
          Haryanvi: 'तीसरी कड़ी · सबके लिए प्यार अर मंगलकामना',
        },
      },
    ],
  },
];

export interface DailyRegionalBlessingQuote {
  id: string;
  region: SpiritualRegionId;
  traditionSource: string;
  quoteOriginal: string;
  quoteTranslation: Record<AppLanguage, string>;
  wellbeingAffirmation: Record<AppLanguage, string>;
  mindfulCue: Record<AppLanguage, string>;
}

export const DAILY_REGIONAL_BLESSING_QUOTES: DailyRegionalBlessingQuote[] = [
  {
    id: 'quote-north-1',
    region: 'north',
    traditionSource: 'Upanishad & Heartland Blessing',
    quoteOriginal: 'सर्वे भवन्तु सुखिनः, सर्वे सन्तु निरामयाः।',
    quoteTranslation: {
      English: 'May all beings live in quiet joy, and may every heart be free from illness and fear.',
      Hindi: 'सभी प्राणी सुखी रहें और हर घर, हर हृदय रोग और भय से मुक्त रहे।',
      Haryanvi: 'सब प्राणी सुख में रहवैं अर हर घर-परिवार रोग अर डर सूं दूर रहवे।',
    },
    wellbeingAffirmation: {
      English: 'I allow myself to heal gently today, knowing peace in my mind nourishes my body.',
      Hindi: 'मैं आज स्वयं को धीरज से स्वस्थ होने देता हूँ; मन की शांति ही तन की सबसे बड़ी शक्ति है।',
      Haryanvi: 'मैं आज अपणे मन ने शांत राखूँगा; शांत मन सूं ही शरीर में असली ताकत आवे सै।',
    },
    mindfulCue: {
      English: 'Unclench your shoulders and wish someone dear quiet comfort today.',
      Hindi: 'कंधों का तनाव ढीला छोड़ें और किसी अपने के सुकून की दुआ करें।',
      Haryanvi: 'साँस हल्की छोड़ो अर घर के किसे बड़े या अपने का हाल पूछ ल्यो।',
    },
  },
  {
    id: 'quote-north-2',
    region: 'north',
    traditionSource: 'Sant Kabir · Doha Wisdom',
    quoteOriginal: 'धीरे-धीरे रे मना, धीरे सब कुछ होय।',
    quoteTranslation: {
      English: 'Go softly, O heart — everything unfolds in its own gentle, rightful season.',
      Hindi: 'हे मन, धीरज रख — समय के साथ हर कार्य और हर स्वास्थ्य सुधार सहज ही पूरा होता है।',
      Haryanvi: 'ऐ मन, थोड़ा धीरज धर — टेम आणे पै सब काम अर सेहत ठीक हो ज्यागी।',
    },
    wellbeingAffirmation: {
      English: 'I do not need to rush my recovery; small steady acts of care are enough for today.',
      Hindi: 'मुझे जल्दबाज़ी करने की ज़रूरत नहीं है; आज की छोटी-सी देखभाल भी अमूल्य है।',
      Haryanvi: 'जल्दबाज़ी करण की जरूरत नी सै; आज का थोड़ा सा आराम अर ध्यान भी बहुत सै।',
    },
    mindfulCue: {
      English: 'Sip warm water slowly without checking your phone for two minutes.',
      Hindi: 'दो मिनट बिना फोन देखे धीमे-धीमे गुनगुना पानी पिएँ।',
      Haryanvi: 'दो मिनट बिना फोन चलाए आराम सूं गुनगुना पाणी पियो।',
    },
  },
  {
    id: 'quote-north-3',
    region: 'north',
    traditionSource: 'Ganga Aarti & Sufi Dua',
    quoteOriginal: 'दिल में उजाला हो तो हर सफ़र आसान और हर घर बरकत वाला होता है।',
    quoteTranslation: {
      English: 'Where kindness lights the heart, every road feels steadier and every home holds grace.',
      Hindi: 'जहाँ हृदय में करुणा और उम्मीद का उजाला हो, वहाँ हर दिन और हर रिश्ता संवर जाता है।',
      Haryanvi: 'जिसके दिल में दया अर उम्मीद का उजाला हो, उसका हर दिन बरकत वाला होवे सै।',
    },
    wellbeingAffirmation: {
      English: 'I welcome warmth from those who love me and speak kindly to myself during tired hours.',
      Hindi: 'मैं अपनों के स्नेह को स्वीकार करता हूँ और थकान के क्षणों में भी खुद से कोमलता रखता हूँ।',
      Haryanvi: 'मैं अपणों के प्यार ने स्वीकार करूँ हूँ अर थकण पै खुद सूं भी मीठा बोलूँ हूँ।',
    },
    mindfulCue: {
      English: 'Place one palm gently over your heart and take three unhurried breaths.',
      Hindi: 'हथेली को हृदय पर रखकर तीन शांत व गहरी साँसें लें।',
      Haryanvi: 'छाती पै हाथ धर के तीन लंबी, आरामदायक साँस ल्यो।',
    },
  },
  {
    id: 'quote-south-1',
    region: 'south',
    traditionSource: 'Southern Dawn Lamp Prayer',
    quoteOriginal: 'लोकाः समस्ताः सुखिनो भवन्तु · तमसो मा ज्योतिर्गमय।',
    quoteTranslation: {
      English: 'Lead me from heavy shadow into clear morning light; may every life know calm.',
      Hindi: 'हमें अंधकार से उजाले की ओर ले चलें; समस्त संसार में शांति और स्वास्थ्य व्याप्त रहे।',
      Haryanvi: 'म्हाने अंधेरे सूं उजाले की ओर ले चलो; दुनिया के हर जीव ने चैन अर सेहत मिले।',
    },
    wellbeingAffirmation: {
      English: 'Like a steady brass lamp in dawn stillness, my inner calm outlasts passing worry.',
      Hindi: 'भोर के स्थिर दीपक की तरह मेरी आंतरिक शांति हर क्षणिक चिंता से अधिक मजबूत है।',
      Haryanvi: 'तड़के के स्थिर दीवे ज्यूँ मेरे भीतर की शांति हर छोटी चिंता सूं बड़ी सै।',
    },
    mindfulCue: {
      English: 'Look toward natural daylight or open air for thirty quiet seconds.',
      Hindi: 'तीस सेकंड के लिए सुबह की रोशनी या खुली हवा की ओर निहारें।',
      Haryanvi: 'आधे मिनट खातिर बाहर की खुली हवा या उजाले ने देखो।',
    },
  },
  {
    id: 'quote-south-2',
    region: 'south',
    traditionSource: 'Thirukkural · Wisdom of Affection',
    quoteOriginal: 'அன்பின் வழியது உயிர்நிலை · Love is the true breath of living.',
    quoteTranslation: {
      English: 'A life rooted in tenderness and gratitude breathes with natural strength and resilience.',
      Hindi: 'स्नेह और कृतज्ञता से जुड़ा जीवन ही वास्तविक ऊर्जा और मानसिक संतुलन का आधार है।',
      Haryanvi: 'प्यार अर शुक्रिया के भाव सूं जुड़्या जीवन ही असली ताकत अर चैन देवे सै।',
    },
    wellbeingAffirmation: {
      English: 'I am surrounded by quiet care, and caring for my own health honors everyone who loves me.',
      Hindi: 'मैं स्नेह से घिरा हूँ; अपनी सेहत सँवारना उन सभी का सम्मान है जो मुझसे प्यार करते हैं।',
      Haryanvi: 'मेरा परिवार अर दोस्त मेरे साथ सैं; अपणी सेहत का ध्यान राखणा सबके लिए भला सै।',
    },
    mindfulCue: {
      English: 'Send a brief warm message of gratitude to someone who stood by you recently.',
      Hindi: 'जिसने हाल ही में आपका साथ दिया, उसे एक छोटा धन्यवाद संदेश भेजें।',
      Haryanvi: 'जिसने थारा साथ दिया, उसके पास एक प्यार भरा शुक्रिया संदेश भेजो।',
    },
  },
  {
    id: 'quote-south-3',
    region: 'south',
    traditionSource: 'Ayurveda & Coastal Mindfulness',
    quoteOriginal: 'स्वस्थस्य स्वास्थ्य रक्षणम् · Guard calm balance before storm arises.',
    quoteTranslation: {
      English: 'Protect everyday peace, restful sleep, and gentle rhythm — health blooms from balance.',
      Hindi: 'दैनिक शांति, गहरी नींद और सहज दिनचर्या की रक्षा करें — संतुलन में ही आरोग्य बसता है।',
      Haryanvi: 'रोज़ की शांति, पूरी नींद अर ठीक टेम पै खाणा-पीणा ही असली सेहत की चाबी सै।',
    },
    wellbeingAffirmation: {
      English: 'I listen respectfully to my body’s signals for water, warmth, movement, and rest.',
      Hindi: 'मैं अपने शरीर के संकेतों—पानी, विश्राम और सहज गति—को पूरे सम्मान से सुनता हूँ।',
      Haryanvi: 'मैं अपणे शरीर की जरूरत—पाणी, आराम अर हल्की सैर—ने समझ के पूरा ध्यान राखूँ हूँ।',
    },
    mindfulCue: {
      English: 'Stretch your fingers and neck softly after sitting or reading.',
      Hindi: 'बैठने या पढ़ने के बाद अपनी उंगलियों और गर्दन को हल्के से ढीला करें।',
      Haryanvi: 'बैठे-बैठे थक गए हो तो अपणी गर्दन अर बाजुआं ने हल्के सूं स्ट्रेच कर ल्यो।',
    },
  },
  {
    id: 'quote-west-1',
    region: 'west',
    traditionSource: 'Gurbani · Sarbat da Bhala',
    quoteOriginal: 'ਨਾਨਕ ਨਾਮ ਚੜ੍ਹਦੀ ਕਲਾ, ਤੇਰੇ ਭਾਣੇ ਸਰਬੱਤ ਦਾ ਭਲਾ।',
    quoteTranslation: {
      English: 'May our spirits stay radiant in hopeful resilience, wishing goodness for all.',
      Hindi: 'हमारा मन सदैव चढ़दी कला (सकारात्मक साहस) में रहे और संसार में सबका भला हो।',
      Haryanvi: 'म्हारा मन हमेशा बुलंद अर उम्मीद सूं भर्या रहवे अर पूरी दुनिया का भला होवे।',
    },
    wellbeingAffirmation: {
      English: 'Even on challenging days, hopeful grace lifts my spirit and steadies my breath.',
      Hindi: 'कठिन दिनों में भी आशा और ईश्वर के प्रति भरोसा मेरे मन को संबल और शांति देता है।',
      Haryanvi: 'मुश्किल दिन में भी उम्मीद अर भरोसे का भाव मेरे मन ने हौसला अर चैन देवे सै।',
    },
    mindfulCue: {
      English: 'Whisper one silent wish for wellness—first for yourself, then for a neighbor.',
      Hindi: 'पहले अपने स्वास्थ्य और फिर अपने पड़ोसी की सलामती के लिए एक मौन प्रार्थना करें।',
      Haryanvi: 'पहले खुद की अर फेर अपणे पड़ोसी की अच्छी सेहत खातिर मन ही मन दुआ करो।',
    },
  },
  {
    id: 'quote-west-2',
    region: 'west',
    traditionSource: 'Sant Tukaram · Warkari Abhang',
    quoteOriginal: 'जे का रंजले गांजले, त्यासी म्हणे जो आपुले।',
    quoteTranslation: {
      English: 'Compassion turns weary moments into sacred kinship when we hold one another gently.',
      Hindi: 'करुणा और अपनापन थके हुए मन को भी सहारा देकर भीतर पवित्र शांति जगा देते हैं।',
      Haryanvi: 'दया अर अपणापन थके हुए मन ने भी सहारा दे के शांति जगा दे सै।',
    },
    wellbeingAffirmation: {
      English: 'Accepting help and leaning on loved ones is an act of wisdom, never weakness.',
      Hindi: 'अपनों का सहारा लेना और सहायता स्वीकार करना कमज़ोरी नहीं, समझदारी और प्रेम है।',
      Haryanvi: 'अपणों की मदद लेणा कमज़ोरी नी, बल्कि आपसी प्यार अर समझदारी की बात सै।',
    },
    mindfulCue: {
      English: 'Notice one small kindness someone showed you this week and carry it softly.',
      Hindi: 'इस सप्ताह किसी के द्वारा दिखाए एक छोटे-से स्नेह को याद कर मुस्कुराएँ।',
      Haryanvi: 'इस हफ्ते किसे ने थारे साथ कोई भलाई करी हो तो उसे याद करके मुस्कुराओ।',
    },
  },
  {
    id: 'quote-west-3',
    region: 'west',
    traditionSource: 'Jain Maitri Bhavana · Ahimsa',
    quoteOriginal: 'खामेमि सव्व-जीवे, सव्वे जीवा खमंतु मे · मैत्री मे सर्वभूतेषु।',
    quoteTranslation: {
      English: 'I offer forgiveness and friendship to every living being, releasing heaviness from my chest.',
      Hindi: 'सभी जीवों से मेरी मैत्री रहे; मैं हर पुराने बोझ को क्षमा और शांति के साथ विदा करता हूँ।',
      Haryanvi: 'मेरा हर जीव सूं दोस्ती का भाव रहवे; मैं हर मन-मुटाव ने माफ करके मन हल्का करूँ हूँ।',
    },
    wellbeingAffirmation: {
      English: 'I release old self-criticism tonight and choose peaceful forgiveness toward myself.',
      Hindi: 'मैं आज अपने प्रति हर कठोरता छोड़कर स्वयं को शांति व करुणा से अपनाता हूँ।',
      Haryanvi: 'मैं आज अपणे ऊपर गुस्सा छोड के खुद ने प्यार अर शांति सूं अपनाऊँ हूँ।',
    },
    mindfulCue: {
      English: 'Exhale slowly and picture letting one lingering worry float away like a leaf.',
      Hindi: 'लंबी साँस छोड़ते हुए एक पुरानी चिंता को बहते पत्ते की तरह जाने दें।',
      Haryanvi: 'साँस छोड़ते हुए किसे पुरानी फिकर ने मन सूं बाहर जान दो।',
    },
  },
  {
    id: 'quote-east-1',
    region: 'east',
    traditionSource: 'Buddhist Metta & Himalayan Calm',
    quoteOriginal: 'सब्वे सत्ता सुखि होंतु · सुखिता होन्तु निरामाया।',
    quoteTranslation: {
      English: 'May every heart in valleys, towns, and homes abide in safety, peace, and well-being.',
      Hindi: 'वादियों, नगरों और हर घर में बसने वाले सभी प्राणी सुरक्षित, शांत और निरोग रहें।',
      Haryanvi: 'पहाड़ां, गांवां अर शहरां में रहण वाले सब लोग सुरक्षित, शांत अर निरोग रहवैं।',
    },
    wellbeingAffirmation: {
      English: 'Thoughts and anxieties rise like passing mist; underneath them, my spirit remains calm and clear.',
      Hindi: 'चिंताएँ पहाड़ी धुंध की तरह अस्थायी हैं; उनके नीचे मेरा मन शांत और स्पष्ट है।',
      Haryanvi: 'चिंता तो पहाड़ी धुंध की तरियाँ आवे-जावे सै; अंदर सूं मेरा मन शांत अर साफ सै।',
    },
    mindfulCue: {
      English: 'Soften your jaw and gaze gently at a green leaf, flower, or sky outside.',
      Hindi: 'चेहरे को ढीला छोड़ें और किसी हरे पत्ते, फूल या खुले आकाश को शांति से देखें।',
      Haryanvi: 'होंठ अर जबड़ा ढीला छोड़ो अर किसे हरे पौधे या खुले आसमान ने ध्यान सूं देखो।',
    },
  },
  {
    id: 'quote-east-2',
    region: 'east',
    traditionSource: 'Rabindra Sangeet · Morning Stillness',
    quoteOriginal: 'आनन्दलोके मंगलालोके विराज सत्यसुन्दर।',
    quoteTranslation: {
      English: 'In realms of gentle joy and quiet blessing, beauty and healing shine within ordinary days.',
      Hindi: 'आनंद और मंगल के उजाले में जीवन के सामान्य दिन भी सुंदर और आरोग्यदायी बन जाते हैं।',
      Haryanvi: 'खुशी अर शुभ भाव के उजाले में आम दिन भी सुंदर अर सेहतमंद बण जा सैं।',
    },
    wellbeingAffirmation: {
      English: 'I deserve quiet joy today—not only when everything is finished, but right here as I heal.',
      Hindi: 'मैं आज भी छोटे-छोटे सुखों का अधिकारी हूँ—स्वस्थ होते हुए भी जीवन को प्यार से जी सकता हूँ।',
      Haryanvi: 'मैं आज भी छोटी-छोटी खुशियां जीण का हकदार हूँ—बेशक अभी आराम चल रह्या हो।',
    },
    mindfulCue: {
      English: 'Listen closely for three comforting sounds around your home right now.',
      Hindi: 'अभी अपने आस-पास तीन शांत और सुकून देने वाली आवाज़ों को ध्यान से सुनें।',
      Haryanvi: 'अभी अपणे घर के आस-पास तीन सुकून वाली आवाज़ां ने ध्यान सूं सुणो।',
    },
  },
  {
    id: 'quote-east-3',
    region: 'east',
    traditionSource: 'Eastern Earth Gratitude',
    quoteOriginal: 'जो प्रकृति को सँवारता है, प्रकृति उसके मन को सँवार देती है।',
    quoteTranslation: {
      English: 'Whoever tends gently to earth and living things finds their own heart tended in return.',
      Hindi: 'जो व्यक्ति प्रकृति और जीवों की देखभाल करता है, प्रकृति स्वयं उसके मन को शांत कर देती है।',
      Haryanvi: 'जो कुदरत अर जीवां का ख्याल राखे सै, कुदरत आपे उसके मन ने शांत कर दे सै।',
    },
    wellbeingAffirmation: {
      English: 'Like morning sun nourishing quiet rivers, steady patience is quietly restoring my strength.',
      Hindi: 'भोर की धूप की तरह हर बीतता घंटा और धैर्य मेरी ऊर्जा को धीरे-धीरे लौटा रहा है।',
      Haryanvi: 'सुबह की गुनगुणी धूप ज्यूँ मेरा धीरज धीरे-धीरे मेरी ताकत वापस ला रह्या सै।',
    },
    mindfulCue: {
      English: 'Water a household plant or step beside a window to feel fresh air.',
      Hindi: 'घर के किसी पौधे को थोड़ा पानी दें या खिड़की के पास ताज़ी हवा महसूस करें।',
      Haryanvi: 'घर के किसे गमले में पाणी दो या खिड़की के धोरै ताज़ी हवा महसूस करो।',
    },
  },
  {
    id: 'quote-universal-1',
    region: 'universal',
    traditionSource: 'Universal Blessing · Vasudhaiva Kutumbakam',
    quoteOriginal: 'वसुधैव कुटुम्बकम् · The whole world, every elder, and nature is one caring family.',
    quoteTranslation: {
      English: 'Across every faith, language, and home, kindness connects us as one breathing family.',
      Hindi: 'हर आस्था, भाषा और घर से परे, करुणा और स्नेह हम सबको एक परिवार में जोड़ते हैं।',
      Haryanvi: 'हर बोली अर धर्म सूं ऊपर, प्यार अर दया हम सबने एक परिवार में जोड़ के राखे सैं।',
    },
    wellbeingAffirmation: {
      English: 'Today I treat myself with the same patience and tenderness I give to someone I deeply love.',
      Hindi: 'आज मैं स्वयं के साथ वही कोमलता और धैर्य रखूँगा जो मैं अपने सबसे प्रियजन को देता हूँ।',
      Haryanvi: 'आज मैं खुद का भी उतणा ही ध्यान राखूँगा जितणा मैं अपणे सबसे प्यारे इंसान का राखूँ हूँ।',
    },
    mindfulCue: {
      English: 'Drop your shoulders away from your ears and smile softly to ease facial tension.',
      Hindi: 'कंधे नीचे ढीले करें और चेहरे का तनाव कम करने के लिए हल्की मुस्कान लाएँ।',
      Haryanvi: 'कंधे ढीले छोड़ के चेहरे पै एक मीठी सी मुस्कान ले आओ।',
    },
  },
  {
    id: 'quote-universal-2',
    region: 'universal',
    traditionSource: 'Interfaith Grace · Evening Calm',
    quoteOriginal: 'Peace be with you · शुक्रिया · May gentle grace guard your sleep and wakefulness.',
    quoteTranslation: {
      English: 'May quiet protection surround your steps by day and restful calm guard your sleep by night.',
      Hindi: 'दिन भर आपके हर कदम पर सुरक्षा रहे और रात में सुकून भरी गहरी नींद आपको मिले।',
      Haryanvi: 'दिन भर थारे हर कदम पै सुकून रहवे अर रात ने आराम भरी मीठी नींद आवे।',
    },
    wellbeingAffirmation: {
      English: 'My worth is steady even when my energy feels low; resting is part of my healing wisdom.',
      Hindi: 'कम ऊर्जा होने पर भी मेरा महत्व कम नहीं होता; विश्राम करना ही मेरी समझदारी और उपचार है।',
      Haryanvi: 'थक जाण पै भी मेरी कदर कम नी होवे; टेम पै आराम करणा ही असली समझदारी सै।',
    },
    mindfulCue: {
      English: 'Write or choose one simple intention for today and let the rest wait for tomorrow.',
      Hindi: 'आज के लिए केवल एक शांत संकल्प चुनें और बाकी कामों की चिंता कल पर छोड़ दें।',
      Haryanvi: 'आज खातिर बस एक छोटी सी अच्छी बात सोच ल्यो अर बाकी चिंता कल पै छोड़ दो।',
    },
  },
  {
    id: 'quote-universal-3',
    region: 'universal',
    traditionSource: 'Elder & Family Gratitude',
    quoteOriginal: 'बड़ों का आशीर्वाद और बच्चों की मुस्कान घर का सबसे बड़ा औषधालय है।',
    quoteTranslation: {
      English: 'An elder’s warm hand and unhurried family time heal places no medicine reaches alone.',
      Hindi: 'बड़ों का आशीर्वाद और परिवार के साथ बिताए शांत पल मन के उन कोनों को भरते हैं जहाँ दवा भी नहीं पहुँचती।',
      Haryanvi: 'बड़े-बूढ़ां का आशीर्वाद अर घरवालां के साथ बैठ के दो मीठी बात मन ने असली सुकून देवे सैं।',
    },
    wellbeingAffirmation: {
      English: 'I am grateful for my breath, my body’s quiet effort to mend, and the love holding my life.',
      Hindi: 'मैं अपनी हर साँस, शरीर की ठीक होने की शक्ति और अपनों के प्रेम के प्रति कृतज्ञ हूँ।',
      Haryanvi: 'मैं अपणी हर साँस, शरीर की हिम्मत अर अपणों के प्यार खातिर दिल सूं शुक्रगुजार हूँ।',
    },
    mindfulCue: {
      English: 'Call or sit beside an elder, child, or loved one for five unhurried minutes today.',
      Hindi: 'आज पाँच मिनट बिना किसी हड़बड़ी के किसी बड़े, बच्चे या प्रियजन के पास बैठें या बात करें।',
      Haryanvi: 'आज पांच मिनट बिना भाग-दौड़ किसे बड़े, बालक या अपने के पास बैठ के हाल पूछो।',
    },
  },
];

export function getDailyRegionalQuote(
  region: SpiritualRegionId,
  cycleOffset = 0,
): {
  quote: DailyRegionalBlessingQuote;
  indexInRegion: number;
  totalInRegion: number;
} {
  const pool = DAILY_REGIONAL_BLESSING_QUOTES.filter((q) => q.region === region);
  const effectivePool =
    pool.length > 0
      ? pool
      : DAILY_REGIONAL_BLESSING_QUOTES.filter((q) => q.region === 'universal');
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 0);
  const diffMs = now.getTime() - startOfYear.getTime();
  const dayOfYear = Math.max(0, Math.floor(diffMs / 86400000));
  const safeIdx = ((dayOfYear + cycleOffset) % effectivePool.length + effectivePool.length) % effectivePool.length;
  return {
    quote: effectivePool[safeIdx],
    indexInRegion: safeIdx,
    totalInRegion: effectivePool.length,
  };
}

