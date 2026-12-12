import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { db, initDatabase } from './db/client.js';
import { bootstrapAndScheduleSync } from './services/magma/sync.js';
import { volcanoesRouter } from './routes/volcanoes.js';

initDatabase();

const app = express();
app.set('trust proxy', 1);

app.use(helmet());
app.use(
    cors({
        origin: env.ALLOWED_ORIGIN.split(',').map((s) => s.trim()),
        methods: ['GET', 'POST'],
    })
);
app.use(express.json({ limit: '50kb' }));
app.use(
    '/api/',
    rateLimit({
        windowMs: 60 * 1000,
        max: 120,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Terlalu banyak permintaan, coba beberapa saat lagi.' },
    })
);

app.get('/api/v1/health', (req, res) => {
    const volcanoCount = db.prepare('SELECT COUNT(*) AS count FROM volcanoes').get().count;
    const varCount = db.prepare('SELECT COUNT(*) AS count FROM var_reports').get().count;
    const lastSync = db
        .prepare('SELECT job_name, status, finished_at FROM sync_logs ORDER BY id DESC LIMIT 3')
        .all();

    res.json({
        status: 'ok',
        service: 'puncak-siaga-backend',
        volcanoes_cached: volcanoCount,
        var_reports_cached: varCount,
        recent_syncs: lastSync,
    });
});

app.use('/api/v1/volcanoes', volcanoesRouter);

app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan' });
});

app.use((err, req, res, _next) => {
    console.error('[SERVER ERROR]', err);
    res.status(500).json({ error: 'Terjadi kesalahan internal pada server' });
});

app.listen(env.PORT, async () => {
    console.log(`[SERVER] Puncak Siaga Backend berjalan di http://localhost:${env.PORT}`);
    await bootstrapAndScheduleSync();
});