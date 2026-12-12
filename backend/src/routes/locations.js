import { Router } from 'express';
import { z } from 'zod';
import pLimit from 'p-limit';
import { buildMeta } from '../config/attribution.js';
import { checkLocationContext } from '../services/geo/hazard.js';

export const locationsRouter = Router();

const coordSchema = z.object({
    lat: z.coerce.number().min(-11.5, 'Latitude di luar wilayah Indonesia').max(6.5, 'Latitude di luar wilayah Indonesia'),
    lng: z.coerce.number().min(94.5, 'Longitude di luar wilayah Indonesia').max(141.5, 'Longitude di luar wilayah Indonesia'),
});

// GET /api/v1/locations/check?lat=-7.542&lng=110.446&mode=resident
locationsRouter.get('/check', async (req, res) => {
    const schema = coordSchema.extend({
        mode: z.enum(['resident', 'activity']).default('resident'),
    });

    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Koordinat atau mode tidak valid', details: parsed.error.flatten() });
    }

    try {
        const result = await checkLocationContext(parsed.data.lat, parsed.data.lng, parsed.data.mode);
        const { _meta, ...payload } = result;
        return res.json({
            ...payload,
            meta: buildMeta({
                dataUpdatedAt: _meta.data_updated_at,
                cachedAt: _meta.cached_at,
                isStale: _meta.is_stale,
            }),
        });
    } catch (err) {
        console.error('[LOCATIONS CHECK]', err.message);
        return res.status(502).json({ error: 'Gagal memeriksa zona bahaya ke MAGMA Geospatial API.' });
    }
});

// POST /api/v1/locations/check-batch  (untuk Lokasi Pantauan di browser, maks 10 titik)
locationsRouter.post('/check-batch', async (req, res) => {
    const batchSchema = z.object({
        locations: z
            .array(
                coordSchema.extend({
                    client_id: z.string().min(1).max(64),
                    label: z.string().max(100).optional(),
                })
            )
            .min(1)
            .max(10),
    });

    const parsed = batchSchema.safeParse(req.body);
    if (!parsed.success) {
        return res.status(400).json({
            error: 'Format batch lokasi tidak valid (minimal 1, maksimal 10 titik dalam wilayah Indonesia).',
            details: parsed.error.flatten(),
        });
    }

    const limit = pLimit(5);
    const results = await Promise.all(
        parsed.data.locations.map((loc) =>
            limit(async () => {
                try {
                    const check = await checkLocationContext(loc.lat, loc.lng, 'resident');
                    const { _meta, ...payload } = check;
                    return {
                        client_id: loc.client_id,
                        label: loc.label || null,
                        ok: true,
                        cached_at: _meta.cached_at,
                        ...payload,
                    };
                } catch {
                    return {
                        client_id: loc.client_id,
                        label: loc.label || null,
                        ok: false,
                        error: 'Gagal memeriksa titik ini ke MAGMA API',
                    };
                }
            })
        )
    );

    return res.json({
        total: results.length,
        results,
        meta: buildMeta(),
    });
});