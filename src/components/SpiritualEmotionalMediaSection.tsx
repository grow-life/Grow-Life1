import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bell,
  Bookmark,
  BookmarkCheck,
  Captions,
  CheckCircle2,
  Compass,
  Heart,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  Share2,
  SkipBack,
  SkipForward,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.tsx';
import { RegionalChantPlayerWidget } from './RegionalChantPlayerWidget.tsx';
import { cancelHindiSpeech, speakHindiMantraText } from '../utils/sacredAudioEngine.ts';
import {
  REGION_PROFILES,
  SPIRITUAL_EMOTIONAL_STORIES,
  SPIRITUAL_REGION_CHANGE_EVENT,
  inferRegionFromContext,
  loadUserRegionPreference,
  saveUserRegionPreference,
  type EmotionalPillarId,
  type RegionalSpiritualStory,
  type SpiritualRegionId,
} from '../data/spiritualEmotionalStories.ts';
import type { UserProfile } from '../types/grow-life.ts';

interface SpiritualEmotionalMediaSectionProps {
  currentUser: UserProfile | null;
  compact?: boolean;
  selectedRegion?: SpiritualRegionId;
  onSelectRegion?: (region: SpiritualRegionId) => void;
  onBlessingShared?: (message: string) => void;
}

interface StoredSoulReactions {
  feltHeartIds: string[];
  heartCountsById: Record<string, number>;
  savedNotesByStory: Record<string, string>;
  savedWatchLaterIds: string[];
  subscribedTraditions: string[];
  watchedIds: string[];
}

const DEFAULT_REACTIONS: StoredSoulReactions = {
  feltHeartIds: [],
  heartCountsById: {},
  savedNotesByStory: {},
  savedWatchLaterIds: [],
  subscribedTraditions: [],
  watchedIds: [],
};

const PILLAR_FILTERS: Array<{ id: EmotionalPillarId | 'saved'; label: string }> = [
  { id: 'all', label: 'For You' },
  { id: 'spiritual_regional', label: 'Faith & Sacred Chants' },
  { id: 'family_elders', label: 'Elders & Family Warmth' },
  { id: 'nature_creatures', label: 'Nature, Rivers & Calm' },
  { id: 'community_service', label: 'Seva & Harmony' },
  { id: 'saved', label: 'Watch Later' },
];

function getReactionsStorageKey(userId?: string): string {
  return `grow_life_soul_reactions_v1_${userId || 'guest'}`;
}

function loadReactions(userId?: string): StoredSoulReactions {
  if (typeof window === 'undefined') return DEFAULT_REACTIONS;
  try {
    const raw = window.localStorage.getItem(getReactionsStorageKey(userId));
    if (!raw) return DEFAULT_REACTIONS;
    const parsed = JSON.parse(raw) as Partial<StoredSoulReactions>;
    return {
      feltHeartIds: Array.isArray(parsed.feltHeartIds) ? parsed.feltHeartIds : [],
      heartCountsById:
        parsed.heartCountsById && typeof parsed.heartCountsById === 'object'
          ? parsed.heartCountsById
          : {},
      savedNotesByStory:
        parsed.savedNotesByStory && typeof parsed.savedNotesByStory === 'object'
          ? parsed.savedNotesByStory
          : {},
      savedWatchLaterIds: Array.isArray(parsed.savedWatchLaterIds) ? parsed.savedWatchLaterIds : [],
      subscribedTraditions: Array.isArray(parsed.subscribedTraditions)
        ? parsed.subscribedTraditions
        : [],
      watchedIds: Array.isArray(parsed.watchedIds) ? parsed.watchedIds.slice(-100) : [],
    };
  } catch {
    return DEFAULT_REACTIONS;
  }
}

function formatVideoTime(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getMotionTransform(
  motionType: 'zoomIn' | 'panRight' | 'zoomOut' | 'panLeft',
  progressFraction: number,
): string {
  const p = Math.min(1, Math.max(0, progressFraction));
  switch (motionType) {
    case 'zoomIn':
      return `scale(${(1 + p * 0.08).toFixed(4)}) translate3d(0px, ${(-p * 6).toFixed(2)}px, 0)`;
    case 'zoomOut':
      return `scale(${(1.08 - p * 0.07).toFixed(4)}) translate3d(0px, ${(p * 4).toFixed(2)}px, 0)`;
    case 'panRight':
      return `scale(1.06) translate3d(${(-10 + p * 20).toFixed(2)}px, 0px, 0)`;
    case 'panLeft':
      return `scale(1.06) translate3d(${(10 - p * 20).toFixed(2)}px, 0px, 0)`;
    default:
      return 'scale(1.02)';
  }
}

export const SpiritualEmotionalMediaSection: React.FC<SpiritualEmotionalMediaSectionProps> = ({
  currentUser,
  compact = false,
  selectedRegion: controlledRegion,
  onSelectRegion,
  onBlessingShared,
}) => {
  const { language } = useLanguage();
  const inferred = useMemo(
    () => inferRegionFromContext(currentUser?.address, language),
    [currentUser?.address, language],
  );

  const [localRegion, setLocalRegion] = useState<SpiritualRegionId>(
    () => loadUserRegionPreference(currentUser?.id) || inferred.region,
  );
  const [hasExplicitRegionChoice, setHasExplicitRegionChoice] = useState<boolean>(() =>
    Boolean(loadUserRegionPreference(currentUser?.id)),
  );
  const selectedRegion = controlledRegion || localRegion;

  const [pillarFilter, setPillarFilter] = useState<EmotionalPillarId | 'saved'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [reactions, setReactions] = useState<StoredSoulReactions>(() =>
    loadReactions(currentUser?.id),
  );

  const orderedStories = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const byPillar =
      pillarFilter === 'all'
        ? SPIRITUAL_EMOTIONAL_STORIES
        : pillarFilter === 'saved'
          ? SPIRITUAL_EMOTIONAL_STORIES.filter((s) =>
              reactions.savedWatchLaterIds.includes(s.id),
            )
          : SPIRITUAL_EMOTIONAL_STORIES.filter((s) => s.pillar === pillarFilter);

    const filtered = query
      ? byPillar.filter((s) => {
          const hay = [
            s.title[language],
            s.title.English,
            s.subtitle[language],
            s.traditionTag,
            s.regionLabel,
            s.sacredWisdom,
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(query);
        })
      : byPillar;

    const source = filtered.length > 0 ? filtered : byPillar.length > 0 ? byPillar : SPIRITUAL_EMOTIONAL_STORIES;
    return [...source].sort((a, b) => {
      const aSub = reactions.subscribedTraditions.includes(a.traditionTag) ? 2 : 0;
      const bSub = reactions.subscribedTraditions.includes(b.traditionTag) ? 2 : 0;
      const aMatch = (a.region === selectedRegion ? 3 : a.region === 'universal' ? 1 : 0) + aSub;
      const bMatch = (b.region === selectedRegion ? 3 : b.region === 'universal' ? 1 : 0) + bSub;
      return bMatch - aMatch;
    });
  }, [
    language,
    pillarFilter,
    reactions.savedWatchLaterIds,
    reactions.subscribedTraditions,
    searchQuery,
    selectedRegion,
  ]);

  const noSearchMatches = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return false;
    return !SPIRITUAL_EMOTIONAL_STORIES.some((s) =>
      [s.title[language], s.title.English, s.traditionTag, s.regionLabel, s.sacredWisdom]
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }, [language, searchQuery]);

  const [selectedStoryId, setSelectedStoryId] = useState<string>(
    () => orderedStories[0]?.id || SPIRITUAL_EMOTIONAL_STORIES[0].id,
  );
  const activeStory = useMemo(
    () =>
      orderedStories.find((s) => s.id === selectedStoryId) ||
      orderedStories[0] ||
      SPIRITUAL_EMOTIONAL_STORIES[0],
    [orderedStories, selectedStoryId],
  );

  // YouTube-style Inline Clip & Watch Player State
  const [isPlaying, setIsPlaying] = useState(false);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [sceneElapsedMs, setSceneElapsedMs] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hindiVoiceEnabled, setHindiVoiceEnabled] = useState(true);
  const [captionsEnabled, setCaptionsEnabled] = useState(true);
  const [autoplayNext, setAutoplayNext] = useState(true);
  const [loopClip, setLoopClip] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<0.75 | 1 | 1.25 | 1.5>(1);
  const [theaterMode, setTheaterMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [clipBarOpen, setClipBarOpen] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const [reflectionDraft, setReflectionDraft] = useState(
    () => reactions.savedNotesByStory[activeStory.id] || '',
  );
  const [imgFailedMap, setImgFailedMap] = useState<Record<string, boolean>>({});
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [flashIcon, setFlashIcon] = useState<'play' | 'pause' | 'back' | 'forward' | null>(null);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const oscNodesRef = useRef<OscillatorNode[]>([]);
  const fluteIntervalRef = useRef<number | null>(null);
  const hindiVoiceLoopRef = useRef<number | null>(null);
  const fluteStartTimerRef = useRef<number | null>(null);
  const oscCleanupTimerRef = useRef<number | null>(null);
  const shareFeedbackTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const noteStepRef = useRef<number>(0);

  useEffect(() => {
    setReflectionDraft(reactions.savedNotesByStory[activeStory.id] || '');
  }, [activeStory.id, reactions.savedNotesByStory]);

  useEffect(() => {
    if (!hasExplicitRegionChoice && !controlledRegion) {
      setLocalRegion(inferred.region);
    }
  }, [controlledRegion, hasExplicitRegionChoice, inferred.region]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleSync = (ev: Event) => {
      const customEv = ev as CustomEvent<{ region?: SpiritualRegionId }>;
      const next = customEv.detail?.region;
      if (next && next in REGION_PROFILES) {
        setLocalRegion(next);
        setHasExplicitRegionChoice(true);
      }
    };
    window.addEventListener(SPIRITUAL_REGION_CHANGE_EVENT, handleSync);
    return () => window.removeEventListener(SPIRITUAL_REGION_CHANGE_EVENT, handleSync);
  }, []);

  useEffect(() => {
    setReactions(loadReactions(currentUser?.id));
    const saved = loadUserRegionPreference(currentUser?.id);
    if (saved) {
      setLocalRegion(saved);
      setHasExplicitRegionChoice(true);
    } else {
      setHasExplicitRegionChoice(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        getReactionsStorageKey(currentUser?.id),
        JSON.stringify(reactions),
      );
    } catch {
      // Ignore quota limits
    }
  }, [currentUser?.id, reactions]);

  const stopAmbientSound = () => {
    if (fluteStartTimerRef.current !== null) {
      window.clearTimeout(fluteStartTimerRef.current);
      fluteStartTimerRef.current = null;
    }
    if (oscCleanupTimerRef.current !== null) {
      window.clearTimeout(oscCleanupTimerRef.current);
      oscCleanupTimerRef.current = null;
    }
    if (fluteIntervalRef.current !== null) {
      window.clearInterval(fluteIntervalRef.current);
      fluteIntervalRef.current = null;
    }
    if (hindiVoiceLoopRef.current !== null) {
      window.clearInterval(hindiVoiceLoopRef.current);
      hindiVoiceLoopRef.current = null;
    }
    cancelHindiSpeech();
    try {
      if (gainNodeRef.current && audioCtxRef.current) {
        gainNodeRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.16);
      }
      const prevOscs = oscNodesRef.current;
      oscNodesRef.current = [];
      oscCleanupTimerRef.current = window.setTimeout(() => {
        oscCleanupTimerRef.current = null;
        prevOscs.forEach((osc) => {
          try {
            osc.stop();
            osc.disconnect();
          } catch {
            // Ignore cleanup
          }
        });
      }, 240);
    } catch {
      // Ignore AudioContext cleanup
    }
  };

  const triggerStoryFluteAndChime = (story: RegionalSpiritualStory) => {
    const ctx = audioCtxRef.current;
    const master = gainNodeRef.current;
    if (!ctx || !master || ctx.state !== 'running') return;
    try {
      const ratios = story.scaleRatios || [1, 1.125, 1.25, 1.5, 1.667, 2];
      const pattern = [0, 2, 4, 3, 2, 1, 0, 5];
      const ratio = ratios[pattern[noteStepRef.current % pattern.length] % ratios.length] || 1;
      noteStepRef.current += 1;

      const now = ctx.currentTime;
      const fluteFreq = story.baseToneHz * ratio * 1.5;

      const fluteOsc = ctx.createOscillator();
      const fluteFilter = ctx.createBiquadFilter();
      const fluteGain = ctx.createGain();
      fluteOsc.type = 'sine';
      fluteOsc.frequency.setValueAtTime(fluteFreq, now);
      fluteOsc.frequency.exponentialRampToValueAtTime(fluteFreq * 1.005, now + 0.55);

      fluteFilter.type = 'lowpass';
      fluteFilter.frequency.setValueAtTime(1100, now);

      fluteGain.gain.setValueAtTime(0.0001, now);
      fluteGain.gain.linearRampToValueAtTime(0.32, now + 0.35);
      fluteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);

      fluteOsc.connect(fluteFilter);
      fluteFilter.connect(fluteGain);
      fluteGain.connect(master);
      fluteOsc.start(now);
      fluteOsc.stop(now + 2.9);

      const chimeAt = now + 1.3;
      const chimeOsc = ctx.createOscillator();
      const chimeGain = ctx.createGain();
      chimeOsc.type = 'triangle';
      chimeOsc.frequency.setValueAtTime(story.baseToneHz * (ratios[2] || 1.25) * 2, chimeAt);
      chimeGain.gain.setValueAtTime(0.0001, chimeAt);
      chimeGain.gain.linearRampToValueAtTime(0.11, chimeAt + 0.1);
      chimeGain.gain.exponentialRampToValueAtTime(0.0001, chimeAt + 2.2);
      chimeOsc.connect(chimeGain);
      chimeGain.connect(master);
      chimeOsc.start(chimeAt);
      chimeOsc.stop(chimeAt + 2.3);
    } catch {
      // Ignore scheduling failures
    }
  };

  const startAmbientSound = (story: RegionalSpiritualStory, withHindiVoice: boolean) => {
    stopAmbientSound();
    if (typeof window === 'undefined') return;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtor) {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
          audioCtxRef.current = new AudioCtor();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          void ctx.resume();
        }

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
        masterGain.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + 1.0);
        masterGain.connect(ctx.destination);
        gainNodeRef.current = masterGain;

        const warmthFilter = ctx.createBiquadFilter();
        warmthFilter.type = 'lowpass';
        warmthFilter.frequency.setValueAtTime(880, ctx.currentTime);
        warmthFilter.connect(masterGain);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.15, ctx.currentTime);
        lfoGain.gain.setValueAtTime(0.045, ctx.currentTime);

        const droneBus = ctx.createGain();
        droneBus.gain.setValueAtTime(0.55, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(droneBus.gain);
        droneBus.connect(warmthFilter);
        lfo.start();

        const ratios = [0.5, 1, 1.498, 2];
        const created: OscillatorNode[] = ratios.map((ratio, idx) => {
          const osc = ctx.createOscillator();
          const voiceGain = ctx.createGain();
          osc.type = idx === 2 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(story.baseToneHz * ratio, ctx.currentTime);
          voiceGain.gain.setValueAtTime(
            idx === 0 ? 0.35 : idx === 1 ? 0.32 : idx === 2 ? 0.14 : 0.08,
            ctx.currentTime,
          );
          osc.connect(voiceGain);
          voiceGain.connect(droneBus);
          osc.start();
          return osc;
        });
        oscNodesRef.current = [lfo, ...created];

        noteStepRef.current = 0;
        fluteStartTimerRef.current = window.setTimeout(() => {
          fluteStartTimerRef.current = null;
          triggerStoryFluteAndChime(story);
        }, 300);
        fluteIntervalRef.current = window.setInterval(() => {
          triggerStoryFluteAndChime(story);
        }, 3200);
      }

      if (withHindiVoice && story.hindiMantraVoice) {
        speakHindiMantraText(story.hindiMantraVoice, {
          volume: 0.78,
          rate: 0.73,
          pitch: 0.96,
        });
        hindiVoiceLoopRef.current = window.setInterval(() => {
          if (
            typeof window !== 'undefined' &&
            'speechSynthesis' in window &&
            !window.speechSynthesis.speaking
          ) {
            speakHindiMantraText(story.hindiMantraVoice, {
              volume: 0.78,
              rate: 0.73,
              pitch: 0.96,
            });
          }
        }, 14500);
      }
    } catch {
      // Audio playback skipped cleanly if blocked
    }
  };

  useEffect(() => {
    if (!isPlaying || !soundEnabled) {
      stopAmbientSound();
      return;
    }
    startAmbientSound(activeStory, hindiVoiceEnabled);
    return () => {
      stopAmbientSound();
    };
  }, [activeStory, isPlaying, soundEnabled, hindiVoiceEnabled]);

  useEffect(() => {
    return () => {
      stopAmbientSound();
      if (shareFeedbackTimerRef.current !== null) {
        window.clearTimeout(shareFeedbackTimerRef.current);
        shareFeedbackTimerRef.current = null;
      }
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Video Scene Progression Timer (respects playbackRate, loopClip, and autoplayNext)
  useEffect(() => {
    if (!isPlaying) return;
    const activeScene = activeStory.scenes[sceneIdx];
    if (!activeScene) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tickMs = prefersReduced ? 500 : 120;
    const maxSceneMs = activeScene.durationSec * 1000;

    const timer = window.setInterval(() => {
      setSceneElapsedMs((prev) => {
        const next = prev + tickMs * playbackRate;
        if (next >= maxSceneMs) {
          if (sceneIdx + 1 < activeStory.scenes.length) {
            setSceneIdx((idx) => idx + 1);
            return 0;
          }
          // Reached end of clip
          setReactions((cur) =>
            cur.watchedIds.includes(activeStory.id)
              ? cur
              : { ...cur, watchedIds: [...cur.watchedIds, activeStory.id] },
          );
          if (loopClip) {
            setSceneIdx(0);
            return 0;
          }
          if (autoplayNext && orderedStories.length > 1) {
            const currentIdx = orderedStories.findIndex((s) => s.id === activeStory.id);
            const nextStory = orderedStories[(currentIdx + 1) % orderedStories.length];
            if (nextStory) {
              setSelectedStoryId(nextStory.id);
            }
            setSceneIdx(0);
            return 0;
          }
          setIsPlaying(false);
          return maxSceneMs;
        }
        return next;
      });
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [activeStory, autoplayNext, isPlaying, loopClip, orderedStories, playbackRate, sceneIdx]);

  const showToast = (msg: string) => {
    setShareFeedback(msg);
    if (shareFeedbackTimerRef.current !== null) {
      window.clearTimeout(shareFeedbackTimerRef.current);
    }
    shareFeedbackTimerRef.current = window.setTimeout(() => {
      shareFeedbackTimerRef.current = null;
      setShareFeedback(null);
    }, 2600);
  };

  const triggerFlash = (icon: 'play' | 'pause' | 'back' | 'forward') => {
    setFlashIcon(icon);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setFlashIcon(null);
    }, 520);
  };

  const handleSelectRegion = (region: SpiritualRegionId) => {
    setLocalRegion(region);
    setHasExplicitRegionChoice(true);
    saveUserRegionPreference(currentUser?.id, region);
    onSelectRegion?.(region);
  };

  const regionProfile = REGION_PROFILES[selectedRegion];

  const markStoryWatched = (storyId: string) => {
    setReactions((cur) =>
      cur.watchedIds.includes(storyId) ? cur : { ...cur, watchedIds: [...cur.watchedIds, storyId] },
    );
  };

  const selectVideoAndPlay = (story: RegionalSpiritualStory, autoPlay = true) => {
    setSelectedStoryId(story.id);
    setSceneIdx(0);
    setSceneElapsedMs(0);
    setClipBarOpen(false);
    setIsPlaying(autoPlay);
    if (autoPlay) markStoryWatched(story.id);
    if (typeof window !== 'undefined' && stageContainerRef.current) {
      stageContainerRef.current.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const togglePlayPause = (showFlash = false) => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) markStoryWatched(activeStory.id);
      if (showFlash) triggerFlash(next ? 'play' : 'pause');
      return next;
    });
  };

  const cyclePlaybackRate = () => {
    const rates: Array<0.75 | 1 | 1.25 | 1.5> = [0.75, 1, 1.25, 1.5];
    setPlaybackRate((cur) => rates[(rates.indexOf(cur) + 1) % rates.length]);
  };

  const toggleFullscreen = async () => {
    try {
      if (typeof document === 'undefined') return;
      if (document.fullscreenElement) {
        await document.exitFullscreen?.();
      } else if (stageContainerRef.current?.requestFullscreen) {
        await stageContainerRef.current.requestFullscreen();
      } else {
        setTheaterMode((m) => !m);
      }
    } catch {
      setTheaterMode((m) => !m);
    }
  };

  const playNextVideo = () => {
    const idx = orderedStories.findIndex((s) => s.id === activeStory.id);
    const next = orderedStories[(idx + 1) % orderedStories.length];
    if (next) selectVideoAndPlay(next, true);
  };

  const playPrevVideo = () => {
    const idx = orderedStories.findIndex((s) => s.id === activeStory.id);
    const prev = orderedStories[(idx - 1 + orderedStories.length) % orderedStories.length];
    if (prev) selectVideoAndPlay(prev, true);
  };

  const toggleStoryHeart = (storyId: string) => {
    setReactions((prev) => {
      const exists = prev.feltHeartIds.includes(storyId);
      const currentCount = prev.heartCountsById[storyId] ?? 18;
      return {
        ...prev,
        feltHeartIds: exists
          ? prev.feltHeartIds.filter((id) => id !== storyId)
          : [...prev.feltHeartIds, storyId],
        heartCountsById: {
          ...prev.heartCountsById,
          [storyId]: exists ? Math.max(0, currentCount - 1) : currentCount + 1,
        },
      };
    });
  };

  const toggleWatchLater = (storyId: string) => {
    setReactions((prev) => {
      const exists = prev.savedWatchLaterIds.includes(storyId);
      return {
        ...prev,
        savedWatchLaterIds: exists
          ? prev.savedWatchLaterIds.filter((id) => id !== storyId)
          : [...prev.savedWatchLaterIds, storyId],
      };
    });
  };

  const toggleSubscribeChannel = (traditionTag: string) => {
    setReactions((prev) => {
      const exists = prev.subscribedTraditions.includes(traditionTag);
      return {
        ...prev,
        subscribedTraditions: exists
          ? prev.subscribedTraditions.filter((t) => t !== traditionTag)
          : [...prev.subscribedTraditions, traditionTag],
      };
    });
  };

  const saveStoryReflection = (storyId: string) => {
    const trimmed = reflectionDraft.trim();
    if (!trimmed) return;
    setReactions((prev) => ({
      ...prev,
      savedNotesByStory: {
        ...prev.savedNotesByStory,
        [storyId]: trimmed,
      },
    }));
    setShareFeedback('Personal thought saved softly.');
    if (shareFeedbackTimerRef.current !== null) {
      window.clearTimeout(shareFeedbackTimerRef.current);
    }
    shareFeedbackTimerRef.current = window.setTimeout(() => {
      shareFeedbackTimerRef.current = null;
      setShareFeedback(null);
    }, 2400);
  };

  const handleShareBlessing = async (story?: RegionalSpiritualStory) => {
    const text = story
      ? `${story.title[language]} — ${story.sacredWisdom} (${regionProfile.label}) via Grow-Life`
      : `${regionProfile.sharedPrayerTitle[language]}: ${regionProfile.sharedPrayerLine}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: story ? story.title[language] : regionProfile.sharedPrayerTitle[language],
          text,
        });
      } else {
        await navigator.clipboard.writeText(text);
      }
      onBlessingShared?.('Blessing note copied to share warmly');
      setShareFeedback('Warm blessing ready to share!');
      if (shareFeedbackTimerRef.current !== null) {
        window.clearTimeout(shareFeedbackTimerRef.current);
      }
      shareFeedbackTimerRef.current = window.setTimeout(() => {
        shareFeedbackTimerRef.current = null;
        setShareFeedback(null);
      }, 2400);
    } catch {
      setShareFeedback('Blessing saved to share anytime.');
      if (shareFeedbackTimerRef.current !== null) {
        window.clearTimeout(shareFeedbackTimerRef.current);
      }
      shareFeedbackTimerRef.current = window.setTimeout(() => {
        shareFeedbackTimerRef.current = null;
        setShareFeedback(null);
      }, 2400);
    }
  };

  const activeScene = activeStory.scenes[sceneIdx] || activeStory.scenes[0];
  const sceneDurationMs = (activeScene?.durationSec || 15) * 1000;
  const sceneFraction = Math.min(1, sceneElapsedMs / sceneDurationMs);
  const completedScenesSec = activeStory.scenes
    .slice(0, sceneIdx)
    .reduce((acc, s) => acc + s.durationSec, 0);
  const totalElapsedSec = Math.min(
    activeStory.totalDurationSec,
    completedScenesSec + sceneElapsedMs / 1000,
  );

  const handleScrubToSecond = (targetSec: number) => {
    let running = 0;
    for (let i = 0; i < activeStory.scenes.length; i += 1) {
      const dur = activeStory.scenes[i].durationSec;
      if (targetSec <= running + dur || i === activeStory.scenes.length - 1) {
        setSceneIdx(i);
        setSceneElapsedMs(Math.max(0, (targetSec - running) * 1000));
        return;
      }
      running += dur;
    }
  };

  const seekBySeconds = (deltaSec: number) => {
    const target = Math.max(0, Math.min(activeStory.totalDurationSec, totalElapsedSec + deltaSec));
    handleScrubToSecond(target);
    triggerFlash(deltaSec < 0 ? 'back' : 'forward');
  };

  const handleCopyClipMoment = async () => {
    const scene = activeStory.scenes[sceneIdx] || activeStory.scenes[0];
    const startSec = activeStory.scenes
      .slice(0, sceneIdx)
      .reduce((acc, s) => acc + s.durationSec, 0);
    const endSec = startSec + (scene?.durationSec || 15);
    const clipText = `${activeStory.title[language]} [${formatVideoTime(startSec)}–${formatVideoTime(endSec)}]: "${scene?.caption[language]}" — ${activeStory.sacredWisdom} (${activeStory.traditionTag})`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `Clip: ${activeStory.title[language]}`,
          text: clipText,
        });
      } else {
        await navigator.clipboard.writeText(clipText);
      }
      onBlessingShared?.('Clip moment copied to share');
      showToast(`Clip ${formatVideoTime(startSec)}–${formatVideoTime(endSec)} ready to share!`);
    } catch {
      showToast('Clip moment selected to share.');
    }
    setClipBarOpen(false);
  };

  const handleStageKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === ' ' || e.key.toLowerCase() === 'k') {
      e.preventDefault();
      togglePlayPause(true);
    } else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') {
      e.preventDefault();
      seekBySeconds(10);
    } else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'j') {
      e.preventDefault();
      seekBySeconds(-10);
    } else if (e.key.toLowerCase() === 'm') {
      setSoundEnabled((s) => !s);
    } else if (e.key.toLowerCase() === 't') {
      setTheaterMode((m) => !m);
    } else if (e.key.toLowerCase() === 'c') {
      setCaptionsEnabled((c) => !c);
    }
  };

  const isHearted = reactions.feltHeartIds.includes(activeStory.id);
  const heartCount = reactions.heartCountsById[activeStory.id] ?? 18;
  const isSavedLater = reactions.savedWatchLaterIds.includes(activeStory.id);
  const isSubscribed = reactions.subscribedTraditions.includes(activeStory.traditionTag);
  const firstName = currentUser?.name?.split(' ')[0] || 'You';
  const savedNote = reactions.savedNotesByStory[activeStory.id];
  const upNextStories = orderedStories.filter((s) => s.id !== activeStory.id);
  const activeProgressPct = Math.min(
    100,
    activeStory.totalDurationSec > 0 ? (totalElapsedSec / activeStory.totalDurationSec) * 100 : 0,
  );
  const activeChapterStartSec = activeStory.scenes
    .slice(0, sceneIdx)
    .reduce((acc, s) => acc + s.durationSec, 0);

  return (
    <section
      id="spiritual-sanctuary"
      data-testid="soul-youtube-sanctuary"
      aria-label="Soul, Religion & Sacred Video Stories"
      className="relative overflow-hidden rounded-3xl border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-[#0F0F0F] p-4 sm:p-6 space-y-4 shadow-sm"
    >
      {/* YouTube-Style Top Header + Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            <span className="inline-flex h-5 w-7 items-center justify-center rounded-md bg-gradient-to-r from-emerald-600 to-teal-600 text-white">
              <Play className="w-3 h-3 fill-white ml-0.5" aria-hidden="true" />
            </span>
            <span>Soul &amp; Faith Clips</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{regionProfile.label}</span>
          </div>
          <h2 className="mt-1 text-lg sm:text-xl font-bold font-display text-slate-900 dark:text-white tracking-tight [text-wrap:balance]">
            Soul, Faith &amp; Healing Video Channel
          </h2>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chants, prayers, regions…"
              aria-label="Search soul and faith clips"
              className="w-full rounded-full border border-[#D5E0D9] dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-900 pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none min-h-[38px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear clip search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleShareBlessing(activeStory)}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 min-h-[38px] transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Share Blessing</span>
          </button>
        </div>
      </div>

      {/* Clean Single-Line YouTube Filter Chip Bar */}
      <div className="space-y-2 border-b border-[#E3EAE5] dark:border-slate-800 pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {PILLAR_FILTERS.map((pillar) => {
            const active = pillarFilter === pillar.id;
            return (
              <button
                key={pillar.id}
                type="button"
                onClick={() => setPillarFilter(pillar.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[34px] transition-colors ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'bg-[#EEF3F0] dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-[#E1EAE4] dark:hover:bg-slate-700'
                }`}
              >
                {pillar.label}
                {pillar.id === 'saved' && reactions.savedWatchLaterIds.length > 0
                  ? ` (${reactions.savedWatchLaterIds.length})`
                  : ''}
              </button>
            );
          })}

          <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700 shrink-0" aria-hidden="true" />

          {(Object.keys(REGION_PROFILES) as SpiritualRegionId[]).map((rKey) => {
            const meta = REGION_PROFILES[rKey];
            const active = selectedRegion === rKey;
            return (
              <button
                key={rKey}
                type="button"
                onClick={() => handleSelectRegion(rKey)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[34px] transition-colors ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'border border-[#D5E0D9] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-emerald-500/60'
                }`}
              >
                {active && <Compass className="w-3 h-3" aria-hidden="true" />}
                {meta.label}
              </button>
            );
          })}
        </div>

        {(shareFeedback || noSearchMatches) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {noSearchMatches && (
              <span className="text-amber-700 dark:text-amber-300">
                No exact clip matched “{searchQuery}” — showing related calming clips instead.
              </span>
            )}
            {shareFeedback && (
              <span className="font-semibold text-emerald-700 dark:text-emerald-300 ml-auto">
                {shareFeedback}
              </span>
            )}
          </div>
        )}
      </div>

      {/* YouTube Watch Layout: Primary Clip Player + Up Next Sidebar */}
      <div className={`grid grid-cols-1 gap-5 ${theaterMode ? 'lg:grid-cols-1' : 'lg:grid-cols-12'}`}>
        {/* Left: Watch Player + Chapters + Channel Info + Description */}
        <div className={theaterMode ? 'space-y-3.5' : 'lg:col-span-7 xl:col-span-8 space-y-3.5'}>
          <div
            ref={stageContainerRef}
            tabIndex={0}
            onKeyDown={handleStageKeyDown}
            data-testid="soul-video-stage"
            className="group relative aspect-video w-full rounded-2xl overflow-hidden bg-black shadow-xl select-none focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
          >
            {/* Click Anywhere on Video Canvas to Play / Pause */}
            <div
              onClick={() => togglePlayPause(true)}
              className="absolute inset-0 cursor-pointer"
              aria-label={isPlaying ? 'Pause clip' : 'Play clip'}
            >
              <AnimatePresence mode="wait">
                {activeScene && !imgFailedMap[`scene-${activeScene.id}`] ? (
                  <motion.img
                    key={activeScene.id}
                    src={activeScene.imageUrl}
                    alt={activeScene.caption[language]}
                    referrerPolicy="no-referrer"
                    initial={{ opacity: 0.5 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0.3 }}
                    transition={{ duration: 0.35, ease: 'easeInOut' }}
                    onError={() =>
                      setImgFailedMap((prev) => ({
                        ...prev,
                        [`scene-${activeScene.id}`]: true,
                      }))
                    }
                    style={{
                      transform: isPlaying
                        ? getMotionTransform(activeScene.motion, sceneFraction)
                        : 'scale(1.01)',
                    }}
                    className="h-full w-full object-cover transition-transform duration-200 will-change-transform"
                  />
                ) : (
                  <div
                    className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${activeStory.accentGradient} p-6 text-center text-white font-bold`}
                  >
                    {activeStory.title[language]}
                  </div>
                )}
              </AnimatePresence>

              {/* Ambient Glow Particles While Playing */}
              {isPlaying && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  {[0, 1, 2, 3].map((p) => (
                    <motion.span
                      key={p}
                      className="absolute h-2 w-2 rounded-full bg-amber-200/55 blur-[1px]"
                      style={{ left: `${18 + p * 22}%`, bottom: `${20 + (p % 2) * 14}%` }}
                      animate={{ y: [-4, -36, -4], opacity: [0.15, 0.75, 0.15] }}
                      transition={{ duration: 4.2 + p * 0.8, repeat: Infinity, ease: 'easeInOut' }}
                    />
                  ))}
                </div>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-black/45"
              />
            </div>

            {/* Brief YouTube-style Action Flash (Play / Pause / -10s / +10s) */}
            <AnimatePresence>
              {flashIcon && (
                <motion.div
                  key={flashIcon}
                  initial={{ opacity: 0.9, scale: 0.8 }}
                  animate={{ opacity: 0, scale: 1.25 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="pointer-events-none absolute inset-0 m-auto flex h-16 w-16 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs"
                >
                  {flashIcon === 'play' && <Play className="w-7 h-7 fill-white ml-0.5" />}
                  {flashIcon === 'pause' && <Pause className="w-7 h-7" />}
                  {flashIcon === 'back' && <RotateCcw className="w-6 h-6" />}
                  {flashIcon === 'forward' && <RotateCw className="w-6 h-6" />}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Big Center Play Button When Paused (Instant 1-Tap Play) */}
            {!isPlaying && (
              <button
                type="button"
                onClick={() => togglePlayPause(false)}
                aria-label={`Play sacred video: ${activeStory.title[language]}`}
                className="absolute inset-0 m-auto flex h-16 w-20 items-center justify-center rounded-2xl bg-emerald-600/95 hover:bg-emerald-500 text-white shadow-2xl transition-transform hover:scale-105"
              >
                <Play className="w-8 h-8 fill-white ml-1" />
              </button>
            )}

            {/* Top Overlay Badge Row */}
            <div className="pointer-events-none absolute inset-x-0 top-0 p-3 flex items-center justify-between gap-2 text-[11px] text-white">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="rounded-md bg-black/60 px-2 py-0.5 font-semibold backdrop-blur-xs truncate">
                  {activeStory.traditionTag}
                </span>
                <span className="rounded-md bg-black/60 px-2 py-0.5 font-mono tabular-nums backdrop-blur-xs shrink-0">
                  {sceneIdx + 1}/{activeStory.scenes.length}
                </span>
              </div>
              <button
                type="button"
                aria-pressed={hindiVoiceEnabled}
                onClick={(e) => {
                  e.stopPropagation();
                  setHindiVoiceEnabled((v) => !v);
                }}
                className={`pointer-events-auto rounded-md px-2.5 py-1 text-[11px] font-semibold backdrop-blur-xs transition-colors ${
                  hindiVoiceEnabled && soundEnabled
                    ? 'bg-amber-600/90 text-white'
                    : 'bg-black/60 text-white/90 hover:bg-black/80'
                }`}
              >
                {hindiVoiceEnabled ? 'Mantra Voice ON' : 'Music Only'}
              </button>
            </div>

            {/* Bottom YouTube Subtitle + Chapter Progress Bar + Easy Transport Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute inset-x-0 bottom-0 p-2.5 sm:p-3.5 space-y-2 text-white bg-gradient-to-t from-black/95 via-black/75 to-transparent"
            >
              {captionsEnabled && (
                <div className="flex flex-col items-center text-center pointer-events-none px-2">
                  <span className="inline-block rounded-md bg-black/70 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-white leading-snug line-clamp-2 backdrop-blur-xs">
                    <span className="text-amber-300 font-semibold mr-1.5">मंत्र:</span>
                    {activeScene?.caption[language]}
                  </span>
                </div>
              )}

              {/* Segmented YouTube Chapter Progress Bar + Scrubber */}
              <div className="relative flex items-center gap-1 h-4 group/bar">
                <div className="absolute inset-x-0 flex items-center gap-1 pointer-events-none">
                  {activeStory.scenes.map((scene, idx) => {
                    const widthPct = (scene.durationSec / activeStory.totalDurationSec) * 100;
                    const fill =
                      idx < sceneIdx ? 100 : idx === sceneIdx ? Math.min(100, sceneFraction * 100) : 0;
                    return (
                      <div
                        key={scene.id}
                        style={{ width: `${widthPct}%` }}
                        className="h-1 group-hover/bar:h-1.5 transition-all rounded-full bg-white/30 overflow-hidden"
                      >
                        <div
                          className="h-full bg-emerald-400 transition-all duration-150"
                          style={{ width: `${fill}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
                <input
                  type="range"
                  min={0}
                  max={activeStory.totalDurationSec}
                  step={1}
                  value={Math.round(totalElapsedSec)}
                  onChange={(e) => handleScrubToSecond(Number(e.target.value))}
                  aria-label="Video playback progress"
                  className="relative z-10 w-full opacity-0 hover:opacity-100 focus:opacity-100 accent-emerald-400 h-4 cursor-pointer"
                />
                <span
                  aria-hidden="true"
                  style={{ left: `${activeProgressPct}%` }}
                  className="pointer-events-none absolute -translate-x-1/2 h-3 w-3 rounded-full bg-emerald-400 shadow-md ring-2 ring-white/80 opacity-0 group-hover/bar:opacity-100 transition-opacity"
                />
              </div>

              {/* YouTube Transport Controls */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={playPrevVideo}
                    aria-label="Previous video"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15"
                  >
                    <SkipBack className="w-4 h-4 fill-white" />
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePlayPause(false)}
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-900 hover:bg-emerald-50"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4 fill-slate-900 ml-0.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={playNextVideo}
                    aria-label="Next video"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15"
                  >
                    <SkipForward className="w-4 h-4 fill-white" />
                  </button>
                  <button
                    type="button"
                    onClick={() => seekBySeconds(-10)}
                    aria-label="Rewind 10 seconds"
                    className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15"
                    title="Rewind 10s"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => seekBySeconds(10)}
                    aria-label="Forward 10 seconds"
                    className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15"
                    title="Forward 10s"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((s) => !s)}
                    aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15"
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-rose-300" />
                    )}
                  </button>
                  <span className="ml-1 text-[11px] font-mono tabular-nums text-white/95">
                    {formatVideoTime(totalElapsedSec)} / {formatVideoTime(activeStory.totalDurationSec)}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCaptionsEnabled((c) => !c)}
                    aria-pressed={captionsEnabled}
                    aria-label="Toggle captions"
                    className={`inline-flex h-8 px-1.5 items-center justify-center rounded-lg text-[11px] font-bold transition-colors ${
                      captionsEnabled
                        ? 'text-emerald-300 bg-white/15'
                        : 'text-white/75 hover:bg-white/15'
                    }`}
                  >
                    <Captions className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoopClip((l) => !l)}
                    aria-pressed={loopClip}
                    aria-label="Toggle loop clip"
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                      loopClip ? 'text-emerald-300 bg-white/15' : 'text-white/80 hover:bg-white/15'
                    }`}
                    title="Loop clip"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={cyclePlaybackRate}
                    aria-label="Change playback speed"
                    className="inline-flex h-8 px-2 items-center justify-center rounded-lg text-[11px] font-mono font-bold text-white/90 hover:bg-white/15"
                    title="Playback speed"
                  >
                    {playbackRate}x
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheaterMode((m) => !m)}
                    aria-label={theaterMode ? 'Exit theater mode' : 'Theater mode'}
                    className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/90 hover:bg-white/15"
                    title="Theater mode"
                  >
                    {theaterMode ? (
                      <Minimize2 className="w-3.5 h-3.5" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggleFullscreen()}
                    aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                    className="inline-flex h-8 px-2 items-center justify-center rounded-lg text-[10px] font-bold text-white/90 hover:bg-white/15"
                    title="Fullscreen"
                  >
                    Full
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Clickable YouTube Scene Chapters Strip (1-Tap Jump) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {activeStory.scenes.map((scene, idx) => {
              const startSec = activeStory.scenes
                .slice(0, idx)
                .reduce((acc, s) => acc + s.durationSec, 0);
              const active = idx === sceneIdx;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => {
                    setSceneIdx(idx);
                    setSceneElapsedMs(0);
                    setIsPlaying(true);
                    markStoryWatched(activeStory.id);
                  }}
                  className={`flex items-center gap-2 rounded-xl border px-2 py-1.5 text-left shrink-0 transition-colors ${
                    active
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200'
                      : 'border-[#DCE5DF] dark:border-slate-800 bg-[#F8FAF9] dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                  }`}
                >
                  <img
                    src={scene.imageUrl}
                    alt=""
                    className="h-8 w-12 rounded-md object-cover shrink-0 bg-slate-900"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <div className="min-w-0 max-w-[140px]">
                    <span className="block text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {formatVideoTime(startSec)} · Ch {idx + 1}
                    </span>
                    <span className="block text-[11px] font-semibold truncate">
                      {scene.subCaption[language] || scene.caption[language]}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* YouTube Watch Title, Channel Bar & Action Buttons */}
          <div className="space-y-3">
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                {activeStory.title[language]}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeStory.subtitle[language]}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Channel Avatar + Subscribe */}
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br ${activeStory.accentGradient} text-white font-bold text-xs shrink-0`}
                >
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-xs font-bold text-slate-900 dark:text-white truncate">
                    <span className="truncate">{activeStory.traditionTag}</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    {activeStory.regionLabel} · {formatVideoTime(activeStory.totalDurationSec)} clip
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSubscribeChannel(activeStory.traditionTag)}
                  aria-pressed={isSubscribed}
                  className={`ml-1 inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap min-h-[36px] transition-colors ${
                    isSubscribed
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                      : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  {isSubscribed ? 'Subscribed' : 'Subscribe'}
                </button>
              </div>

              {/* Action Buttons Row (Like, Clip, Save, Share) */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleStoryHeart(activeStory.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold min-h-[36px] transition-colors ${
                    isHearted
                      ? 'border-rose-200 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200'
                      : 'border-[#DCE5DF] dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-[#E7EFEA]'
                  }`}
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      isHearted ? 'fill-rose-500 text-rose-500' : 'text-rose-500'
                    }`}
                  />
                  <span className="tabular-nums">{heartCount}</span>
                  <span>Bless</span>
                </button>

                <button
                  type="button"
                  data-testid="soul-clip-btn"
                  onClick={() => setClipBarOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold min-h-[36px] transition-colors ${
                    clipBarOpen
                      ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                      : 'border-[#DCE5DF] dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-[#E7EFEA]'
                  }`}
                >
                  <Scissors className="w-3.5 h-3.5" />
                  Clip
                </button>

                <button
                  type="button"
                  onClick={() => toggleWatchLater(activeStory.id)}
                  aria-pressed={isSavedLater}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold min-h-[36px] transition-colors ${
                    isSavedLater
                      ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                      : 'border-[#DCE5DF] dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-[#E7EFEA]'
                  }`}
                >
                  {isSavedLater ? (
                    <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" />
                  )}
                  {isSavedLater ? 'Saved' : 'Save'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareBlessing(activeStory)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DF] dark:border-slate-700 bg-[#F4F7F5] dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-[#E7EFEA] min-h-[36px]"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
              </div>
            </div>

            {/* Inline YouTube Clip Moment Drawer */}
            {clipBarOpen && activeScene && (
              <div
                data-testid="soul-clip-drawer"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 px-4 py-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-bold text-emerald-950 dark:text-emerald-200">
                    Share Clip · Chapter {sceneIdx + 1} ({formatVideoTime(activeChapterStartSec)} –{' '}
                    {formatVideoTime(activeChapterStartSec + activeScene.durationSec)})
                  </p>
                  <p className="text-emerald-900/80 dark:text-emerald-300/90 truncate">
                    “{activeScene.caption[language]}”
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyClipMoment()}
                    className="rounded-full bg-emerald-700 hover:bg-emerald-800 px-3.5 py-1.5 text-xs font-semibold text-white min-h-[34px]"
                  >
                    Share Moment
                  </button>
                  <button
                    type="button"
                    onClick={() => setClipBarOpen(false)}
                    className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline px-1"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Expandable Video Description Box (YouTube Style) */}
            <div className="rounded-2xl bg-[#F4F7F5] dark:bg-slate-900 p-3.5 sm:p-4 space-y-2.5 border border-[#E3EAE5] dark:border-slate-800">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {activeStory.sacredWisdom}
                </p>
                <button
                  type="button"
                  onClick={() => setDescriptionExpanded((v) => !v)}
                  className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                >
                  {descriptionExpanded ? 'Show less' : '...more'}
                </button>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {activeStory.wisdomMeaning[language]}
              </p>
              {descriptionExpanded && (
                <div className="space-y-2 border-t border-slate-200/80 dark:border-slate-800 pt-2.5">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeStory.relationshipReflection[language]}
                  </p>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                    मंत्र वाचन: {activeStory.hindiMantraVoice}
                  </p>
                </div>
              )}

              {savedNote && (
                <p className="text-[11px] italic text-emerald-800 dark:text-emerald-300">
                  Your reflection: “{savedNote}”
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={reflectionDraft}
                  onChange={(e) => setReflectionDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      saveStoryReflection(activeStory.id);
                    }
                  }}
                  placeholder="Write a calm thought, prayer, or gratitude note…"
                  className="flex-1 min-w-0 rounded-full border border-[#DCE5DF] dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none min-h-[36px]"
                />
                <button
                  type="button"
                  onClick={() => saveStoryReflection(activeStory.id)}
                  className="rounded-full bg-slate-900 dark:bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 whitespace-nowrap min-h-[36px]"
                >
                  Save Thought
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: YouTube-Style Up Next Queue with Autoplay Toggle */}
        <aside
          aria-label="Up Next Sacred Videos"
          className={theaterMode ? 'space-y-3' : 'lg:col-span-5 xl:col-span-4 space-y-2.5'}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700 dark:text-slate-300">
              Up Next · {upNextStories.length} Clips
            </h3>
            <button
              type="button"
              data-testid="soul-autoplay-toggle"
              aria-pressed={autoplayNext}
              onClick={() => setAutoplayNext((a) => !a)}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                autoplayNext
                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  autoplayNext ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-slate-400'
                }`}
              />
              Autoplay {autoplayNext ? 'ON' : 'OFF'}
            </button>
          </div>

          <div
            data-testid="soul-up-next-queue"
            className={
              theaterMode
                ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5'
                : 'space-y-2 max-h-[560px] overflow-y-auto pr-1'
            }
          >
            {upNextStories.map((story) => {
              const isRegionMatch = story.region === selectedRegion;
              const isWatched = reactions.watchedIds.includes(story.id);
              return (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => selectVideoAndPlay(story, true)}
                  className="w-full flex items-start gap-2.5 rounded-xl p-1.5 text-left hover:bg-[#F1F5F3] dark:hover:bg-slate-900 transition-colors group"
                >
                  <div className="relative w-36 sm:w-40 aspect-video rounded-xl overflow-hidden bg-slate-900 shrink-0">
                    {!imgFailedMap[story.id] ? (
                      <img
                        src={story.coverImageUrl}
                        alt=""
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setImgFailedMap((prev) => ({ ...prev, [story.id]: true }))
                        }
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className={`h-full w-full bg-gradient-to-br ${story.accentGradient}`} />
                    )}
                    <span className="absolute inset-0 flex items-center justify-center bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-white">
                        <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                      </span>
                    </span>
                    <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-mono tabular-nums font-bold text-white">
                      {formatVideoTime(story.totalDurationSec)}
                    </span>
                    {isWatched && (
                      <span className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-400" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 py-0.5 space-y-1">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug group-hover:text-emerald-800 dark:group-hover:text-emerald-300">
                      {story.title[language]}
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      {story.traditionTag}
                    </p>
                    <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                      {isWatched ? 'Watched · ' : isRegionMatch ? 'For You · ' : ''}
                      {story.regionLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      {/* YouTube-Style Browse More Clips Grid (1-Tap Play Anywhere) */}
      <div className="pt-3 border-t border-[#E3EAE5] dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Browse Clips · Picked for {firstName}
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            Tap any thumbnail to play instantly
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {orderedStories.map((story) => {
            const isCurrent = story.id === activeStory.id;
            const isWatched = reactions.watchedIds.includes(story.id);
            const likes = reactions.heartCountsById[story.id] ?? 18;
            return (
              <button
                key={`grid-${story.id}`}
                type="button"
                onClick={() => selectVideoAndPlay(story, true)}
                className="group text-left space-y-2 focus:outline-none"
              >
                <div
                  className={`relative aspect-video w-full rounded-xl overflow-hidden bg-slate-900 transition-all ${
                    isCurrent
                      ? 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-white dark:ring-offset-[#0F0F0F]'
                      : 'border border-[#DCE5DF] dark:border-slate-800'
                  }`}
                >
                  {!imgFailedMap[story.id] ? (
                    <img
                      src={story.coverImageUrl}
                      alt={story.title[language]}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailedMap((prev) => ({ ...prev, [story.id]: true }))}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className={`h-full w-full bg-gradient-to-br ${story.accentGradient}`} />
                  )}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/35 transition-colors">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-white opacity-90 group-hover:opacity-100 group-hover:scale-110 transition-all">
                      {isCurrent && isPlaying ? (
                        <Pause className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      )}
                    </span>
                  </span>
                  {isCurrent && (
                    <span className="absolute top-2 left-2 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                      {isPlaying ? 'Playing' : 'Selected'}
                    </span>
                  )}
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-mono font-bold tabular-nums text-white">
                    {formatVideoTime(story.totalDurationSec)}
                  </span>
                  {isWatched && !isCurrent && (
                    <span className="absolute inset-x-0 bottom-0 h-1 bg-emerald-500/80" />
                  )}
                </div>

                <div className="flex items-start gap-2.5 px-0.5">
                  <div
                    className={`mt-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br ${story.accentGradient} text-white shrink-0`}
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug group-hover:text-emerald-700 dark:group-hover:text-emerald-400">
                      {story.title[language]}
                    </h4>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                      {story.traditionTag}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {story.regionLabel} · {likes} blessings
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Personalized Regional Mantra Synthesizer Widget */}
      {!compact && (
        <RegionalChantPlayerWidget
          currentUser={currentUser}
          selectedRegion={selectedRegion}
          variant="full"
        />
      )}
    </section>
  );
};
