import distance from '@turf/distance';
import pointToLineDistance from '@turf/point-to-line-distance';

export function distanceMeters(lat1, lng1, lat2, lng2) {
    const km = distance([lng1, lat1], [lng2, lat2], { units: 'kilometers' });
    return Math.round(km * 1000);
}

export function distanceKm(lat1, lng1, lat2, lng2) {
    const km = distance([lng1, lat1], [lng2, lat2], { units: 'kilometers' });
    return Number(km.toFixed(2));
}

export function findNearestVolcano(lat, lng, volcanoes) {
    let nearest = null;
    let minKm = Infinity;

    for (const v of volcanoes) {
        if (v.latitude == null || v.longitude == null) continue;
        const km = distance([lng, lat], [v.longitude, v.latitude], { units: 'kilometers' });
        if (km < minKm) {
            minKm = km;
            nearest = v;
        }
    }

    if (!nearest) return null;
    return { volcano: nearest, distance_km: Number(minKm.toFixed(2)) };
}

/**
 * Menghitung jarak titik kandidat ke segmen jalan OSM terdekat.
 * roads: array { coordinates: [[lng, lat], ...], highway: 'secondary' }
 */
export function findNearestRoad(lat, lng, roads) {
    if (!Array.isArray(roads) || roads.length === 0) {
        return { nearest_road_m: null, road_class: null, mapped_road_nearby: null };
    }

    let minMeters = Infinity;
    let nearestClass = null;

    for (const road of roads) {
        if (!road.coordinates || road.coordinates.length < 2) continue;
        const km = pointToLineDistance(
            [lng, lat],
            { type: 'LineString', coordinates: road.coordinates },
            { units: 'kilometers' }
        );
        const meters = km * 1000;
        if (meters < minMeters) {
            minMeters = meters;
            nearestClass = road.highway || 'unclassified';
        }
    }

    if (!Number.isFinite(minMeters)) {
        return { nearest_road_m: null, road_class: null, mapped_road_nearby: null };
    }

    const rounded = Math.round(minMeters);
    return {
        nearest_road_m: rounded,
        road_class: nearestClass,
        mapped_road_nearby: rounded <= 150,
    };
}