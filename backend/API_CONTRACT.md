# API Contract — Backend Puncak Siaga (`/api/v1`)

Base URL Lokal: `http://localhost:3000/api/v1`

## Aturan Wajib Tampilan Frontend (Ketentuan MAGMA API Hackathon 2026)
1. **Atribusi & Disclaimer:** Setiap halaman/kartu data kebencanaan WAJIB menampilkan nilai dari objek `meta`:
   - `meta.source` (`MAGMA Indonesia, PVMBG`)
   - `meta.data_updated_at` & `meta.cached_at` (tampilkan penanda khusus bila `meta.is_stale === true`)
   - `meta.disclaimer` (bukan kanal peringatan resmi PVMBG)
2. **Jangan Tampilkan `volcano_advisory` sebagai KRB:** Jika `hazard_zone.volcano_advisory` tidak `null`, tampilkan terpisah sebagai area pemodelan provisional beserta `remark`-nya.
3. **Kandidat Shelter Bukan Resmi:** Selalu tampilkan atribusi `meta.poi_source` (OpenStreetMap ODbL) dan keterangan bahwa kandidat bukan shelter resmi PVMBG/BPBD.
4. **Penyimpanan Lokal (Tanpa Login):** Lokasi Pantauan, catatan pribadi, titik kandidat buatan pengguna, dan salinan offline disimpan di `localStorage` / `IndexedDB` browser (tidak dikirim untuk disimpan ke server).

## Daftar Endpoint

| Method | Endpoint | Parameter / Body | Kegunaan UI |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/health` | — | Cek status backend & waktu sinkronisasi terakhir |
| `GET` | `/api/v1/volcanoes` | Query opsional: `status` (`1..4`), `search` | Daftar & pencarian gunung api |
| `GET` | `/api/v1/volcanoes/:code/latest` | Path: `code` (misal `MER`) | Kartu laporan VAR terbaru + daftar `recent_versions` untuk pembanding |
| `GET` | `/api/v1/volcanoes/:code/compare` | Query wajib: `from` (`noticenumber`), opsional: `to` (default: terbaru) | Halaman **Scan QR Poster Lama** & panel *diff* perubahan laporan |
| `GET` | `/api/v1/locations/check` | Query wajib: `lat`, `lng`; opsional: `mode` (`resident` \| `activity`) | Cek zona KRB resmi, jarak puncak terdekat, & cek titik kegiatan |
| `POST` | `/api/v1/locations/check-batch` | JSON: `{ "locations": [{ "client_id": "1", "label": "Rumah", "lat": -7.605, "lng": 110.425 }] }` (maks 10) | Segarkan status daftar **Lokasi Pantauan** tersimpan di browser |
| `GET` | `/api/v1/shelters/candidates` | Query wajib: `lat`, `lng`; opsional: `radius_m` (`500..15000`, default `5000`), `exclude_krb_levels` (default `3,2`) | Daftar kandidat shelter OSM + tab kandidat tersaring (`filtered_out_candidates`) |
| `GET` | `/api/v1/offline-bundle/:code` | Path: `code`; opsional query: `lat`, `lng` | Unduh 1 paket JSON lengkap (laporan + cek lokasi + shelter) untuk disimpan ke `IndexedDB` (mode offline) |

## Contoh Format URL Poster QR
Arahkan QR Code pada poster cetak ke halaman frontend:
`https://<domain-frontend>/v/{code}/n/{notice_number}`
Saat halaman tersebut dibuka, frontend cukup memanggil:
`GET /api/v1/volcanoes/{code}/compare?from={notice_number}`