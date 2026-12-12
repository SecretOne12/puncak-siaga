import '../src/config/network.js';
import { initDatabase } from '../src/db/client.js';
import { fetchVolcanoVarHistory } from '../src/services/magma/sync.js';
import { checkLocationContext } from '../src/services/geo/hazard.js';
import { findAndFilterShelterCandidates } from '../src/services/overpass/shelters.js';

initDatabase();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PILOT_POINTS = [
    { name: 'Lereng Merapi (KRB III / Dekat Puncak)', lat: -7.542, lng: 110.446, radiusM: 5000 },
    { name: 'Kaliurang / Pakem (Sleman)', lat: -7.605, lng: 110.425, radiusM: 8000 },
    { name: 'Dukun / Srumbung (Magelang)', lat: -7.585, lng: 110.375, radiusM: 8000 },
];

async function main() {
    console.log('[PREWARM] 1. Mengambil riwayat VAR Merapi (halaman 1)...');
    const histCount = await fetchVolcanoVarHistory('MER', 1);
    console.log(`  -> Tersimpan ${histCount} versi laporan Merapi.`);

    for (const pt of PILOT_POINTS) {
        console.log(`[PREWARM] 2. Cek KRB & Shelter sekitar ${pt.name} (${pt.lat}, ${pt.lng}, r=${pt.radiusM}m)...`);
        try {
            const loc = await checkLocationContext(pt.lat, pt.lng, 'resident');
            console.log(`  -> Zona: ${loc.hazard_zone.verification_label}`);

            const shelters = await findAndFilterShelterCandidates({
                lat: pt.lat,
                lng: pt.lng,
                radiusM: pt.radiusM,
                excludeKrbLevels: [3, 2],
            });
            console.log(
                `  -> Shelter dievaluasi: ${shelters.summary.total_evaluated}, Lolos filter: ${shelters.summary.recommended_candidates}, Disaring (masuk KRB): ${shelters.summary.filtered_in_hazard_zone}`
            );
        } catch (err) {
            console.error(`  -> [LEWATI] Gagal pada titik ini: ${err.message}`);
        }

        await sleep(2500);
    }

    console.log('[PREWARM] Selesai! Cache area pilot Merapi siap untuk demonstrasi.');
}

main().catch((err) => {
    console.error('[PREWARM ERROR]', err.message);
    process.exit(1);
});