# Security Specification — Sổ Kế Toán

## 1. Data Invariants
1. **Identity Integrity**: Every document created by a user must record `createdBy == request.auth.uid` (or `updatedBy == request.auth.uid` for weekly plans) and require `request.auth.token.email_verified == true`.
2. **Role Isolation & Anti-Escalation**: Only the verified bootstrapped admin (`trungkienkdt@gmail.com`) or an existing active admin in `/users/{uid}` can assign `admin`/`member` roles, manage `/members`, or modify `/taskTemplates`. Self-registered Google users default to `role: 'viewer'` and cannot modify `role` or `active`.
3. **Referential Integrity**: Every `/contracts`, `/invoices`, `/tasks`, and `/taxRecords` record must reference an existing `/clients/{clientId}` document on create.
4. **PII Isolation**: `/users/{userId}` (containing `email`) is readable only by the owner (`userId == request.auth.uid`) or an active `admin`.
5. **Temporal Integrity**: `createdAt` equals `request.time` on create and is immutable on update; `updatedAt` equals `request.time` on both create and update.
6. **Strict Keys & Size Bounds**: Every `create` uses `hasAll()` + `hasOnly()`; every `update` wraps `isValid[Entity]()` and restricts mutated fields via `affectedKeys().hasOnly()`. All strings have explicit `.size()` bounds and numeric financial fields validate non-negative finite values.

## 2. Dirty Dozen Attack Payloads (Expected: `PERMISSION_DENIED`)
1. Unauthenticated write to `/clients/c1`.
2. Unverified email (`email_verified: false`) spoofing `trungkienkdt@gmail.com` to read/write `/users`.
3. Viewer attempting to self-escalate `role: 'admin'` on `/users/{viewerUid}`.
4. Shadow field injection: creating `/clients/c1` with extra field `isVerified: true`.
5. Creating `/contracts/ct1` pointing to a non-existent `clientId: 'ghost_company'`.
6. Setting `createdBy: 'other_user_uid'` when creating `/tasks/t1`.
7. Injecting a 2KB invalid ID with spaces/symbols into `{clientId}` path.
8. Injecting negative `vatEstimated: -500000` or string `"1000"` in `/taxRecords/tr1`.
9. Injecting a 12-element `dependsOnSteps` array (exceeds bound `<= 5`) in `/tasks/t1`.
10. Modifying immutable `createdAt` or `clientId` during `/invoices/inv1` update.
11. Passing client-forged `updatedAt` timestamp not equal to `request.time`.
12. Non-owner reading `/users/{otherUid}` PII record or modifying `/taskTemplates/tpl1` as a non-admin.
