# Dokumen Teknis Sistem v2.0
# Patrol & Facility Management System — PT Berdikari Maju Selaras

- **Acuan PRD**: [2026-12-05-patrol-system-v2-prd.md](2026-12-05-patrol-system-v2-prd.md)
- **Versi**: `2.0 (Unified Vite SPA PWA + NestJS Node.js)`
- **Tanggal**: 5 Desember 2026
- **Tema Resmi**: Dark Mode Command Center (`#0B0B0D` / `#1A1A1D`) + Brand Gold (`#D4A84B`), aturan **60-30-10**, Font **Inter**, Ikon **Lucide React**.

---

## 1. Desain Rinci

### 1.1 Modul Aplikasi & Mockup Layar

Aplikasi dibangun sebagai **1 Aplikasi Web Terpadu** (`apps/app` / Vite SPA PWA) dengan pemisahan *Layout Shell* otomatis berdasarkan role setelah login (via `React.lazy` agar HP petugas tidak mengunduh modul berat Admin/Finance).

#### A. Mockup Shell Desktop: Admin / HR & Finance (Sidebar X-Style 264px + Topbar 60px)

```text
+-----------------------------------------------------------------------------------+
| [Logo Emas BMS]  |  Beranda / Ringkasan Operasional   [Cari...] [Online] [Bell] [A]|
|------------------+----------------------------------------------------------------|
| OPERASIONAL      |  Ringkasan Operasional Hari Ini          [Semua Lokasi v]      |
| > Beranda        |  +------------+ +------------+ +------------+ +------------+   |
|   Absensi    (3) |  | Hadir: 18  | | Telat: 2   | | Pos Scan:  | | SOS Aktif: |   |
|   Patroli & Tgs  |  |            | |            | | 24 / 30    | | 0          |   |
|   Darurat SOS    |  +------------+ +------------+ +------------+ +------------+   |
|   Izin & Cuti    |                                                                |
|                  |  +----------------------------------+ +----------------------+ |
| KEUANGAN & HR    |  | Peta Live Petugas (On-Duty)      | | Perlu Dibereskan (3) | |
|   Gaji & Laporan |  | [Security] [Cleaning] [Driver]   | | - 2 Lupa Absen Plg   | |
|                  |  |  o Hendra (Ikuti)                | | - 1 Scan Tak Wajar   | |
| DATA MASTER      |  |  o Akmal                         | | [Buka Penanganan]    | |
|   Lokasi & Pos QR|  | [Legenda: Biru/Toska/Oranye]     | +----------------------+ |
|   Karyawan   (1) |  +----------------------------------+                          |
|                  |                                                                |
| SISTEM           |  +-----------------------------------------------------------+ |
|   Pesan Siaran   |  | Timeline Aktivitas Terbaru (1 Lajur Rata Kiri, Tanpa Garis| |
|   Pengaturan     |  | Menembus Empty State)                                     | |
|------------------|  +-----------------------------------------------------------+ |
| [Avatar] Admin   |  Bg: #0B0B0D | Surface: #1A1A1D | Accent Active: #D4A84B       |
+-----------------------------------------------------------------------------------+
```

#### B. Mockup Live Tracking & Peta Spasial (`/patroli` ➔ Tab `Live Tracking & Peta`)

```text
+-----------------------------------------------------------------------------------+
| Patroli & Tugas   [Live Tracking & Peta*] [Timeline] [Serah Terima] [Perlu Ditinjau]
+-----------------------------------------------------------------------------------+
| Filter: [Semua Lokasi v] [Semua Divisi v] [Dari: 01/12] [Sampai: 05/12] [Terapkan]|
+-----------------------------------------------------+-----------------------------+
|                                                     | Petugas Sedang Tugas (4)    |
|   [Peta Leaflet Dark/Neutral + Radius Geofence]     | +-------------------------+ |
|                                                     | | Hendra (Security)       | |
|      ( ( o Hendra - Security ) )                    | | Bogor • Update 4d lalu  | |
|                                                     | | [Ikuti Petugas]         | |
|            o Akmal - Cleaning                       | +-------------------------+ |
|                                                     | | Akmal (Cleaning)        | |
|   Legenda: [● Security] [● Cleaning] [● Driver]     | | Bogor • Update 9d lalu  | |
|   [--- Batas Geofence]  [Rute: Khusus 1 Petugas]    | | [Ikuti Petugas]         | |
|   Mode Fokus: [Hendra Wijaya v]  [Tampilkan Semua]  | +-------------------------+ |
+-----------------------------------------------------+-----------------------------+
```

#### C. Mockup Gaji & Laporan (`/gaji` — Daftar Cek Periode, Hitung Gaji & Kasbon)

```text
+-----------------------------------------------------------------------------------+
| Gaji & Laporan    [Hitung Gaji & Slip*] [Kasbon Karyawan] [Ekspor Laporan]        |
+-----------------------------------------------------------------------------------+
| Periode: [Desember 2026 v]  Status: [DRAFT - Belum Dikunci]                       |
| ! DAFTAR CEK PERIODE: 2 Lupa Absen Pulang · 1 Lembur Pending · 1 Scan Tak Wajar   |
|   [Buka Tab Perlu Dibereskan ->]   [Toggle Insentif Kinerja: AKTIF]               |
+-----------------------------------------------------------------------------------+
| Nama Karyawan     | Hadir | Telat | Lembur | Gaji+Tunj | Kasbon | Diterima | Aksi |
|-------------------|-------|-------|--------|-----------|--------|----------|------|
| Hendra Wijaya     | 22    | 1x    | 4 jam  | 6.500.000 | -200rb | 6.450.000| Slip |
| Akmal Subagja     | 20    | 0x    | 0 jam  | 4.800.000 |      0 | 4.800.000| Slip |
+-----------------------------------------------------------------------------------+
|                         [Simpan Draft]   [Kunci Periode & Terbitkan Slip (#D4A84B)]|
+-----------------------------------------------------------------------------------+
```

#### D. Mockup Mobile PWA Petugas Lapangan (`375x812` — 4 Menu Bawah + SOS)

```text
+-----------------------------------+
| [BMS] Kantor Pusat Bogor   [Bell] |
|-----------------------------------|
| Hendra Wijaya • Security          |
| Shift Pagi (07:00 - 15:00)        |
| Status: Sedang Bertugas (06:55)   |
| [!] Ada 1 catatan shift lalu      |
|                                   |
| +---------------+ +-------------+ |
| | Absen Pulang  | | Scan Pos QR | |
| | (Lokasi+Foto) | | (Patroli)   | |
| +---------------+ +-------------+ |
| +---------------+ +-------------+ |
| | Serah Terima  | | Lapor       | |
| | Shift         | | Kejadian    | |
| +---------------+ +-------------+ |
|                                   |
| [   TAHAN 3 DETIK: DARURAT SOS  ] |  <-- Merah #FF3B30, >= 48px tinggi
|-----------------------------------|
| [Beranda*] [Tugas] [Riwayat] [Saya]| <-- Bottom Nav, min tap 44x44px, pb-24
+-----------------------------------+
```

---

### 1.2 Sequence Diagram per Fitur Utama

#### 1) Live Tracking Petugas (`On-Duty Only` via Socket.io + Redis GEO)

```mermaid
sequenceDiagram
    autonumber
    participant PWA as PWA Petugas (watchPosition)
    participant API as NestJS EventsGateway
    participant Redis as Redis GEO & Hash (TTL 75s)
    participant Admin as Monitor Admin/Supervisor (Leaflet)

    Note over PWA: Aktif hanya setelah Absen Masuk
    PWA->>API: Connect WebSocket + JWT Bearer
    API->>API: Verify JWT & active user -> attach client.data.user
    Admin->>API: emit("tracking:join", { siteId })
    API->>Redis: getOnlineOfficers(siteId)
    API-->>Admin: Snapshot daftar petugas online

    loop Setiap 8-10 detik ATAU pindah > 15 meter
        PWA->>API: emit("officer:location", { lat, lng, heading, accuracy })
        API->>API: Validasi lat/lng (tolak 0,0 / NaN)
        API->>Redis: GEOADD + SETEX tracking:officer:{id} 75s
        opt Baru online
            API-->>Admin: emit("officer:online", OfficerPresencePayload)
        end
        API-->>Admin: emit("officer:location_update", OfficerLocationPayload)
        Admin->>Admin: Slide marker smooth + panTo jika Follow Mode aktif
    end

    Note over PWA: Petugas tekan Absen Pulang
    PWA->>API: emit("officer:offline")
    API->>Redis: DEL + ZREM tracking:officers:geo
    API-->>Admin: emit("officer:offline", { officerId })
```

#### 2) Scan QR Kertas Opsi A Anti-Curang

```mermaid
sequenceDiagram
    autonumber
    participant Petugas as PWA Petugas (Live Camera Only)
    participant API as NestJS PatrolService
    participant Storage as Private Object Storage
    participant DB as PostgreSQL/PostGIS

    Petugas->>Petugas: Scan QR (Galeri upload diblokir)
    Petugas->>Petugas: Auto-capture Wide-Frame Context Photo
    opt 20-30% Acak / Pos Rawan
        Petugas->>Petugas: Tampilkan Random Micro-Challenge (3 detik)
    end
    Petugas->>API: POST /api/v1/patrol/scan (qrToken, lat, lng, contextPhoto, idempotencyKey)
    API->>Storage: Upload Private Photo (mengembalikan objectKey)
    API->>DB: Cek jarak & jeda waktu dari scan terakhir (Velocity Trap)
    alt Kecepatan tidak wajar (mis. > 8 m/s antar pos jalan kaki) atau di luar radius
        API->>DB: Simpan patrol_logs + fraud_flags = ["VELOCITY_ANOMALY"] (Silent Flag)
    else Normal
        API->>DB: Simpan patrol_logs (status: VALID)
    end
    API-->>Petugas: 201 Created ("Scan Pos Berhasil") — tanpa bocorkan status Silent Flag
```

#### 3) Serah Terima Shift Digital (Semua Divisi)

```mermaid
sequenceDiagram
    autonumber
    participant Outgoing as Petugas Shift Selesai
    participant API as NestJS HandoverService
    participant DB as PostgreSQL
    participant Incoming as Petugas Shift Berikutnya

    Outgoing->>API: POST /api/v1/handovers (division, checklistJson, openIssuesJson)
    API->>DB: Simpan shift_handovers (status: PENDING_ACCEPTANCE)
    API-->>Outgoing: 201 Created
    Incoming->>API: POST /api/v1/attendance/clock-in
    API->>DB: Cek open_issues_json belum selesai di site terkait
    API-->>Incoming: Tampilkan banner "Catatan Shift Sebelumnya" di Beranda
    Incoming->>API: PATCH /api/v1/handovers/:id/accept
    API->>DB: Set accepted_by, accepted_at, status: ACCEPTED + audit_logs
```

#### 4) Payroll Bulanan, Kasbon & *Period Lock*

```mermaid
sequenceDiagram
    autonumber
    participant HR as Admin / HR & Finance
    participant API as NestJS PayrollService
    participant DB as PostgreSQL

    HR->>API: GET /api/v1/payroll/preflight?month=12&year=2026
    API->>DB: Hitung Daftar Cek (Lupa Pulang, Lembur Pending, Silent Flag, Kasbon Aktif)
    API-->>HR: Tampilkan ringkasan pengecualian (non-blocking)
    HR->>API: POST /api/v1/payroll/calculate (month, year, usePerformanceBonus)
    API->>DB: Ambil work_rules aktif (effective_date) + attendances + loans
    API->>DB: Simpan/update payroll_periods (DRAFT) & payroll_items (1 baris per user_id)
    HR->>API: POST /api/v1/payroll/periods/:id/lock
    API->>DB: Ubah status -> LOCKED, kurangi saldo employee_loans, tulis audit_logs
    API-->>HR: Slip Gaji siap di-preview & cetak PDF
```

---

### 1.3 Fungsi Aplikasi, Diagram Database (ERD) & Class/Module Diagram

#### A. Entity Relationship Diagram (ERD Inti v2.0)

```mermaid
erDiagram
    users ||--o{ user_site_assignments : "ditugaskan"
    sites ||--o{ user_site_assignments : "memiliki"
    sites ||--o{ checkpoints : "punya pos QR"
    users ||--o{ attendances : "absen"
    users ||--o{ patrol_logs : "scan pos"
    checkpoints ||--o{ patrol_logs : "diverifikasi"
    users ||--o{ shift_handovers : "serah terima"
    users ||--o{ emergency_alerts : "picu SOS"
    users ||--o{ employee_loans : "kasbon"
    employee_loans ||--o{ loan_installments : "cicilan"
    payroll_periods ||--o{ payroll_items : "snapshot gaji"
    users ||--o{ payroll_items : "menerima"
    users ||--o{ audit_logs : "pelaku aksi"
```

#### B. Ringkasan Tabel Baru & Perluasan Skema v2.0
- `users`: tambah `privacy_consent_at`, `privacy_policy_version`.
- `work_rules`: `id, site_id (nullable=global), effective_date, work_hours_per_day, grace_minutes, late_penalty_per_event, overtime_rate_per_hour, performance_bonus_enabled, performance_bonus_amount, created_by`.
- `payroll_periods`: `id, month, year, status (DRAFT|LOCKED|PAID), locked_by, locked_at, created_at`.
- `payroll_items`: `id, period_id, user_id (UNIQUE per period), hadir_days, late_events, overtime_hours, base_pay, meal_allowance, overtime_pay, performance_bonus, late_deduction, loan_deduction, bpjs_deduction, net_pay, snapshot_rules_json`.
- `employee_loans` & `loan_installments`: `id, user_id, principal_amount, remaining_balance, monthly_installment, status (ACTIVE|PAID_OFF)`.
- `shift_handovers`: perluas dengan `division, checklist_json, open_issues_json, accepted_by, accepted_at, reviewed_by, status`.
- `patrol_logs`: perluas dengan `context_photo_key, challenge_type, travel_velocity_mps, fraud_flags (JSONB), idempotency_key (UNIQUE)`.
- `audit_logs` (*append-only*): `id, actor_id, action, entity, entity_id, before_json, after_json, reason, ip_address, created_at`.

#### C. Class / Module Diagram Backend (`apps/backend/src/modules`)

```mermaid
classDiagram
    class AuthModule { +login() +register() +me() +acceptPrivacy() +updateOwnPassword() }
    class UsersModule { +findAllAdminOnly() +approve() +reject() +manageRbac() }
    class AttendanceModule { +clockIn() +clockOut() +requestCorrection() +approveCorrection() }
    class PatrolModule { +scanCheckpointWithAntiFraud() +getTimeline() +getReviewQueue() }
    class HandoverModule { +createHandover() +acceptHandover() +getOpenIssues() }
    class PayrollModule { +preflightCheck() +calculateMonthly() +lockPeriod() +manageLoans() }
    class GatewayModule { +handleConnectionJwt() +handleOfficerLocation() +broadcastSos() }
    class StorageModule { +uploadPrivate() +getSignedUrl15m() +purgeExpired180dCron() }
    class AuditModule { +recordImmutableLog() +queryLogs() }
```

---

## 2. Spesifikasi Teknis & Keamanan

### 2.1 Kontrak API & WebSocket (Bebas `.php`)
- **Base Prefix**: `/api/v1/*` (seluruh rute `.php` dan `LegacyController` dihapus).
- **Endpoint Kunci Baru/Perbaikan**:
  - `POST /api/v1/auth/privacy-consent` — catat persetujuan UU PDP.
  - `PATCH /api/v1/auth/users/:id/password` — hanya `self` (wajib `currentPassword`) atau `ADMIN_SUPER`.
  - `GET /api/v1/media/signed-url?key=...` — terbitkan *Signed URL* 15 menit setelah cek kepemilikan/RBAC.
  - `GET /api/v1/handovers`, `POST /api/v1/handovers`, `PATCH /api/v1/handovers/:id/accept`.
  - `GET /api/v1/payroll/preflight`, `POST /api/v1/payroll/calculate`, `POST /api/v1/payroll/periods/:id/lock`, `CRUD /api/v1/payroll/loans`.
- **WebSocket Events (Socket.io + JWT Handshake)**:
  - `tracking:join` / `tracking:leave` (khusus `MONITOR_ROLES`)
  - `officer:location` (PWA ➔ Server) ➔ `officer:location_update` (Server ➔ Monitor)
  - `officer:online` / `officer:offline`
  - `sos:new`

### 2.2 Kontrol Keamanan PII (UU PDP No. 27/2022 & ISO/IEC 27001)
1. **Zero Public Uploads**: `@fastify/static` untuk `/uploads/` dimatikan; media disimpan di Private Object Storage dan diakses via Signed URL 15 menit.
2. **Media Retention Cron**: Pekerjaan terjadwal harian (`03:00 WIB`) menghapus file media > **180 hari** dan mencatat penghapusan di `audit_logs`.
3. **CORS Strict Whitelist**: Tolak seluruh origin di luar `CORS_ORIGIN` pada REST dan WebSocket.
4. **Fail-Fast Environment**: Backend gagal start jika `JWT_ACCESS_SECRET` atau `DATABASE_URL` kosong di produksi; verifikasi sertifikat TLS PostgreSQL diaktifkan.
5. **Immutable Audit Trail**: Tidak ada endpoint `PUT`/`DELETE` untuk `audit_logs`.

---

## 3. Konfigurasi ATD (Arsitektur, Topologi & Deployment)

### 3.1 Konfigurasi Aplikasi & Tech Stack
- **Frontend Terpadu (`apps/app`)**: React 18, TypeScript, Vite 5, Tailwind CSS 3.4, `vite-plugin-pwa` (Workbox), `react-router-dom` v6, `leaflet`, `lucide-react`, `idb` (IndexedDB), `socket.io-client`.
- **Backend (`apps/backend`)**: Node.js 20 LTS, NestJS 10, Fastify, PostgreSQL 17 + PostGIS 3.5 (`pg`), Redis 7 (`ioredis`), Socket.io, `bcryptjs` (cost >= 10), `exceljs`, `jspdf`.
- **Shared Contract (`packages/types`)**: Single Source of Truth untuk seluruh DTO, Enum, dan Event WebSocket.

### 3.2 Keputusan Arsitektur (ADR)
- **ADR-01 (Unified Vite SPA vs Next.js + Vite)**: Memilih 1 aplikasi Vite SPA PWA dengan `React.lazy` per peran agar bebas bug offline SSR dan bebas duplikasi logika antar aplikasi.
- **ADR-02 (Redis GEO + TTL 75s untuk Live Tracking)**: Menghindari ribuan `UPDATE` koordinat ke PostgreSQL; posisi live disimpan di memori Redis dan otomatis kedaluwarsa jika perangkat terputus.
- **ADR-03 (Private Object Storage + Signed URL vs Base64 TEXT di DB)**: Menghilangkan pembengkakan ukuran backup DB serta menutup kebocoran foto swafoto publik.

### 3.3 Topologi Multi-Situs & Strategi Backup/DR

```text
[Site 1: Kantor Pusat] ──┐
[Site 2: Pabrik]       ──┼──(HTTPS + WSS / TLS 1.3)──▶ [CDN / Edge (Cloudflare)]
[Site 3: Gudang]       ──┤                                     │
[Armada Logistik]      ──┘             ┌───────────────────────┴───────────────────────┐
                                       ▼                                               ▼
                       [Unified Vite SPA PWA (Static)]                 [NestJS Backend API + WS]
                                                                               │
                                              ┌────────────────────────────────┼────────────────────────────────┐
                                              ▼                                ▼                                ▼
                                    [PostgreSQL 17 + PostGIS]           [Redis 7 (GEO/RateLimit)]      [Private Object Storage]
                                    (PITR + Daily AES-256 Dump)                                        (Signed URL + 180d Purge)
```

- **Strategi Backup 3-2-1 & DR**:
  - **PITR (WAL Archiving)** aktif terus-menerus (**RPO `≤ 5 menit`**).
  - **Automated Daily Encrypted `pg_dump`** pukul `02:00 WIB` disimpan ke bucket privat + salinan arsip off-site.
  - **Uji Restore Bulanan**: Simulasi pemulihan ke staging DB tiap bulan untuk menjamin **RTO `≤ 2 jam`**.

---

## 4. Interkoneksi Sistem

1. **Unified PWA ⇄ NestJS API**: REST JSON (`/api/v1/*`) dengan `Authorization: Bearer <JWT>`. Antrean offline memakai `IndexedDB` + `idempotency_key` UUID.
2. **Unified PWA ⇄ NestJS WebSocket**: Koneksi Socket.io menyertakan `auth: { token }`, mengirim `officer:location` tiap `8–10s` atau `> 15m` saat shift aktif, dan menerima `sos:new` / `officer:location_update`.
3. **NestJS ⇄ PostgreSQL / PostGIS**: Validasi geofence memakai `ST_DWithin` / `ST_Distance` SRID 4326; seluruh query memakai parameterized `$1, $2`.
4. **NestJS ⇄ Private Object Storage**: Upload server-side / pre-signed upload dan generasi Signed URL 15 menit.
5. **NestJS ⇄ WhatsApp Gateway**: Pengiriman pesan darurat SOS otomatis berisi nama petugas, site, waktu, dan tautan Google Maps koordinat valid.

---

## 5. Spesifikasi Material & Infrastruktur

| Komponen | Spesifikasi Minimum Standar Operasional |
| :--- | :--- |
| **Perangkat Petugas Lapangan** | Smartphone Android 10+ / iOS 15+, RAM ≥ 3 GB, GPS aktif, kamera belakang autofocus (scan QR), Chrome/Safari terbaru. |
| **Media Checkpoint Lapangan** | Stiker/papan **QR Code Kertas Dilaminasi Tahan Air & UV** (ukuran min `8x8 cm`), ditempel permanen di dinding/tiang pos pada area bercahaya cukup (tidak memantul silau). |
| **Perangkat Admin / HR / Supervisor** | Laptop/PC browser modern (resolusi ≥ `1280x720`) atau Tablet/HP untuk monitoring darurat. |
| **Server Backend & Database** | Backend Node.js ≥ 1 vCPU / 1 GB RAM; PostgreSQL 17 + PostGIS 3.5 (storage awal ≥ 10 GB); Redis 7 (≥ 256 MB). |
| **Estimasi Kapasitas Media (180 Hari)** | Asumsi 50 petugas × 4 foto terkompresi (`~150 KB`/foto) × 180 hari ≈ **5.4 GB** di Private Object Storage (otomatis stabil di kisaran tersebut karena cron *auto-purge* 180 hari). |
