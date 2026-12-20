# Security Specification — Sahara Care

## 1. Data Invariants
1. Every clinical/care record (`medications`, `doctors`, `appointments`, `prescriptions`, `dietItems`, `sosAlerts`) lives under `/families/{familyId}/...`.
2. Access to any `/families/{familyId}` subcollection requires the caller to be authenticated, email-verified, and either the family `ownerId` or a registered member document in `/families/{familyId}/members/{uid}`.
3. User profile documents `/users/{userId}` are strictly isolated to `request.auth.uid == userId` to protect PII.
4. All document IDs are validated against `^[a-zA-Z0-9_\-]+$` and bounded to `<= 128` chars.
5. Every string has an explicit `.size()` bound; arrays (`extractedMedicines`, `dietRestrictions`) are strictly bounded (`<= 15` and `<= 10`).
6. All `createdAt` / `updatedAt` timestamps must match `request.time`.
7. Immutable ownership/identity fields (`ownerId`, `familyId`, `createdBy`, `uploadedBy`, `triggeredBy`, `createdAt`) cannot be altered on update.
8. Terminal states are locked: `prescriptions` in `approved`/`rejected` and `sosAlerts` in `resolved` cannot transition back unless overridden by admin/owner.

## 2. Dirty Dozen Malicious Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated read**: Anonymous client reading `/families/fam_1/medications`.
2. **Cross-family leak**: User B reading User A's `/families/fam_a/sosAlerts`.
3. **PII scrape**: User B calling `get` or `list` on `/users/user_a`.
4. **Spoofed creator**: Authenticated user creating a `medication` with `createdBy: "someone_else"`.
5. **Shadow field injection**: Creating a `medication` with extra field `isAdmin: true`.
6. **ID poisoning**: Creating a document at `/families/fam_1/doctors/<1500-char-string>`.
7. **Timestamp forgery**: Creating an `sosAlert` with `createdAt` set to a client date from 2020.
8. **Immutable field tampering**: Updating a `medication` to change `familyId` or `createdBy`.
9. **Unverified email bypass**: Account with `email_verified: false` attempting a write.
10. **Oversized array**: Uploading a `prescription` with `extractedMedicines` length 50.
11. **Value poisoning**: Updating `sosAlert.status` to `"invalid_hacked_status"` or a 1MB string.
12. **Terminal state reopen**: Caregiver updating a `resolved` SOS alert back to `active` without owner/admin privileges.
