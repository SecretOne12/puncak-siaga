export function buildMeta({ dataUpdatedAt = null, cachedAt = new Date().toISOString(), isStale = false, extra = {} } = {}) {
    return {
        source: 'MAGMA Indonesia, PVMBG',
        disclaimer:
            'Puncak Siaga bukan kanal peringatan resmi PVMBG. Selalu rujuk dan ikuti arahan resmi PVMBG dan BPBD setempat.',
        data_updated_at: dataUpdatedAt,
        cached_at: cachedAt,
        is_stale: isStale,
        ...extra,
    };
}