/**
 * Payload-First Security Test Suite Specification for Firestore Rules
 * Verifies that all Dirty Dozen adversarial payloads are rejected and valid operations pass.
 * Note: Intended for execution with @firebase/rules-unit-testing against a local Firestore emulator.
 */

export const DIRTY_DOZEN_PAYLOADS = [
  {
    name: '1. Unauthenticated leaderboard create',
    auth: null,
    operation: 'create',
    path: 'leaderboard/user1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email create',
    auth: { uid: 'user1', email: 'test@example.com', email_verified: false },
    operation: 'create',
    path: 'leaderboard/user1',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Path ID spoofing',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: 'leaderboard/bob',
    data: { ownerUid: 'bob', nickname: 'Bob' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. ownerUid field spoofing',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: 'leaderboard/alice',
    data: { ownerUid: 'bob', nickname: 'Alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow / ghost field injection (isAdmin: true)',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: 'leaderboard/alice',
    data: { ownerUid: 'alice', nickname: 'Alice', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Negative or overflow study seconds',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: 'leaderboard/alice',
    data: { totalStudySeconds: -100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Client timestamp forgery',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: 'leaderboard/alice',
    data: { updatedAt: '1970-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Immutable createdAt mutation',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: 'leaderboard/alice',
    data: { createdAt: 'request.time_fake' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Non-admin deleting another user leaderboard entry',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'delete',
    path: 'leaderboard/bob',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Self-privilege escalation into /admins',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: 'admins/alice',
    data: { grantedBy: 'alice' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized nickname (> 20 chars) / ID (> 128 chars)',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: 'leaderboard/alice',
    data: { ownerUid: 'alice', nickname: 'A'.repeat(50) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unverified admin email spoofing',
    auth: { uid: 'spoof', email: 'uehara.h.y.s.k@gmail.com', email_verified: false },
    operation: 'delete',
    path: 'leaderboard/bob',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. Non-admin writing /handwritingConfig/active',
    auth: { uid: 'alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: 'handwritingConfig/active',
    data: { spreadsheetId: 'fakeSpreadsheetId123', spreadsheetTitle: 'Fake' },
    expected: 'PERMISSION_DENIED',
  },
];
