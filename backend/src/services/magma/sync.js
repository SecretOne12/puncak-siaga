import cron from 'node-cron';
import { db } from '../../db/client.js';
import { magmaGet } from './client.js';

export const STATUS_LABELS = {
    1: 'Level I (Normal)',
    2: 'Level II (Waspada)',
    3: 'Level III (Siaga)',
    4: 'Level IV (Awas)',
};

export function decodeBasicEntities(text) {
    if (typeof text !== 'string') return '';
    return text
        .replace(/&deg;/gi, '°')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .trim();
}

export function formatReporters(raw) {
    if (!raw) return null;
    return String(raw)
        .split('#')
        .map((s) => s.trim())
        .filter(Boolean)
        .join(', ');
}

function logSync(jobName, status, recordsProcessed, startedAt, httpStatus = 200, errorMessage = null) {
    db.prepare(`
    INSERT INTO sync_logs (job_name, status, records_processed, http_status, error_message, started_at, finished_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(jobName, status, recordsProcessed, httpStatus, errorMessage, startedAt, new Date().toISOString());
}

export function saveVarItem(item, fallbackCode = null) {
    const ga = item?.gunung_api || {};
    const lap = item?.laporan_terakhir || item;
    const code = (ga.code || fallbackCode || '').toUpperCase();
    const noticeNumber = lap?.noticenumber ? String(lap.noticenumber) : null;

    if (!code || !noticeNumber) return null;

    const now = new Date().toISOString();
    const status = Number(ga.status || lap.status || 1);

    // Pastikan master gunung api ada agar FK var_reports tidak gagal
    db.prepare(`
    INSERT INTO volcanoes (code, name, description, elevation_m, latitude, longitude, current_status, synced_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET
      description = COALESCE(excluded.description, volcanoes.description),
      elevation_m = COALESCE(excluded.elevation_m, volcanoes.elevation_m),
      latitude = COALESCE(excluded.latitude, volcanoes.latitude),
      longitude = COALESCE(excluded.longitude, volcanoes.longitude),
      synced_at = excluded.synced_at
  `).run(
        code,
        ga.nama || code,
        ga.deskripsi || null,
        ga.elevation ?? null,
        ga.koordinat?.latitude ?? null,
        ga.koordinat?.longitude ?? null,
        status,
        now
    );

    const seismicList = Array.isArray(lap.gempa?.deskripsi)
        ? lap.gempa.deskripsi.map(decodeBasicEntities).filter(Boolean)
        : lap.gempa?.deskripsi
            ? [decodeBasicEntities(String(lap.gempa.deskripsi))]
            : [];

    db.prepare(`
    INSERT INTO var_reports (
      volcano_code, notice_number, report_date, activity_level, reporter_name,
      visual_summary, visual_other, visual_photo_url, climatology_summary,
      seismic_json, recommendation_text, raw_payload, fetched_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(volcano_code, notice_number) DO UPDATE SET
      activity_level = excluded.activity_level,
      recommendation_text = COALESCE(excluded.recommendation_text, var_reports.recommendation_text),
      raw_payload = excluded.raw_payload,
      fetched_at = excluded.fetched_at
  `).run(
        code,
        noticeNumber,
        lap.tanggal || null,
        status,
        formatReporters(lap.dibuat_oleh),
        decodeBasicEntities(lap.visual?.deskripsi || ''),
        decodeBasicEntities(lap.visual?.lainnya || ''),
        lap.visual?.foto || null,
        decodeBasicEntities(lap.klimatologi?.deskripsi || ''),
        JSON.stringify(seismicList),
        typeof lap.rekomendasi === 'string' ? decodeBasicEntities(lap.rekomendasi) : null,
        JSON.stringify(item),
        now
    );

    return { code, noticeNumber };
}

export async function syncVolcanoList() {
    const startedAt = new Date().toISOString();
    try {
        const list = await magmaGet('/api/v2/volcano/list');
        const now = new Date().toISOString();

        const upsert = db.prepare(`
      INSERT INTO volcanoes (
        code, name, regency, province, nearest_city, elevation_m,
        latitude, longitude, current_status, has_vona, magma_url, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET
        name = excluded.name,
        regency = excluded.regency,
        province = excluded.province,
        nearest_city = excluded.nearest_city,
        elevation_m = excluded.elevation_m,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        current_status = excluded.current_status,
        has_vona = excluded.has_vona,
        magma_url = excluded.magma_url,
        synced_at = excluded.synced_at
    `);

        const tx = db.transaction((items) => {
            for (const v of items) {
                upsert.run(
                    String(v.ga_code).toUpperCase(),
                    v.ga_nama_gapi,
                    v.ga_kab_gapi || null,
                    v.ga_prov_gapi || null,
                    v.ga_koter_gapi || null,
                    v.ga_elev_gapi ?? null,
                    v.ga_lat_gapi ?? null,
                    v.ga_lon_gapi ?? null,
                    Number(v.ga_status || 1),
                    v.has_vona ? 1 : 0,
                    v.url || null,
                    now
                );
            }
        });

        tx(Array.isArray(list) ? list : []);
        logSync('volcano_list', 'SUCCESS', list.length, startedAt);
        return list.length;
    } catch (err) {
        logSync('volcano_list', 'ERROR', 0, startedAt, err.status || null, err.message);
        throw err;
    }
}

export async function syncStatusDates() {
    const startedAt = new Date().toISOString();
    try {
        const data = await magmaGet('/api/v2/volcano/list/status-date');
        const updateStmt = db.prepare(`
      UPDATE volcanoes
      SET current_status = ?, status_effective_date = ?
      WHERE LOWER(name) = LOWER(?)
    `);

        let updated = 0;
        const tx = db.transaction((levels) => {
            for (const lvl of levels) {
                for (const item of lvl.daftar_gunungapi || []) {
                    const info = updateStmt.run(Number(lvl.level), item.date || null, item.name);
                    updated += info.changes;
                }
            }
        });

        tx(Array.isArray(data?.latest) ? data.latest : []);
        logSync('status_dates', 'SUCCESS', updated, startedAt);
        return updated;
    } catch (err) {
        logSync('status_dates', 'ERROR', 0, startedAt, err.status || null, err.message);
        throw err;
    }
}

export async function syncLatestVars() {
    const startedAt = new Date().toISOString();
    try {
        const list = await magmaGet('/api/v2/volcano/var');
        const updateLatest = db.prepare(`
      UPDATE volcanoes
      SET current_status = ?, latest_notice_number = ?, synced_at = ?
      WHERE code = ?
    `);

        const now = new Date().toISOString();
        let count = 0;
        const tx = db.transaction((items) => {
            for (const item of items) {
                const saved = saveVarItem(item);
                if (saved) {
                    updateLatest.run(Number(item.gunung_api?.status || 1), saved.noticeNumber, now, saved.code);
                    count += 1;
                }
            }
        });

        tx(Array.isArray(list) ? list : []);
        logSync('var_latest', 'SUCCESS', count, startedAt);
        return count;
    } catch (err) {
        logSync('var_latest', 'ERROR', 0, startedAt, err.status || null, err.message);
        throw err;
    }
}

export async function fetchVolcanoVarHistory(code, page = 1) {
    const res = await magmaGet(`/api/v2/volcano/var/${encodeURIComponent(code)}?page=${page}`);
    const items = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
    const tx = db.transaction((rows) => {
        for (const item of rows) saveVarItem(item, code);
    });
    tx(items);
    return items.length;
}

export async function fetchSpecificVar(code, noticeNumber) {
    const existing = db
        .prepare('SELECT * FROM var_reports WHERE volcano_code = ? AND notice_number = ?')
        .get(code, noticeNumber);
    if (existing) return existing;

    const raw = await magmaGet(
        `/api/v2/volcano/var/${encodeURIComponent(code)}/${encodeURIComponent(noticeNumber)}`
    );
    const item = raw?.data || raw;
    saveVarItem(item, code);
    return db
        .prepare('SELECT * FROM var_reports WHERE volcano_code = ? AND notice_number = ?')
        .get(code, noticeNumber);
}

export async function bootstrapAndScheduleSync() {
    try {
        const countList = await syncVolcanoList();
        await syncStatusDates();
        const countVar = await syncLatestVars();
        console.log(`[SYNC] Awal selesai: ${countList} gunung aktif, ${countVar} laporan VAR terbaru.`);
    } catch (err) {
        console.error('[SYNC] Sinkronisasi awal gagal (tetap lanjut dengan data DB jika ada):', err.message);
    }

    // Jadwal aman & hemat kuota: VAR tiap 5 menit, status-date tiap 15 menit, master tiap 60 menit
    cron.schedule('*/5 * * * *', () => syncLatestVars().catch((e) => console.error('[CRON VAR]', e.message)));
    cron.schedule('*/15 * * * *', () => syncStatusDates().catch((e) => console.error('[CRON STATUS]', e.message)));
    cron.schedule('0 * * * *', () => syncVolcanoList().catch((e) => console.error('[CRON LIST]', e.message)));
}