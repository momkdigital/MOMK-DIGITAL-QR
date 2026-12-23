# Security Specification — Restro Desk

## Data Invariants
1. Every document inside `/restaurants/{ownerId}` and its subcollections can only be read, listed, created, updated, or deleted by the verified Google user whose `request.auth.uid == ownerId`.
2. Private staff PII (salaries, WhatsApp numbers, attendance, advances, GSTIN, bills, inventory) never enters `/publicMenus/{menuId}`.
3. `/publicMenus/{menuId}` allows unauthenticated single-document `get` (for table QR scans) while blocking `list` enumeration, and allows writes only when `request.auth.uid == menuId` and `email_verified == true`.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` and are at most 128 characters.
5. Every string field is bounded with `.size()`; every array is bounded with `.size() <= MAX`; every timestamp uses `request.time`.
6. No extra shadow fields are allowed (`keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).

## Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/restaurants/ownerA/staff/s1`.
2. Authenticated user B reading `/restaurants/ownerA/bills/b1`.
3. Authenticated user B listing `/restaurants/ownerA/kots`.
4. User A with `email_verified: false` updating `/restaurants/ownerA`.
5. User A creating a KOT with `ownerId: "userB"` (identity spoofing).
6. User A creating a dish with a shadow field `isAdmin: true`.
7. User A updating a bill with a negative `total` or invalid `paymentMode: "CRYPTO"`.
8. User A injecting a 2KB string into `ingredientId` or `dish.name`.
9. Unauthenticated guest attempting `list` on `/publicMenus`.
10. User B overwriting `/publicMenus/ownerA`.
11. User A publishing `/publicMenus/ownerA` with an extra private field `staff: [...]`.
12. User A forging `updatedAt` with a client-supplied past timestamp instead of `request.time`.
