# Security Specification — SuaraNote Multi-Tenant Platform

## 1. Data Invariants
1. **Strict Tenant Isolation (Master Gate)**: A meeting record under `/tenants/{tenantId}/meetings/{meetingId}` can ONLY be read, created, updated, or deleted by an authenticated, email-verified user whose UID exists in `/tenants/{tenantId}/members/{uid}`.
2. **PII Isolation**: User emails are stored exclusively in `/users/{userId}` and readable ONLY by the matching `request.auth.uid` (or a verified platform admin). Shared `/tenants/{tenantId}/members/{memberUid}` documents never expose email PII.
3. **Atomic Tenant Creation**: Creating `/tenants/{tenantId}` requires simultaneous creation of the owner membership document `/tenants/{tenantId}/members/{uid}` and workspace index `/userTenants/{uid}/workspaces/{tenantId}` via `existsAfter()`.
4. **Immutable Ownership & Temporal Integrity**: `uid`, `ownerId`, `tenantId`, `authorId`, and `createdAt` cannot be modified after creation. All `createdAt` and `updatedAt` timestamps must match `request.time`.
5. **Terminal State Locking**: Once a meeting record reaches `status == 'archived'`, non-admin users cannot mutate it further.
6. **Zero Shadow Fields & Bounded Arrays**: All writes pass standalone `isValid[Entity]()` blueprints with `hasAll`/`hasOnly`, `affectedKeys().hasOnly(...)` on updates, string `.size()` caps, regex ID validation, and bounded array limits (`segments.size() <= 200`, `tags.size() <= 10`).

## 2. The Dirty Dozen Adversarial Payloads
1. **Cross-Tenant Read/Write**: User B attempts to read or create `/tenants/tenant_A/meetings/m1` without a membership record in `/tenants/tenant_A/members/user_B`. -> `PERMISSION_DENIED`
2. **Identity Spoofing on Meeting Create**: Member of `tenant_A` creates a meeting with `authorId: "victim_uid"`. -> `PERMISSION_DENIED`
3. **Shadow Field Injection**: User includes undocumented `"isVerified": true` or `"role": "superadmin"` in `/users/{uid}` or `/tenants/{tid}/meetings/{mid}`. -> `PERMISSION_DENIED`
4. **Unverified Email Write**: Authenticated token with `email_verified: false` attempts to create a tenant or meeting. -> `PERMISSION_DENIED`
5. **Admin Email Spoofing**: Token with admin email string but `email_verified: false` attempts privileged override. -> `PERMISSION_DENIED`
6. **PII Blanket Read**: User B attempts `get` on `/users/user_A`. -> `PERMISSION_DENIED`
7. **Orphaned Tenant Creation**: User creates `/tenants/t1` without batch-creating `/tenants/t1/members/{uid}`. -> `PERMISSION_DENIED`
8. **Privilege Escalation on Member Role**: A regular `member` updates `/tenants/t1/members/{uid}` to set `role: "owner"`. -> `PERMISSION_DENIED`
9. **ID Poisoning**: Attacker writes document ID `../evil$id` or 200-char string to `/tenants/{tenantId}`. -> `PERMISSION_DENIED`
10. **Value Poisoning / Oversized Transcript**: Member updates `title` with a 500-char string or non-string boolean. -> `PERMISSION_DENIED`
11. **Backdated Timestamp Tampering**: Client submits arbitrary `createdAt` or `updatedAt` not equal to `request.time`. -> `PERMISSION_DENIED`
12. **Terminal State Mutation**: Member edits `transcriptText` on a meeting whose `existing().status == 'archived'`. -> `PERMISSION_DENIED`
