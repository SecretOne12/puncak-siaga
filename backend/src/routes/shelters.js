import { Router } from 'express';
import { z } from 'zod';
import { buildMeta } from '../config/attribution.js';
import { findAndFilterShelterCandidates } from '../services/overpass/shelters.js';

export const sheltersRouter = Router();

// GET /api/v1/shelters/candidates?lat=-7.62&lng=110.42&radius_m=5000&exclude_krb_levels=3,2
sheltersRouter.get('/candidates', async (req, res) => {
    const schema = z.object({
        lat: z.coerce.number().min(-11.5).max(6.5),
        lng: z.coerce.number().min(94.5).max(141.5),
        radius_m: z.coerce.number().int().min(500).max(15000).default(5000),
        exclude_krb_levels: z.string().regex(/^[1-3](,[1-3])*$/).optional().default('3,2'),
    });

    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Parameter pencarian shelter tidak valid', details: parsed.error.flatten() });
    }

    const excludeLevels = parsed.data.exclude_krb_levels
        .split(',')
        .map((n) => Number(n))
        .filter((n) => n >= 1 && n <= 3);

    try {
        const result = await findAndFilterShelterCandidates({
            lat: parsed.data.lat,
            lng: parsed.data.lng,
            radiusM: parsed.data.radius_m,
            excludeKrbLevels: excludeLevels,
        });

        const { _meta, ...payload } = result;
        return res.json({
            ...payload,
            meta: buildMeta({
                cachedAt: _meta.cached_at,
                isStale: _meta.is_stale,
                extra: { poi_source: _meta.poi_source },
            }),
        });
    } catch (err) {
        console.error('[SHELTERS]', err.message);
        return res.status(502).json({
            error: 'Layanan Overpass (OpenStreetMap) sedang sibuk atau timeout. Coba beberapa saat lagi.',
        });
    }
});