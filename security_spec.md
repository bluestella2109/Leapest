# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Leaderboard Ownership & Identity**: A `leaderboard/{entryId}` document can only be created when `entryId == request.auth.uid`, `ownerUid == request.auth.uid`, and `request.auth.token.email_verified == true`. No user can create or overwrite another user's ranking entry.
2. **No PII Exposure**: `leaderboard` documents never store email addresses, phone numbers, or sensitive user credentials—only public study metrics and a 1–20 char display nickname.
3. **Strict Bounds & Types**: `totalStudySeconds` (`0..100000000`), `todayStudySeconds` (`0..864000`), `wordsLearned` (`0..1000000`), `streakDays` (`0..3650`), and `quizBestScore` (`0..1000000`) must be integers within bounds. `status` must be in `['studying', 'online', 'offline']`.
4. **Immutable Temporal & Ownership Fields**: `ownerUid` and `createdAt` cannot be modified on update. Both `createdAt` (on create) and `updatedAt` (on create/update) must equal `request.time`.
5. **Admin Governance**: Only verified bootstrapped admin (`uehara.h.y.s.k@gmail.com` with `email_verified == true`) or verified UIDs in `/admins/{uid}` may delete or moderate arbitrary `/leaderboard/{entryId}` records or write `/systemConfig/global`. Only the bootstrapped admin can grant/revoke `/admins/{adminUid}`.
6. **Handwriting Spreadsheet Pointer Integrity**: Only verified admins (`isAdmin()`) may create, update, or delete `/handwritingConfig/active`. Public `get` exposes only non-PII spreadsheet pointer metadata (`spreadsheetId`, `spreadsheetTitle`, counts, revision, timestamp); `list` is forbidden.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Create `/leaderboard/user1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Create `/leaderboard/user1` with `email_verified = false` -> `PERMISSION_DENIED`.
3. **Identity Spoofing (Path Mismatch)**: User `alice` creates `/leaderboard/bob` with `ownerUid = 'bob'` -> `PERMISSION_DENIED`.
4. **Identity Spoofing (Field Mismatch)**: User `alice` creates `/leaderboard/alice` with `ownerUid = 'bob'` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: User `alice` creates `/leaderboard/alice` with extra `isAdmin: true` field -> `PERMISSION_DENIED`.
6. **Negative / Overflow Metric Poisoning**: User `alice` updates `totalStudySeconds: -50` or `999999999999` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User `alice` sends a client timestamp `updatedAt: Timestamp.fromMillis(0)` instead of `request.time` -> `PERMISSION_DENIED`.
8. **Immutable Field Mutation**: User `alice` tries to change `createdAt` or `ownerUid` in an update -> `PERMISSION_DENIED`.
9. **Unauthorized Peer Deletion**: Non-admin user `alice` tries to delete `/leaderboard/bob` -> `PERMISSION_DENIED`.
10. **Self-Privilege Escalation**: Non-admin user `alice` tries to create `/admins/alice` -> `PERMISSION_DENIED`.
11. **Oversized String / Path ID Poisoning**: User creates `/leaderboard/aaa...150chars` or 50-char nickname -> `PERMISSION_DENIED`.
12. **Email Spoofing Without Verification**: User with `email = 'uehara.h.y.s.k@gmail.com'` and `email_verified = false` tries to delete `/leaderboard/bob` -> `PERMISSION_DENIED`.
