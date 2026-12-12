import 'dotenv/config';
import { z } from 'zod';

const optionalNonEmptyString = z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined));

const envSchema = z.object({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    ALLOWED_ORIGIN: z.string().default('http://localhost:5173'),
    DATABASE_PATH: z.string().default('./data/puncak-siaga.db'),
    MAGMA_BASE_URL: z.string().url().default('https://vsi.esdm.go.id/data'),
    MAGMA_APP_ID: z.string().min(1, 'MAGMA_APP_ID wajib diisi di .env'),
    MAGMA_SECRET_KEY: z.string().min(1, 'MAGMA_SECRET_KEY wajib diisi di .env'),
    MAGMA_BEARER_TOKEN: optionalNonEmptyString,
    MAGMA_TOKEN_EXPIRED_AT: optionalNonEmptyString,
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
    console.error('[CONFIG] Konfigurasi .env tidak valid:', parsed.error.flatten().fieldErrors);
    process.exit(1);
}

export const env = parsed.data;