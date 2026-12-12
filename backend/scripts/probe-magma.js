import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = process.env.MAGMA_BASE_URL || 'https://vsi.esdm.go.id/data';
const APP_ID = process.env.MAGMA_APP_ID;
const SECRET_KEY = process.env.MAGMA_SECRET_KEY;
const TOKEN_CACHE_PATH = path.resolve('.magma-token.local.json');

async function getTokenSafely() {
    // 1. Cek token tersimpan lokal agar tidak mengulang login (limit 1 login berhasil/jam)
    if (fs.existsSync(TOKEN_CACHE_PATH)) {
        const cached = JSON.parse(fs.readFileSync(TOKEN_CACHE_PATH, 'utf-8'));
        if (cached.token && cached.expired_at && new Date(cached.expired_at) > new Date()) {
            console.log(`[AUTH] Menggunakan token cache lokal (expired_at: ${cached.expired_at})`);
            return cached.token;
        }
    }

    if (!APP_ID || !SECRET_KEY) {
        throw new Error('MAGMA_APP_ID dan MAGMA_SECRET_KEY wajib diisi di file .env');
    }

    // 2. Login satu kali via query params sesuai dokumentasi
    const loginUrl = new URL(`${BASE_URL}/api/login/stakeholder`);
    loginUrl.searchParams.set('app_id', APP_ID);
    loginUrl.searchParams.set('secret_key', SECRET_KEY);

    console.log('[AUTH] Melakukan login ke MAGMA API...');
    const res = await fetch(loginUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Login gagal (HTTP ${res.status}): ${errText}`);
    }

    const data = await res.json();
    fs.writeFileSync(
        TOKEN_CACHE_PATH,
        JSON.stringify(
            {
                token: data.token,
                type: data.type,
                days_remaining: data.days_remaining,
                expired_at: data.expired_at,
                saved_at: new Date().toISOString(),
            },
            null,
            2
        )
    );

    console.log(`[AUTH] Login berhasil & token disimpan ke .magma-token.local.json (sisa ${data.days_remaining} hari)`);
    return data.token;
}

async function main() {
    const token = await getTokenSafely();

    // 1. Cek VAR terbaru seluruh gunung api (1 request) lalu ambil 1 sampel (prioritas Merapi)
    const varRes = await fetch(`${BASE_URL}/api/v2/volcano/var`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000),
    });
    console.log(`\n=== GET /api/v2/volcano/var (HTTP ${varRes.status}) ===`);
    if (varRes.ok) {
        const varList = await varRes.json();
        const sample =
            varList.find((item) => item?.gunung_api?.nama?.toLowerCase().includes('merapi')) || varList[0];
        console.log(`Total gunung di respons VAR: ${Array.isArray(varList) ? varList.length : 'bukan array'}`);
        console.log('Sampel 1 objek VAR:\n', JSON.stringify(sample, null, 2));
    } else {
        console.log(await varRes.text());
    }

    // 2. Cek Point-in-Polygon resmi (publik, tanpa token)
    const locRes = await fetch(`${BASE_URL}/api/public/geohazard/my-location?lat=-7.542&lng=110.446`, {
        signal: AbortSignal.timeout(15000),
    });
    console.log(`\n=== GET /api/public/geohazard/my-location (HTTP ${locRes.status}) ===`);
    console.log(JSON.stringify(await locRes.json(), null, 2));

    // 3. Cek daftar workspace WMS (publik, tanpa token)
    const layerRes = await fetch(`${BASE_URL}/api/public/geohazard/map-layer/layers`, {
        signal: AbortSignal.timeout(15000),
    });
    console.log(`\n=== GET /api/public/geohazard/map-layer/layers (HTTP ${layerRes.status}) ===`);
    console.log(JSON.stringify(await layerRes.json(), null, 2));
}

main().catch((err) => {
    console.error('\n[ERROR]', err.message);
    process.exit(1);
});