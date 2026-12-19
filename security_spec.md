# Homework Alert — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **User Profile Isolation (`/users/{userId}`)**: A user can only read, create, update, or delete their own profile document (`request.auth.uid == userId`). Collection listing on `/users` is denied to prevent PII enumeration.
2. **Homework Ownership (`/homeworks/{homeworkId}`)**: Every homework document must carry `ownerId == request.auth.uid` on creation and can never transfer ownership on update. `get`, `list`, `update`, and `delete` strictly require `resource.data.ownerId == request.auth.uid`.
3. **Attachment Master Gate (`/homeworks/{homeworkId}/attachments/{attachmentId}`)**: Every attachment metadata document can only be read, listed, created, updated, or deleted if the parent `/homeworks/{homeworkId}` document exists and its `ownerId == request.auth.uid`, and `attachment.ownerId == request.auth.uid` and `attachment.homeworkId == homeworkId`.
4. **Strict Keys & Types**: No unknown shadow fields allowed (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update). Every string enforces `.size()` bounds. Numeric ranges (`taskCount: 1..500`, `completedTaskCount: 0..taskCount`, `reminderMinutesBefore: 0..10080`, `fileSizeBytes: 0..500000000`) are strictly enforced.
5. **Temporal Integrity**: `createdAt`, `updatedAt`, and `uploadedAt` must match `request.time`. `createdAt`, `uploadedAt`, `ownerId`, `uid`, and `homeworkId` are immutable after creation.
6. **Verified Identity**: All write operations require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Read (`GET /users/victimUid`)**: Authenticated as `attackerUid` reading another user's email/profile -> DENIED.
2. **User List Scraping (`LIST /users`)**: Authenticated user attempts to list all user profiles -> DENIED.
3. **Owner Spoofing on Create (`POST /homeworks/hw1`)**: `{ ownerId: "victimUid", ... }` signed in as `attackerUid` -> DENIED.
4. **Cross-User List Bypass (`LIST /homeworks`)**: Unfiltered query without `where('ownerId', '==', auth.uid)` -> DENIED.
5. **Shadow Field Injection (`POST /homeworks/hw1`)**: Includes undocumented `isAdmin: true` or `verified: true` -> DENIED.
6. **ID Poisoning (`POST /homeworks/<200-char-junk-$#%>`)**: Fails `isValidId()` -> DENIED.
7. **Ownership Transfer on Update (`PATCH /homeworks/hw1`)**: Attempts to mutate `ownerId` or `createdAt` -> DENIED.
8. **Value Poisoning on Update (`PATCH /homeworks/hw1`)**: Sends `title` > 160 chars or `taskCount: -5` or `completedTaskCount > taskCount` -> DENIED.
9. **Timestamp Forgery (`POST /homeworks/hw1`)**: Supplies backdated client timestamp instead of `request.time` -> DENIED.
10. **Orphaned / Foreign Attachment (`POST /homeworks/victimHw/attachments/att1`)**: Attempts to attach file metadata to another user's homework -> DENIED by Master Gate `get()`.
11. **Unverified Email Write (`POST /homeworks/hw1`)**: Token has `email_verified: false` -> DENIED.
12. **JavaScript URL Injection (`POST /homeworks/hw1/attachments/att1`)**: Sends `referenceUrl: "javascript:alert(1)"` -> DENIED by URL regex guard.

## 3. Verification Matrix
All 12 adversarial payloads are blocked directly by `firestore.rules` boolean expressions and validated via `@firebase/eslint-plugin-security-rules`.
