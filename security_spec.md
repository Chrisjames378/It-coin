# Security Specification — IT Coin Protocol

## Data Invariants
1. A user profile at `/users/{userId}` can only be read or modified by `userId` (verified email) or a verified admin.
2. User account state at `/users/{userId}/state/account` enforces `ownerId == userId` and strictly bounded numeric/map/array fields.
3. Limit orders at `/users/{userId}/limitOrders/{orderId}` enforce `ownerId == userId`, positive `amount` / `limitPrice` / `reservedValue`, valid enum `mode` and `status`, immutable `createdAt`/`orderId`/`ownerId`/`symbol`/`mode`, and terminal state locking once `status` becomes `filled` or `cancelled`.
4. Token listings at `/coins/{symbol}` are readable by anyone, creatable only by verified signed-in users with `creatorId == request.auth.uid`, and modifiable/deletable only by verified admins.
5. Protocol treasury at `/treasury/protocol` is strictly restricted to verified admins (`email_verified == true` and bootstrapped admin email or `/admins/{uid}` entry). Unauthenticated or standard users cannot read fee balances or mutate fees.
6. Self-assigned admin escalation is blocked: only verified admins can create or modify `/admins/{adminUid}`.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/treasury/protocol` -> PERMISSION_DENIED
2. Standard user read/write of `/treasury/protocol` -> PERMISSION_DENIED
3. Spoofed admin email with `email_verified: false` reading `/treasury/protocol` -> PERMISSION_DENIED
4. User A reading `/users/userB/state/account` -> PERMISSION_DENIED
5. User A creating `/users/userA/limitOrders/o1` with `ownerId: "userB"` -> PERMISSION_DENIED
6. Shadow field `isAdmin: true` injected on `/users/userA` create -> PERMISSION_DENIED
7. Re-opening a `filled` limit order back to `open` -> PERMISSION_DENIED
8. Client-forged `createdAt` timestamp not equal to `request.time` -> PERMISSION_DENIED
9. Invalid 500-char symbol ID in `/coins/{symbol}` -> PERMISSION_DENIED
10. Negative `userUSD` or `amount` in `/users/userA/state/account` or limit order -> PERMISSION_DENIED
11. Unbounded `ownedNftIds` array with 100 items -> PERMISSION_DENIED
12. Standard user writing `/admins/{selfUid}` to self-assign admin -> PERMISSION_DENIED
