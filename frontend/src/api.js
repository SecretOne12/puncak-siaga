import { useEffect, useState } from 'react';

const base = (import.meta.env.VITE_API_BASE_URL || 'https://puncak-siaga-production.up.railway.app/api/v1').replace(/\/+$/, '');
export const volcanoPath = code => '/volcanoes/' + encodeURIComponent(code);
export const posterPath = (code, notice) => '/v/' + encodeURIComponent(code) + '/n/' + encodeURIComponent(notice);

function requestError(message, status, data) {
  return Object.assign(new Error(message),{status,data});
}

function validPayload(path,data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (path === '/volcanoes') return Array.isArray(data.volcanoes);
  if (path.endsWith('/latest')) return Boolean(data.volcano && 'latest_report' in data);
  if (path.endsWith('/compare')) return ['OUTDATED','UP_TO_DATE'].includes(data.comparison_status) &&
    Boolean(data.volcano && data.to_report && data.changes);
  if (path === '/locations/check') return Boolean(data.hazard_zone);
  if (path === '/locations/check-batch') return Array.isArray(data.results);
  if (path === '/shelters/candidates') return Array.isArray(data.candidates) && Array.isArray(data.filtered_out_candidates);
  if (path.startsWith('/offline-bundle/')) return Boolean(data.volcano && data.latest_report && data.meta);
  return true;
}

export async function api(path, {params, body, signal} = {}) {
  const shelter = path === '/shelters/candidates';
  const query = params ? new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value != null)) : null;
  const timeout = AbortSignal.timeout(shelter ? 120000 : 45000);
  let response, data;
  try {
    response = await fetch(base + path + (query?.size ? '?' + query : ''), {
      signal:signal ? AbortSignal.any([signal,timeout]) : timeout,
      ...(body ? {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)} : {})
    });
    data = await response.json();
  } catch(error) {
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw requestError(shelter
      ? 'Pencarian pengungsian melewati batas waktu. Coba lagi sebentar atau kecilkan radius.'
      : 'Server terlalu lama merespons. Coba lagi sebentar.');
    if (!navigator.onLine) throw requestError('Perangkat sedang offline. Sambungkan internet lalu coba lagi.');
    if (!response) throw requestError('Backend belum bisa dijangkau. Periksa koneksi lalu coba lagi.');
    if (response.ok) throw requestError('Format respons server belum bisa dibaca. Coba lagi sebentar.',response.status);
  }
  if (!response.ok) {
    const status = response.status;
    const message = status === 429 ? 'Terlalu banyak permintaan. Tunggu sebentar lalu coba lagi.' :
      shelter && [502,503,504].includes(status) ? 'Layanan data pengungsian sedang sibuk atau tidak merespons. Coba lagi sebentar atau kecilkan radius.' :
      (typeof data?.error === 'string' && data.error) ||
      (status >= 500 ? 'Layanan sedang mengalami gangguan. Coba lagi sebentar.' : 'Permintaan belum bisa diproses.');
    throw requestError(message,status,data);
  }
  if (!validPayload(path,data)) throw requestError('Data dari server belum lengkap. Coba lagi sebentar.',response.status);
  return data;
}

export function useRequest(path, {query = '', body = ''} = {}) {
  const [revision, retry] = useState(0);
  const [state, setState] = useState({});
  const key = JSON.stringify([path,query,body,revision]);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api(path,{params:query ? Object.fromEntries(new URLSearchParams(query)) : undefined,
      body:body ? JSON.parse(body) : undefined,signal:controller.signal}).then(
      data=>{if(!controller.signal.aborted) setState({key,data});},
      error=>{if(!controller.signal.aborted) setState({key,error});}
    );
    return ()=>controller.abort();
  },[path,query,body,key]);
  return {...(state.key === key ? state : {}), pending:Boolean(path && state.key !== key), retry:()=>retry(n=>n+1)};
}

export function readLocal(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem('ps:'+key));
    return Array.isArray(fallback) && !Array.isArray(value) ? fallback : value ?? fallback;
  }
  catch { return fallback; }
}

export function writeLocal(key, value) {
  localStorage.setItem('ps:'+key,JSON.stringify(value));
}
