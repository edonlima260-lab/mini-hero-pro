/**
 * Security TDD specification for Mini Hero Pro Firestore Rules (Phase 0).
 * Verifies all 12 "Dirty Dozen" adversarial payloads documented in security_spec.md
 * against the Eight Pillars of Hardened Firestore Rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: { uid: string | null; email?: string; email_verified?: boolean };
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated PII Read',
    actor: { uid: null },
    operation: 'get',
    path: '/users/uid_alice',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isVerifiedOwner(userId) requires request.auth != null',
  },
  {
    id: 2,
    name: 'Cross-User PII Read (PII Blanket Test)',
    actor: { uid: 'uid_bob', email: 'bob@example.com', email_verified: true },
    operation: 'get',
    path: '/users/uid_alice',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'request.auth.uid == userId strict PII isolation',
  },
  {
    id: 3,
    name: 'Unverified Email Write Spoof',
    actor: { uid: 'uid_alice', email: 'alice@example.com', email_verified: false },
    operation: 'create',
    path: '/users/uid_alice',
    payload: {
      uid: 'uid_alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      photoURL: '',
      playerId: 'MHP-AB12CD',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'request.auth.token.email_verified == true mandate',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on User Create',
    actor: { uid: 'uid_alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/uid_alice',
    payload: {
      uid: 'uid_alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      photoURL: '',
      playerId: 'MHP-AB12CD',
      isAdmin: true,
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.keys().hasOnly(...) in isValidUserAccount',
  },
  {
    id: 5,
    name: 'Identity Spoofing on CloudSave',
    actor: { uid: 'uid_alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/uid_alice/cloudSave/primary',
    payload: {
      ownerUid: 'uid_bob',
      playerId: 'MHP-AB12CD',
      nick: 'Alice',
      schemaVersion: 1,
      loadout: {},
      inventory: {},
      partnershipPass: {},
      friends: [],
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.ownerUid == request.auth.uid in isValidCloudSave',
  },
  {
    id: 6,
    name: 'Orphaned Subcollection Write (Master Gate)',
    actor: { uid: 'uid_charlie', email: 'charlie@example.com', email_verified: true },
    operation: 'create',
    path: '/users/uid_charlie/cloudSave/primary',
    payload: {
      ownerUid: 'uid_charlie',
      playerId: 'MHP-CH1234',
      nick: 'Charlie',
      schemaVersion: 1,
      loadout: {},
      inventory: {},
      partnershipPass: {},
      friends: [],
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'hasParentUser(userId) exists() Master Gate check',
  },
  {
    id: 7,
    name: 'Client-Forged Timestamp',
    actor: { uid: 'uid_alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/uid_alice',
    payload: {
      uid: 'uid_alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      photoURL: '',
      playerId: 'MHP-AB12CD',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time && incoming().updatedAt == request.time',
  },
  {
    id: 8,
    name: 'Immutable createdAt Tampering on Update',
    actor: { uid: 'uid_alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: '/users/uid_alice/cloudSave/primary',
    payload: { createdAt: '2021-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == existing().createdAt && affectedKeys().hasOnly(...)',
  },
  {
    id: 9,
    name: 'Path Variable ID Poisoning',
    actor: { uid: 'uid_alice', email: 'alice@example.com', email_verified: true },
    operation: 'create',
    path: '/users/uid_alice/matches/bad$id!payload',
    payload: { ownerUid: 'uid_alice' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(matchId) regex guard',
  },
  {
    id: 10,
    name: 'Friends Array Exhaustion (>50 entries)',
    actor: { uid: 'uid_alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: '/users/uid_alice/cloudSave/primary',
    payload: { friends: Array.from({ length: 51 }, (_, i) => ({ id: `f_${i}` })) },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'data.friends is list && data.friends.size() <= 50',
  },
  {
    id: 11,
    name: 'Match History Update Tampering',
    actor: { uid: 'uid_alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: '/users/uid_alice/matches/match_001',
    payload: { kills: 99 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'allow update: if false; immutable match records',
  },
  {
    id: 12,
    name: 'Leaderboard Value Poisoning & Shadow PII Injection',
    actor: { uid: 'uid_alice', email: 'alice@example.com', email_verified: true },
    operation: 'update',
    path: '/leaderboard/uid_alice',
    payload: { rankedPoints: '999999', email: 'alice@example.com' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidLeaderboardEntry(incoming(), userId) type + key allowlist',
  },
];
