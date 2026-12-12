import pLimit from 'p-limit';
import { db } from '../../db/client.js';
import { distanceMeters, findNearestRoad } from '../geo/distance.js';
import { lookupMagmaPointHazard } from '../geo/hazard.js';

const OVERPASS_MIRRORS = [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
];

let preferredMirrorIndex = 0;

const CACHE_TTL_MS = 48 * 60 * 60 * 1000; // 48 jam
const MAX_CANDIDATES_TO_EVALUATE = 40;
const TARGET_SAFE_CANDIDATES = 12;

function toQueryCell(lat, lng, radiusM) {
    const radiusBucket = Math.ceil(radiusM / 1000) * 1000;
    return `${lat.toFixed(2)},${lng.toFixed(2)}:r${radiusBucket}`;
}

function computeBbox(lat, lng, radiusM) {
    const latDelta = radiusM / 111320;
    const lngDelta = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
    return {
        south: Number((lat - latDelta).toFixed(5)),
        west: Number((lng - lngDelta).toFixed(5)),
        north: Number((lat + latDelta).toFixed(5)),
        east: Number((lng + lngDelta).toFixed(5)),
    };
}

function classifyOsmCategory(tags = {}) {
    const amenity = (tags.amenity || '').toLowerCase();
    const building = (tags.building || '').toLowerCase();

    if (['hospital', 'clinic', 'doctors'].includes(amenity) || building === 'hospital') return 'HEALTH';
    if (['school', 'college', 'university'].includes(amenity) || building === 'school') return 'EDUCATION';
    if (['community_centre', 'townhall', 'social_facility'].includes(amenity)) return 'COMMUNITY_HALL';
    return 'PUBLIC_BUILDING';
}

function normalizeName(name) {
    return String(name || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function extractFacilities(tags = {}) {
    return {
        amenity: tags.amenity || null,
        building: tags.building || null,
        wheelchair: tags.wheelchair || 'unknown',
        capacity: tags.capacity || null,
        address:
            tags['addr:full'] ||
            [tags['addr:street'], tags['addr:village'], tags['addr:district']].filter(Boolean).join(', ') ||
            null,
        operator: tags.operator || null,
    };
}

function deduplicatePois(pois) {
    const sorted = [...pois].sort((a, b) => {
        const scoreA = (a.has_name ? 10 : 0) + Object.keys(a.raw_tags).length;
        const scoreB = (b.has_name ? 10 : 0) + Object.keys(b.raw_tags).length;
        return scoreB - scoreA;
    });

    const kept = [];
    for (const item of sorted) {
        const isDuplicate = kept.some((existing) => {
            const dist = distanceMeters(item.latitude, item.longitude, existing.latitude, existing.longitude);
            const sameName = item.norm_name && existing.norm_name && item.norm_name === existing.norm_name;
            if (sameName && dist < 80) return true;
            if (item.category === existing.category && dist < 25) return true;
            return false;
        });
        if (!isDuplicate) kept.push(item);
    }
    return kept;
}

async function runOverpassQuery(query, timeoutMs = 18000) {
    let lastError = null;
    const total = OVERPASS_MIRRORS.length;

    for (let offset = 0; offset < total; offset++) {
        const idx = (preferredMirrorIndex + offset) % total;
        const mirror = OVERPASS_MIRRORS[idx];

        try {
            const res = await fetch(mirror, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                    Accept: 'application/json',
                    'User-Agent': 'PuncakSiagaHackathon/1.0 (Geological Disaster Resilience)',
                },
                body: `data=${encodeURIComponent(query)}`,
                signal: AbortSignal.timeout(timeoutMs),
            });

            if (!res.ok) {
                lastError = new Error(`Overpass ${mirror} HTTP ${res.status}`);
                console.warn(`[OVERPASS] Mirror gagal (${mirror}): HTTP ${res.status}`);
                continue;
            }

            const rawText = await res.text();
            if (!rawText.trim().startsWith('{')) {
                lastError = new Error(`Overpass ${mirror} mengembalikan respons non-JSON (kemungkinan sibuk)`);
                console.warn(`[OVERPASS] Mirror sibuk (${mirror}): respons bukan JSON`);
                continue;
            }

            const json = JSON.parse(rawText);
            if (Array.isArray(json?.elements)) {
                preferredMirrorIndex = idx; // Ingat mirror yang lancar untuk query berikutnya
                return json.elements;
            }
        } catch (err) {
            lastError = err;
            console.warn(`[OVERPASS] Mirror error (${mirror}): ${err.message}`);
        }
    }

    throw lastError || new Error('Seluruh mirror Overpass API tidak merespons');
}

async function fetchPoisFromOverpass(lat, lng, radiusM) {
    const { south, west, north, east } = computeBbox(lat, lng, radiusM);
    // Exact tag match (=) jauh lebih cepat karena langsung memakai indeks Overpass
    const query = `
[out:json][timeout:18][bbox:${south},${west},${north},${east}];
(
  node["amenity"="school"];
  way["amenity"="school"];
  node["amenity"="hospital"];
  way["amenity"="hospital"];
  node["amenity"="clinic"];
  way["amenity"="clinic"];
  node["amenity"="community_centre"];
  way["amenity"="community_centre"];
  node["amenity"="townhall"];
  way["amenity"="townhall"];
  node["amenity"="social_facility"];
  way["amenity"="social_facility"];
);
out center tags;
  `.trim();

    return runOverpassQuery(query, 20000);
}

async function fetchRoadsInBbox(lat, lng, radiusM) {
    const { south, west, north, east } = computeBbox(lat, lng, radiusM);
    const query = `
[out:json][timeout:12][bbox:${south},${west},${north},${east}];
(
  way["highway"="trunk"];
  way["highway"="primary"];
  way["highway"="secondary"];
  way["highway"="tertiary"];
);
out geom qt;
  `.trim();

    try {
        const elements = await runOverpassQuery(query, 14000);
        return elements
            .filter((el) => el.type === 'way' && el.tags?.highway && Array.isArray(el.geometry))
            .map((el) => ({
                highway: el.tags.highway,
                coordinates: el.geometry.map((pt) => [pt.lon, pt.lat]),
            }));
    } catch (err) {
        console.warn(`[OVERPASS] Query kedekatan jalan dilewati (${err.message}); shelter tetap diproses.`);
        return [];
    }
}

async function getRawShelterPois(lat, lng, radiusM) {
    const cell = toQueryCell(lat, lng, radiusM);
    const cachedRows = db
        .prepare('SELECT * FROM shelter_candidates_cache WHERE query_cell = ?')
        .all(cell);

    const hasFreshCache =
        cachedRows.length > 0 && new Date(cachedRows[0].expires_at).getTime() > Date.now();

    if (hasFreshCache) {
        return {
            rows: cachedRows,
            cached_at: cachedRows[0].fetched_at,
            from_cache: true,
            is_stale: false,
        };
    }

    try {
        const elements = await fetchPoisFromOverpass(lat, lng, radiusM);

        const rawPois = [];
        for (const el of elements) {
            const elLat = el.lat ?? el.center?.lat;
            const elLng = el.lon ?? el.center?.lon;
            if (elLat == null || elLng == null) continue;

            const tags = el.tags || {};
            const hasName = Boolean(tags.name && String(tags.name).trim());
            const category = classifyOsmCategory(tags);

            rawPois.push({
                osm_key: `${el.type}/${el.id}`,
                name: hasName
                    ? String(tags.name).trim()
                    : `Fasilitas Publik (${tags.amenity || tags.building || 'OSM'})`,
                norm_name: hasName ? normalizeName(tags.name) : '',
                has_name: hasName,
                category,
                latitude: elLat,
                longitude: elLng,
                raw_tags: tags,
            });
        }

        const deduped = deduplicatePois(rawPois).sort(
            (a, b) =>
                distanceMeters(lat, lng, a.latitude, a.longitude) -
                distanceMeters(lat, lng, b.latitude, b.longitude)
        );

        const roads = deduped.length > 0 ? await fetchRoadsInBbox(lat, lng, radiusM) : [];

        const nowIso = new Date().toISOString();
        const expiresAt = new Date(Date.now() + CACHE_TTL_MS).toISOString();

        const upsert = db.prepare(`
      INSERT INTO shelter_candidates_cache (
        query_cell, osm_key, name, category, latitude, longitude,
        tags_json, nearest_road_m, road_class, fetched_at, expires_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(query_cell, osm_key) DO UPDATE SET
        name = excluded.name,
        category = excluded.category,
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        tags_json = excluded.tags_json,
        nearest_road_m = excluded.nearest_road_m,
        road_class = excluded.road_class,
        fetched_at = excluded.fetched_at,
        expires_at = excluded.expires_at
    `);

        const tx = db.transaction((items) => {
            for (const poi of items) {
                const road = findNearestRoad(poi.latitude, poi.longitude, roads);
                upsert.run(
                    cell,
                    poi.osm_key,
                    poi.name,
                    poi.category,
                    poi.latitude,
                    poi.longitude,
                    JSON.stringify(extractFacilities(poi.raw_tags)),
                    road.nearest_road_m,
                    road.road_class,
                    nowIso,
                    expiresAt
                );
            }
        });

        tx(deduped);

        const savedRows = db
            .prepare('SELECT * FROM shelter_candidates_cache WHERE query_cell = ?')
            .all(cell);

        return {
            rows: savedRows,
            cached_at: nowIso,
            from_cache: false,
            is_stale: false,
        };
    } catch (err) {
        if (cachedRows.length > 0) {
            return {
                rows: cachedRows,
                cached_at: cachedRows[0].fetched_at,
                from_cache: true,
                is_stale: true,
            };
        }
        throw err;
    }
}

export async function findAndFilterShelterCandidates({
    lat,
    lng,
    radiusM = 5000,
    excludeKrbLevels = [3, 2],
}) {
    const poiResult = await getRawShelterPois(lat, lng, radiusM);

    const withinRadius = poiResult.rows
        .map((row) => ({
            ...row,
            straight_line_distance_m: distanceMeters(lat, lng, row.latitude, row.longitude),
        }))
        .filter((row) => row.straight_line_distance_m <= radiusM)
        .sort((a, b) => a.straight_line_distance_m - b.straight_line_distance_m)
        .slice(0, MAX_CANDIDATES_TO_EVALUATE);

    const limit = pLimit(5);
    const excludeSet = new Set(excludeKrbLevels);
    const candidates = [];
    const filteredOut = [];

    // Evaluasi per batch 10 titik agar bisa berhenti lebih awal jika kandidat aman sudah cukup
    for (let i = 0; i < withinRadius.length; i += 10) {
        if (candidates.length >= TARGET_SAFE_CANDIDATES) break;
        const chunk = withinRadius.slice(i, i + 10);

        const evaluatedChunk = await Promise.all(
            chunk.map((row) =>
                limit(async () => {
                    let hazardData = null;
                    let krbCheckError = false;
                    try {
                        const res = await lookupMagmaPointHazard(row.latitude, row.longitude);
                        hazardData = res.data;
                    } catch {
                        krbCheckError = true;
                    }

                    const krbLevel = hazardData?.volcano?.indga != null ? Number(hazardData.volcano.indga) : null;
                    const krbVolcano = hazardData?.volcano?.namobj || null;
                    const krbRemark = hazardData?.volcano?.remark || null;
                    const hasAdvisory = Boolean(hazardData?.volcano_advisory);
                    const isFilteredOut = krbLevel != null && excludeSet.has(krbLevel);

                    let facilities = {};
                    try {
                        facilities = JSON.parse(row.tags_json || '{}');
                    } catch {
                        facilities = {};
                    }

                    return {
                        osm_id: row.osm_key,
                        name: row.name,
                        category: row.category,
                        coordinates: { lat: row.latitude, lng: row.longitude },
                        straight_line_distance_m: row.straight_line_distance_m,
                        road_proximity: {
                            nearest_road_m: row.nearest_road_m,
                            road_class: row.road_class,
                            mapped_road_nearby: row.nearest_road_m != null ? row.nearest_road_m <= 250 : null,
                        },
                        facilities,
                        hazard_check: {
                            verified: !krbCheckError,
                            krb_level: krbLevel,
                            krb_volcano: krbVolcano,
                            krb_remark: krbRemark,
                            has_provisional_advisory: hasAdvisory,
                            status: krbCheckError
                                ? 'UNVERIFIABLE'
                                : krbLevel != null
                                    ? `IN_KRB_${krbLevel}`
                                    : hasAdvisory
                                        ? 'PROVISIONAL_ADVISORY'
                                        : 'OUTSIDE_MAPPED_KRB',
                        },
                        is_official_shelter: false,
                        verification_note:
                            'Kandidat berbasis OpenStreetMap, bukan titik evakuasi resmi PVMBG/BPBD. Verifikasi akses dan kondisi lapangan.',
                        _filtered_out: isFilteredOut,
                    };
                })
            )
        );

        for (const item of evaluatedChunk) {
            const { _filtered_out, ...clean } = item;
            if (_filtered_out) {
                filteredOut.push({
                    ...clean,
                    filter_reason: `Disaring karena berada dalam KRB ${clean.hazard_check.krb_level} (${clean.hazard_check.krb_volcano || 'Gunung Api'}) menurut data resmi MAGMA PVMBG.`,
                });
            } else {
                candidates.push(clean);
            }
        }
    }

    return {
        query: {
            lat,
            lng,
            radius_m: radiusM,
            excluded_krb_levels: excludeKrbLevels,
        },
        summary: {
            total_evaluated: candidates.length + filteredOut.length,
            recommended_candidates: candidates.length,
            filtered_in_hazard_zone: filteredOut.length,
        },
        candidates,
        filtered_out_candidates: filteredOut,
        _meta: {
            cached_at: poiResult.cached_at,
            is_stale: poiResult.is_stale,
            poi_source: 'OpenStreetMap contributors via Overpass API (ODbL 1.0)',
        },
    };
}