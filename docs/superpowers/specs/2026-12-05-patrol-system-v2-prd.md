# Product Requirements Document (PRD) — v2.0
# Patrol & Facility Management System (PT Berdikari Maju Selaras)

---

## 1. Metadata Dokumen, Kontrol Versi & Matriks Persetujuan

| Atribut | Detail |
| :--- | :--- |
| **Nama Produk** | Patrol & Facility Management System (Enterprise In-House / Beli Putus) |
| **Versi Dokumen** | `2.0 — Baseline PRD (Perombakan Menyeluruh)` |
| **Tanggal** | 5 Desember 2026 |
| **Status** | Draft Final untuk Persetujuan |
| **Lingkup Organisasi** | Single-Tenant In-House Corporate (1 Perusahaan, Multi-Site: Kantor Pusat, Pabrik, Gudang, Logistik) |
| **Bahasa Aplikasi** | Bahasa Indonesia Operasional (Bebas istilah teknis/developer & bebas `.php` legacy) |
| **Zona Waktu Default** | `Asia/Jakarta` (WIB / UTC+7) |
| **Standar Acuan** | ISO/IEC/IEEE 29148, UU PDP No. 27/2022, ISO/IEC 27001, OWASP ASVS, BS 7499 / BS 10800, BS 8484:2022, WCAG 2.1 AA |

### Matriks Persetujuan (RACI)

| Peran | Tanggung Jawab |
| :--- | :--- |
| **HR & Finance / Admin** | Pemilik aturan kerja, data karyawan, validasi absensi/kasbon, dan finalisasi & penguncian (*Period Lock*) payroll bulanan. |
| **Supervisor / Chief** | Pemilik operasional lapangan: monitoring peta/timeline, *welfare check*, tinjauan serah terima shift, dan penanganan darurat SOS. |
| **Engineering Lead** | Penerjemahan PRD ke *Implementation Plan*, arsitektur Vite SPA PWA + NestJS, keamanan PII, dan *Backup/DR*. |

---

## 2. Executive Summary, Problem Space & Strategic Fit

### 2.1 Elevator Pitch
Aplikasi web terpadu (*Unified Vite React PWA + NestJS Backend*) untuk mengelola absensi berbasis GPS & swafoto, patroli & tugas lapangan 3 divisi + staff, serah terima shift digital, penanganan darurat SOS, serta perhitungan gaji bulanan & kasbon yang terhubung langsung ke keaktifan karyawan secara akurat, aman secara hukum, dan mudah dipakai oleh pengguna awam (*gaptek-friendly*).

### 2.2 Masalah yang Diselesaikan (Dari Audit Live & Audit Kode Langkah 1)
1. **Integritas Payroll & Absensi Rusak**: Karyawan dengan `Hadir = 0` tetap menerima gaji penuh, duplikasi baris karyawan multi-site, absen telat 3–6 jam terbaca `Tepat Waktu`, dan tidak ada penguncian periode.
2. **Celah Keamanan PII Kritis (Risiko Hukum UU PDP)**: Endpoint `.php` legacy terbuka tanpa autentikasi, IDOR reset password akun lain, `GET /users` membocorkan data gaji ke seluruh role, Socket.io tanpa JWT, foto swafoto `/uploads/` terbuka publik, dan tidak ada *Audit Trail* maupun otomasi *Backup/PITR*.
3. **Fragmentasi 2 Frontend & UX Penuh AI Slop**: `web-admin` dan `pwa-field` memiliki logika/data berbeda (Profil PWA menampilkan nama fiktif `"Muhamad Naufal"`), penuh mock data statis, URL `.php`, serta istilah teknis yang membingungkan petugas lapangan.
4. **Celah Kecurangan Lapangan**: Scan QR kertas rentan difoto lalu di-scan ulang dari pos jaga tanpa patroli nyata.

---

## 3. Kerangka Kepatuhan Internasional & Manajemen Risiko

| Standar | Penerapan Konkret di Sistem |
| :--- | :--- |
| **UU PDP No. 27/2022** | Persetujuan privasi (*Privacy Notice*) saat onboarding karyawan untuk pengambilan swafoto & GPS; pemisahan ketat akses data gaji/NIK; penghapusan/anonimisasi saat karyawan berhenti; retensi media **180 hari**. |
| **ISO/IEC 27001 & OWASP ASVS** | RBAC ditegakkan di backend; penutupan total `LegacyController`; JWT wajib pada REST & WebSocket; Private Object Storage + *Signed URL* (15 menit); enkripsi TLS terverifikasi; *Immutable Audit Trail*. |
| **BS 7499 / BS 10800** | *Shift Handover Logbook* untuk semua divisi; buku catatan *append-only*; eskalasi *Missed Checkpoint* (*Welfare Check*) oleh Supervisor. |
| **BS 8484:2022** | Panic Button SOS mekanisme tahan 3 detik; validasi koordinat non-`(0,0)`; *debounce* anti-duplikat 10 detik; jalur eskalasi cepat ke Command Center & WhatsApp Supervisor. |
| **WCAG 2.1 AA** | Kontras teks memadai, `<label>` & `aria-label` lengkap, *tap target* mobile minimal `44x44px`, navigasi keyboard (`Escape` tutup modal). |

---

## 4. Objectives, Key Results (OKRs) & Target Keberhasilan (SLOs)

- **OKR-1 (Akurasi Finance & HR)**: 100% slip gaji bulanan berasal dari data absensi, lembur disetujui, denda per kejadian telat, kasbon, dan *toggle* insentif kinerja yang terkunci (*Period Lock*) dengan **0 duplikasi karyawan**.
- **OKR-2 (Keamanan PII)**: **0 endpoint tanpa autentikasi** (selain `/health`, `/auth/login`, `/auth/register`), **0 akses publik** ke foto swafoto/bukti, dan **100% aksi sensitif** tercatat di `audit_logs`.
- **OKR-3 (Kemudahan Pengguna Gaptek)**: Petugas lapangan dapat melakukan *Absen Masuk*, *Scan Pos/Tugas*, atau *Serah Terima Shift* dalam **≤ 3 ketukan**, dengan bahasa Indonesia sehari-hari.
- **SLO Teknis**:
  - Waktu muat awal aplikasi di HP 4G: `< 3 detik` (berkat *route-based lazy loading*).
  - **RPO Backup Database**: `≤ 5 menit` (via PITR) / `≤ 24 jam` (daily encrypted dump). **RTO**: `≤ 2 jam`.

---

## 5. Persona, Matriks Peran & Kebijakan RBAC

| Peran | Deskripsi | Hak Akses Utama | Batasan Ketat |
| :--- | :--- | :--- | :--- |
| **Admin / HR & Finance** | Satu peran manajemen penuh (menggabungkan pengaturan aturan, data karyawan, kasbon, absensi, dan payroll). | Kelola Area/Pos, Karyawan, Aturan Kerja & Tarif, Hub `Perlu Dibereskan`, Izin/Cuti, Kasbon, Hitung & Kunci Payroll, Ekspor PDF/Excel, Lihat `Audit Log`. | Tidak bisa menghapus/mengubah `audit_logs` (*append-only*). |
| **Supervisor / Chief** | Pengawas operasional lapangan & komandan regu. | Pantau Peta Spasial & Timeline, Tinjau *Serah Terima Shift*, *Welfare Check* pos terlewat, Audit Foto Curang (*Silent Flag*), Tindak Lanjut & Resolusi **SOS**. | Tidak bisa melihat/mengubah tarif gaji, slip gaji karyawan lain, atau kasbon. |
| **Petugas Lapangan** (`Security`, `Cleaning`, `Driver`, `Staff`) | Pelaksana tugas harian di site. | Absen Masuk/Pulang (GPS+Foto), Scan QR / Tugas Divisi, Serah Terima Shift, Ajukan Koreksi Lupa Pulang / Izin, Riwayat Pribadi, Panic SOS. | **Dilarang keras** mengakses data/gaji karyawan lain, mengirim Broadcast, atau menyelesaikan tiket SOS (`SOS:RESOLVE` dicabut). |

---

## 6. Arsitektur Sistem & Peta Navigasi (Unified Vite SPA + Node.js)

### 6.1 Keputusan Arsitektur
- **Frontend**: **1 Aplikasi Terpadu** berbasis **Vite + React 18 + Tailwind CSS + `vite-plugin-pwa` (Workbox)** — menggabungkan `web-admin` dan `pwa-field` menjadi 1 URL bersih. Memakai **`React.lazy`** per peran agar HP petugas tidak mengunduh library berat admin (`exceljs`, `jspdf`, `leaflet` command center).
- **Backend**: **`apps/backend` (Node.js + NestJS + Fastify + PostgreSQL 17/PostGIS + Redis + Socket.io)** dipertahankan dan dirombak keamanannya. Seluruh `LegacyController` dan rute `.php` dihapus permanen.
- **Media Storage**: **Private Object Storage** (Supabase Private Bucket / Cloudflare R2) diakses via **Signed URL** berbatas waktu 15 menit.

### 6.2 Peta Navigasi Ramping (Bebas `.php`)
- **Tampilan Admin / HR & Finance (Desktop Sidebar — Menu Utama Terstruktur)**:
  1. `Beranda` (`/beranda`) — Ringkasan operasional & kartu pintasan ke hal yang perlu dibereskan.
  2. `Absensi` (`/absensi`) — Tab: **Harian** · **Perlu Dibereskan** *(Lupa Pulang, Luar Radius, Fake GPS)* · **Lembur**.
  3. `Patroli & Tugas` (`/patroli`) — Tab: **Live Tracking & Peta** · **Timeline** · **Serah Terima Shift** · **Perlu Ditinjau** *(Pos Terlewat & Indikasi Scan Tak Wajar)*.
  4. `Darurat SOS` (`/darurat-sos`) — Daftar alarm aktif, peta lokasi, & riwayat penanganan.
  5. `Izin & Cuti` (`/izin-cuti`) — Pengajuan & persetujuan izin/sakit/cuti.
  6. `Gaji & Laporan` (`/gaji`) — **Daftar Cek Periode** · **Hitung Gaji Bulanan** · **Kasbon** · **Ekspor Laporan**.
  7. `Lokasi & Pos QR` (`/lokasi`) — **Area & Site** *(Geofence, Shift)* · **Pos & Cetak Stiker QR**.
  8. `Karyawan` (`/karyawan`) — Daftar karyawan, **Persetujuan Akun Baru**, & detail bertab per karyawan (Profil, Absensi, Akun, Kasbon).
  9. `Pesan Siaran` (`/siaran`) & `Pengaturan` (`/pengaturan`) — **Aturan Kerja & Tarif** · **Hak Akses** · **Audit Log**.
- **Tampilan Petugas Lapangan (Mobile Bottom Nav — 4 Menu Inti + SOS)**:
  1. `Beranda` (`/beranda`) — Status shift hari ini & tombol aksi utama sesuai divisi.
  2. `Tugas` (`/tugas`) — Scan QR Patroli (*Security*), Checklist Sanitasi (*Cleaning*), Log Armada (*Driver*), atau Aktivitas (*Staff*) + **Serah Terima Shift**.
  3. `Riwayat & Izin` (`/riwayat`) — Riwayat absensi pribadi, pengajuan koreksi lupa pulang, & pengajuan izin.
  4. `Profil` (`/profil`) — Data diri asli dari `/auth/me`, ganti kata sandi, & persetujuan privasi.
  *(Tombol **Panic SOS** selalu mudah dijangkau dengan mekanisme tahan 3 detik).*

---

## 7. Spesifikasi Fungsional & User Stories (`FR-01` – `FR-08`)

### FR-01: Autentikasi, Onboarding & Privasi PII (UU PDP)
- **User Story**: *Sebagai petugas lapangan baru, saya ingin membaca pemberitahuan singkat tentang penggunaan foto swafoto dan lokasi GPS saat jam kerja sebelum menggunakan aplikasi, agar data pribadi saya terlindungi.*
- **Acceptance Criteria**:
  - **Given** user login pertama kali (`privacy_consent_at` kosong), **When** masuk ke `/beranda`, **Then** muncul layar Persetujuan Privasi singkat dalam bahasa sederhana (*"Foto & lokasi hanya diambil saat Anda absen/patroli selama jam kerja, dan dihapus otomatis setelah 180 hari"*).
  - **Given** user ingin mengganti password via `PATCH /auth/users/:id/password`, **When** `:id` bukan milik user yang login (dan bukan Admin), **Then** backend wajib menolak dengan `403 Forbidden`.

### FR-02: Absensi Geofence, Anti-Fake-GPS & Koreksi Lupa Pulang
- **User Story**: *Sebagai petugas lapangan, saya ingin melakukan Absen Masuk/Pulang dengan GPS dan foto langsung, serta mengajukan koreksi jika lupa absen pulang.*
- **Acceptance Criteria**:
  - **Given** petugas menekan `Absen Masuk` lebih dari batas toleransi awal (misal > 2 jam sebelum jadwal shift), **When** dikirim ke server, **Then** sistem menandai status `Perlu Verifikasi` (tidak otomatis `Tepat Waktu`).
  - **Given** petugas lupa `Absen Pulang` hingga hari berganti, **When** hari kerja berakhir, **Then** status otomatis berubah menjadi **`Lupa Absen Pulang`** (bukan `Sedang Dinas`) dan masuk ke tab `Absensi -> Perlu Dibereskan` di Web Admin; petugas dapat mengajukan koreksi jam pulang + alasan dari HP untuk disetujui HR/Supervisor.
  - **Given** sistem mendeteksi indikator lokasi palsu (*Mock GPS* / akurasi tidak wajar), **When** absen dikirim, **Then** absen tetap tercatat dengan flag **`Indikasi Lokasi Palsu`** untuk ditinjau.

### FR-03: Tugas 3 Divisi & Opsi A Anti-Curang QR Kertas
- **User Story**: *Sebagai Admin/Supervisor, saya ingin memastikan petugas benar-benar mendatangi pos QR kertas dan tidak hanya memindai foto QR dari galeri atau layar HP lain.*
- **Acceptance Criteria**:
  - **Given** aplikasi membuka layar pemindaian QR, **When** kamera berjalan, **Then** opsi unggah foto dari galeri dinonaktifkan 100%; saat QR terbaca, sistem otomatis mengambil **Wide-Frame Context Photo** (memperlihatkan latar dinding/sekitar QR).
  - **Given** petugas memindai Pos A lalu Pos B berjarak 150 meter dalam waktu 5 detik (*Velocity Trap*), **When** data masuk ke backend, **Then** scan tetap diterima agar tidak memutus alur lapangan, namun sistem memberi **Silent Flag (`Kecepatan Tidak Wajar`)** yang tampil di tab `Patroli & Tugas -> Perlu Ditinjau`.
  - **Given** 20–30% scan secara acak (atau pada pos rawan), **When** QR terbaca, **Then** muncul tantangan 3 detik (*Random Micro-Challenge*, misal: *"Acungkan 2 jari di sebelah stiker QR"* atau foto kamera depan 1 detik).
  - **Given** `akmal` (`CLEANING`) membuka menu `Tugas`, **When** mengisi checklist sanitasi, **Then** seluruh item checklist dalam keadaan **belum tercentang (`false`)** secara default sehingga wajib diperiksa manual.

### FR-04: Serah Terima Shift Digital (*Semua Divisi* — BS 7499)
- **User Story**: *Sebagai petugas yang akan selesai shift (Security, Cleaning, Driver, maupun Staff), saya ingin mengisi serah terima shift kepada petugas shift berikutnya agar kendala dan inventaris tidak terputus.*
- **Acceptance Criteria**:
  - **Given** petugas menekan `Absen Pulang` atau membuka `Serah Terima Shift`, **When** mengisi form, **Then** sistem menampilkan checklist sesuai divisinya (Security: kondisi pos, kunci/HT; Cleaning: stok alat/sabun & area belum beres; Driver: kondisi armada, BBM & KM akhir; Staff: status tugas harian) + kolom **Catatan Masalah Belum Selesai (*Open Issues*)**.
  - **Given** terdapat *Open Issue* pada shift sebelumnya, **When** petugas shift berikutnya melakukan `Absen Masuk`, **Then** catatan tersebut otomatis muncul di layar Beranda-nya hingga ditandai selesai.
  - **Given** petugas penerima mengonfirmasi serah terima, **When** disubmit, **Then** tercatat stempel waktu kedua pihak (`outgoing` & `incoming`) dan dapat ditinjau oleh Supervisor.

### FR-05: Panic Button SOS & *Missed Checkpoint Escalation* (BS 8484:2022 & BS 7499)
- **User Story**: *Sebagai Supervisor, saya ingin menerima peringatan darurat SOS dengan lokasi valid serta peringatan otomatis jika ada pos patroli yang terlewat.*
- **Acceptance Criteria**:
  - **Given** petugas menahan tombol `Panic SOS` selama **3 detik**, **When** dilepas sebelum 3 detik, **Then** alarm dibatalkan (*anti-false-alarm*).
  - **Given** SOS terpicu saat GPS gagal/bernilai `(0,0)`, **When** dikirim ke backend, **Then** sistem otomatis menggunakan koordinat valid terakhir petugas (atau koordinat site) dan menerapkan *debounce* **10 detik** agar tidak terjadi log ganda di detik yang sama.
  - **Given** jadwal putaran patroli berakhir dan ada pos dengan `0` scan, **When** waktu putaran habis, **Then** status tampil sebagai **`Terlewat (0/6 Pos)`** berwarna merah (bukan `✓`) dan memicu notifikasi *Welfare Check* ke Supervisor.

### FR-06: Command Center Monitoring & Live Tracking Petugas (Multi & Single Focus)
- **User Story**: *Sebagai Supervisor/Admin, saya ingin memantau pergerakan seluruh petugas yang sedang shift secara real-time di peta (seperti tracking Gojek) maupun memfokuskan kamera ke satu petugas, serta membaca timeline yang rapi.*
- **Acceptance Criteria**:
  - **Given** petugas telah melakukan `Absen Masuk` (status sedang bertugas/shift aktif), **When** aplikasi PWA terbuka, **Then** aplikasi mengirim lokasi via Socket.io (`officer:location`) yang di-throttle setiap **8–10 detik atau perpindahan > 15 meter**, dan otomatis berhenti (`officer:offline`) saat `Absen Pulang`.
  - **Given** server menerima `officer:location` dari klien terautentikasi JWT, **When** diproses backend, **Then** posisi disimpan di **Redis** (dengan TTL otomatis) dan di-broadcast (`officer:location_update`) ke room Admin/Supervisor (`site_{siteId}` & `admin_global`).
  - **Given** Admin/Supervisor membuka `Patroli & Tugas -> Live Tracking & Peta`, **When** peta Leaflet tampil, **Then** terlihat seluruh petugas online dengan **ikon marker berbeda per divisi** (`Security`, `Cleaning Service`, `Driver`), bergerak **smooth** (interpolasi, tidak loncat), dilengkapi tombol **"Ikuti Petugas" (Single-Focus Follow Mode)**, **Legenda Peta**, dan **Radius Geofence** (garis rute historis hanya menghubungkan titik milik petugas yang sama).
  - **Given** tab `Timeline` dibuka saat hasil filter kosong, **When** dirender, **Then** tampil pesan *Empty State* yang bersih tanpa garis vertikal menembus kotak pesan, dengan urutan kronologis satu lajur rata kiri.

### FR-07: Payroll Bulanan, Aturan Kerja, Kasbon & *Period Lock*
- **User Story**: *Sebagai HR & Finance, saya ingin menghitung gaji bulanan secara otomatis dari keaktifan, denda per kejadian telat, lembur yang disetujui, potongan kasbon, dan opsional insentif kinerja, lalu menguncinya agar tidak berubah.*
- **Acceptance Criteria**:
  - **Given** HR/Finance membuka `Pengaturan -> Aturan Kerja`, **When** mengubah jam kerja normal (8 jam), toleransi telat (*grace period*), **nominal denda per kejadian telat**, tarif lembur, atau **Toggle Insentif Kinerja** (*Aktif/Nonaktif*), **Then** aturan tersimpan dengan `effective_date` tanpa mengubah periode gaji yang sudah dikunci.
  - **Given** HR/Finance membuka `Gaji & Laporan`, **When** memilih bulan berjalan, **Then** sistem menampilkan **Daftar Cek Periode** terlebih dahulu (jumlah `Lupa Absen Pulang`, `Lembur Belum Disetujui`, dan `Indikasi Scan Curang`) dengan tautan ke `Absensi -> Perlu Dibereskan`.
  - **Given** karyawan dengan `Hadir = 0`, **When** gaji dihitung, **Then** gaji pokok/harian & uang makan dihitung proporsional/prorata sesuai kehadiran nyata (**tidak** otomatis penuh), dan setiap karyawan tampil tepat **1 baris** (`DISTINCT user_id`).
  - **Given** karyawan memiliki saldo **Kasbon** aktif di tab `Kasbon`, **When** periode gaji dihitung & dikunci (`LOCKED ➔ PAID`), **Then** cicilan kasbon otomatis memotong `Gaji Diterima`, saldo piutang berkurang, dan **snapshot** angka gaji tersimpan permanen di `payroll_items`.

### FR-08: Ekspor Laporan, Preview Slip Gaji Aman & Media Retention 180 Hari
- **User Story**: *Sebagai HR & Finance, saya ingin melihat pratinjau Slip Gaji dan mengekspor laporan Excel/PDF secara aman tanpa popup terblokir atau data palsu.*
- **Acceptance Criteria**:
  - **Given** HR/Finance menekan `Slip Gaji`, **When** diklik, **Then** sistem membuka **Modal Preview Slip Gaji** (bukan `window.open` HTML mentah) dengan tombol `Unduh PDF` / `Cetak` yang aman dari XSS.
  - **Given** media swafoto/bukti patroli berusia > 180 hari (atau milik karyawan resign yang melewati batas retensi), **When** cron harian berjalan, **Then** file di Private Object Storage dihapus otomatis dan dicatat di `audit_logs`.

---

## 8. Arsitektur Keamanan PII, Skema Database Baru & Strategi Backup/DR

### 8.1 Penutupan Celah Keamanan (Wajib Sebelum Rilis)
1. Hapus `LegacyController` dan seluruh rute `.php`.
2. Terapkan `RolesGuard` + `PermissionsGuard` ketat pada `GET /users`, `BroadcastController`, `PatrolController`, `CleaningController`, dan `DriverController` (perbaiki bug `LIMIT NaN` menjadi `Math.min(Number(limit) || 50, 100)`).
3. Wajibkan `currentUser.id === userId` atau `ADMIN_SUPER` pada `PATCH /auth/users/:id/password`.
4. Wajibkan verifikasi JWT pada Socket.io `EventsGateway` handshake & otorisasi room per `siteId`.
5. Perbaiki `main.ts` CORS agar menolak origin tak terdaftar di produksi (`cb(new Error('Not allowed'), false)`).
6. Fail-fast startup jika `JWT_ACCESS_SECRET` atau `DATABASE_URL` kosong; aktifkan verifikasi CA TLS PostgreSQL.

### 8.2 Penambahan / Perombakan Skema Database
- `audit_logs` (*append-only*): `id, actor_id, action, entity, entity_id, before_json, after_json, reason, ip_address, created_at`.
- `work_rules`: konfigurasi jam kerja, toleransi telat, **denda per kejadian telat**, tarif lembur, **toggle insentif kinerja**, dan `effective_date`.
- `payroll_periods` & `payroll_items`: status `DRAFT / REVIEW / LOCKED / PAID`, snapshot komponen gaji, dan `locked_by` / `locked_at`.
- `employee_loans` & `loan_installments`: buku kasbon/piutang karyawan & cicilan potong gaji.
- Perluasan `shift_handovers`: `division, checklist_json, open_issues_json, accepted_by, accepted_at, reviewed_by`.
- Perluasan `patrol_logs`: `context_photo_key, challenge_type, travel_velocity_mps, fraud_flags`.
- Perluasan `users`: `privacy_consent_at, privacy_policy_version`.

### 8.3 Strategi Backup Database & Disaster Recovery (3-2-1 + PITR)
- **Automated Daily Encrypted Backup**: `pg_dump` terenkripsi (AES-256) otomatis setiap hari pukul `02:00 WIB` ke dua lokasi terpisah (cloud object storage privat + arsip eksternal).
- **Point-in-Time Recovery (PITR)**: Aktifkan WAL archiving / PITR pada PostgreSQL produksi (RPO `≤ 5 menit`).
- **Uji Restore Terjadwal**: Simulasi *restore* ke database staging minimal **1 kali per bulan** untuk memastikan backup benar-benar bisa dipulihkan dalam waktu `< 2 jam` (RTO).

---

**## 9. Standar UI/UX, Gaptek-Friendly & Anti-AI-Slop**

### 9.1 Prinsip Desain Utama (Setelah Analisis Profesional)
Desain aplikasi harus mencerminkan identitas **PT Berdikari Maju Selaras**: solid, berwibawa, modern, dan terpercaya.  

Logo perusahaan didominasi warna **emas/kuning keemasan** yang hangat dan premium. Oleh karena itu, sistem desain menerapkan **aturan 60-30-10** secara ketat dengan kombinasi **Abu-abu gelap profesional + Emas logo** sebagai jiwa visual utama.

Referensi tertinggi:
- Sidebar & navigasi → X (Twitter) dark mode
- Hierarchy & kejelasan → Gojek / GoPay
- Kesan premium & tenang → Linear + Vercel Dashboard
- Brand identity → Emas logo PT Berdikari Maju Selaras

Dilarang keras: AI-slop (gradient berlebihan, shadow tebal, rounded berlebihan, emoji, ikon cartoon, warna pastel, atau tampilan template generik).

---

### 9.2 Color Palette Resmi (60-30-10 Rule)

**Mode Gelap (Primary — Command Center)**

| Proporsi | Peran                  | Hex        | Penggunaan |
|----------|------------------------|------------|----------|
| **60%**  | Dominant (Background)  | `#0B0B0D`  | Background utama halaman |
|          |                        | `#111113`  | Surface utama |
| **30%**  | Secondary (Surface)    | `#1A1A1D`  | Sidebar, card, table header |
|          |                        | `#242428`  | Hover, elevated surface |
|          |                        | `#2E2E32`  | Border subtle |
| **10%**  | Accent (Brand Gold)    | `#D4A84B`  | Primary button, active state, highlight, fokus |
|          |                        | `#C9A227`  | Hover gold / secondary accent |

**Warna Pendukung:**
- Text Primary: `#F5F5F7`
- Text Secondary: `#A1A1A6`
- Text Muted: `#6B6B70`
- Success: `#34C759`
- Warning: `#FFD60A`
- Danger / SOS: `#FF3B30`
- Border: `#2E2E32` / `#3A3A3C`

**Mode Terang (Secondary)**
- Dominant 60%: `#F7F7F8` / `#FFFFFF`
- Secondary 30%: `#EFEFF0` / `#E5E5E7`
- Accent 10%: tetap `#D4A84B` dan `#C9A227`

---

### 9.3 Typography
- Font family utama: **Inter** (atau SF Pro / system-ui)
- Stack: `Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- Weight yang diizinkan: Regular (400), Medium (500), SemiBold (600)
- Hirarki ketat:
  - Page Title: 22–24px SemiBold
  - Section Title: 17–18px SemiBold
  - Body: 15px Regular
  - Caption / Meta: 13px Regular
  - Label kecil: 12px Medium

---

### 9.4 Iconography
- Hanya **Lucide React** (outline, stroke 1.75px)
- Ukuran standar:
  - Sidebar: 20px
  - Button: 18px
  - Status: 16px
- Warna ikon mengikuti text (primary/secondary) atau accent gold saat active
- Dilarang: emoji, filled icon berwarna-warni, ikon dari library lain, ikon 3D/cartoon

---

### 9.5 Sidebar Desktop (Standar X + Brand Gold)
- Lebar: **264px** (fixed)
- Background: `#1A1A1D`
- Logo PT Berdikari Maju Selaras versi monochrome emas di paling atas
- Menu item tinggi 48px, spacing lega
- Active state:
  - Background: `#D4A84B14` (gold 8% opacity)
  - Teks & ikon: `#D4A84B`
  - Optional: border kiri 3px solid `#D4A84B`
- Hover: background `#242428`
- Section label (OPERASIONAL, DATA INDUK, dll): 11px uppercase, tracking wider, warna `#6B6B70`
- Bagian bawah: profil user + logout (mirip X)

---

### 9.6 Top Navbar / Header
- Tinggi: 60px
- Background: `#111113`
- Border bawah sangat subtle `#2E2E32`
- Kiri: Breadcrumb bersih
- Kanan: Search minimalis + Status Sistem + Notifikasi + Avatar
- Search bar: background `#1A1A1D`, border `#2E2E32`, focus ring gold tipis

---

### 9.7 Layout, Spacing & Komponen
- Spacing scale wajib: 4 / 8 / 12 / 16 / 24 / 32 / 48
- Card & Table: background `#1A1A1D`, border `#2E2E32`, radius **10px** (konsisten)
- Primary Button: background `#D4A84B`, text `#0B0B0D`, hover `#C9A227`
- Secondary Button: outline gold atau ghost
- Badge status: rounded-full, kecil, lega
- Table: row height nyaman, hover subtle, action icon-only

---

### 9.8 Mobile PWA (Petugas)
- Bottom Navigation gelap dengan accent gold pada item aktif
- Tap target ≥ 44×44px
- Tombol SOS: merah solid, mekanisme tahan 3 detik
- Bahasa sangat sederhana dan langsung

---

### 9.9 Anti-AI-Slop & Quality Checklist (Wajib)
- [ ] Color palette mengikuti 60-30-10 di atas secara ketat
- [ ] Accent hanya gold logo (`#D4A84B` / `#C9A227`)
- [ ] Sidebar gelap seperti X + sentuhan emas
- [ ] Font hanya Inter / system
- [ ] Icon hanya Lucide outline
- [ ] Tidak ada emoji, gradient mencolok, shadow tebal, atau radius acak
- [ ] Tidak ada mock data / nama fiktif
- [ ] Bahasa Indonesia operasional sehari-hari
- [ ] Terasa premium, tenang, dan berwibawa (level Gojek / X / Linear)

---

### 9.10 Keputusan Desain Final
Tema gelap dengan **abu-abu profesional sebagai fondasi (60% + 30%)** dan **emas logo PT Berdikari Maju Selaras sebagai aksen (10%)** adalah pilihan paling tepat.  

Kombinasi ini menghasilkan tampilan Command Center yang:
- Profesional dan enterprise-grade
- Memiliki identitas merek yang kuat
- Nyaman digunakan berjam-jam oleh Supervisor
- Tetap gaptek-friendly untuk petugas lapangan

Semua layar baru maupun perbaikan **wajib** mengikuti standar ini tanpa kompromi.
---

## 10. Non-Functional Requirements (`NFR`) & Out of Scope

### 10.1 Non-Functional Requirements
- **Offline-First**: IndexedDB menyimpan antrean aksi lapangan dengan **UUID Idempotency Key** agar sinkronisasi ulang saat sinyal pulih tidak menciptakan data ganda.
- **On-Duty Live Tracking (Hemat Baterai & UU PDP)**: Pelacakan GPS berkelanjutan (`watchPosition`) **hanya aktif selama shift berjalan** (setelah `Absen Masuk` hingga `Absen Pulang`), menggunakan *throttle* (interval `8–10 detik` atau perpindahan `> 15 meter`) agar hemat baterai dan tetap mematuhi batas privasi di luar jam kerja.

### 10.2 Explicit Out of Scope (Fase 2)
- Stiker NFC fisik (Opsi B) & deteksi layar AI/CV (Opsi C).
- Transfer gaji otomatis langsung ke API perbankan (*auto-disbursement*).
- Perhitungan PPh 21 & general ledger akuntansi penuh.

---

## 11. Strategi Rollout & Traceability Matrix

| ID Kebutuhan | Modul Target | Bukti Verifikasi (DoD) |
| :--- | :--- | :--- |
| `FR-01`, `SEC-01..06` | Auth, RBAC, WebSocket, Storage | Unit Test + Integration Test `401/403` untuk role tidak berhak + cek URL signed. |
| `FR-02`, `FR-07` | Absensi, Kasbon, Payroll Engine | Unit Test rumus prorata, telat per kejadian, lembur, kasbon, & `Period Lock`. |
| `FR-03`, `FR-04`, `FR-05` | Patroli Opsi A, Serah Terima Shift, SOS | Playwright E2E simulasi HP (`375x812`), offline IndexedDB sync, & SOS hold 3 detik. |
| `FR-06`, `NFR` | Monitoring Peta/Timeline & UI | Visual check screenshot Playwright (legenda peta, timeline empty state, zero overflow). |
