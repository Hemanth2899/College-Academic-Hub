# CampusVault Security Specification (Payload-First TDD)

## 1. Data Invariants

1. **PII Isolation (`users/{userId}`)**: Student email addresses and college phone numbers are stored strictly inside `users/{userId}` and can only be read, created, or updated by the authenticated owner (`request.auth.uid == userId`). Listing `users` is strictly denied.
2. **Global Consistency (`materials/{materialId}` -> `subjects/{subjectId}`)**: A material document cannot be created unless its referenced parent `subjects/{subjectId}` exists AND its `departmentId` and `semester` match the parent subject.
3. **File Size & Boundary Enforcement**: `fileSizeBytes` must be an integer between `1` and `103809024` (99 MB). Every string field enforces strict `size()` bounds and regex pattern validation matching `firebase-blueprint.json`.
4. **Immutable Ownership & Timestamps**: `uid` / `createdByUid` / `uploadedByUid` must equal `request.auth.uid` on creation and remain immutable on updates. `createdAt` must equal `request.time` on creation and remain immutable thereafter.
5. **Verified Contributors Only**: Creating or modifying any document requires an authenticated, verified user (`request.auth.token.email_verified == true` or verified phone provider).

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Target Collection | Attack Vector | Malicious Payload / Operation | Expected Result |
|---|---|---|---|---|
| 1 | `users/{otherUid}` | PII Blanket Read | Authenticated User A attempts `get` on User B's profile | `PERMISSION_DENIED` |
| 2 | `users` | PII Collection Scrape | Authenticated user attempts `list` on `/users` | `PERMISSION_DENIED` |
| 3 | `users/{uid}` | Shadow Field Injection | Create/update profile with extra `isAdmin: true` field | `PERMISSION_DENIED` |
| 4 | `users/{uid}` | Invalid Phone Poisoning | Update profile with `phoneNumber: "<script>alert(1)</script>"` | `PERMISSION_DENIED` |
| 5 | `subjects/{id}` | Identity Spoofing | User A creates subject with `createdByUid: "user-b"` | `PERMISSION_DENIED` |
| 6 | `subjects/{id}` | Invalid Semester Range | Create subject with `semester: 9` or `semester: 0` | `PERMISSION_DENIED` |
| 7 | `subjects/{id}` | ID Poisoning | Create subject with a 200-char or `../etc` document ID | `PERMISSION_DENIED` |
| 8 | `subjects/{id}` | Unauthorized Update | User B attempts to rename User A's subject | `PERMISSION_DENIED` |
| 9 | `materials/{id}` | Orphaned Material | Create material referencing non-existent `subjectId: "ghost-sub"` | `PERMISSION_DENIED` |
| 10 | `materials/{id}` | Oversized File Metadata | Create material with `fileSizeBytes: 150000000` (> 99 MB) | `PERMISSION_DENIED` |
| 11 | `materials/{id}` | Category Enum Bypass | Create material with `category: "executable"` | `PERMISSION_DENIED` |
| 12 | `materials/{id}` | Unauthorized Deletion | User B attempts to delete User A's uploaded assignment | `PERMISSION_DENIED` |
