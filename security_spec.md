# Security Specification — Архив Героев (D&D 5e Character Builder)

## 1. Data Invariants
1. Every document in `/characters/{characterId}` belongs to exactly one authenticated owner (`ownerId == request.auth.uid`) whose email is verified (`request.auth.token.email_verified == true`).
2. `id` in the document body must match `{characterId}` and satisfy `^[a-zA-Z0-9_\-]+$` (max 128 chars).
3. `ownerId` and `createdAt` are immutable after creation; `createdAt` must equal `request.time` on create, and `updatedAt` must equal `request.time` on both create and update.
4. No shadow/unknown fields are allowed on create (`hasOnly`) or update (`affectedKeys().hasOnly`).
5. Every string field is bounded by exact `maxLength`, every integer field is bounded by valid D&D 5e ranges, and every list field is bounded by max element count with element-type verification on index 0 when non-empty.
6. Collection `list` queries are explicitly enforced at the rule level (`resource.data.ownerId == request.auth.uid`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: `auth: null` reading or writing `/characters/char_1`.
2. **Spoofed ownerId on create**: `ownerId: "victim_uid"` while `auth.uid == "attacker_uid"`.
3. **Unverified email write**: `auth.token.email_verified == false` attempting to create a character.
4. **Shadow/ghost field on create**: valid character payload plus `isAdmin: true`.
5. **Shadow/ghost field on update**: updating `hpCurrent` plus injecting `verified: true`.
6. **ID mismatch / poisoning**: path `/characters/bad!id` or 200-char ID or `data.id != characterId`.
7. **Immutable field tamper**: updating `ownerId` or `createdAt` on an existing character.
8. **Client-forged timestamp**: `createdAt` or `updatedAt` set to a past/future timestamp instead of `request.time`.
9. **Value poisoning on level/hpMax**: `level: 999` or `hpMax: "lots"` on update.
10. **String exhaustion**: `backstory` length > 4000 characters or `name` length > 80 characters.
11. **Array exhaustion**: `inventory` with > 80 items or `skillProficiencies: [123]`.
12. **Cross-user list / get / delete**: authenticated user B running `get`, `list` without `ownerId == uid`, or `delete` on user A's character.
