import './config/network.js';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env.js';
import { initDatabase } from './db/client.js';
import { bootstrapAndScheduleSync } from './services/magma/sync.js';
import { volcanoesRouter } from './routes/volcanoes.js';
import { locationsRouter } from './routes/locations.js';
import { sheltersRouter } from './routes/shelters.js';
import { systemRouter } from './routes/system.js';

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

app.use('/api/v1', systemRouter);
app.use('/api/v1/volcanoes', volcanoesRouter);
app.use('/api/v1/locations', locationsRouter);
app.use('/api/v1/shelters', sheltersRouter);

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