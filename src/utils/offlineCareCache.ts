import type {
  EmergencyContact,
  OfflineCareSnapshot,
  OfflineCareUserSnapshot,
  UserProfile,
  VisitRecord,
} from '../types/grow-life.ts';
import type { AppLanguage } from './i18n.ts';

export const OFFLINE_CARE_CACHE_KEY = 'grow_life_offline_care_cache_v1';

export const DEFAULT_EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'emg-national-108',
    name: 'National Medical Emergency',
    relationshipOrRole: '24x7 Ambulance & ICU Dispatch',
    phone: '108',
    category: 'ambulance',
    notes: 'For chest pain, breathing distress, stroke signs, or trauma',
  },
  {
    id: 'emg-helpline-112',
    name: 'Unified Emergency Response',
    relationshipOrRole: 'National Helpline (Police · Fire · Medical)',
    phone: '112',
    category: 'ambulance',
  },
  {
    id: 'emg-grow-life-desk',
    name: 'Grow-Life 24x7 Care Desk',
    relationshipOrRole: 'Human Coordinator Helpline',
    phone: '+91-80-4568-9101',
    category: 'care_desk',
    notes: 'Backup dispatch, visit support & urgent doctor callback',
  },
  {
    id: 'emg-grow-life-grievance',
    name: 'Meenakshi Sundaram',
    relationshipOrRole: 'Clinical Grievance & Safety Officer',
    phone: '+91-80-4568-9900',
    category: 'care_desk',
  },
];

export interface EmergencyAgentSource {
  name: string;
  role: string;
  phone: string;
  shift?: string;
}

export function buildUserProfileSnapshot(
  user: UserProfile | null | undefined,
): OfflineCareUserSnapshot | null {
  if (!user) return null;
  return {
    id: user.id,
    growLifeUserId: user.growLifeUserId,
    name: user.name,
    phone: user.phone,
    role: user.role,
    address: user.address,
    coords: user.coords,
    staffId: user.staffId,
    familyMembers: user.familyMembers,
    preferredLanguage: user.preferredLanguage,
    walletBalanceInr: user.walletBalanceInr,
    subscription: user.subscription,
  };
}

export function buildEmergencyContactsList(options: {
  humanAgents?: EmergencyAgentSource[];
  customContacts?: EmergencyContact[];
  visits?: VisitRecord[];
  fallbackPhone?: string;
}): EmergencyContact[] {
  const { humanAgents = [], customContacts = [], visits = [], fallbackPhone } = options;
  const result: EmergencyContact[] = [];
  const seenPhones = new Set<string>();

  const pushUnique = (contact: EmergencyContact) => {
    const cleanPhone = contact.phone.replace(/[^\d+]/g, '');
    if (!cleanPhone || seenPhones.has(cleanPhone)) return;
    seenPhones.add(cleanPhone);
    result.push(contact);
  };

  for (const c of customContacts) {
    pushUnique({ ...c, isCustom: true });
  }

  for (const d of DEFAULT_EMERGENCY_CONTACTS) {
    pushUnique(d);
  }

  for (let i = 0; i < humanAgents.length; i++) {
    const agent = humanAgents[i];
    pushUnique({
      id: `emg-agent-${i}-${agent.phone.replace(/[^\d]/g, '')}`,
      name: agent.name,
      relationshipOrRole: agent.role,
      phone: agent.phone,
      category: 'care_desk',
      notes: agent.shift ? `Shift: ${agent.shift}` : undefined,
    });
  }

  if (fallbackPhone) {
    pushUnique({
      id: 'emg-care-fallback',
      name: 'Grow-Life Care Coordinator',
      relationshipOrRole: 'Direct Helpline',
      phone: fallbackPhone,
      category: 'care_desk',
    });
  }

  const recentClinicianVisit = visits.find(
    (v) => v.status !== 'cancelled' && v.staffName,
  );
  if (recentClinicianVisit && !seenPhones.has('+918045689101')) {
    pushUnique({
      id: `emg-clinician-${recentClinicianVisit.staffId}`,
      name: recentClinicianVisit.staffName,
      relationshipOrRole: `${recentClinicianVisit.staffRole} (Via Care Desk)`,
      phone: '+91-80-4568-9101',
      category: 'doctor',
    });
  }

  return result;
}

function createEmptySnapshot(): OfflineCareSnapshot {
  return {
    version: 1,
    userProfileSnapshot: null,
    visits: [],
    medications: [],
    medicationLogs: [],
    emergencyContacts: [...DEFAULT_EMERGENCY_CONTACTS],
    customEmergencyContacts: [],
    updatedAt: null,
  };
}

export function loadOfflineCareSnapshot(): OfflineCareSnapshot {
  if (typeof window === 'undefined') {
    return createEmptySnapshot();
  }
  try {
    const raw = window.localStorage.getItem(OFFLINE_CARE_CACHE_KEY);
    if (!raw) {
      return createEmptySnapshot();
    }
    const parsed = JSON.parse(raw) as Partial<OfflineCareSnapshot>;
    const customEmergencyContacts = Array.isArray(parsed.customEmergencyContacts)
      ? parsed.customEmergencyContacts.filter(
          (c): c is EmergencyContact =>
            Boolean(c && typeof c.name === 'string' && typeof c.phone === 'string'),
        )
      : [];
    const emergencyContacts =
      Array.isArray(parsed.emergencyContacts) && parsed.emergencyContacts.length > 0
        ? parsed.emergencyContacts
        : buildEmergencyContactsList({ customContacts: customEmergencyContacts });

    return {
      version: 1,
      userProfileSnapshot: parsed.userProfileSnapshot ?? null,
      visits: Array.isArray(parsed.visits) ? parsed.visits : [],
      medications: Array.isArray(parsed.medications) ? parsed.medications : [],
      medicationLogs: Array.isArray(parsed.medicationLogs) ? parsed.medicationLogs : [],
      emergencyContacts,
      customEmergencyContacts,
      updatedAt:
        typeof parsed.updatedAt === 'string' &&
        !Number.isNaN(new Date(parsed.updatedAt).getTime())
          ? parsed.updatedAt
          : null,
    };
  } catch {
    return createEmptySnapshot();
  }
}

export function saveOfflineCareSnapshot(
  patch: Partial<Omit<OfflineCareSnapshot, 'version'>>,
): OfflineCareSnapshot {
  const current = loadOfflineCareSnapshot();
  const nextUpdatedAt = patch.updatedAt ?? new Date().toISOString();
  const nextCustomContacts =
    patch.customEmergencyContacts ?? current.customEmergencyContacts;
  const next: OfflineCareSnapshot = {
    version: 1,
    userProfileSnapshot:
      patch.userProfileSnapshot !== undefined
        ? patch.userProfileSnapshot
        : current.userProfileSnapshot,
    visits: patch.visits !== undefined ? patch.visits.slice(0, 40) : current.visits,
    medications:
      patch.medications !== undefined ? patch.medications : current.medications,
    medicationLogs:
      patch.medicationLogs !== undefined
        ? patch.medicationLogs.slice(0, 120)
        : current.medicationLogs,
    emergencyContacts:
      patch.emergencyContacts !== undefined
        ? patch.emergencyContacts
        : buildEmergencyContactsList({ customContacts: nextCustomContacts }),
    customEmergencyContacts: nextCustomContacts,
    updatedAt: nextUpdatedAt,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(OFFLINE_CARE_CACHE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota restrictions
    }
  }
  return next;
}

export function addCustomEmergencyContactToCache(contact: {
  name: string;
  relationshipOrRole: string;
  phone: string;
  category?: EmergencyContact['category'];
  notes?: string;
}): OfflineCareSnapshot {
  const current = loadOfflineCareSnapshot();
  const newItem: EmergencyContact = {
    id: `emg-custom-${Date.now().toString(36)}`,
    name: contact.name.trim(),
    relationshipOrRole: contact.relationshipOrRole.trim() || 'Family Contact',
    phone: contact.phone.trim(),
    category: contact.category || 'family',
    notes: contact.notes?.trim() || undefined,
    isCustom: true,
  };
  const nextCustom = [newItem, ...current.customEmergencyContacts].slice(0, 10);
  return saveOfflineCareSnapshot({
    customEmergencyContacts: nextCustom,
    emergencyContacts: buildEmergencyContactsList({
      customContacts: nextCustom,
      visits: current.visits,
    }),
    updatedAt: current.updatedAt || new Date().toISOString(),
  });
}

export function removeCustomEmergencyContactFromCache(contactId: string): OfflineCareSnapshot {
  const current = loadOfflineCareSnapshot();
  const nextCustom = current.customEmergencyContacts.filter((c) => c.id !== contactId);
  return saveOfflineCareSnapshot({
    customEmergencyContacts: nextCustom,
    emergencyContacts: buildEmergencyContactsList({
      customContacts: nextCustom,
      visits: current.visits,
    }),
    updatedAt: current.updatedAt || new Date().toISOString(),
  });
}

export function clearPersonalOfflineCareCache(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OFFLINE_CARE_CACHE_KEY);
    window.localStorage.removeItem('grow_life_last_synced_at');
  } catch {
    // Ignore storage removal errors
  }
}

export function formatOfflineAgeSegment(
  updatedAt: string | null | undefined,
  nowMs: number = Date.now(),
  language: AppLanguage = 'English',
): string {
  if (!updatedAt) {
    if (language === 'Hindi') return 'अभी सहेजा गया';
    if (language === 'Haryanvi') return 'इब सहेज्या';
    return 'Saved on device';
  }
  const parsedMs = new Date(updatedAt).getTime();
  if (Number.isNaN(parsedMs)) {
    return 'Saved on device';
  }
  const diffSec = Math.max(0, Math.floor((nowMs - parsedMs) / 1000));
  if (diffSec < 60) {
    if (language === 'Hindi') return 'अभी अपडेट हुआ';
    if (language === 'Haryanvi') return 'इब अपडेट होया';
    return 'Updated just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    if (language === 'Hindi') return `${diffMin} मिनट पहले अपडेट`;
    if (language === 'Haryanvi') return `${diffMin} मिंट पहलां अपडेट`;
    return `Updated ${diffMin}m ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    if (language === 'Hindi') return `${diffHr} घंटे पहले अपडेट`;
    if (language === 'Haryanvi') return `${diffHr} घंटे पहलां अपडेट`;
    return `Updated ${diffHr}h ago`;
  }
  const diffDays = Math.floor(diffHr / 24);
  if (language === 'Hindi') return `${diffDays} दिन पहले अपडेट`;
  if (language === 'Haryanvi') return `${diffDays} दिन पहलां अपडेट`;
  return `Updated ${diffDays}d ago`;
}

export function formatOfflineUpdatedNote(
  updatedAt: string | null | undefined,
  nowMs: number = Date.now(),
  language: AppLanguage = 'English',
): string {
  const prefix =
    language === 'Hindi'
      ? 'ऑफ़लाइन सहेजा गया'
      : language === 'Haryanvi'
        ? 'ऑफ़लाइन सहेज्या'
        : 'Saved offline';
  const ageSegment = formatOfflineAgeSegment(updatedAt, nowMs, language);
  return `${prefix} · ${ageSegment}`;
}
