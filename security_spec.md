# Security Specification — Mini Hero Pro Firestore Rules

## 1. Data Invariants
1. **PII Isolation**: `/users/{userId}` holds user PII (`email`, `displayName`, `photoURL`) and is strictly readable and writable ONLY by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). `allow list` is permanently denied on `/users`.
2. **Master Gate Relational Sync**: All subcollections under `/users/{userId}` (`/cloudSave/{slotId}` and `/matches/{matchId}`) require the parent `/users/{userId}` document to exist via `exists()` on single-document operations, and require `ownerUid == userId == request.auth.uid`.
3. **Immutable Identity & Timestamps**: `uid`, `ownerUid`, and `createdAt` cannot be modified after creation. `createdAt` (on create) and `updatedAt` (on create/update) must strictly equal `request.time`.
4. **Strict Key Allowlists (Anti-Shadow-Fields)**: Every `create` requires `hasAll` + `hasOnly`, and every `update` uses action-based `affectedKeys().hasOnly(...)` wrapped by `isValid[Entity](incoming())`.
5. **Immutable Match Records**: Completed match history documents in `/users/{userId}/matches/{matchId}` cannot be updated after creation (`allow update: if false;`), preventing stat tampering.
6. **Public Leaderboard Non-PII Boundary**: `/leaderboard/{userId}` contains zero PII (`email`, `phone`, `address` forbidden) and requires `isPublic == true`. Only the verified owner can create/update/delete their own entry.
7. **Secure List Queries**: `allow list` on `/users/{userId}/matches` evaluates `resource.data.ownerUid == request.auth.uid`; `allow list` on `/leaderboard` evaluates `resource.data.isPublic == true`. Neither performs `get()` or `exists()`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated PII Read**: Unauthenticated `GET /users/uid_alice` -> DENIED.
2. **Cross-User PII Read (PII Blanket Test)**: Authenticated Bob (`uid_bob`) `GET /users/uid_alice` -> DENIED.
3. **Unverified Email Spoof Write**: Authenticated Alice with `email_verified: false` `CREATE /users/uid_alice` -> DENIED.
4. **Shadow Field Injection on Create**: Verified Alice `CREATE /users/uid_alice` with extra ghost field `isAdmin: true` -> DENIED (`hasOnly` rejection).
5. **Identity Spoofing on CloudSave**: Verified Alice `CREATE /users/uid_alice/cloudSave/primary` with `ownerUid: "uid_bob"` -> DENIED.
6. **Orphaned Subcollection Write (Master Gate)**: Verified Charlie (who has no `/users/uid_charlie` doc) `CREATE /users/uid_charlie/cloudSave/primary` -> DENIED (`exists` parent check).
7. **Timestamp Forgery**: Verified Alice `CREATE /users/uid_alice` with client-forged `createdAt: "2020-01-01T00:00:00Z"` (`!= request.time`) -> DENIED.
8. **Immutable Field Tampering**: Verified Alice `UPDATE /users/uid_alice/cloudSave/primary` attempting to alter `createdAt` or `ownerUid` -> DENIED.
9. **ID Poisoning Attack**: Verified Alice `CREATE /users/uid_alice/matches/../../../evil!id` (invalid chars or >128 chars) -> DENIED (`isValidId` regex guard).
10. **Array Exhaustion (Denial of Wallet)**: Verified Alice `UPDATE /users/uid_alice/cloudSave/primary` with `friends` array of 51 items -> DENIED (`friends.size() <= 50`).
11. **Match History Tampering (Terminal Lock)**: Verified Alice `UPDATE /users/uid_alice/matches/match_001` changing `kills` from `2` to `99` -> DENIED (`allow update: if false`).
12. **Leaderboard Value Poisoning & Shadow Update**: Verified Alice `UPDATE /leaderboard/uid_alice` with `rankedPoints: "999999"` (string instead of int) or extra `email` field -> DENIED (`isValidLeaderboardEntry`).
