# Step 1: Security, PII, Database & Architecture Audit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Mengaudit seluruh codebase, skema database, celah keamanan PII, kesiapan backup/disaster recovery, dan kesiapan arsitektur `Patrol-Management-System` sebelum menyusun PRD perombakan standar internasional (Langkah 2).

**Architecture:** Audit dilakukan secara *white-box defensive* (read-only terhadap kode & skema, tanpa menjalankan serangan destruktif ke produksi) dengan memadukan metodologi `bb-local-toolkit` (Crown Jewel Thinking, Cluster Hunt, 7-Question Triage Gate) dan skill `claude-bughunter` yang relevan terhadap `apps/backend`, `apps/web-admin`, `apps/pwa-field`, serta `docs/deployment/`.

**Tech Stack:** NestJS 10 + Fastify (`apps/backend`), PostgreSQL 17 + PostGIS 3.5 (`pg`), Redis (`ioredis`), Socket.io, Next.js 14 (`apps/web-admin`), Vite + React PWA (`apps/pwa-field`).

**Spec / Context:** Hasil brainstorming & riset standar internasional (**UU PDP No. 27/2022**, **ISO/IEC 27001**, **OWASP ASVS**, **BS 7499**, **BS 8484:2022**) serta temuan awal Playwright (`AUDIT_REPORT_WEB_ADMIN.md`, `AUDIT_REPORT_PWA_FIELD.md`).

---

## Global Constraints
- **Read-Only Audit (No Destructive Changes):** Tahap 1 hanya mengaudit, memverifikasi, dan mendokumentasikan temuan—jangan mengubah kode produksi atau menjalankan payload destruktif ke URL live.
- **No Theoretical Bugs (`bb-local-toolkit` + `triage-validation`):** Setiap temuan keamanan wajib lolos *7-Question Gate* dengan bukti file, baris kode, dan dampak nyata (kebocoran PII, manipulasi payroll, bypass otorisasi, atau hilangnya data).
- **Crown Jewel Focus:** Prioritaskan aset paling sensitif secara hukum & finansial: data PII karyawan (NIK, gaji, nomor rekening, foto swafoto, riwayat GPS), integritas absensi-ke-gaji, kontrol Panic SOS, dan ketersediaan backup database.
- **Standar Acuan:** Nilai arsitektur dan kontrol berdasarkan **UU PDP No. 27/2022**, **ISO/IEC 27001**, **OWASP ASVS**, **BS 7499** (patroli & *audit trail*), dan **BS 8484:2022** (SOS).

## Review Focus
- **Akses Foto Swafoto & Dokumen Publik:** Apakah file upload/swafoto di `@fastify/static` atau storage eksternal bisa diakses siapa saja tanpa autentikasi/Signed URL (risiko kebocoran PII masal).
- **IDOR & Privilege Escalation Antar Role:** Apakah token petugas lapangan (`CLEANER`, `DRIVER`, `SECURITY_OFFICER`, `STAFF`) bisa membaca/mengubah data karyawan lain, slip gaji, atau memanggil endpoint `SOS:RESOLVE` / approval admin.
- **Kebocoran Data Akibat Query / Error / Fallback:** Apakah error 500 (misal `/api/v1/driver/trips`) membocorkan stack trace/query SQL, dan apakah endpoint legacy (`modules/legacy`) membuka celah bypass tanpa guard.
- **Integritas & Backup Database:** Apakah sudah ada *immutable audit trail* untuk perubahan absensi/payroll, enkripsi kolom sensitif, serta bukti konfigurasi backup otomatis + *Point-in-Time Recovery (PITR)* dan uji restore.
- **Kesiapan Skema untuk Fitur PRD Baru:** Apakah skema DB saat ini siap menampung *Shift Handover*, *Opsi A Anti-Curang QR* (foto konteks, velocity flag), *Payroll Exception Queue*, dan *Period Lock*.

---

## Skill Mapping untuk Eksekusi Langkah 1

| Skill | Fokus Audit di Project Ini |
| :--- | :--- |
| `bb-local-toolkit` | Crown Jewel Thinking, A->B->C Cluster Hunt, pengelompokan modul & sibling endpoint. |
| `triage-validation` | Saring setiap temuan dengan 7-Question Gate sebelum masuk laporan akhir. |
| `hunt-source-leak` | Cek `.env` / hardcoded secrets, source map produksi, script di `scripts/`, dan informasi sensitif di bundle frontend. |
| `hunt-api-misconfig` | Cek `main.ts`, `modules/legacy`, Swagger/debug endpoints, rate limiting, security headers. |
| `hunt-auth-bypass` & `hunt-jwt-crypto` | Cek `modules/auth` (JWT secret, expiry, refresh token, bcrypt cost, brute-force lock). |
| `hunt-idor` | Cek otorisasi per-object di `users`, `attendance`, `reports` (payroll!), `patrol`, `sos`, `cleaning`, `driver`. |
| `hunt-sqli` | Cek seluruh query `pg` / PostGIS di `database.service.ts` & modul (interpolasi string vs parameterized query). |
| `hunt-file-upload` | Cek upload swafoto/foto temuan (validasi MIME/magic bytes, ukuran, path traversal, akses publik `@fastify/static`). |
| `hunt-websocket` & `hunt-cors` | Cek `modules/gateway` (handshake auth, origin check, room authorization) dan konfigurasi CORS. |
| `hunt-xss` & `hunt-exceptional-conditions` | Cek rendering HTML/PDF/Excel di `web-admin` & `pwa-field`, serta error handler backend (`500` leak). |

---

### Task 1: Attack Surface, Crown Jewel PII & Secret Leak Audit

**Skills:** `bb-local-toolkit`, `hunt-source-leak`, `hunt-api-misconfig`

**Files to Inspect:**
- `apps/backend/src/main.ts`
- `apps/backend/src/app.module.ts`
- `apps/backend/src/modules/legacy/*`
- `apps/backend/src/common/*`
- `apps/web-admin/next.config.*`
- `apps/pwa-field/vite.config.*`
- `.gitignore`, `.env.example` (dan cek apakah ada file `.env` / secret ter-commit di repo)

**Steps:**
- [ ] Baca `bb-local-toolkit` dan `hunt-source-leak` + `hunt-api-misconfig` untuk memastikan checklist aktif.
- [ ] Petakan seluruh route/controller di `apps/backend/src/modules/*` (terutama `legacy`), tandai mana yang publik vs ber-guard.
- [ ] Periksa `main.ts` & `common/` untuk security headers (Helmet/CSP), global validation pipe (`whitelist`, `forbidNonWhitelisted`), rate limiting, dan penanganan global exception.
- [ ] Scan repo untuk hardcoded secrets, JWT fallback secret (`|| 'secret'`), atau source map yang aktif di build produksi (`web-admin` & `pwa-field`).
- [ ] Catat seluruh kolom/data PII yang diproses sistem (NIK, gaji, alamat, foto swafoto, koordinat GPS) sebagai *Crown Jewel Inventory*.

---

### Task 2: Authentication, JWT Cryptography & RBAC/IDOR Audit

**Skills:** `hunt-auth-bypass`, `hunt-jwt-crypto`, `hunt-idor`

**Files to Inspect:**
- `apps/backend/src/modules/auth/*`
- `apps/backend/src/modules/users/*`
- `apps/backend/src/modules/reports/*` (fokus: endpoint payroll & export!)
- `apps/backend/src/modules/attendance/*`
- `apps/backend/src/modules/patrol/*`
- `apps/backend/src/modules/sos/*`
- `apps/backend/src/modules/cleaning/*`
- `apps/backend/src/modules/driver/*`

**Steps:**
- [ ] Baca `hunt-auth-bypass`, `hunt-jwt-crypto`, dan `hunt-idor`.
- [ ] Audit alur login, hashing password (`bcryptjs`), brute-force protection, algoritma & expiry JWT, serta mekanisme logout/revocation.
- [ ] Terapkan *Cluster Hunt* pada setiap controller: cek apakah guard RBAC (`RolesGuard` / `PermissionsGuard`) konsisten di **semua** endpoint sibling (GET list, GET `:id`, POST, PATCH/PUT, DELETE).
- [ ] Verifikasi khusus risiko **IDOR & Privilege Escalation**:
  - Bisakah user dengan role lapangan (`CLEANER`, `DRIVER`, `SECURITY_OFFICER`, `STAFF`) membaca profil, riwayat absensi, atau slip gaji karyawan lain dengan mengganti `userId` / `siteId`?
  - Bisakah role lapangan memanggil endpoint admin seperti `reports/payroll`, `users` CRUD, `approval-queue`, atau `sos/resolve`?
  - Mengapa endpoint `/laporan?tab=driver` (`/api/v1/driver/trips`) error `500` dan mengapa `Administrator Utama` / `Ahmad Fauzi` terduplikasi di `/reports/payroll`? Catat root cause-nya.

---

### Task 3: Database Queries (SQLi/PostGIS), Media Upload PII & Error Leak Audit

**Skills:** `hunt-sqli`, `hunt-file-upload`, `hunt-exceptional-conditions`

**Files to Inspect:**
- `apps/backend/src/database/database.service.ts`
- Seluruh file `*.service.ts` / `*.repository.ts` di `apps/backend/src/modules/*` yang menulis query SQL/PostGIS
- Konfigurasi `@fastify/static` dan modul upload file/foto (swafoto absensi & foto patroli)

**Steps:**
- [ ] Baca `hunt-sqli`, `hunt-file-upload`, dan `hunt-exceptional-conditions`.
- [ ] Cari semua query SQL/PostGIS yang memakai template literal / string concatenation (`${...}`) untuk memastikan tidak ada SQL Injection pada parameter filter tanggal, site, pencarian nama, atau koordinat GPS.
- [ ] Audit penyimpanan dan penyajian foto swafoto & bukti patroli:
  - Apakah validasi file mengecek magic bytes (bukan sekadar ekstensi/Content-Type)?
  - Apakah folder upload disajikan secara publik via `@fastify/static` tanpa cek token/Signed URL? (Jika ya, catat sebagai temuan kebocoran PII kritis sesuai UU PDP).
  - Apakah sudah ada worker/cron penghapusan media otomatis (retensi 180 hari) dan pembersihan saat karyawan nonaktif?
- [ ] Audit error handling pada endpoint yang bermasalah (termasuk `/driver/trips` dan input malformed) untuk memastikan tidak ada kebocoran detail skema DB atau stack trace.

---

### Task 4: WebSocket (SOS/Tracking), CORS, XSS & Frontend Data Exposure Audit

**Skills:** `hunt-websocket`, `hunt-cors`, `hunt-xss`

**Files to Inspect:**
- `apps/backend/src/modules/gateway/*`
- `apps/backend/src/main.ts` (konfigurasi CORS)
- `apps/web-admin/src/**` (pencarian `dangerouslySetInnerHTML`, penyimpanan token, fallback mock data, base URL API `/export-laporan`)
- `apps/pwa-field/src/**` (penyimpanan token/profil offline di `localStorage`/`IndexedDB`, fallback mock data, alur QR & GPS)

**Steps:**
- [ ] Baca `hunt-websocket`, `hunt-cors`, dan `hunt-xss`.
- [ ] Audit `modules/gateway`: apakah koneksi Socket.io memvalidasi JWT saat handshake, memvalidasi `Origin`, dan membatasi room/broadcast agar data GPS/SOS tidak bocor ke klien tidak berwenang?
- [ ] Audit konfigurasi CORS di `main.ts`: apakah masih memakai wildcard `*` + `credentials: true` atau sudah whitelist domain spesifik?
- [ ] Audit `apps/web-admin` & `apps/pwa-field`:
  - Cek potensi Stored/Reflected XSS (misalnya pada catatan laporan, nama personil, pesan siaran, atau generator `Slip Gaji` `window.open` / `jspdf`).
  - Catat lokasi persis seluruh hardcoded mock fallback dan bug kritis dari audit Playwright (e.g., `"Muhamad Naufal"` di Profil PWA, mock di `/laporan` & `/export-laporan` Web Admin).

---

### Task 5: Database Schema, Backup/DR & Standar Kepatuhan (UU PDP / ISO 27001 / BS 7499)

**Files to Inspect:**
- `apps/backend/src/database/migrations/*`
- `docs/deployment/*`
- `docker-compose.yml`
- `scripts/deploy-supabase-db.js`

**Steps:**
- [ ] Petakan seluruh tabel dan relasi pada `migrations/*` dan verifikasi kelengkapan indeks serta constraint integritas data (termasuk penyebab duplikasi baris multi-site dan status `Sedang Dinas` yang menggantung).
- [ ] Audit kesiapan **Perlindungan Data PII (UU PDP No. 27/2022 & ISO/IEC 27001)**:
  - Apakah ada kolom/tabel untuk *consent/privacy notice* karyawan?
  - Apakah data sensitif (NIK, no rekening/gaji) terenkripsi atau terpisah aksesnya?
  - Apakah ada tabel **Immutable Audit Trail** (`audit_logs`) untuk mencatat setiap perubahan manual absensi, payroll, dan status SOS?
- [ ] Audit strategi **Backup Database & Disaster Recovery**:
  - Periksa konfigurasi database produksi (Supabase/Docker/Render) di `docs/deployment/*` & `scripts/*`: apakah backup harian terenkripsi, *Point-in-Time Recovery (PITR)*, dan skrip/SOP *restore* sudah tersedia atau masih nol/manual?
- [ ] Catat gap skema database yang dibutuhkan untuk fitur PRD baru:
  - **Serah Terima Shift** (`shift_handovers` + checklist + open issues rollover)
  - **Opsi A Anti-Curang QR** (foto konteks, velocity check metadata, `fraud_flags` / *silent flags*)
  - **Attendance Exception Queue & Payroll Period Lock** (`payroll_periods` dengan status `DRAFT / LOCKED / PAID`, plus konfigurasi *toggle* insentif kinerja).

---

### Task 6: Triage (7-Question Gate) & Penulisan Laporan Audit Langkah 1

**Skills:** `triage-validation`

**Output Artifact:** `AUDIT_STEP1_SECURITY_AND_ARCHITECTURE.md`

**Steps:**
- [ ] Jalankan seluruh temuan dari Task 1–5 melewati *7-Question Gate* di `triage-validation` (eliminasi temuan teoretis tanpa bukti kode/dampak nyata).
- [ ] Kelompokkan temuan ke dalam tingkat keparahan (**Critical / High / Medium / Low**) berdasarkan risiko nyata terhadap **kebocoran PII (UU PDP)**, **kerugian finansial/payroll**, dan **gangguan operasional**.
- [ ] Susun artifact laporan akhir `AUDIT_STEP1_SECURITY_AND_ARCHITECTURE.md` yang berisi:
  1. **Ringkasan Eksekutif & Skor Kesiapan Standar Internasional**
  2. **Inventaris Aset Kritis (Crown Jewel PII & Payroll)**
  3. **Temuan Celah Keamanan Terverifikasi** (dengan file, baris, dampak, dan rekomendasi perbaikan)
  4. **Gap Arsitektur, Backup/DR & Skema Database** (sebagai input langsung untuk penyusunan PRD Lengkap di **Langkah 2**).
