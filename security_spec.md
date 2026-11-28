# RePlast Firestore Security Specification (Phase 0)

## 1. Data Invariants
- **Owner Isolation**: Every user profile (`/users/{userId}`) and all nested subcollections (`scans`, `projects`, `challenges`) are readable and writable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId`.
- **Parent Existence Gate**: Subcollection documents (`scans`, `projects`, `challenges`) cannot be created unless the parent `/users/{userId}` document exists (or is created in the same atomic batch via `existsAfter`).
- **Identity & Timestamp Integrity**: `uid` / `userId` must match `request.auth.uid` and the path `{userId}`. `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on create and update.
- **No Unbounded Payloads or Shadow Fields**: Every collection enforces strict `keys().hasAll(...)` and `keys().hasOnly(...)` checks on create, and `affectedKeys().hasOnly(...)` on update, alongside explicit string/list `.size()` caps.
- **No Unverified Accounts**: All operations require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Read (`GET /users/victimUid`)**: Authenticated user `attackerUid` attempts to read `victimUid`'s profile -> `PERMISSION_DENIED`.
2. **Cross-User Subcollection List (`LIST /users/victimUid/scans`)**: Authenticated user `attackerUid` queries `victimUid`'s scans -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Profile Create**: Creating `/users/userA` with an extra `isAdmin: true` field -> `PERMISSION_DENIED` (blocked by `hasOnly`).
4. **UID Spoofing on Scan Create**: User `userA` creates `/users/userA/scans/s1` with `userId: "userB"` -> `PERMISSION_DENIED`.
5. **Fake Client Timestamp on Create**: Creating a scan with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> `PERMISSION_DENIED` (`createdAt == request.time`).
6. **Immutable `createdAt` Tampering on Update**: Updating `/users/userA/projects/p1` while changing `createdAt` -> `PERMISSION_DENIED`.
7. **Terminal Challenge State Bypass**: Trying to un-complete or re-modify `/users/userA/challenges/c1` once `completed == true` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating `/users/userA/scans/` with a 200-character document ID or invalid characters (`../evil`) -> `PERMISSION_DENIED` (`isValidId`).
9. **Oversized Description / Payload Exhaustion**: Creating a `SavedProject` with a 5,000-char `description` -> `PERMISSION_DENIED` (`<= 1000`).
10. **Unbounded Array Injection**: Creating a `SavedProject` with 50 items in `materials` -> `PERMISSION_DENIED` (`<= 20`).
11. **Invalid Plastic Enum**: Creating a `ScanRecord` with `plasticType: "PLUTONIUM"` -> `PERMISSION_DENIED`.
12. **Unverified Email Access**: Authenticated user with `email_verified: false` attempting any write -> `PERMISSION_DENIED`.
