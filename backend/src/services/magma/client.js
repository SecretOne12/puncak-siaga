import { env } from '../../config/env.js';
import { getMagmaToken } from './auth.js';

let blockedUntilMs = 0;

export async function magmaGet(pathWithQuery, { requiresAuth = true, timeoutMs = 25000 } = {}) {
    if (requiresAuth && Date.now() < blockedUntilMs) {
        const waitSec = Math.ceil((blockedUntilMs - Date.now()) / 1000);
        const err = new Error(`MAGMA rate-limit cooldown aktif (${waitSec}s tersisa)`);
        err.status = 429;
        throw err;
    }

    const headers = { Accept: 'application/json' };
    if (requiresAuth) {
        const token = await getMagmaToken();
        headers.Authorization = `Bearer ${token}`;
    }

    const url = `${env.MAGMA_BASE_URL}${pathWithQuery}`;
    let res;
    try {
        res = await fetch(url, {
            method: 'GET',
            headers,
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (err) {
        const detail = err.cause?.code || err.cause?.message || err.message;
        throw new Error(`MAGMA network error (${pathWithQuery}): ${detail}`);
    }

    if (res.status === 429) {
        const retryAfter = Number(res.headers.get('Retry-After')) || 60;
        if (requiresAuth) blockedUntilMs = Date.now() + retryAfter * 1000;
        const err = new Error(`MAGMA API 429 Rate Limit (Retry-After: ${retryAfter}s)`);
        err.status = 429;
        throw err;
    }

    if (!res.ok) {
        const body = await res.text();
        const err = new Error(`MAGMA GET ${pathWithQuery} gagal (HTTP ${res.status}): ${body.slice(0, 200)}`);
        err.status = res.status;
        throw err;
    }

    return res.json();
}