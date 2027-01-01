import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { OperationType, db, handleFirestoreError } from '../firebase.ts';
import {
  isValidFirestoreId,
  sanitizeMedicationReminderPayload,
  sanitizeUserPreferencesPayload,
  sanitizeWellnessGoalPayload,
  type MedicationReminderPayload,
  type UserPreferencesPayload,
  type WellnessGoalPayload,
} from './firebaseValidation.ts';

export interface CloudMedicationReminder extends MedicationReminderPayload {
  id: string;
  ownerId: string;
}

export interface CloudWellnessGoal extends WellnessGoalPayload {
  id: string;
  ownerId: string;
}

export async function fetchCloudPreferences(
  uid: string,
): Promise<UserPreferencesPayload | null> {
  if (!isValidFirestoreId(uid)) return null;
  const path = `users/${uid}/private/preferences`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'preferences'));
    if (!snap.exists()) return null;
    return snap.data() as UserPreferencesPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserWorkspaceAndPreferences(
  user: User,
  preferences: UserPreferencesPayload,
): Promise<UserPreferencesPayload> {
  const uid = user.uid;
  if (!isValidFirestoreId(uid)) {
    throw new Error('Invalid Firebase user ID.');
  }
  const cleanPrefs = sanitizeUserPreferencesPayload(preferences);
  const workspacePath = `users/${uid}`;
  const prefsPath = `users/${uid}/private/preferences`;

  try {
    const workspaceRef = doc(db, 'users', uid);
    const prefsRef = doc(db, 'users', uid, 'private', 'preferences');
    const [workspaceSnap, prefsSnap] = await Promise.all([
      getDoc(workspaceRef),
      getDoc(prefsRef),
    ]);

    if (!workspaceSnap.exists() && !prefsSnap.exists()) {
      const batch = writeBatch(db);
      batch.set(workspaceRef, {
        ownerId: uid,
        status: 'active',
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(prefsRef, {
        ownerId: uid,
        ...cleanPrefs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return cleanPrefs;
    }

    if (!workspaceSnap.exists()) {
      await setDoc(workspaceRef, {
        ownerId: uid,
        status: 'active',
        schemaVersion: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (!prefsSnap.exists()) {
      await setDoc(prefsRef, {
        ownerId: uid,
        ...cleanPrefs,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return cleanPrefs;
    }

    const existing = prefsSnap.data() as Partial<UserPreferencesPayload>;
    const displayChanged =
      existing.language !== cleanPrefs.language ||
      existing.theme !== cleanPrefs.theme ||
      existing.fontVoice !== cleanPrefs.fontVoice ||
      existing.fontScale !== cleanPrefs.fontScale ||
      existing.elderMode !== cleanPrefs.elderMode ||
      existing.alertSoundMode !== cleanPrefs.alertSoundMode ||
      existing.welcomeTourSeen !== cleanPrefs.welcomeTourSeen;

    if (displayChanged) {
      await updateDoc(prefsRef, {
        language: cleanPrefs.language,
        theme: cleanPrefs.theme,
        fontVoice: cleanPrefs.fontVoice,
        fontScale: cleanPrefs.fontScale,
        elderMode: cleanPrefs.elderMode,
        alertSoundMode: cleanPrefs.alertSoundMode,
        welcomeTourSeen: cleanPrefs.welcomeTourSeen,
        updatedAt: serverTimestamp(),
      });
    }

    return cleanPrefs;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${workspacePath} | ${prefsPath}`);
  }
}

export async function fetchCloudMedicationReminders(
  uid: string,
): Promise<CloudMedicationReminder[]> {
  if (!isValidFirestoreId(uid)) return [];
  const path = `users/${uid}/medicationReminders`;
  try {
    const q = query(
      collection(db, 'users', uid, 'medicationReminders'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((item) => ({
      id: item.id,
      ...(item.data() as Omit<CloudMedicationReminder, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudMedicationReminder(
  uid: string,
  reminderId: string,
  input: MedicationReminderPayload,
): Promise<void> {
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(reminderId)) {
    throw new Error('Invalid medication reminder ID.');
  }
  const clean = sanitizeMedicationReminderPayload(input);
  const path = `users/${uid}/medicationReminders/${reminderId}`;
  try {
    const ref = doc(db, 'users', uid, 'medicationReminders', reminderId);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...clean,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await updateDoc(ref, {
      name: clean.name,
      dosage: clean.dosage,
      scheduleTime: clean.scheduleTime,
      frequency: clean.frequency,
      ...(clean.notes !== undefined ? { notes: clean.notes } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudMedicationReminder(
  uid: string,
  reminderId: string,
): Promise<void> {
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(reminderId)) {
    throw new Error('Invalid medication reminder ID.');
  }
  const path = `users/${uid}/medicationReminders/${reminderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'medicationReminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudWellnessGoals(
  uid: string,
): Promise<CloudWellnessGoal[]> {
  if (!isValidFirestoreId(uid)) return [];
  const path = `users/${uid}/wellnessGoals`;
  try {
    const q = query(
      collection(db, 'users', uid, 'wellnessGoals'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((item) => ({
      id: item.id,
      ...(item.data() as Omit<CloudWellnessGoal, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudWellnessGoal(
  uid: string,
  goalId: string,
  input: WellnessGoalPayload,
): Promise<void> {
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(goalId)) {
    throw new Error('Invalid wellness goal ID.');
  }
  const clean = sanitizeWellnessGoalPayload(input);
  const path = `users/${uid}/wellnessGoals/${goalId}`;
  try {
    const ref = doc(db, 'users', uid, 'wellnessGoals', goalId);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...clean,
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    await updateDoc(ref, {
      completedCount: clean.completedCount,
      status: clean.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
