# Inhouse Monitoring — ADR-010: Employee Data Application-Level Encryption & Decryption

> Canonical architectural specification for application-level authenticated encryption at rest for sensitive employee PII, fail-closed persistence enforcement, key management & rotation, blind-index search, and transparent decryption on read.
>
> **Builds on:** `ADR-001` (TanStack Start + Drizzle ORM + Neon PostgreSQL + Zod + Vitest), `ADR-004` (Trilingual Unicode `en`/`ta`/`si`), `ADR-006` (RBAC & Immutable Audit Logging), `ADR-007` (Multi-Organization, Employee & Timesheet Data Model), `ADR-008` (All Employees Table, Search, Sorting & Filtering), `ADR-009` (Role-Based Dashboard Analytics).

---

## 1. Purpose, Threat Model & Security Guarantees

Inhouse Monitoring stores sensitive personal identifiable information (PII) for organization employees—including National ID / government ID numbers, exact dates of birth, personal email addresses, phone numbers, residential street addresses, emergency contact details, and private document filenames.

While Neon PostgreSQL provides disk-level encryption and TLS in transit, disk encryption alone does **not** protect against:
- Compromised database credentials, read-only SQL replicas, or unauthorized DB console access.
- Leaked database backups, Neon branch snapshots, or SQL dumps.
- Accidental PII exposure in database query logs or monitoring tools.

### Core Security Guarantees
1. **Zero Plaintext Sensitive PII in PostgreSQL:** When creating or updating an employee, **only authenticated ciphertext** reaches PostgreSQL for all Tier-1 PII columns. Plaintext Tier-1 PII must never be written to the database under any code path (UI, server functions, APIs, or seed scripts).
2. **Transparent Application-Level Decryption:** All authorized, tenant-scoped application reads decrypt Tier-1 fields on the server before returning data to authenticated clients.
3. **Tamper & Cross-Tenant Swap Resistance:** Every encrypted value is cryptographically bound to its exact organization, table, column, and record ID via Authenticated Encryption with Associated Data (AEAD), preventing ciphertext modification or cross-row/cross-organization swapping inside the database.
4. **Fail-Closed Enforcement:** Both TypeScript compile-time branded types (`EncryptedString`) and runtime repository guards block unencrypted writes and reject corrupted or tampered ciphertexts loudly.
5. **Key Rotation Readiness:** Versioned ciphertext envelopes with Key IDs (`kid`) allow zero-downtime key rotation without breaking existing records.

---

## 2. Cryptographic Design

All cryptographic operations MUST use Node.js built-in `node:crypto` (OpenSSL-backed, hardware-accelerated AES-NI) with **zero third-party crypto dependencies**.

### 2.1 Primary Field Cipher: AES-256-GCM with AAD
- **Algorithm:** `aes-256-gcm` (256-bit key, authenticated encryption).
- **IV / Nonce:** **96-bit (12-byte)** cryptographically secure random bytes generated via `crypto.randomBytes(12)` on **every single write** (`CREATE` and `UPDATE`). IVs are never reused or derived deterministically.
- **Authentication Tag:** **128-bit (16-byte)** GCM tag verified strictly on decryption.
- **Additional Authenticated Data (AAD) — Tenant & Record Context Binding:**
  - Every encryption and decryption call MUST supply deterministic AAD binding the ciphertext to its exact tenant and storage location:
    ```text
    inhouse-monitoring:v1:{organizationId}:{table}:{column}:{recordId}
    ```
  - Example: `inhouse-monitoring:v1:org_123:employee:national_id:emp_456`.
  - Because `recordId` and `organizationId` are known in application code before insertion, AAD is available on both `CREATE` and `UPDATE`.
  - **Security Benefit:** Even an attacker with direct write access to PostgreSQL cannot copy one employee's encrypted National ID or phone number into another employee's row or another organization without invalidating the GCM authentication tag.

### 2.2 Versioned Ciphertext Envelope Format
Every encrypted column stores a self-describing UTF-8 string:

```text
enc:v1:<kid>:<iv_b64url>:<tag_b64url>:<ciphertext_b64url>
```

| Segment | Description |
|---|---|
| `enc` | Literal marker identifying an encrypted payload |
| `v1` | Envelope / algorithm schema version (`v1` = AES-256-GCM + HKDF-SHA256 + AAD) |
| `<kid>` | Key identifier from the active keyring (e.g., `k1`, `k2`; matches `/^[a-z0-9_-]{1,16}$/`) |
| `<iv_b64url>` | Base64url-encoded 12-byte random IV |
| `<tag_b64url>` | Base64url-encoded 16-byte GCM authentication tag |
| `<ciphertext_b64url>` | Base64url-encoded UTF-8 ciphertext (supports full Unicode across `en`/`ta`/`si`) |

- **Nullable fields (`null`):** Stored as SQL `NULL` (not encrypted). Empty strings are normalized to `null` before encryption for optional fields.
- **Double-encryption prevention:** The cipher rejects inputs that already match `/^enc:v\d+:/` unless explicitly invoked by a key-rotation helper after decryption.

### 2.3 Blind Indexes for Exact Lookups (HMAC-SHA256)
To support fast tenant-scoped exact lookups without exposing plaintext:
- **Algorithm:** `HMAC-SHA256(blindIndexKey, organizationId + ":" + domain + ":" + normalizedValue)` encoded as lowercase hex (64 chars).
- **Tenant & Domain Separation:** Including `organizationId` and column domain (`employee:national_id`, `employee:primary_phone`) ensures identical values in different organizations or columns produce different hashes.
- **Canonical Normalization before Hashing:**
  - **National ID:** `.trim().toUpperCase()`
  - **Phone:** Strip spaces, hyphens, and parentheses to canonical E.164/digits format.
- **Blind Index Columns:**
  - `employee.national_id_hash` (`text`, nullable, indexed on `(organization_id, national_id_hash)`)
  - `employee.primary_phone_hash` (`text`, not null, indexed on `(organization_id, primary_phone_hash)`)

---

## 3. Key Management & Separation of Concerns

### 3.1 Dedicated Master Keyring (Never Reuse `BETTER_AUTH_SECRET`)
Long-lived employee PII MUST **never** share a key with `BETTER_AUTH_SECRET`. Rotating authentication secrets must not break database decryption, and compromising an auth secret must not decrypt employee PII.

Server-only environment variables validated in `src/lib/env.ts`:

| Variable | Format | Purpose |
|---|---|---|
| `EMPLOYEE_ENCRYPTION_KEYS` | Comma-separated `<kid>:<base64-32-byte-key>` pairs (e.g., `k1:<44-char-b64>,k2:<44-char-b64>`) | Keyring containing the active encryption key and any retired decryption-only keys |
| `EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID` | Key ID present in `EMPLOYEE_ENCRYPTION_KEYS` (e.g., `k1`) | Key ID used for all new encryptions and updates |

### 3.2 Startup Validation & HKDF Subkey Derivation
1. **Strict Entropy Validation:** On server startup (`getServerEnv()`), decode every key in `EMPLOYEE_ENCRYPTION_KEYS` and assert exact length **32 bytes (256 bits)**. Fail fast if missing, malformed, or if `EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID` does not exist in the keyring.
2. **Purpose-Bound Subkeys (HKDF-SHA256):** Derive independent 32-byte subkeys via `crypto.hkdfSync("sha256", masterKey, salt, info, 32)`:
   - **Data Encryption Key (DEK):** `info = "inhouse-monitoring:employee:dek:v1:<kid>"`
   - **Blind Index Key (BIK):** `info = "inhouse-monitoring:employee:bik:v1:<kid>"`
3. **KMS Upgrade Path:** Encapsulate key resolution behind an `EmployeeKeyProvider` interface (`src/server/crypto/key-provider.ts`), defaulting to `EnvKeyProvider` with a clean swap path to AWS KMS, GCP KMS, or HashiCorp Vault.

---

## 4. Data Classification: Encrypted PII vs. Operational Metadata

### 4.1 Tier 1 — Encrypted Columns (AES-256-GCM + AAD, Zero Plaintext in DB)

| Table | Column | DB Type | Nullable | Blind Index | Notes |
|---|---|---|---|---|---|
| `employee` | `national_id` | `text` | Yes | `national_id_hash` | Government / National ID |
| `employee` | `date_of_birth` | `text` | Yes | — | Encrypted ISO `YYYY-MM-DD` string |
| `employee` | `primary_phone` | `text` | No | `primary_phone_hash` | Personal/primary phone number |
| `employee` | `secondary_phone` | `text` | Yes | — | Secondary phone number |
| `employee` | `personal_email` | `text` | Yes | — | Private personal email |
| `employee` | `address_street_1` | `text` | Yes | — | Residential street address |
| `employee` | `address_street_2` | `text` | Yes | — | Residential street address |
| `employee` | `address_city` | `text` | Yes | — | Residential city |
| `employee` | `address_state` | `text` | Yes | — | Residential state/province |
| `employee` | `address_postal_code` | `text` | Yes | — | Residential postal code |
| `employee` | `address_country` | `text` | Yes | — | Residential country |
| `employee` | `emergency_contact_name` | `text` | Yes | — | Emergency contact person |
| `employee` | `emergency_contact_relationship` | `text` | Yes | — | Emergency contact relationship |
| `employee` | `emergency_contact_phone` | `text` | Yes | — | Emergency contact phone |
| `employee_attachment` | `file_name` | `text` | No | — | Original filename may contain PII |

### 4.2 Tier 2 — Plaintext Operational & Structural Metadata
Operational columns required for `ADR-008` table filtering/sorting, `ADR-009` analytics, `ADR-019` project assignments, and `ADR-007` timesheets remain plaintext in PostgreSQL:
- `organization.*`, `employee_role.*`, `project.*`, `project_member.*`, `timesheet.*`, `timesheet_entry.*`.
- `employee`: `id`, `organization_id`, `user_id`, `employee_code`, `first_name`, `last_name`, `work_email`, `avatar_storage_key`, `gender`, `employee_role_id`, `manager_employee_id`, `department`, `job_title`, `employment_type`, `work_mode`, `employment_status`, `hire_date`, `end_date`, `work_location`, `weekly_hours_target`, `national_id_hash`, `primary_phone_hash`, `deleted_at`, `deleted_by`, `created_by`, `updated_by`, `created_at`, `updated_at`.
- `employee_attachment`: `id`, `organization_id`, `employee_id`, `kind`, `storage_key` (random UUID path), `mime_type`, `size_bytes`, `uploaded_by`, `created_at`.

> **Attachments at Rest:** Binary avatars and employee documents are stored in private Neon Object Storage / Cloudflare R2 buckets under tenant-prefixed UUID keys (`orgs/{organizationId}/employees/{employeeId}/...`) and served strictly via short-lived authenticated presigned URLs.

---

## 5. Architecture & Enforcement Boundary

```text
Browser (Employee Form / Table)
        │  HTTPS / TLS
        ▼
TanStack Start Server Function (src/features/employees/server.ts)
        │  requireAuth() + organizationId scoping + Zod validation
        ▼
Employee Service (src/server/services/employee.service.ts)
        │  Business logic, role/manager validation, audit logging (zero PII)
        ▼
Employee Repository (src/server/repositories/employee.repository.ts)
        │  ◄── ENCRYPTION & DECRYPTION BOUNDARY ──►
        │  • Write: encryptEmployeeWritePayload() + assertAllEncrypted()
        │  • Read:  decryptEmployeeRow() / decryptAttachmentRow()
        ▼
Employee Cipher (src/server/crypto/employee-cipher.ts)
        │  AES-256-GCM + Tenant/Record AAD + HKDF-SHA256 + HMAC-SHA256 Blind Indexes
        ▼
Neon PostgreSQL (ONLY Tier-1 ciphertext + Tier-2 operational metadata + blind indexes)
```

### Compile-Time & Runtime Fail-Closed Guards
1. **Branded Type (`EncryptedString`):** Only `encryptEmployeeField()` returns `EncryptedString`. Repository persistence helpers accept only `EncryptedString | null` for Tier-1 columns, making accidental plaintext writes a TypeScript compile-time error.
2. **Runtime Fail-Closed Assertion (`assertEncryptedPayload`):** Immediately before `tx.insert(...)` or `tx.update(...)`, assert every non-null Tier-1 field matches `enc:v1:...`; otherwise throw `EmployeeEncryptionError("PLAINTEXT_WRITE_BLOCKED")` and abort the transaction.
3. **Server-Only Isolation:** `src/server/crypto/*` includes a runtime browser guard (`if (typeof window !== "undefined") throw ...`) and must never be imported by client components.

---

## 6. Impact on Table Search (`ADR-008`) & Analytics (`ADR-009`)

1. **Fast SQL Path (`ADR-008`):** Because `employee_code`, `first_name`, `last_name`, `work_email`, `department`, `job_title`, `employee_role_id`, `employment_type`, `work_mode`, `employment_status`, `hire_date`, and `work_location` are Tier-2 operational columns, PostgreSQL handles nearly all search, filter, sort, and pagination queries natively—decrypting only the current page (e.g., 20 rows).
2. **Exact Phone / National ID Lookup:** When `search` matches a phone number or National ID pattern, compute the tenant-scoped blind index hash and query `(organization_id, primary_phone_hash)` or `(organization_id, national_id_hash)` in `O(log n)`.
3. **Dashboard Analytics (`ADR-009`):** All organization, headcount, project, work-type, and timesheet analytics aggregate exclusively over Tier-2 operational columns with zero PII decryption required.

---

## 7. Key Rotation & Operational Security Hygiene

1. **Key Rotation (`scripts/rotate-employee-keys.ts`):** Append `k2:<new_key>` to `EMPLOYEE_ENCRYPTION_KEYS`, set `EMPLOYEE_ENCRYPTION_ACTIVE_KEY_ID=k2`, deploy, re-encrypt rows tagged `<kid> != k2` with fresh IVs, verify zero `k1` rows remain, and remove `k1`.
2. **No PII in Logs or Audit Trail (`ADR-016`):** Log only `{ code, organizationId, table, column, recordId, kid }` on crypto errors—never plaintext, ciphertext, or key bytes.
3. **HTTP Cache Control:** Responses returning decrypted employee details must use `Cache-Control: private, no-store`.
4. **No Plaintext Fallback:** `decryptEmployeeField()` fails closed on any non-`enc:v1:...` value.

---

## 8. AI Agent Rules

AI coding agents implementing or modifying employee persistence MUST:
1. Implement all employee cryptography in `src/server/crypto/employee-cipher.ts` and `src/server/crypto/key-provider.ts` using Node.js `node:crypto` (`aes-256-gcm` + tenant/record AAD + `hkdfSync` + `hmac-sha256`), never reusing `BETTER_AUTH_SECRET`.
2. Enforce encryption/decryption at the **repository boundary** (`employee.repository.ts`) using `EncryptedString` and `assertEncryptedPayload()`.
3. Encrypt all 15 Tier-1 columns on both `CREATE` and `UPDATE` with a fresh 12-byte random IV per write.
4. Cover round-trip Unicode fidelity, IND-CPA non-determinism, tamper detection, cross-tenant/cross-record AAD enforcement, key rotation, and fail-closed write guards with Vitest unit/integration tests.
