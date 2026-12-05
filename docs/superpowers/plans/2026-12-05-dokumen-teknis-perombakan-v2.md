# Dokumen Teknis Perombakan & Migrasi v2.0 (Implementation Plan)

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan phase-by-phase. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Merombak sistem `Patrol-Management-System` secara bertahap dari arsitektur lama (2 frontend + celah keamanan PII + bug payroll) menjadi arsitektur **v2.0** (1 Unified Vite SPA PWA bertema `#0B0B0D` + Emas `#D4A84B` dan NestJS Backend yang aman, teraudit, dan terhubung ke Payroll/Kasbon/Live Tracking).

**Spec References:**
- PRD v2.0: `docs/superpowers/specs/2026-12-05-patrol-system-v2-prd.md`
- Dokumen Teknis Sistem v2.0: `docs/superpowers/specs/2026-12-05-dokumen-teknis-v2.md`

---

## Global Constraints (Wajib Dipatuhi Setiap Fase)
- **Zero `.php` Legacy Routes:** Tidak ada lagi route `.php` di backend maupun frontend.
- **No Mock Fallback in Production:** Hapus seluruh data palsu (`Muhamad Naufal`, `RUDI HARTONO`, `ANDI RAHMAN`); gunakan *Empty State* atau *Error State* jujur.
- **Design System 60-30-10:** Dark Mode `#0B0B0D` / `#1A1A1D` + Brand Gold `#D4A84B`, font `Inter`, ikon hanya `Lucide React`, nol emoji di UI.
- **Definition of Done (`AGENTS.md`):** Build TypeScript `0` error, Unit Test `*.spec.ts` lulus, Verifikasi Live PostGIS DB, dan Playwright E2E.

---

### Fase 1: Penutupan Celah Keamanan Backend & Penghapusan Legacy `.php`

**Target Files:**
- Delete: `apps/backend/src/modules/legacy/*`
- Modify: `apps/backend/src/app.module.ts`, `apps/backend/src/main.ts`
- Modify: `apps/pwa-field/src/pages/ChiefReportPage.tsx`, `CommanderReportPage.tsx` *(ganti call `.php` ke endpoint `/api/v1/*` agar tidak 404 saat `LegacyController` dihapus)*
- Modify: `apps/backend/src/modules/auth/auth.controller.ts`, `auth.module.ts`, `jwt.strategy.ts`
- Modify: `apps/backend/src/modules/users/users.controller.ts`, `users.service.ts`
- Modify: `apps/backend/src/modules/broadcast/broadcast.controller.ts`
- Modify: `apps/backend/src/modules/patrol/patrol.controller.ts`
- Modify: `apps/backend/src/modules/cleaning/cleaning.controller.ts`
- Modify: `apps/backend/src/modules/driver/driver.controller.ts`, `driver.service.ts`, `cleaning.service.ts`
- Modify: `apps/backend/src/database/database.service.ts`
- Create: `apps/backend/src/modules/storage/storage.service.ts`, `storage.controller.ts`, `storage.module.ts`

**Steps:**
- [x] Hapus `LegacyModule` & `LegacyController` beserta pengecualian `.php` di `main.ts`, dan perbarui `ChiefReportPage.tsx` & `CommanderReportPage.tsx` agar memanggil `/api/v1/reports/chief-evaluations` (tidak lagi memanggil `/insert_chief.php` / `/insert_komandan.php`).
- [x] Perbaiki `main.ts` CORS callback agar menolak origin tak terdaftar di produksi (`cb(new Error('Not allowed'), false)`), dan hapus `@fastify/static` publik untuk `/uploads/`.
- [x] Perbaiki IDOR pada `PATCH /auth/users/:id/password` & `:id/photo`:
  - Jika `currentUser.id !== userId` dan `currentUser.role !== ADMIN_SUPER` ➔ tolak `403 Forbidden`.
  - Jika `currentUser.role === ADMIN_SUPER` mereset password user lain ➔ diizinkan tanpa `currentPassword`.
- [x] Pasang `@Roles` & `@Permissions` pada `GET /users`, `GET /users/id-card-batch`, `GET /users/:id` (`ADMIN_SUPER`, `HRD_PAYROLL`, `OPS_MANAGER`, `SITE_SUPERVISOR`, `ADMIN_AREA`), **dan sembunyikan kolom gaji** (`gajiPokok`, `tunjangan`, `lemburPerJam`, `potongan*`) jika caller bukan `ADMIN_SUPER` / `HRD_PAYROLL`.
- [x] Pasang `@Roles` ketat pada `BroadcastController` (`POST/PUT/DELETE`), `PatrolController` (`:id/tl`, `incidents/:id/resolve`), `CleaningController` (`:id/tl`), dan `DriverController` (`GET /trips`).
- [x] Perbaiki bug `LIMIT NaN` (`HTTP 500`) di `driver.service.ts:L214` dan `cleaning.service.ts:L132` menjadi `Math.min(Number(limit) || 50, 100)`.
- [x] Fail-fast startup di `NODE_ENV=production` jika `JWT_ACCESS_SECRET` atau `DATABASE_URL` kosong (tetap izinkan fallback dev/Jest agar unit test lokal tidak rusak), serta aktifkan verifikasi CA TLS DB jika `DB_SSL_REJECT_UNAUTHORIZED !== 'false'`.
- [x] Implementasikan `StorageModule` (`GET /api/v1/media/signed-url` & `GET /api/v1/media/file/:key` dengan HMAC signed token berbatas 15 menit agar `<img src>` di UI tetap berjalan aman tanpa `/uploads/` publik) + cron harian `03:00 WIB` penghapusan media > **180 hari**.
- [x] **Verify:** Jalankan `npm run build --workspace=@patrol/backend`, `npm run build --workspace=@patrol/pwa-field`, dan unit test RBAC/Auth/Storage.

---

### Fase 2: Migrasi Skema Database v2 & *Immutable Audit Trail*

**Target Files:**
- Create: `apps/backend/src/database/migrations/017_v2_security_audit_and_pdp.sql`
- Create: `apps/backend/src/database/migrations/018_v2_work_rules_payroll_loans.sql`
- Create: `apps/backend/src/database/migrations/019_v2_handover_and_antifraud.sql`
- Create: `apps/backend/src/modules/audit/audit.module.ts`, `audit.service.ts`, `audit.controller.ts`, `audit.service.spec.ts`
- Create: `scripts/run-v2-migrations.js`
- Modify: `apps/backend/src/app.module.ts`

**Steps:**
- [x] **017**: Tambah `privacy_consent_at`, `privacy_policy_version` di `users`; buat tabel `audit_logs` (*append-only* dengan PostgreSQL trigger `prevent_audit_log_mutation()` yang menolak `UPDATE`/`DELETE` di level DB); cabut `SOS:RESOLVE` dari role lapangan (`SECURITY_OFFICER`, `CLEANER`, `DRIVER`, `STAFF`) di `role_permissions` dan seed permission `AUDIT:VIEW`.
- [x] **018**: Buat tabel `work_rules` (`effective_date`, `work_hours_per_day`, `grace_minutes`, `late_penalty_per_event`, `overtime_rate_per_hour`, `performance_bonus_enabled`, `performance_bonus_amount`), `payroll_periods` (`DRAFT|LOCKED|PAID`), `payroll_items` (`UNIQUE(period_id, user_id)`), `employee_loans`, dan `loan_installments`.
- [x] **019**: Perluas `shift_handovers` (`division`, `checklist_json`, `open_issues_json`, `accepted_by`, `accepted_at`, `reviewed_by`, `status`) dan `patrol_logs` (`context_photo_key`, `challenge_type`, `travel_velocity_mps`, `fraud_flags`, `idempotency_key UNIQUE`).
- [x] Implementasikan `AuditModule` (`recordImmutableLog` dengan masking otomatis field sensitif `password`/`token`/`photoBase64` dan `AuditController` khusus `ADMIN_SUPER` & `HRD_PAYROLL`), plus `audit.service.spec.ts`.
- [ ] Buat `scripts/run-v2-migrations.js` (runner idempotent untuk `017`–`019`) *(script sudah dibuat)*, jalankan ke PostgreSQL 17 + PostGIS 3.5 *(menunggu Docker Desktop / `DATABASE_URL` aktif)*, dan jalankan `npm run build` + `npm test` backend *(lulus 24/24 suites)*.

---

### Fase 3: Perombakan Backend Bisnis (Payroll, Kasbon, Opsi A Anti-Curang & Handover)

**Target Files:**
- Modify: `apps/backend/src/modules/reports/reports.service.ts` & buat `apps/backend/src/modules/payroll/*`
- Modify: `apps/backend/src/modules/attendance/attendance.service.ts`
- Modify: `apps/backend/src/modules/patrol/patrol.service.ts`
- Create: `apps/backend/src/modules/handover/*`
- Modify: `apps/backend/src/modules/sos/sos.service.ts`

**Steps:**
- [ ] **Absensi**: Tolak/tandai `Perlu Verifikasi` jika absen masuk > 2 jam sebelum jadwal; ubah status absen hari sebelumnya yang `clock_out` kosong menjadi **`Lupa Absen Pulang`**; tambah alur pengajuan koreksi & approval; deteksi *Mock GPS*.
- [ ] **Payroll & Kasbon**: Perbaiki duplikasi multi-site (`DISTINCT ON (u.id)` / agregasi site), hitung prorata dari `H` nyata, denda **per kejadian telat**, lembur disetujui, *toggle* insentif kinerja, **Daftar Cek Periode (`preflight`)**, potong cicilan **Kasbon**, dan kunci periode (`LOCKED` ➔ `payroll_items` snapshot).
- [ ] **Patroli Opsi A**: Simpan `context_photo_key`, hitung *Velocity Trap* antar pos, tandai *Silent Flag* (`VELOCITY_ANOMALY`), dan deteksi *Missed Checkpoint* per putaran shift.
- [ ] **Serah Terima Shift**: CRUD `HandoverModule` untuk semua divisi + rollover *open issues* ke shift berikutnya.
- [ ] **SOS**: Tolak/fallback koordinat `(0,0)` dan terapkan *debounce* 10 detik per user.
- [ ] **Verify:** Tulis dan jalankan unit test `*.spec.ts` untuk rumus Payroll + Kasbon + Period Lock, Velocity Trap, dan Geofence.

---

### Fase 4: Penggabungan Frontend ke 1 Unified Vite SPA PWA (Opsi 1)

**Target Files:**
- Transform `apps/pwa-field` in-place menjadi **Unified Vite SPA PWA** (mempertahankan workspace `@patrol/pwa-field` agar skrip monorepo tetap utuh hingga cutover Fase 5).
- Install dependencies di `apps/pwa-field`: `leaflet`, `@types/leaflet`
- Modify: `apps/pwa-field/src/index.css`, `apps/pwa-field/src/sw.ts`, `apps/pwa-field/src/App.tsx`, `apps/pwa-field/src/pages/LoginPage.tsx`, `ProfilePage.tsx`, `DashboardPage.tsx`, `PatrolScanPage.tsx`
- Create: `apps/pwa-field/src/components/layout/UnifiedShell.tsx` (Desktop Sidebar 264px + Topbar 60px + Mobile Bottom Nav 4 Menu + SOS), `apps/pwa-field/src/components/ProtectedRoute.tsx` (role-aware), `apps/pwa-field/src/hooks/useLiveLocationTracker.ts`, `apps/pwa-field/src/components/tracking/LiveTrackingMap.tsx`
- Create (Lazy-loaded Admin & Unified Pages): `AdminDashboardPage.tsx`, `AdminAttendancePage.tsx`, `AdminPatrolPage.tsx` (Live Tracking + Timeline + Serah Terima Shift + Perlu Ditinjau), `AdminSosPage.tsx`, `AdminLeavePage.tsx`, `AdminPayrollPage.tsx` (Daftar Cek Periode + Hitung Gaji + Kasbon + Slip Preview Modal), `AdminLocationsPage.tsx` (Area & Pos + Cetak QR), `AdminEmployeesPage.tsx`, `AdminSettingsPage.tsx` (Aturan Kerja + Audit Log), `HandoverPage.tsx`

**Steps:**
- [x] **Setup & Service Worker Hardening (`sw.ts`)**: Install `leaflet` + `@types/leaflet` di `apps/pwa-field`. Batasi cache API Workbox di `sw.ts` **hanya** untuk endpoint operasional aman (`/sites`, `/checkpoints`, `/attendance/today`, `/handovers/open-issues`)—dilarang keras men-cache `/payroll`, `/users`, `/audit-logs`, atau `/media`. Perbarui URL notifikasi SOS ke `/darurat-sos`.
- [x] **Design System `#0B0B0D` + Gold `#D4A84B` & Role-Aware `UnifiedShell`**:
  - Terapkan palet 60-30-10 (`#0B0B0D`, `#111113`, `#1A1A1D`, `#242428`, `#2E2E32`, `#D4A84B`), font `Inter`, ikon hanya `Lucide React`, nol emoji.
  - Admin / HR & Finance & Supervisor: Sidebar X-style 264px (`Beranda`, `Absensi`, `Patroli & Tugas`, `Darurat SOS`, `Izin & Cuti`, `Gaji & Laporan`, `Lokasi & Pos QR`, `Karyawan`, `Pesan Siaran`, `Pengaturan`).
  - Petugas Lapangan: Mobile Bottom Nav 4 menu (`Beranda`, `Tugas`, `Riwayat & Izin`, `Profil`) + `pb-24` + tap target `>= 44px` + tombol Panic SOS tahan 3 detik.
- [x] **Live Tracking Petugas (Tahap 2–3)**:
  - `useLiveLocationTracker`: `watchPosition` + throttle **8–10 detik atau > 15 meter** (Haversine), aktif **hanya** setelah `Absen Masuk` hingga `Absen Pulang`, mengirim `officer:location` via Socket.io ber-JWT.
  - `LiveTrackingMap`: Leaflet Multi-Officer dengan `L.divIcon` per divisi (`Security` biru, `Cleaning Service` toska, `Driver` oranye), animasi *smooth slide* (CSS transform transition), legenda peta, radius geofence, dan mode **Ikuti Petugas (Single-Focus)**.
- [x] **Halaman Admin & Lapangan Bebas `.php` & Bebas Mock Data**:
  - Hapus seluruh rute `.php` dari `App.tsx` (ganti ke `/beranda`, `/absensi`, `/patroli`, `/darurat-sos`, `/izin-cuti`, `/gaji`, `/lokasi`, `/karyawan`, `/siaran`, `/pengaturan`, `/tugas`, `/riwayat`, `/profil`).
  - Perbaiki `ProfilePage.tsx` agar membaca data asli `/auth/me` (hapus `"Muhamad Naufal"`), dan perbaiki `PatrolScanPage` (blokir galeri, Opsi A *Wide-Frame Context Photo* & *Random Challenge*).
  - Bangun halaman Admin & Finance lazy-loaded terhubung ke API v2 (`/payroll/*`, `/handovers/*`, `/patrol/review-queue`, `/audit-logs`, `/users`, `/sites`, `/checkpoints`, `/sos/*`) lengkap dengan Modal Preview Slip Gaji aman tanpa `window.open` HTML mentah.
- [x] **Verify:** Jalankan `npm run build --workspace=@patrol/pwa-field` + cek chunk splitting Vite + `npm run typecheck` tanpa error.

---

### Fase 5: Verifikasi Menyeluruh, Backup/DR & Cutover Produksi

**Steps:**
- [x] **SPA Routing & Production WebSocket Fix**:
  - Tambahkan `apps/pwa-field/public/_redirects` (`/* /index.html 200`) dan `apps/pwa-field/vercel.json` agar refresh route (`/beranda`, `/gaji`, `/patroli`) tidak 404 di Cloudflare Pages / Vercel.
  - Perbaiki resolusi `socketUrl` di `useLiveLocationTracker.ts` & `LiveTrackingMap.tsx` agar otomatis mengambil origin dari `VITE_WS_URL` atau `VITE_API_URL` (tanpa `/api/v1`) saat frontend & backend berbeda domain.
- [x] **Backup/DR & E2E Smoke Spec**:
  - Buat skrip otomasi backup/restore (`scripts/backup-db.ps1` untuk `pg_dump` + instruksi PITR Supabase/PostgreSQL) dan E2E smoke spec (`e2e/v2-unified-smoke.spec.ts`).
- [x] **Verifikasi Menyeluruh**:
  - Jalankan seluruh unit test backend (`npm test --workspace=@patrol/backend`) dan build seluruh workspace (`npm run build`).
  - Catat langkah deploy & cutover produksi (Supabase migrations `017`–`019` ➔ Render Backend env & CORS ➔ Cloudflare Pages / Vercel Unified Vite SPA ➔ nonaktifkan URL lama).
