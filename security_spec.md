# SPEAKUP AI Security Specification

## 1. Data Invariants
- All user data lives strictly under `/users/{userId}` and subcollections (`documents`, `sessions`, `dailyActivity`, `mistakes`, `plans`).
- No user can read, list, create, update, or delete any document belonging to another `userId`.
- Document IDs must match `^[a-zA-Z0-9_\\-]+$` and stay within 128 characters.
- Profile emails and personal learning history are PII isolated strictly to the authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
- Immutable fields (`uid`, `ownerId`, `createdAt`) cannot be altered after creation.
- Timestamps (`createdAt`, `updatedAt`) are strictly checked against `request.time`.
- All strings enforce explicit `.size()` caps; arrays enforce `.size()` bounds.

## 2. Dirty Dozen Negative Test Payloads
1. Unauthenticated read of `/users/alice` -> PERMISSION_DENIED
2. Bob reading `/users/alice/sessions/s1` -> PERMISSION_DENIED
3. Bob listing `/users/alice/documents` -> PERMISSION_DENIED
4. Alice creating `/users/alice` with `uid: "bob"` -> PERMISSION_DENIED
5. Alice updating `/users/alice` to inject shadow field `isAdmin: true` -> PERMISSION_DENIED
6. Alice creating `/users/alice/documents/{badId}` with 200-char ID containing spaces/slashes -> PERMISSION_DENIED
7. Alice creating `/users/alice/sessions/s1` with `durationSeconds: -50` or `englishScore: 150` -> PERMISSION_DENIED
8. Alice creating `/users/alice/sessions/s1` with fake `createdAt` timestamp not equal to `request.time` -> PERMISSION_DENIED
9. Alice modifying `ownerId` during update on `/users/alice/sessions/s1` -> PERMISSION_DENIED
10. Alice creating `/users/alice/dailyActivity/invalid-date` -> PERMISSION_DENIED
11. Unverified email token attempting write to `/users/alice/plans/p1` -> PERMISSION_DENIED
12. Alice storing a 50KB `title` string in `/users/alice/documents/d1` -> PERMISSION_DENIED
