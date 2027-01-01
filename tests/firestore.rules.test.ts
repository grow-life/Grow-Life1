import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALLOWED_FONT_SCALES,
  ALLOWED_FONT_VOICES,
  ALLOWED_LANGUAGES,
  isValidFirestoreId,
  sanitizeMedicationReminderPayload,
  sanitizeUserPreferencesPayload,
  sanitizeWellnessGoalPayload,
} from '../src/utils/firebaseValidation.ts';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');

const rules = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
  entities: Record<string, { properties: Record<string, { enum?: string[] }> }>;
  firestore: Record<string, unknown>;
};
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
  projectId: string;
  firestoreDatabaseId: string;
};

describe('Firebase configuration & blueprint synchronicity', () => {
  it('configures an explicit non-default Firestore database ID', () => {
    expect(firebaseConfig.projectId).toBeTruthy();
    expect(firebaseConfig.firestoreDatabaseId).toBeTruthy();
    expect(firebaseConfig.firestoreDatabaseId).not.toBe('(default)');
  });

  it('defines a match block in firestore.rules for every collection in firebase-blueprint.json', () => {
    const requiredSegments = [
      'match /admins/{adminId}',
      'match /test/{testId}',
      'match /users/{userId}',
      'match /private/{docId}',
      'match /medicationReminders/{reminderId}',
      'match /wellnessGoals/{goalId}',
    ];
    for (const seg of requiredSegments) {
      expect(rules).toContain(seg);
    }
    expect(Object.keys(blueprint.firestore).length).toBeGreaterThanOrEqual(6);
  });

  it('keeps language, fontVoice, and fontScale enums synced between blueprint, rules, and client', () => {
    const prefsProps = blueprint.entities.UserPrivatePreferences.properties;
    expect(prefsProps.language.enum).toEqual([...ALLOWED_LANGUAGES]);
    expect(prefsProps.fontVoice.enum).toEqual([...ALLOWED_FONT_VOICES]);
    expect(prefsProps.fontScale.enum).toEqual([...ALLOWED_FONT_SCALES]);
    expect(rules).toContain("['English', 'Hindi', 'Haryanvi']");
    expect(rules).toContain("['signature', 'editorial', 'crisp']");
    expect(rules).toContain("['standard', 'comfortable']");
  });
});

describe('Firestore security rules Eight Pillars & Dirty Dozen guards', () => {
  it('starts with default-deny catch-all rule', () => {
    expect(rules).toContain('match /{document=**}');
    expect(rules).toContain('allow read, write: if false;');
  });

  it('blocks unverified admin email spoofing (requires email_verified == true)', () => {
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain(
      "isVerifiedUser() && request.auth.token.email == 'yadavyogeshyadav331@gmail.com'",
    );
  });

  it('forbids client writes to /admins and isolates PII in /users/{userId}/private', () => {
    expect(rules).toMatch(/match \/admins\/\{adminId\}[\s\S]*?allow create, update, delete: if false;/);
    expect(rules).toMatch(/match \/private\/\{docId\}[\s\S]*?allow list: if false;/);
    expect(rules).not.toContain('allow read: if isSignedIn();');
  });

  it('enforces validation helpers, hasAll/hasOnly, affectedKeys, server timestamps, and terminal state locking', () => {
    expect(rules).toContain('isValidUserAccount(incoming()');
    expect(rules).toContain('isValidUserPreferences(incoming()');
    expect(rules).toContain('isValidMedicationReminder(incoming()');
    expect(rules).toContain('isValidWellnessGoal(incoming()');
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain('incoming().updatedAt == request.time');
    expect(rules).toContain('incoming().createdAt == existing().createdAt');
    expect(rules).toContain('incoming().ownerId == existing().ownerId');
    expect(rules).toContain("existing().status != 'archived'");
    expect(rules).toContain("existing().status != 'completed'");
    expect(rules).toContain('affectedKeys().hasOnly(');
    expect(rules).toContain('hasActiveWorkspace(userId)');
  });

  it('rejects insecure list queries by enforcing resource/existing ownerId checks', () => {
    expect(rules).toMatch(
      /match \/medicationReminders\/\{reminderId\}[\s\S]*?allow list: if isSignedIn\(\) &&[\s\S]*?request\.auth\.uid == userId && existing\(\)\.ownerId == request\.auth\.uid/,
    );
    expect(rules).toMatch(
      /match \/wellnessGoals\/\{goalId\}[\s\S]*?allow list: if isSignedIn\(\) &&[\s\S]*?request\.auth\.uid == userId && existing\(\)\.ownerId == request\.auth\.uid/,
    );
  });

  it('rejects Dirty Dozen payloads in client-side blueprint validators', () => {
    // ID poisoning
    expect(isValidFirestoreId('goal$bad/id')).toBe(false);
    expect(isValidFirestoreId('a'.repeat(129))).toBe(false);
    expect(isValidFirestoreId('valid_goal-01')).toBe(true);

    // Invalid email on preferences
    expect(() =>
      sanitizeUserPreferencesPayload({
        displayName: 'User',
        email: 'not-an-email',
        language: 'English',
        theme: 'light',
        fontVoice: 'signature',
        fontScale: 'standard',
        elderMode: false,
        alertSoundMode: 'all',
        welcomeTourSeen: true,
      }),
    ).toThrow();

    // Invalid medication scheduleTime / notes clamp
    expect(() =>
      sanitizeMedicationReminderPayload({
        name: 'Vitamin D3',
        dosage: '1 tab',
        scheduleTime: '25:99',
        frequency: 'once_daily',
        status: 'active',
      }),
    ).toThrow();

    const clamped = sanitizeMedicationReminderPayload({
      name: 'Vitamin D3',
      dosage: '1 tab',
      scheduleTime: '08:30',
      frequency: 'once_daily',
      status: 'active',
      notes: 'x'.repeat(500),
    });
    expect(clamped.notes?.length).toBe(240);

    // Value poisoning on wellness goal counts
    expect(() =>
      sanitizeWellnessGoalPayload({
        title: 'Walk',
        category: 'walking',
        targetCount: 0,
        completedCount: 1,
        status: 'active',
      }),
    ).toThrow();
    expect(() =>
      sanitizeWellnessGoalPayload({
        title: 'Walk',
        category: 'walking',
        targetCount: 10,
        completedCount: -5,
        status: 'active',
      }),
    ).toThrow();
  });
});
