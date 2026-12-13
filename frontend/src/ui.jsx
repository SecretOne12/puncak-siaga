import React from 'react';

export const disclaimer = 'Puncak Siaga bukan kanal peringatan resmi PVMBG. Selalu ikuti arahan resmi PVMBG dan BPBD setempat.';
export function date(value) {
  if (!value) return 'Belum tersedia';
  const onlyDate = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const formatted = new Date(value);
  if (Number.isNaN(formatted.valueOf())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium', ...(onlyDate ? {} : { timeStyle: 'short' }),
    timeZone: 'Asia/Jakarta'
  }).format(formatted) + (onlyDate ? '' : ' WIB');
}
export function Meta({ value, label }) {
  if (!value) return null;
  const times = [
    value.data_updated_at && `Data diperbarui ${date(value.data_updated_at)}`,
    value.cached_at && `Cache ${date(value.cached_at)}`,
  ].filter(Boolean);
  return <aside className="metadata">
    {label && <p className="metadata-label">{label}</p>}
    {value.is_stale && <strong className="alert">Data cache · pembaruan terbaru belum tersedia</strong>}
    <p><strong>{value.source}</strong>{value.poi_source && <> · {value.poi_source}</>}</p>
    {times.length > 0 && <p>{times.join(' · ')}</p>}
    <p>{value.disclaimer || disclaimer}</p>
  </aside>;
}
export function Level({ item }) {
  return <span className={'badge level-' + item?.activity_level}>{item?.activity_label || 'Level belum tersedia'}</span>;
}
export function State({ request, children, pendingLabel = 'Memuat data…' }) {
  if (request.pending) return <div role="status" className="surface skeleton">{pendingLabel}</div>;
  if (request.error) return <div role="alert" className="surface request-error"><p>{request.error.message}</p><button type="button" onClick={request.retry}>Coba lagi</button></div>;
  return request.data ? children(request.data) : null;
}
export function Heading({ category, title, children }) {
  return <div className="heading"><p className="eyebrow">{category}</p><h1>{title}</h1>{children}</div>;
}
export function coords(lat, lng) {
  if (lat == null || lng == null || !String(lat).trim() || !String(lng).trim()) return null;
  const point = { lat: Number(lat), lng: Number(lng) };
  return point.lat >= -11.5 && point.lat <= 6.5 && point.lng >= 94.5 && point.lng <= 141.5 ? point : null;
}
