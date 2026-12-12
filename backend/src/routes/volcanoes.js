import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/client.js';
import { buildMeta } from '../config/attribution.js';
import { STATUS_LABELS, fetchVolcanoVarHistory, fetchSpecificVar } from '../services/magma/sync.js';
import { formatVarReport, compareVarReports } from '../services/diff/reportDiff.js';

export const volcanoesRouter = Router();

const codeSchema = z.string().regex(/^[A-Za-z0-9]{2,10}$/, 'Kode gunung api tidak valid');
const noticeSchema = z.string().regex(/^[0-9]{8,20}$/, 'Format noticenumber tidak valid');

// GET /api/v1/volcanoes?status=3&search=merapi
volcanoesRouter.get('/', (req, res) => {
    const querySchema = z.object({
        status: z.coerce.number().int().min(1).max(4).optional(),
        search: z.string().max(80).optional(),
    });

    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
        return res.status(400).json({ error: 'Parameter filter tidak valid', details: parsed.error.flatten() });
    }

    const { status, search } = parsed.data;
    const conditions = [];
    const params = [];

    if (status) {
        conditions.push('current_status = ?');
        params.push(status);
    }
    if (search) {
        conditions.push('(LOWER(name) LIKE ? OR LOWER(code) LIKE ? OR LOWER(province) LIKE ?)');
        const like = `%${search.toLowerCase()}%`;
        params.push(like, like, like);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
        .prepare(`SELECT * FROM volcanoes ${where} ORDER BY current_status DESC, name ASC`)
        .all(...params);

    const lastSync = rows[0]?.synced_at || new Date().toISOString();

    res.json({
        total: rows.length,
        volcanoes: rows.map((v) => ({
            code: v.code,
            name: v.name,
            regency: v.regency,
            province: v.province,
            elevation_m: v.elevation_m,
            coordinates: { lat: v.latitude, lng: v.longitude },
            activity_level: v.current_status,
            activity_label: STATUS_LABELS[v.current_status] || `Level ${v.current_status}`,
            status_effective_date: v.status_effective_date,
            latest_notice_number: v.latest_notice_number,
            has_vona: Boolean(v.has_vona),
            magma_url: v.magma_url,
        })),
        meta: buildMeta({ cachedAt: lastSync }),
    });
});

// GET /api/v1/volcanoes/:code/latest
volcanoesRouter.get('/:code/latest', async (req, res) => {
    const parsedCode = codeSchema.safeParse(req.params.code);
    if (!parsedCode.success) return res.status(400).json({ error: 'Kode gunung api tidak valid' });

    const code = parsedCode.data.toUpperCase();
    const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(code);
    if (!volcano) return res.status(404).json({ error: `Gunung api '${code}' tidak ditemukan` });

    let recentRows = db
        .prepare('SELECT * FROM var_reports WHERE volcano_code = ? ORDER BY notice_number DESC LIMIT 10')
        .all(code);

    // Jika riwayat lokal baru punya < 2 versi, ambil halaman 1 riwayat dari MAGMA agar fitur bandingkan langsung siap
    let isStale = false;
    if (recentRows.length < 2) {
        try {
            await fetchVolcanoVarHistory(code, 1);
            recentRows = db
                .prepare('SELECT * FROM var_reports WHERE volcano_code = ? ORDER BY notice_number DESC LIMIT 10')
                .all(code);
        } catch {
            isStale = true;
        }
    }

    const latest = recentRows[0] || null;

    res.json({
        volcano: {
            code: volcano.code,
            name: volcano.name,
            regency: volcano.regency,
            province: volcano.province,
            description: volcano.description,
            elevation_m: volcano.elevation_m,
            coordinates: { lat: volcano.latitude, lng: volcano.longitude },
            activity_level: volcano.current_status,
            activity_label: STATUS_LABELS[volcano.current_status] || `Level ${volcano.current_status}`,
            status_effective_date: volcano.status_effective_date,
            magma_url: volcano.magma_url,
        },
        latest_report: formatVarReport(latest),
        recent_versions: recentRows.map((r) => ({
            notice_number: r.notice_number,
            report_date: r.report_date,
            activity_level: r.activity_level,
            activity_label: STATUS_LABELS[r.activity_level] || `Level ${r.activity_level}`,
        })),
        meta: buildMeta({
            dataUpdatedAt: latest?.report_date || null,
            cachedAt: latest?.fetched_at || volcano.synced_at,
            isStale,
        }),
    });
});

// GET /api/v1/volcanoes/:code/compare?from=202612100000&to=202612120000
// Jika `to` dikosongkan, otomatis dibandingkan dengan laporan terbaru (dipakai untuk scan QR poster lama)
volcanoesRouter.get('/:code/compare', async (req, res) => {
    const parsedCode = codeSchema.safeParse(req.params.code);
    const parsedFrom = noticeSchema.safeParse(req.query.from);
    const parsedTo = req.query.to ? noticeSchema.safeParse(req.query.to) : { success: true, data: null };

    if (!parsedCode.success || !parsedFrom.success || !parsedTo.success) {
        return res.status(400).json({
            error: 'Parameter tidak valid. Wajib menyertakan kode gunung dan query `from` (noticenumber).',
        });
    }

    const code = parsedCode.data.toUpperCase();
    const volcano = db.prepare('SELECT * FROM volcanoes WHERE code = ?').get(code);
    if (!volcano) return res.status(404).json({ error: `Gunung api '${code}' tidak ditemukan` });

    try {
        const fromRow = await fetchSpecificVar(code, parsedFrom.data);
        if (!fromRow) {
            return res.status(404).json({
                error: `Laporan versi ${parsedFrom.data} untuk ${code} tidak ditemukan di MAGMA.`,
                latest_notice_number: volcano.latest_notice_number,
            });
        }

        const targetNotice = parsedTo.data || volcano.latest_notice_number;
        const toRow = targetNotice ? await fetchSpecificVar(code, targetNotice) : fromRow;

        const result = compareVarReports(fromRow, toRow, volcano.latest_notice_number || toRow.notice_number);

        return res.json({
            volcano: {
                code: volcano.code,
                name: volcano.name,
                province: volcano.province,
                coordinates: { lat: volcano.latitude, lng: volcano.longitude },
            },
            ...result,
            meta: buildMeta({
                dataUpdatedAt: toRow.report_date,
                cachedAt: toRow.fetched_at,
            }),
        });
    } catch (err) {
        if (err.status === 404) {
            return res.status(404).json({
                error: `Laporan versi yang diminta tidak ditemukan di MAGMA (${err.message}).`,
                latest_notice_number: volcano.latest_notice_number,
            });
        }
        return res.status(502).json({ error: 'Gagal mengambil versi laporan pembanding dari MAGMA.' });
    }
});