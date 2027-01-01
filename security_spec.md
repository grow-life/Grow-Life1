# Grow-Life Firestore Security Specification (Phase 0 TDD)

## Master Source of Truth & Relationship Map
- **`/users/{userId}` (`UserCloudAccount`)** is the master parent workspace document for each authenticated user (`userId == request.auth.uid`). It stores zero PII.
- All user-owned subcollections (`/users/{userId}/private/{docId}`, `/users/{userId}/medicationReminders/{reminderId}`, `/users/{userId}/wellnessGoals/{goalId}`) use the **Master Gate** (`get()`/`existsAfter()` on `/users/{userId}`) to confirm ownership and active workspace status.
- **`/admins/{adminId}` (`AdminRole`)** is a server/console-managed RBAC table. Client writes are strictly denied. Bootstrapped admin access checks both `request.auth.token.email == 'yadavyogeshyadav331@gmail.com'` AND `request.auth.token.email_verified == true`.
- **`/test/connection`** is a read-only single-document connectivity probe (`allow get` only; no list, no write).

## Core Data Invariants
1. **Verified Identity:** Every client write requires `request.auth != null` and `request.auth.token.email_verified == true`.
2. **Ownership Integrity:** `ownerId` must equal `request.auth.uid` (and match path wildcard `{userId}`) on create and remain immutable on update.
3. **Zero PII Leakage:** `email` and `displayName` exist solely inside `/users/{userId}/private/{docId}` and are readable only by `isOwner(userId)` or `isAdmin()`.
4. **No Orphaned Subcollections:** Creating a preferences, medication reminder, or wellness goal document requires the parent `/users/{userId}` document to exist (or be atomically created via `existsAfter()`).
5. **Strict Schema & No Shadow Fields:** Every `create` validates exact required + allowed keys via `hasAll` + `hasOnly`, and every `update` runs the entity validator AND limits mutations via named action branches using `affectedKeys().hasOnly(...)`.
6. **Temporal Integrity:** `createdAt == request.time` on create; `createdAt == existing().createdAt` and `updatedAt == request.time` on update.
7. **Terminal State Locking:** `UserCloudAccount.status == 'archived'`, `MedicationReminderRecord.status == 'completed'`, and `WellnessGoalRecord.status == 'completed'` block subsequent non-admin updates.
8. **Path Poisoning Defense:** Single-document operations validate IDs with `^[a-zA-Z0-9_\-]+$` and length `<= 128`. `list` queries are only enabled on `medicationReminders` and `wellnessGoals` and strictly enforce `resource.data.ownerId == request.auth.uid`.

## The "Dirty Dozen" Adversarial Payloads
1. **Unverified Admin Email Spoof:** Auth token has `email: "yadavyogeshyadav331@gmail.com"`, `email_verified: false` reading another user's `/users/victim/private/preferences` → **PERMISSION_DENIED**.
2. **Cross-User Private PII Read:** User A tries `get(/users/userB/private/preferences)` → **PERMISSION_DENIED**.
3. **Self-Assigned Admin Escalation:** User A writes `/admins/userA` with `{ ownerId: "userA", role: "super_admin", createdAt: serverTimestamp() }` → **PERMISSION_DENIED**.
4. **Shadow Field Injection on Create:** User A creates `/users/userA` with extra ghost field `{ isVerified: true }` → **PERMISSION_DENIED**.
5. **Identity Spoofing (`ownerId` mismatch):** User A creates `/users/userA/medicationReminders/rem-1` with `{ ownerId: "userB", ... }` → **PERMISSION_DENIED**.
6. **Orphaned Subcollection Write:** User A creates `/users/userA/medicationReminders/rem-1` without parent `/users/userA` existing → **PERMISSION_DENIED**.
7. **ID Poisoning Attack:** User A writes `/users/userA/wellnessGoals/` with a 200-char ID or invalid characters (`goal$bad/id`) → **PERMISSION_DENIED**.
8. **Client-Forged Timestamp:** User A creates `/users/userA` with `createdAt: Timestamp.fromMillis(1000)` instead of `request.time` → **PERMISSION_DENIED**.
9. **Terminal State Bypass:** User A updates a `medicationReminders` doc whose existing `status` is `'completed'` back to `'active'` → **PERMISSION_DENIED**.
10. **Value Poisoning on Allowed Update Field:** User A updates `wellnessGoals.completedCount` to `-5` or `"99999"` (string) or a 1MB string in `notes` → **PERMISSION_DENIED**.
11. **Shadow Update / Immutable Field Tamper:** User A updates `/users/userA/private/preferences` trying to modify `ownerId` or `createdAt` or add `plan: "enterprise"` → **PERMISSION_DENIED**.
12. **Blanket Collection Listing:** User A attempts `list(/users)` or `list(/users/userB/medicationReminders)` without owner filter → **PERMISSION_DENIED**.
