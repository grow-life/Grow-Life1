import type { SocialTopicTag } from '../../types/grow-life.ts';

export const CLIENT_ENTERTAINMENT_BLOCK_REGEX =
  /\b(meme|memes|standup|stand-up|comedy|prank|pranks|roast|funny\s+skit|lip-?sync|dance\s+challenge|bollywood|hollywood|tollywood|kollywood|movie\s+review|box\s+office|film\s+trailer|cinema\s+gossip|celebrity\s+gossip|bigg\s+boss|web\s+series|netflix|ott\s+release|spoiler|music\s+video|dj\s+remix|party\s+vlog|nightclub|clubbing|viral\s+trend|gaming\s+stream|esports|pubg|bgmi|valorant|free\s+fire|fantasy\s+cricket|ipl\s+betting|dream11|casino|horoscope|astrology|tarot\s+reading|fashion\s+haul|unboxing\s+haul)\b/i;

export const TOPIC_OPTIONS: SocialTopicTag[] = [
  'Medical Education',
  'Fitness & Mobility',
  'Healing & Recovery',
  'Nutrition & Wellness',
  'Ayurveda & Mind',
  'Patient Story',
];

export const CURATED_PRESET_MEDIA: Array<{ label: string; topic: SocialTopicTag; url: string }> = [
  {
    label: 'Vitals Education',
    topic: 'Medical Education',
    url: '/src/assets/images/doctor_vitals_education_1796134549116.jpg',
  },
  {
    label: 'Shoulder Mobility',
    topic: 'Fitness & Mobility',
    url: '/src/assets/images/fitness_mobility_physio_1796134548550.jpg',
  },
  {
    label: 'Breathwork Healing',
    topic: 'Ayurveda & Mind',
    url: '/src/assets/images/healing_breathing_wellness_1796134548784.jpg',
  },
  {
    label: 'Recovery Nutrition',
    topic: 'Nutrition & Wellness',
    url: '/src/assets/images/medical_nutrition_healing_1796134548384.jpg',
  },
  {
    label: 'Post-Op Walking',
    topic: 'Healing & Recovery',
    url: '/src/assets/images/postop_recovery_walk_1796134548842.jpg',
  },
  {
    label: 'Dental Care',
    topic: 'Medical Education',
    url: '/src/assets/images/banner_dental_care_1797331427168.jpg',
  },
  {
    label: 'Pediatric & GP Care',
    topic: 'Medical Education',
    url: '/src/assets/images/banner_doorstep_doctor_1797330278007.jpg',
  },
  {
    label: 'Rapid ALS Triage',
    topic: 'Healing & Recovery',
    url: '/src/assets/images/banner_ambulance_dispatch_1797331426987.jpg',
  },
  {
    label: 'Mind Calm CBT',
    topic: 'Ayurveda & Mind',
    url: '/src/assets/images/fresh_care_psychology_1797251002539.jpg',
  },
  {
    label: 'Family Warmth',
    topic: 'Patient Story',
    url: '/src/assets/images/bond_elders_family_warmth_1796844883097.jpg',
  },
];

export const CREATOR_STARTER_TEMPLATES: Array<{
  label: string;
  target: 'post' | 'reel';
  topic: SocialTopicTag;
  title: string;
  caption: string;
  tip: string;
  coverUrl: string;
}> = [
  {
    label: 'Vitals Guide',
    target: 'reel',
    topic: 'Medical Education',
    title: '60-Second Morning Vitals Check Before Calling Doctor',
    caption:
      'Rest quietly for 5 minutes, sit upright with feet flat, and log SpO2 plus temperature before your consultation.',
    tip: 'Keep cuff aligned cleanly at heart level.',
    coverUrl: '/src/assets/images/doctor_vitals_education_1796134549116.jpg',
  },
  {
    label: 'Mobility Routine',
    target: 'reel',
    topic: 'Fitness & Mobility',
    title: '3-Minute Gentle Joint Reset for Sore Shoulders & Back',
    caption:
      'Smooth scapular rolls and seated thoracic stretches without forceful pulling—pace cleanly with slow exhales.',
    tip: 'Stop immediately at mild stretch tension.',
    coverUrl: '/src/assets/images/fitness_mobility_physio_1796134548550.jpg',
  },
  {
    label: 'Recovery Story',
    target: 'post',
    topic: 'Patient Story',
    title: 'How Doorstep Nursing & Daily Check-Ins Helped My Recovery',
    caption:
      'Steady vitals checks, warm nutritious meals, and structured follow-ups turned an anxious week into steady daily healing.',
    tip: 'Keep medications & hydration times visible beside the bedside.',
    coverUrl: '/src/assets/images/bond_elders_family_warmth_1796844883097.jpg',
  },
  {
    label: 'Sleep & Calm',
    target: 'reel',
    topic: 'Ayurveda & Mind',
    title: 'Evening 4-7-8 Breathing to Quiet Racing Thoughts',
    caption:
      'Inhale gently for 4 seconds, pause calmly, and lengthen your nasal exhale before lights-out.',
    tip: 'Dim bright blue screens 40 minutes before sleep.',
    coverUrl: '/src/assets/images/fresh_care_psychology_1797251002539.jpg',
  },
];

export type ReelFormatFilter = 'all' | 'educational_video' | 'fitness_reel' | 'patient_review';
export type ReelPlaylistFilter = 'all' | 'trending' | 'quick' | 'mind_sleep' | 'family_emergency';
export type ReelsViewMode = 'feed' | 'reels' | 'people' | 'soul' | 'saved';

export async function compressImageToDataUrl(file: File): Promise<string> {
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read selected image file.'));
      el.src = bitmapUrl;
    });
    const maxDim = 1080;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export function buildQuickHandle(name: string): string {
  const parts = name
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((tok) => tok && !['md', 'mbbs', 'mpt', 'bams', 'ms', 'bsc', 'rci'].includes(tok));
  return `@${parts.slice(0, 2).join('.') || 'growlife.member'}`;
}
