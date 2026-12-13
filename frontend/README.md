# Puncak Siaga — Frontend

Aplikasi publik tanpa akun. Frontend mengakses API proyek dengan kontrak di `../backend/API_CONTRACT.md`.

## Jalankan lokal dari VS Code

Gunakan Node.js 22.12+ atau 24. Frontend memakai backend Railway tim secara default. Untuk menjalankan backend sendiri, atur `VITE_API_BASE_URL=http://localhost:3000/api/v1` di `frontend/.env` dan izinkan origin `http://localhost:5173` di `ALLOWED_ORIGIN` backend. Simpan kredensial MAGMA hanya di backend.

Di terminal terpisah dari root repo, contoh untuk PowerShell:

```powershell
cd frontend
Copy-Item .env.example .env
npm ci
npm run dev -- --strictPort
```

Buka http://localhost:5173/. Untuk mencoba simpan dan baca offline, jalankan `npm run build` lalu `npm run preview -- --strictPort`. Untuk preview lokal, tambahkan `http://localhost:4173` ke `ALLOWED_ORIGIN` backend atau jalankan preview di port 5173 setelah menghentikan Vite dev.

## Uji demo Merapi

1. Buka Merapi dari daftar gunung. Pastikan rekomendasi lengkap, atribusi, tanggal terbit/cache, dan informasi visual tampil.
2. Panel **Apa yang berubah?** memakai `recent_versions` untuk pemilih laporan. Pilih versi lama dan buka tautan validasi QR versi awal. Rute `/v/MER/n/:noticeNumber` memanggil `compare?from=...`; versi target default ditentukan backend.
3. Dari hasil scan, lanjut ke **Cek lokasi**. Uji titik rumah dan mode kegiatan. Pilih koordinat uji yang sudah dicek ke backend. Tombol titik uji mengisi koordinat dan tidak menentukan status KRB sendiri.
4. Cari kandidat pengungsian dari titik yang sama. Uji filter KRB 2–3, tab kandidat tersaring, dan catatan titik pribadi. Peta hasil memakai Leaflet dan OpenStreetMap. Peta menyesuaikan area dengan tab kandidat yang aktif. Gunakan Lihat di peta untuk membuka popup satu fasilitas, atau Pilih lokasi di peta untuk mengisi koordinat titik catatan pribadi.
5. Simpan salinan laporan dari halaman detail di build produksi. Matikan jaringan dan buka ulang URL detail. Salinan berisi data dari `offline-bundle`, sedangkan service worker menyimpan kerangka aplikasi. Peta, foto eksternal, dan pemeriksaan KRB tetap memerlukan koneksi.

Lokasi pantauan tersimpan di perangkat dan dikirim sebagai batch maksimal 10 titik saat membuka halaman pantauan. Catatan pribadi tidak dikirim untuk disimpan oleh backend. Frontend tidak meminta data MAGMA v2 secara langsung.

## Peta dan sumber aset

- Beranda memakai geometri Indonesia dari [Natural Earth 1:50m](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_50m_admin_0_countries.geojson), domain publik. Salinan GeoJSON tersimpan di `src/assets/indonesia.geojson.json` dan dipakai sebagai gambaran umum.
- Titik gunung, level dan nomor laporan berasal dari API MAGMA. Daftar menampilkan enam hasil per halaman berdasarkan nomor laporan terbaru yang tersedia. Sortir dan filter memeriksa seluruh daftar.
- Cek Lokasi memakai satu peta untuk titik pemeriksaan dan kandidat pengungsian pada tab aktif. Klik marker untuk membuka detail di bawah peta dan menambahkan catatan.
- Lokasi Pantauan memakai dialog pilih titik. Nama dan daftar lokasi tetap disimpan di browser.
- Logo header dan favicon disimpan sebagai aset lokal di `src/assets/`.
