import { db } from '../../db/client.js';
import { magmaGet } from '../magma/client.js';
import { STATUS_LABELS } from '../magma/sync.js';
import { findNearestVolcano } from './distance.js';

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam
// Area pilot yang terkonfirmasi memiliki layer KRB aktif di MAGMA
const VERIFIED_PILOT_VOLCANO_CODES = new Set(['MER']);

export function toGridKey(lat, lng) {
    return `${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
}

export async function lookupMagmaPointHazard(lat, lng) {
    const gridKey = toGridKey(lat, lng);
    const nowIso = new Date().toISOString();

    const cached = db
        .prepare('SELECT * FROM geohazard_point_cache WHERE grid_key = ?')
        .get(gridKey);

    if (cached && new Date(cached.expires_at).getTime() > Date.now()) {
        return {
            data: JSON.parse(cached.raw_payload),
            cached_at: cached.fetched_at,
            from_cache: true,
            is_stale: false,
        };
    }

    try {
        const res = await magmaGet(
            `/api/public/geohazard/my-location?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`,
            { requiresAuth: false, timeoutMs: 12000 }
        );
        const payload = res?.data || {};
        const expiresAt = new Date(Date.now() + CACHE_TTL_MS).toISOString();

        db.prepare(`
      INSERT INTO geohazard_point_cache (
        grid_key, lat_rounded, lng_rounded, province, regency,
        volcano_krb_name, volcano_krb_level, volcano_krb_remark,
        volcano_advisory_json, raw_payload, fetched_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(grid_key) DO UPDATE SET
        province = excluded.province,
        regency = excluded.regency,
        volcano_krb_name = excluded.volcano_krb_name,
        volcano_krb_level = excluded.volcano_krb_level,
        volcano_krb_remark = excluded.volcano_krb_remark,
        volcano_advisory_json = excluded.volcano_advisory_json,
        raw_payload = excluded.raw_payload,
        fetched_at = excluded.fetched_at,
        expires_at = excluded.expires_at
    `).run(
            gridKey,
            Number(lat.toFixed(4)),
            Number(lng.toFixed(4)),
            payload.provinsi || null,
            payload.kab_kota || null,
            payload.volcano?.namobj || null,
            payload.volcano?.indga != null ? Number(payload.volcano.indga) : null,
            payload.volcano?.remark || null,
            payload.volcano_advisory ? JSON.stringify(payload.volcano_advisory) : null,
            JSON.stringify(payload),
            nowIso,
            expiresAt
        );

        return { data: payload, cached_at: nowIso, from_cache: false, is_stale: false };
    } catch (err) {
        if (cached) {
            return {
                data: JSON.parse(cached.raw_payload),
                cached_at: cached.fetched_at,
                from_cache: true,
                is_stale: true,
            };
        }
        throw err;
    }
}

export async function checkLocationContext(lat, lng, mode = 'resident') {
    const hazardRes = await lookupMagmaPointHazard(lat, lng);
    const d = hazardRes.data;

    const volcanoes = db.prepare('SELECT * FROM volcanoes').all();
    const nearest = findNearestVolcano(lat, lng, volcanoes);

    let latestVar = null;
    if (nearest?.volcano?.code) {
        latestVar = db
            .prepare('SELECT * FROM var_reports WHERE volcano_code = ? ORDER BY notice_number DESC LIMIT 1')
            .get(nearest.volcano.code);
    }

    const krb = d.volcano
        ? {
            volcano_name: d.volcano.namobj || null,
            krb_level: d.volcano.indga != null ? Number(d.volcano.indga) : null,
            krb_label: d.volcano.indga ? `KRB ${d.volcano.indga}` : 'KRB Gunung Api',
            remark: d.volcano.remark || null,
        }
        : null;

    // Aturan MAGMA: volcano_advisory (indga = 0) adalah pemodelan provisional, DILARANG disajikan sebagai KRB
    const advisory = d.volcano_advisory
        ? {
            is_provisional: true,
            is_krb: false,
            title: d.volcano_advisory.namobj || d.volcano_advisory.unsur || 'Area Pemodelan/Advisory Gunung Api',
            remark:
                d.volcano_advisory.remark ||
                'Area pemodelan provisional (bukan KRB resmi); survei deliniasi akurat masih berlangsung.',
        }
        : null;

    const isInPilotCoverage =
        nearest && VERIFIED_PILOT_VOLCANO_CODES.has(nearest.volcano.code) && nearest.distance_km <= 35;

    let verificationStatus = 'UNVERIFIABLE';
    let verificationLabel = 'Zona belum bisa diverifikasi';

    if (krb) {
        verificationStatus = 'VERIFIED_IN_KRB';
        verificationLabel = `Berada dalam ${krb.krb_label} (${krb.volcano_name || 'Gunung Api'})`;
    } else if (advisory) {
        verificationStatus = 'PROVISIONAL_ADVISORY_ONLY';
        verificationLabel = 'Berada dalam area pemodelan provisional (bukan KRB resmi)';
    } else if (isInPilotCoverage) {
        verificationStatus = 'OUTSIDE_MAPPED_KRB';
        verificationLabel = 'Di luar poligon KRB terpetakan PVMBG (tetap rujuk rekomendasi resmi)';
    }

    const activityCheck =
        mode === 'activity'
            ? {
                status: krb ? 'INTERSECTS_KRB' : 'UNVERIFIABLE',
                label: krb
                    ? `Titik kegiatan beririsan dengan ${krb.krb_label} (${krb.volcano_name || 'Gunung Api'})`
                    : 'Zona belum bisa diverifikasi',
                note:
                    'Radius atau sektor larangan dinamis pada teks rekomendasi VAR tidak tersedia sebagai poligon geometri resmi. Bandingkan jarak titik Anda ke puncak terhadap rekomendasi resmi PVMBG di bawah.',
            }
            : null;

    return {
        input: { lat, lng, mode },
        administrative: {
            province: d.provinsi || null,
            regency: d.kab_kota || null,
        },
        hazard_zone: {
            verification_status: verificationStatus,
            verification_label: verificationLabel,
            krb,
            volcano_advisory: advisory,
        },
        activity_recommendation_check: activityCheck,
        nearest_volcano: nearest
            ? {
                code: nearest.volcano.code,
                name: nearest.volcano.name,
                distance_km: nearest.distance_km,
                activity_level: nearest.volcano.current_status,
                activity_label:
                    STATUS_LABELS[nearest.volcano.current_status] || `Level ${nearest.volcano.current_status}`,
                latest_notice_number: latestVar?.notice_number || nearest.volcano.latest_notice_number,
                latest_report_date: latestVar?.report_date || null,
                recommendation_official: latestVar?.recommendation_text || null,
            }
            : null,
        _meta: {
            data_updated_at: latestVar?.report_date || null,
            cached_at: hazardRes.cached_at,
            is_stale: hazardRes.is_stale,
        },
    };
}