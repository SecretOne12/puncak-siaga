# Puncak Siaga

**Aplikasi Web Pemantauan Aktivitas Gunung Api, Verifikasi Zona KRB, dan Pencarian Kandidat Shelter Berbasis MAGMA Indonesia & OpenStreetMap.**

* **Demo Aplikasi (Live):** <https://puncak-siaga.vercel.app/>
* **Repositori Kode Sumber:** <https://github.com/secretone12/puncak-siaga>
* **Kontrak API Backend:** [`backend/API_CONTRACT.md`](./backend/API_CONTRACT.md)

> **Penafian (Disclaimer):** Puncak Siaga **bukan merupakan kanal peringatan resmi PVMBG**. Seluruh data aktivitas gunung api bersumber dari **MAGMA Indonesia, PVMBG**. Selalu rujuk dan ikuti arahan resmi dari PVMBG dan BPBD setempat.

## 1. Deskripsi Aplikasi

**Puncak Siaga** adalah aplikasi web kesiapsiagaan bencana gunung api yang dirancang untuk membantu masyarakat umum, keluarga di sekitar kawasan rawan bencana, maupun relawan dalam memantau status resmi gunung api Indonesia secara cepat tanpa hambatan login (*zero-friction*). Aplikasi ini memadukan laporan resmi *Volcano Activity Report* (VAR) dari **MAGMA Indonesia (PVMBG)** dengan analisis geospasial Kawasan Rawan Bencana (KRB) serta pemetaan kandidat titik kumpul/shelter berbasis **OpenStreetMap**.

## 2. Permasalahan yang Ingin Diselesaikan

1. **Kesulitan Melacak Perubahan Laporan Resmi:** Masyarakat sering kesulitan membandingkan apa saja yang berubah antara laporan aktivitas gunung api sebelumnya dengan laporan terbaru (seperti perubahan radius rekomendasi, status level, atau aktivitas visual/kegempaan).
2. **Kebutuhan Verifikasi Lokasi Cepat Terhadap KRB:** Warga yang ingin mengecek posisi rumah keluarga atau lokasi kegiatan terhadap Kawasan Rawan Bencana (KRB) dan mencari fasilitas umum potensial di luar zona bahaya memerlukan alat bantu visual yang mudah diakses langsung dari peramban.
3. **Hambatan Akses di Kondisi Darurat & Jaringan Terbatas:** Di situasi siaga, memaksa pengguna mendaftar akun atau memuat data berat berulang kali memperlambat respons. Diperlukan aplikasi ringan yang mendukung penyimpanan lokal tanpa login serta bundel data untuk akses *offline*.

## 3. Fitur Utama dan Cara Kerja Aplikasi

### Fitur Utama

* **Pemantauan 69 Gunung Api Aktif:** Menampilkan daftar gunung api Indonesia lengkap dengan tingkat aktivitas resmi dari MAGMA Indonesia, pencarian cepat, dan filter berdasarkan level aktivitas.
* **Detail Laporan VAR & Komparasi (*"Apa yang Berubah?"*):** Menampilkan rekomendasi resmi PVMBG, pengamatan visual, data kegempaan, serta fitur pembanding teks (`diff`) antara dua nomor laporan VAR.
* **Cek Lokasi & Filter KRB Interaktif:** Pengguna dapat memasukkan koordinat, menggunakan GPS perangkat, atau mencoba titik uji (seperti area Merapi) pada peta Leaflet untuk memeriksa posisi terhadap zona bahaya.
* **Pencarian Kandidat Shelter Terfilter KRB:** Mengambil data fasilitas umum (sekolah, balai komunitas, puskesmas, tempat ibadah) melalui Overpass API (OpenStreetMap), menghitung jarak garis lurus dan jarak ke akses jalan terdekat menggunakan Turf.js, lalu memisahkan kandidat yang lolos filter KRB 2–3 dari kandidat yang tersaring masuk KRB.
* **Lokasi Pantauan & Catatan Tanpa Login (*Privacy-First*):** Pengguna dapat menyimpan titik pantauan pribadi dan catatan lokal langsung di peramban menggunakan `localStorage` tanpa perlu akun, sehingga data pribadi tidak dikirim ke server publik.
* **Bundel Akses Offline & QR Code:** Menyediakan endpoint *offline bundle* dan generator QR Code untuk memudahkan berbagi tautan poster/informasi gunung api.

### Cara Kerja Arsitektur

```text
[Browser Pengguna (React + Leaflet)]
        │  HTTPS (REST API)
        ▼
[Backend Proxy & Cache (Express + SQLite di Railway)]
   ├──► Sinkronisasi Terjadwal (node-cron) ──► MAGMA Indonesia Open API (PVMBG)
   └──► Permintaan Spasial + Cache SQLite  ──► Overpass API (OpenStreetMap)
```

## 4. Pemanfaatan API MAGMA

Seluruh interaksi dengan **MAGMA Indonesia Open API** dilakukan sepenuhnya dari sisi **server (backend)** sesuai Ketentuan Teknis dan Keamanan:

* **Autentikasi Aman di Sisi Server:** `App ID` dan `Secret Key` disimpan sebagai *environment variable* di server (tidak pernah terekspos ke kode sumber maupun sisi klien). Token akses (*Bearer Token*) dikelola oleh modul `backend/src/services/magma/auth.js` dan digunakan kembali untuk setiap permintaan.
* **Sinkronisasi Terjadwal & Caching SQLite:** Backend menarik data daftar gunung api dan laporan VAR terbaru secara berkala menggunakan `node-cron` (bukan *polling* berulang di bawah 3 detik) dan menyimpannya ke database lokal SQLite (`better-sqlite3`). Permintaan dari pengguna di frontend dilayani langsung dari *cache* backend sehingga tidak membebani server API MAGMA.
* **Integritas & Atribusi Data:** Status dan tingkat aktivitas ditampilkan sesuai data resmi MAGMA tanpa diubah atau ditafsirkan ulang. Setiap respons menyertakan metadata sumber (`MAGMA Indonesia, PVMBG`), waktu pembaruan data, waktu *cache*, indikator *stale cache* jika pembaruan belum tersedia, serta *disclaimer* resmi.

## 5. Teknologi yang Digunakan

* **Frontend:** React 19, Vite 8, React Router 7, Tailwind CSS 4, Leaflet, `qrcode`.
* **Backend:** Node.js (v24 di produksi), Express 5, SQLite (`better-sqlite3`), `node-cron`, Turf.js (`@turf/distance`, `@turf/point-to-line-distance`), `diff` (`jsdiff`).
* **Keamanan Backend:** `helmet`, `cors`, `express-rate-limit`, `zod` (validasi input), `sanitize-html`.
* **Deployment & Infrastruktur:** Vercel (Frontend HTTPS) dan Railway + Docker (Backend HTTPS).

## 6. Petunjuk Instalasi dan Penggunaan

### Prasyarat

* Node.js `>= 20.0.0` (disarankan v24) dan `npm`
* Kredensial MAGMA Indonesia API (`MAGMA_APP_ID` dan `MAGMA_SECRET_KEY`)

### A. Menjalankan Backend Secara Lokal

```bash
git clone https://github.com/secretone12/puncak-siaga.git
cd puncak-siaga/backend
npm install
```

Salin berkas contoh konfigurasi lingkungan lalu isi kredensial Anda:

```bash
cp .env.example .env
```

Jalankan server backend:

```bash
npm start
```

Backend akan berjalan secara default di `http://localhost:3001` (dapat diverifikasi melalui `GET /api/v1/health`).

### B. Menjalankan Frontend Secara Lokal

Buka terminal baru:

```bash
cd puncak-siaga/frontend
npm install
cp .env.example .env
```

Pastikan `VITE_API_BASE_URL` di `frontend/.env` mengarah ke backend lokal (`http://localhost:3001/api/v1`) atau backend produksi, lalu jalankan:

```bash
npm run dev
```

Aplikasi frontend dapat diakses melalui `http://localhost:5173`.

### C. Menjalankan Backend Menggunakan Docker

```bash
cd puncak-siaga/backend
docker build -t puncak-siaga-backend .
docker run -p 3001:3001 --env-file .env puncak-siaga-backend
```

## 7. Daftar Komponen, Dependensi, dan Lisensi (SBOM)

Seluruh komponen *runtime*, *library*, basis data, dan dataset yang digunakan berbasis *open source* dengan lisensi yang jelas.

### A. Frontend (`frontend/package.json`)

| Nama Komponen | Kategori | Versi | Sumber | Lisensi |
| :--- | :--- | :--- | :--- | :--- |
| `react` | Framework / Library UI | `^19.3.1` | npm (`npmjs.com/package/react`) | MIT |
| `react-dom` | Library Rendering DOM | `^19.3.1` | npm (`npmjs.com/package/react-dom`) | MIT |
| `react-router-dom` | Routing SPA | `^7.18.7` | npm (`npmjs.com/package/react-router-dom`) | MIT |
| `vite` | Build Tool & Dev Server | `^8.4.2` | npm (`npmjs.com/package/vite`) | MIT |
| `tailwindcss` | Framework CSS | `^4.3.5` | npm (`npmjs.com/package/tailwindcss`) | MIT |
| `@tailwindcss/vite` | Plugin Build CSS | `^4.3.5` | npm (`npmjs.com/package/@tailwindcss/vite`) | MIT |
| `leaflet` | Library Peta Interaktif | `^1.9.4` | npm (`npmjs.com/package/leaflet`) | BSD-2-Clause |
| `qrcode` | Generator QR Code | `^1.5.4` | npm (`npmjs.com/package/qrcode`) | MIT |

### B. Backend (`backend/package.json`)

| Nama Komponen | Kategori | Versi | Sumber | Lisensi |
| :--- | :--- | :--- | :--- | :--- |
| `express` | Web Framework REST API | `^5.3.0` | npm (`npmjs.com/package/express`) | MIT |
| `better-sqlite3` | Driver Database SQLite | `^13.2.0` | npm (`npmjs.com/package/better-sqlite3`) | MIT |
| `helmet` | Keamanan HTTP Header | `^9.0.0` | npm (`npmjs.com/package/helmet`) | MIT |
| `cors` | Middleware Kontrol Akses Origin | `^2.8.6` | npm (`npmjs.com/package/cors`) | MIT |
| `express-rate-limit` | Middleware Pembatasan Trafik | `^8.7.6` | npm (`npmjs.com/package/express-rate-limit`) | MIT |
| `zod` | Validasi Skema Input | `^4.6.7` | npm (`npmjs.com/package/zod`) | MIT |
| `sanitize-html` | Sanitasi Konten HTML | `^2.18.2` | npm (`npmjs.com/package/sanitize-html`) | MIT |
| `dotenv` | Manajemen Variabel Lingkungan | `^18.0.10` | npm (`npmjs.com/package/dotenv`) | BSD-2-Clause |
| `node-cron` | Penjadwalan Sinkronisasi Data | `^4.6.0` | npm (`npmjs.com/package/node-cron`) | ISC |
| `p-limit` | Pengendali Konkurensi Request | `^7.3.3` | npm (`npmjs.com/package/p-limit`) | MIT |
| `diff` | Komparasi Teks Laporan VAR | `^9.0.0` | npm (`npmjs.com/package/diff`) | BSD-3-Clause |
| `@turf/distance` | Komputasi Jarak Geospasial | `^7.5.1` | npm (`npmjs.com/package/@turf/distance`) | MIT |
| `@turf/point-to-line-distance` | Komputasi Jarak Titik ke Garis/Jalan | `^7.5.1` | npm (`npmjs.com/package/@turf/point-to-line-distance`) | MIT |

### C. Runtime, API Eksternal, dan Dataset

| Nama Komponen | Kategori | Versi | Sumber | Lisensi / Ketentuan |
| :--- | :--- | :--- | :--- | :--- |
| Node.js | Runtime JavaScript | `>=20.0.0` (Produksi: v24) | `nodejs.org` | MIT |
| SQLite | Mesin Basis Data Tertanam | Dibundel di `better-sqlite3` | `sqlite.org` | Public Domain |
| MAGMA Indonesia Open API | API Eksternal & Data Resmi Gunung Api | v2 | PVMBG – Badan Geologi, Kementerian ESDM | Hak Cipta PVMBG / Ketentuan API MAGMA |
| Overpass API (OpenStreetMap) | API & Dataset POI Kandidat Shelter | — | OpenStreetMap Contributors | ODbL 1.0 |
| OpenStreetMap Map Tiles | Peta Dasar (*Basemap*) | — | OpenStreetMap Contributors | ODbL 1.0 / CC BY-SA 2.0 |

## 8. Keamanan dan Hasil Pemindaian Kerentanan Dependensi

### Praktik Keamanan yang Diterapkan

* **Manajemen Kredensial:** Tidak ada *Secret Key*, token akses, maupun berkas `.env` di dalam kode sumber maupun riwayat repositori Git. Berkas contoh konfigurasi `.env.example` disediakan pada `backend/` dan `frontend/`.
* **Enkripsi & Proteksi API:** Seluruh layanan produksi berjalan di atas **HTTPS** (Vercel & Railway), dilindungi HTTP security headers (`helmet`), pembatasan origin (`cors`), pembatasan laju permintaan (`express-rate-limit`), validasi input ketat (`zod`), dan sanitasi HTML (`sanitize-html`).
* **Tanpa Endpoint Admin/Unggah Terbuka:** Backend tidak menyediakan fungsi unggah berkas maupun endpoint administrasi tanpa autentikasi.

### Hasil Pemindaian Dependensi (`npm audit`) & Pemeriksaan Riwayat Git

Pengujian dilakukan pada **12 Desember 2026** terhadap seluruh dependensi `backend` dan `frontend`, serta riwayat commit Git:

* **`backend` (`npm audit`):** `found 0 vulnerabilities`
* **`frontend` (`npm audit`):** `found 0 vulnerabilities`
* **Riwayat Git (`git log --all --full-history -- "**/.env"`):** Kosong (tidak ada berkas `.env` yang pernah ter-commit).

![Hasil npm audit backend dan frontend](./docs/npm-audit.png)

![Hasil pemeriksaan riwayat git env](./docs/git-env-check.png)

## 9. Deklarasi Penggunaan Asisten Kecerdasan Artifisial (AI)

Sesuai Pasal 9 Ketentuan Teknis dan Keamanan MAGMA API Hackathon 2026, tim menyatakan penggunaan asisten AI sebagai alat bantu selama proses pengembangan:

| Asisten AI | Peran sebagai Alat Bantu Pengembangan |
| :--- | :--- |
| **Google Gemini** | Membantu eksplorasi struktur respons API MAGMA, penyusunan *boilerplate* modul backend (Express & SQLite), *debugging* konfigurasi Docker/CORS/deployment Railway, serta *review* kepatuhan terhadap Ketentuan Teknis dan Keamanan. |
| **ChatGPT (OpenAI)** | Membantu penyusunan *boilerplate* komponen antarmuka React & Tailwind CSS, integrasi awal peta Leaflet, serta *debugging* tata letak di sisi frontend. |

Perumusan masalah, rancangan arsitektur sistem (*caching* SQLite, filter KRB 2–3, penyimpanan lokal tanpa login), integrasi *end-to-end*, verifikasi akurasi data PVMBG, hingga peninjauan ulang dan pengujian seluruh baris kode sepenuhnya dilakukan oleh tim. Tim bertanggung jawab penuh atas kebenaran fungsional, keamanan, serta kepatuhan lisensi dari seluruh kode sumber yang diserahkan.