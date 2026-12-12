import fs from 'node:fs';
import path from 'node:path';
import { db } from '../../db/client.js';
import { env } from '../../config/env.js';

const PROVIDER = 'magma_v2';
const LOCAL_TOKEN_FILE = path.resolve('.magma-token.local.json');
let loginInFlight = null;

function isTokenValid(expiredAt) {
    if (!expiredAt) return false;
    // Margin aman 5 menit sebelum kedaluwarsa (00:00 UTC / 07:00 WIB)
    return new Date(expiredAt).getTime() - Date.now() > 5 * 60 * 1000;
}

function importLocalProbeTokenIfExists() {
    if (!fs.existsSync(LOCAL_TOKEN_FILE)) return null;
    try {
        const data = JSON.parse(fs.readFileSync(LOCAL_TOKEN_FILE, 'utf-8'));
        if (data.token && isTokenValid(data.expired_at)) {
            const now = new Date().toISOString();
            db.prepare(`
        INSERT INTO api_tokens (provider, access_token, expired_at, last_login_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(provider) DO UPDATE SET
          access_token = excluded.access_token,
          expired_at = excluded.expired_at,
          updated_at = excluded.updated_at
      `).run(PROVIDER, data.token, data.expired_at, data.saved_at || now, now);
            return data.token;
        }
    } catch {
        return null;
    }
    return null;
}

export async function getMagmaToken({ forceRefresh = false } = {}) {
    const row = db.prepare('SELECT * FROM api_tokens WHERE provider = ?').get(PROVIDER);

    if (!forceRefresh && row && isTokenValid(row.expired_at)) {
        return row.access_token;
    }

    if (!forceRefresh && !row) {
        const imported = importLocalProbeTokenIfExists();
        if (imported) return imported;
    }

    // Guard: jangan login ulang jika login terakhir < 61 menit lalu
    if (row && Date.now() - new Date(row.last_login_at).getTime() < 61 * 60 * 1000) {
        if (row.access_token) return row.access_token;
        throw new Error('Batas login MAGMA (1x/jam) aktif; tunda percobaan login ulang.');
    }

    if (loginInFlight) return loginInFlight;

    loginInFlight = (async () => {
        const loginUrl = new URL(`${env.MAGMA_BASE_URL}/api/login/stakeholder`);
        loginUrl.searchParams.set('app_id', env.MAGMA_APP_ID);
        loginUrl.searchParams.set('secret_key', env.MAGMA_SECRET_KEY);

        const res = await fetch(loginUrl, {
            method: 'POST',
            signal: AbortSignal.timeout(15000),
        });

        if (!res.ok) {
            const text = await res.text();
            throw new Error(`MAGMA Login gagal (HTTP ${res.status}): ${text}`);
        }

        const data = await res.json();
        const now = new Date().toISOString();

        db.prepare(`
      INSERT INTO api_tokens (provider, access_token, expired_at, last_login_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(provider) DO UPDATE SET
        access_token = excluded.access_token,
        expired_at = excluded.expired_at,
        last_login_at = excluded.last_login_at,
        updated_at = excluded.updated_at
    `).run(PROVIDER, data.token, data.expired_at, now, now);

        return data.token;
    })();

    try {
        return await loginInFlight;
    } finally {
        loginInFlight = null;
    }
}