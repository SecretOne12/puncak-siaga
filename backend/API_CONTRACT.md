# API Contract — Backend Puncak Siaga (`/api/v1`)

- **Base URL Lokal:** `http://localhost:3000/api/v1`
- **Base URL Produksi (HTTPS):** *(isi setelah backend di-deploy ke Render)*
- **Format Error Standar (`400`, `404`, `429`, `500`, `502`):**

```json
{
  "error": "Pesan error ramah pengguna",
  "details": {}
}
```

## Aturan Wajib UI (Kepatuhan MAGMA API Hackathon 2026)

1. **Atribusi & Disclaimer Kebencanaan:** Setiap halaman atau kartu yang menampilkan data gunung api atau zona bahaya WAJIB menampilkan nilai dari objek `meta`:
   - `meta.source` (`MAGMA Indonesia, PVMBG`)
   - `meta.data_updated_at` dan `meta.cached_at` (tampilkan penanda data cache/kedaluwarsa bila `meta.is_stale === true`)
   - `meta.disclaimer` (aplikasi bukan kanal peringatan resmi PVMBG)
2. **Jangan Tampilkan `volcano_advisory` sebagai KRB:** Jika `hazard_zone.volcano_advisory !== null`, tampilkan terpisah sebagai area pemodelan provisional beserta teks `remark`-nya.
3. **Label Non-Resmi Shelter & Atribusi OSM:** Selalu tampilkan `meta.poi_source` (`OpenStreetMap contributors via Overpass API (ODbL 1.0)`) dan `verification_note` pada setiap kandidat shelter.
4. **Data Pengguna Tanpa Akun:** Lokasi Pantauan, catatan pribadi, titik kandidat buatan pengguna, dan salinan offline disimpan secara lokal di browser (`localStorage` / `IndexedDB`).
5. **Peta Leaflet & WMS Resmi MAGMA:**
   - Basemap: OpenStreetMap Tiles (`https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`, wajib atribusi `© OpenStreetMap contributors`).
   - Overlay WMS (opsional bila nama layer KRB tersedia): `https://vsi.esdm.go.id/data/api/public/geohazard/map-layer/wms` (tanpa token, `version: '1.1.1'`, `tiled: true`, `transparent: true`).

---

## 1. Kesehatan Sistem & Statistik Cache

- **Endpoint:** `GET /api/v1/health`

```json
{
  "status": "ok",
  "service": "puncak-siaga-backend",
  "cache_stats": {
    "volcanoes": 69,
    "var_reports": 83,
    "geohazard_points": 85,
    "shelter_pois": 120
  },
  "recent_syncs": [
    {
      "job_name": "var_latest",
      "status": "SUCCESS",
      "records_processed": 69,
      "finished_at": "2026-12-12T05:00:00.000Z"
    }
  ]
}
```

---

## 2. Daftar Gunung Api

- **Endpoint:** `GET /api/v1/volcanoes?status=3&search=merapi`
- **Query Opsional:** `status` (`1`–`4`), `search` (nama, kode, atau provinsi)

```json
{
  "total": 1,
  "volcanoes": [
    {
      "code": "MER",
      "name": "Merapi",
      "regency": "Boyolali, Sleman, Magelang, Klaten",
      "province": "DI Yogyakarta, Jawa Tengah",
      "elevation_m": 2968,
      "coordinates": { "lat": -7.542, "lng": 110.442 },
      "activity_level": 3,
      "activity_label": "Level III (Siaga)",
      "status_effective_date": "2020-11-05",
      "latest_notice_number": "202612120000",
      "has_vona": false,
      "magma_url": "[https://magma.esdm.go.id/](https://magma.esdm.go.id/)..."
    }
  ],
  "meta": {
    "source": "MAGMA Indonesia, PVMBG",
    "disclaimer": "Puncak Siaga bukan kanal peringatan resmi PVMBG. Selalu rujuk dan ikuti arahan resmi PVMBG dan BPBD setempat.",
    "data_updated_at": null,
    "cached_at": "2026-12-12T05:00:00.000Z",
    "is_stale": false
  }
}
```

---

## 3. Kartu Laporan Terbaru & Daftar Riwayat Versi

- **Endpoint:** `GET /api/v1/volcanoes/:code/latest` (contoh: `/api/v1/volcanoes/MER/latest`)

```json
{
  "volcano": {
    "code": "MER",
    "name": "Merapi",
    "regency": "Boyolali, Sleman, Magelang, Klaten",
    "province": "DI Yogyakarta, Jawa Tengah",
    "description": "Terletak di Kab/Kota Boyolali...",
    "elevation_m": 2968,
    "coordinates": { "lat": -7.542, "lng": 110.442 },
    "activity_level": 3,
    "activity_label": "Level III (Siaga)",
    "status_effective_date": "2020-11-05",
    "magma_url": "[https://magma.esdm.go.id/](https://magma.esdm.go.id/)..."
  },
  "latest_report": {
    "notice_number": "202612120000",
    "report_date": "2026-12-12",
    "activity_level": 3,
    "activity_label": "Level III (Siaga)",
    "reporter": "Tri Mujiyanta, Suraji",
    "visual": {
      "summary": "Gunung api terlihat jelas hingga tertutup Kabut 0-III.",
      "other": "Teramati 6 kali guguran lava ke arah Barat Daya...",
      "photo_url": "[https://magma.vsi.esdm.go.id/img/ga/MER/MER202612120000.png](https://magma.vsi.esdm.go.id/img/ga/MER/MER202612120000.png)"
    },
    "climatology": "Cuaca mendung hingga cerah, suhu 18.2-21.0°C.",
    "seismic": [
      "9 kali gempa Hybrid/Fase Banyak...",
      "13 kali gempa Guguran..."
    ],
    "recommendation_official": "1. Potensi bahaya saat ini...\n2. Data pemantauan...",
    "fetched_at": "2026-12-12T05:00:00.000Z"
  },
  "recent_versions": [
    {
      "notice_number": "202612120000",
      "report_date": "2026-12-12",
      "activity_level": 3,
      "activity_label": "Level III (Siaga)"
    },
    {
      "notice_number": "202612111800",
      "report_date": "2026-12-11",
      "activity_level": 3,
      "activity_label": "Level III (Siaga)"
    }
  ],
  "meta": {
    "source": "MAGMA Indonesia, PVMBG",
    "disclaimer": "Puncak Siaga bukan kanal peringatan resmi PVMBG. Selalu rujuk dan ikuti arahan resmi PVMBG dan BPBD setempat.",
    "data_updated_at": "2026-12-12",
    "cached_at": "2026-12-12T05:00:00.000Z",
    "is_stale": false
  }
}
```

---

## 4. Perbandingan Dua Versi Laporan & Halaman Scan QR Poster

- **Endpoint:** `GET /api/v1/volcanoes/:code/compare?from=202612100000&to=202612120000`
- **Query Wajib:** `from` (`notice_number` lama)
- **Query Opsional:** `to` (jika dikosongkan, otomatis dibandingkan dengan laporan terbaru)
- **Format URL pada QR Poster:** `https://<domain-frontend>/v/{code}/n/{notice_number}` lalu frontend memanggil `GET /api/v1/volcanoes/{code}/compare?from={notice_number}`.
- **Catatan 404:** Jika `from` tidak ditemukan di MAGMA, respon `404` tetap menyertakan `latest_notice_number` agar frontend dapat menampilkan tombol menuju laporan terbaru.

```json
{
  "volcano": {
    "code": "MER",
    "name": "Merapi",
    "province": "DI Yogyakarta, Jawa Tengah",
    "coordinates": { "lat": -7.542, "lng": 110.442 }
  },
  "comparison_status": "OUTDATED",
  "is_same_version": false,
  "is_latest": false,
  "from_report": {
    "notice_number": "202612100000",
    "report_date": "2026-12-10",
    "activity_level": 3,
    "activity_label": "Level III (Siaga)",
    "recommendation_official": "..."
  },
  "to_report": {
    "notice_number": "202612120000",
    "report_date": "2026-12-12",
    "activity_level": 3,
    "activity_label": "Level III (Siaga)",
    "recommendation_official": "..."
  },
  "changes": {
    "has_any_change": true,
    "activity_level_changed": false,
    "activity_direction": "UNCHANGED",
    "recommendation_changed": false,
    "recommendation_diff": [
      { "type": "unchanged", "text": "1. Potensi bahaya saat ini..." }
    ],
    "visual_summary_changed": true,
    "visual_summary_diff": [
      { "type": "removed", "text": "tertutup kabut" },
      { "type": "added", "text": "terlihat jelas" }
    ],
    "visual_other_changed": true,
    "visual_other_diff": [
      { "type": "unchanged", "text": "Teramati guguran lava..." }
    ]
  },
  "meta": {
    "source": "MAGMA Indonesia, PVMBG",
    "disclaimer": "Puncak Siaga bukan kanal peringatan resmi PVMBG. Selalu rujuk dan ikuti arahan resmi PVMBG dan BPBD setempat.",
    "data_updated_at": "2026-12-12",
    "cached_at": "2026-12-12T05:00:00.000Z",
    "is_stale": false
  }
}
```

- Nilai `comparison_status`: `"UP_TO_DATE"` | `"OUTDATED"`
- Nilai `activity_direction`: `"ESCALATED"` | `"DEESCALATED"` | `"UNCHANGED"`
- Nilai `type` pada array `*_diff`: `"added"` | `"removed"` | `"unchanged"`

---

## 5. Cek Lokasi & Cek Titik Kegiatan (Zona Bahaya KRB)

- **Endpoint:** `GET /api/v1/locations/check?lat=-7.542&lng=110.446&mode=resident`
- **Query Wajib:** `lat` (`-11.5` s.d. `6.5`), `lng` (`94.5` s.d. `141.5`)
- **Query Opsional:** `mode` (`"resident"` default, atau `"activity"`)

```json
{
  "input": { "lat": -7.542, "lng": 110.446, "mode": "activity" },
  "administrative": {
    "province": "JAWA TENGAH",
    "regency": "MAGELANG"
  },
  "hazard_zone": {
    "verification_status": "VERIFIED_IN_KRB",
    "verification_label": "Berada dalam KRB 3 (MERAPI)",
    "krb": {
      "volcano_name": "MERAPI",
      "krb_level": 3,
      "krb_label": "KRB 3",
      "remark": "Kawasan Rawan Bencana III..."
    },
    "volcano_advisory": null
  },
  "activity_recommendation_check": {
    "status": "INTERSECTS_KRB",
    "label": "Titik kegiatan beririsan dengan KRB 3 (MERAPI)",
    "note": "Radius atau sektor larangan dinamis pada teks rekomendasi VAR tidak tersedia sebagai poligon geometri resmi. Bandingkan jarak titik Anda ke puncak terhadap rekomendasi resmi PVMBG di bawah."
  },
  "nearest_volcano": {
    "code": "MER",
    "name": "Merapi",
    "distance_km": 0.44,
    "activity_level": 3,
    "activity_label": "Level III (Siaga)",
    "latest_notice_number": "202612120000",
    "latest_report_date": "2026-12-12",
    "recommendation_official": "1. Potensi bahaya saat ini..."
  },
  "meta": {
    "source": "MAGMA Indonesia, PVMBG",
    "disclaimer": "Puncak Siaga bukan kanal peringatan resmi PVMBG. Selalu rujuk dan ikuti arahan resmi PVMBG dan BPBD setempat.",
    "data_updated_at": "2026-12-12",
    "cached_at": "2026-12-12T05:00:00.000Z",
    "is_stale": false
  }
}
```

- Nilai `hazard_zone.verification_status`: `"VERIFIED_IN_KRB"` | `"PROVISIONAL_ADVISORY_ONLY"` | `"OUTSIDE_MAPPED_KRB"` | `"UNVERIFIABLE"`
- Bila `mode=resident`, `activity_recommendation_check` bernilai `null`.
- Bila `mode=activity` dan titik di luar KRB terpetakan, `activity_recommendation_check.status` bernilai `"UNVERIFIABLE"` dengan `label`: `"Zona belum bisa diverifikasi"`.

---

## 6. Cek Batch Lokasi Pantauan (Penyimpanan Browser)

- **Endpoint:** `POST /api/v1/locations/check-batch`
- **Request Body JSON (minimal 1, maksimal 10 lokasi):**

```json
{
  "locations": [
    {
      "client_id": "rumah-ortu",
      "label": "Rumah Ibu (Kaliurang)",
      "lat": -7.605,
      "lng": 110.425
    }
  ]
}
```

- **Response JSON:**

```json
{
  "total": 1,
  "results": [
    {
      "client_id": "rumah-ortu",
      "label": "Rumah Ibu (Kaliurang)",
      "ok": true,
      "cached_at": "2026-12-12T05:00:00.000Z",
      "input": { "lat": -7.605, "lng": 110.425, "mode": "resident" },
      "administrative": { "province": "DI YOGYAKARTA", "regency": "SLEMAN" },
      "hazard_zone": {
        "verification_status": "VERIFIED_IN_KRB",
        "verification_label": "Berada dalam KRB 2 (MERAPI)",
        "krb": { "volcano_name": "MERAPI", "krb_level": 2, "krb_label": "KRB 2", "remark": "..." },
        "volcano_advisory": null
      },
      "activity_recommendation_check": null,
      "nearest_volcano": {
        "code": "MER",
        "name": "Merapi",
        "distance_km": 7.25,
        "activity_level": 3,
        "activity_label": "Level III (Siaga)"
      }
    }
  ],
  "meta": {
    "source": "MAGMA Indonesia, PVMBG",
    "disclaimer": "Puncak Siaga bukan kanal peringatan resmi PVMBG. Selalu rujuk dan ikuti arahan resmi PVMBG dan BPBD setempat.",
    "data_updated_at": null,
    "cached_at": "2026-12-12T05:00:00.000Z",
    "is_stale": false
  }
}
```

---

## 7. Pencarian & Penyaringan Kandidat Shelter (Overpass + Filter KRB)

- **Endpoint:** `GET /api/v1/shelters/candidates?lat=-7.605&lng=110.425&radius_m=8000&exclude_krb_levels=3,2`
- **Query Wajib:** `lat`, `lng`
- **Query Opsional:** `radius_m` (`500`–`15000`, default `5000`; untuk area pilot Merapi disarankan `8000`), `exclude_krb_levels` (default `"3,2"`)

```json
{
  "query": {
    "lat": -7.605,
    "lng": 110.425,
    "radius_m": 8000,
    "excluded_krb_levels": [3, 2]
  },
  "summary": {
    "total_evaluated": 40,
    "recommended_candidates": 9,
    "filtered_in_hazard_zone": 31
  },
  "candidates": [
    {
      "osm_id": "way/123456",
      "name": "SDN Contoh",
      "category": "EDUCATION",
      "coordinates": { "lat": -7.651, "lng": 110.421 },
      "straight_line_distance_m": 5120,
      "road_proximity": {
        "nearest_road_m": 45,
        "road_class": "secondary",
        "mapped_road_nearby": true
      },
      "facilities": {
        "amenity": "school",
        "building": null,
        "wheelchair": "unknown",
        "capacity": null,
        "address": null,
        "operator": null
      },
      "hazard_check": {
        "verified": true,
        "krb_level": null,
        "krb_volcano": null,
        "krb_remark": null,
        "has_provisional_advisory": false,
        "status": "OUTSIDE_MAPPED_KRB"
      },
      "is_official_shelter": false,
      "verification_note": "Kandidat berbasis OpenStreetMap, bukan titik evakuasi resmi PVMBG/BPBD. Verifikasi akses dan kondisi lapangan."
    }
  ],
  "filtered_out_candidates": [
    {
      "osm_id": "node/987654",
      "name": "Balai Desa X",
      "category": "COMMUNITY_HALL",
      "coordinates": { "lat": -7.612, "lng": 110.422 },
      "straight_line_distance_m": 840,
      "hazard_check": {
        "verified": true,
        "krb_level": 2,
        "krb_volcano": "MERAPI",
        "status": "IN_KRB_2"
      },
      "is_official_shelter": false,
      "filter_reason": "Disaring karena berada dalam KRB 2 (MERAPI) menurut data resmi MAGMA PVMBG."
    }
  ],
  "meta": {
    "source": "MAGMA Indonesia, PVMBG",
    "poi_source": "OpenStreetMap contributors via Overpass API (ODbL 1.0)",
    "disclaimer": "Puncak Siaga bukan kanal peringatan resmi PVMBG. Selalu rujuk dan ikuti arahan resmi PVMBG dan BPBD setempat.",
    "data_updated_at": null,
    "cached_at": "2026-12-12T05:00:00.000Z",
    "is_stale": false
  }
}
```

- Nilai `category`: `"HEALTH"` | `"EDUCATION"` | `"COMMUNITY_HALL"` | `"PUBLIC_BUILDING"`
- Nilai `road_proximity.nearest_road_m` dapat bernilai `null` bila Overpass sedang sibuk saat mengambil jaringan jalan (tampilkan `"Belum terdeteksi"` di UI).

---

## 8. Paket Snapshot Offline

- **Endpoint:** `GET /api/v1/offline-bundle/:code?lat=-7.605&lng=110.425`
- **Query Opsional:** `lat`, `lng` (bila disertakan, paket otomatis menyertakan hasil `location_check` dan `shelters`)

```json
{
  "bundle_generated_at": "2026-12-12T05:10:00.000Z",
  "offline_notice": "Salinan ini disimpan untuk akses offline. Pastikan memeriksa pembaruan resmi PVMBG saat koneksi internet kembali tersedia.",
  "volcano": {
    "code": "MER",
    "name": "Merapi",
    "province": "DI Yogyakarta, Jawa Tengah",
    "coordinates": { "lat": -7.542, "lng": 110.442 },
    "activity_level": 3,
    "activity_label": "Level III (Siaga)"
  },
  "latest_report": { "...": "sama seperti objek latest_report pada endpoint #3" },
  "location_check": { "...": "sama seperti respon endpoint #5 (atau null jika lat/lng kosong)" },
  "shelters": { "...": "sama seperti respon endpoint #7 (atau null jika lat/lng kosong)" },
  "meta": {
    "source": "MAGMA Indonesia, PVMBG",
    "poi_source": "OpenStreetMap contributors via Overpass API (ODbL 1.0)",
    "disclaimer": "Puncak Siaga bukan kanal peringatan resmi PVMBG. Selalu rujuk dan ikuti arahan resmi PVMBG dan BPBD setempat.",
    "data_updated_at": "2026-12-12",
    "cached_at": "2026-12-12T05:00:00.000Z",
    "is_stale": false
  }
}
