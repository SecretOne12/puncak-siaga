import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/client.js';
import { buildMeta } from '../config/attribution.js';
import { STATUS_LABELS } from '../services/magma/sync.js';
import { formatVarReport } from '../services/diff/reportDiff.js';
import { checkLocationContext } from '../services/geo/hazard.js';
import { findAndFilterShelterCandidates } from '../services/overpass/shelters.js';

export const systemRouter = Router();

// GET /api/v1/health
systemRouter.get('/health', (req, res) => {
    const volcanoCount = db.prepare('SELECT COUNT(*) AS count FROM volcanoes').get().count;
    const varCount = db.prepare('SELECT COUNT(*) AS count FROM var_reports').get().count;
    const hazardCacheCount = db.prepare('SELECT COUNT(*) AS count FROM geohazard_point_cache').get().count;
    const shelterCacheCount = db.prepare('SELECT COUNT(*) AS count FROM shelter_candidates_cache').get().count;
    const lastSyncs = db
        .prepare('SELECT job_name, status, records_processed, finished_at FROM sync_logs ORDER BY id DESC LIMIT 5')
        .all();

    res.json({
        status: 'ok',
        service: 'puncak-siaga-backend',
        cache_stats: {
            volcanoes: volcanoCount,
            var_reports: varCount,
            geohazard_points: hazardCacheCount,
            shelter_pois: shelterCacheCount,
        },
        recent_syncs: lastSyncs,
    });
});

// GET /api/v1/offline-bundle/:code?lat=-7.62&lng=110.42
systemRouter.get('/offline-bundle/:code', async (req, res) => {
    const codeSchema = z.string().regex(/^[A-Za-z0-9]{2,10}$/);
    const parsedCode = codeSchema.safeParse(req.params.code);
    if (!parsedCode.success) return res.status(400).json({ error: 'Kode gunung api tidak valid' });

    const code = parsedCode.data.toUpperCase();
    const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(code);
    if (!volcano) return res.status(404).json({ error: `Gunung api '${code}' tidak ditemukan` });

    const latestVar = db
        .prepare('SELECT * FROM var_reports WHERE volcano_code = ? ORDER BY notice_number DESC LIMIT 1')
        .get(code);

    let locationCheck = null;
    let shelters = null;

    if (req.query.lat && req.query.lng) {
        const coordSchema = z.object({
            lat: z.coerce.number().min(-11.5).max(6.5),
            lng: z.coerce.number().min(94.5).max(141.5),
        });
        const parsedCoord = coordSchema.safeParse(req.query);
        if (parsedCoord.success) {
            try {
                const loc = await checkLocationContext(parsedCoord.data.lat, parsedCoord.data.lng, 'resident');
                const { _meta: _m1, ...locClean } = loc;
                locationCheck = locClean;
            } catch {
                locationCheck = null;
            }

            try {
                const sh = await findAndFilterShelterCandidates({
                    lat: parsedCoord.data.lat,
                    lng: parsedCoord.data.lng,
                    radiusM: 5000,
                    excludeKrbLevels: [3, 2],
                });
                const { _meta: _m2, ...shClean } = sh;
                shelters = shClean;
            } catch {
                shelters = null;
            }
        }
    }

    return res.json({
        bundle_generated_at: new Date().toISOString(),
        offline_notice:
            'Salinan ini disimpan untuk akses offline. Pastikan memeriksa pembaruan resmi PVMBG saat koneksi internet kembali tersedia.',
        volcano: {
            code: volcano.code,
            name: volcano.name,
            province: volcano.province,
            coordinates: { lat: volcano.latitude, lng: volcano.longitude },
            activity_level: volcano.current_status,
            activity_label: STATUS_LABELS[volcano.current_status] || `Level ${volcano.current_status}`,
        },
        latest_report: formatVarReport(latestVar),
        location_check: locationCheck,
        shelters,
        meta: buildMeta({
            dataUpdatedAt: latestVar?.report_date || null,
            cachedAt: latestVar?.fetched_at || volcano.synced_at,
            extra: shelters ? { poi_source: 'OpenStreetMap contributors via Overpass API (ODbL 1.0)' } : {},
        }),
    });
});