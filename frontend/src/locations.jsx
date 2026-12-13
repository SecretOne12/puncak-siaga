import React, {useId, useMemo, useState} from 'react';
import {Link} from 'react-router-dom';
import {InteractiveMap, PointPicker} from './map.jsx';
import {api, readLocal, useRequest, writeLocal} from './api.js';
import {Heading, Level, Meta, State, coords, date} from './ui.jsx';

const pilot={lat:-7.605,lng:110.425};
const pointQuery = (point,extra) => new URLSearchParams({...point,...extra}).toString();
function PositionFields({value,onChange,required=true}) {
  return <div className="filters">{[['lat','Lintang'],['lng','Bujur']].map(([key,label])=><label key={key}>{label}
    <input type="number" step="any" required={required} value={value[key] ?? ''} onChange={event=>onChange({...value,[key]:event.target.value})}/>
  </label>)}</div>;
}

function Zone({data,compact=false}) {
  const zone=data.hazard_zone;
  const advisory=zone?.volcano_advisory;
  const volcano=data.nearest_volcano;
  const activity=data.activity_recommendation_check;
  return <>
    {data.administrative && <p>{[data.administrative.regency,data.administrative.province].filter(Boolean).join(', ')}</p>}
    <p className={zone?.verification_status==='VERIFIED_IN_KRB'?'alert':'notice'}>{
      zone?.verification_label || 'Zona belum bisa diverifikasi'}</p>
    {zone?.krb?.remark && <p>{zone.krb.remark}</p>}
    {advisory && <section className="zone-info"><h3>Pemodelan provisional · Volcano advisory</h3><p>{advisory.remark}</p></section>}
    {activity && <section className="zone-info"><h3>Cek titik kegiatan</h3>
      <p>{activity.status==='UNVERIFIABLE'?'Zona belum bisa diverifikasi':activity.label}</p><p>{activity.note}</p></section>}
    {volcano && <section className="zone-info"><h3>Gunung terdekat · {volcano.name}</h3><Level item={volcano}/>
      {volcano.distance_km != null && <p>{volcano.distance_km} km garis lurus dari puncak</p>}
      {volcano.recommendation_official && (compact
        ? <details className="watch-recommendation"><summary>Lihat rekomendasi resmi PVMBG</summary><p className="prose-text">{volcano.recommendation_official}</p></details>
        : <div className="observation-note"><h3>Rekomendasi resmi PVMBG</h3><p className="prose-text">{volcano.recommendation_official}</p></div>)}
      <Link className="button secondary" to={'/volcano/'+encodeURIComponent(volcano.code)}>Buka laporan gunung →</Link>
    </section>}
  </>;
}

const facilitiesLabels={amenity:'Jenis fasilitas',building:'Bangunan',wheelchair:'Kursi roda',capacity:'Kapasitas',address:'Alamat',operator:'Pengelola'};
const facilityValues={school:'Sekolah',social_facility:'Fasilitas sosial',community_centre:'Pusat komunitas',clinic:'Klinik',hospital:'Rumah sakit',townhall:'Balai pemerintahan',yes:'Ya',no:'Tidak',limited:'Terbatas'};
const categories={EDUCATION:'Pendidikan',HEALTH:'Kesehatan',COMMUNITY_HALL:'Balai komunitas',PUBLIC_BUILDING:'Bangunan publik'};
function shelterZone(item) {
  const zone=item.hazard_check;
  return zone?.krb_level!=null?'KRB '+zone.krb_level:
    zone?.status==='OUTSIDE_MAPPED_KRB'?'Di luar KRB terpetakan':'Zona belum bisa diverifikasi';
}

function VerificationStatus({item}) {
  const [expanded,setExpanded]=useState(false);
  const explanationId=useId();
  const official=item.is_official_shelter===true;
  return <div className="verification-status">
    <span className="badge">{official?'Terverifikasi':'Belum diverifikasi'}</span>
    <button type="button" className="secondary verification-help"
      aria-label="Penjelasan status verifikasi" aria-controls={explanationId} aria-expanded={expanded}
      onClick={()=>setExpanded(open=>!open)} onKeyDown={event=>{if(event.key==='Escape')setExpanded(false);}}>?</button>
    <p className={expanded?'verification-explanation is-open':'verification-explanation'} id={explanationId}>
      {item.verification_note || (official?'Titik pengungsian resmi. Ikuti arahan petugas setempat.':
        'Kandidat berbasis OpenStreetMap, bukan titik evakuasi resmi PVMBG/BPBD. Verifikasi akses dan kondisi lapangan.')}
    </p>
  </div>;
}

function ShelterCard({item,onNote}) {
  const road=item.road_proximity;
  const facility=Object.entries(item.facilities||{}).filter(([key,value])=>facilitiesLabels[key]&&value!=null&&value!==''&&value!=='unknown');
  return <article className={`surface candidate candidate-${item.category || 'OTHER'}`}>
    <div className="candidate-overview">
      <h3>{item.name || categories[item.category] || 'Fasilitas publik'}</h3>
      <p>{categories[item.category]}{item.straight_line_distance_m!=null && <> · {item.straight_line_distance_m} m garis lurus</>}</p>
      <span className="badge">{shelterZone(item)}</span>
      <VerificationStatus key={item.osm_id} item={item}/>
      {item.filter_reason && <p>{item.filter_reason}</p>}
    </div>
    <div className="candidate-details">
      <p><strong>Jalan terpetakan terdekat</strong><br/>{road?.nearest_road_m!=null?road.nearest_road_m+' m'+(road.road_class?' · '+road.road_class:''):'Belum terdeteksi'}</p>
      {facility.length>0 && <dl>{facility.map(([key,value])=><div key={key}><dt>{facilitiesLabels[key]}</dt><dd>{['amenity','building','wheelchair'].includes(key) ? facilityValues[value] || String(value).replaceAll('_',' ') : String(value)}</dd></div>)}</dl>}
      {coords(item.coordinates?.lat,item.coordinates?.lng) && <button type="button" className="secondary" onClick={()=>onNote(item)}>Tambah catatan</button>}
    </div>
  </article>;
}

function Personal({draft,setDraft,items,setItems,checkedPoint}) {
  const [picker,setPicker]=useState(false);
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  function persist(next) {
    try {writeLocal('shelter-notes',next);setItems(next);return true;}
    catch {setMessage('Catatan belum bisa disimpan di perangkat ini.');return false;}
  }
  async function save(event) {
    event.preventDefault();
    const point=coords(draft.lat,draft.lng);
    if(!point || !draft.name.trim()) {setMessage('Isi nama dan koordinat yang valid di Indonesia.');return;}
    setBusy(true);
    setMessage('Memeriksa KRB…');
    let checked=null;
    try {checked=await api('/locations/check',{params:{...point,mode:'resident'}});}
    catch(error) {setMessage(error.message);setBusy(false);return;}
    const id=draft.id||crypto.randomUUID();
    const record={id,...point,name:draft.name.trim(),note:draft.note.trim(),checked};
    if(persist([record,...items.filter(item=>item.id!==id)])) {
      setDraft({name:'',note:''});
      setMessage('Catatan disimpan di perangkat ini.');
    }
    setBusy(false);
  }
  return <section className="surface" id="catatan">
    <h2>Titik dan catatan pribadi</h2>
    <p>Titik pribadi berstatus kandidat. Koordinat diperiksa lewat backend, lalu nama dan catatan disimpan di browser.</p>
    <form onSubmit={save}><label>Nama titik<input maxLength={100} required value={draft.name} onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
      <div className="actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setPicker(true)}>Pilih lokasi di peta</button></div>
      <details><summary>Koordinat manual</summary><PositionFields value={draft} onChange={setDraft} required={false}/></details>
      {coords(draft.lat,draft.lng) && <p>Titik terpilih: {Number(draft.lat).toFixed(6)}, {Number(draft.lng).toFixed(6)}</p>}
      <label>Catatan<textarea rows={3} maxLength={600} value={draft.note} onChange={event=>setDraft({...draft,note:event.target.value})}/></label>
      <button disabled={busy}>Simpan catatan</button>
    </form>
    {picker && <PointPicker initialPoint={coords(draft.lat,draft.lng) || checkedPoint || pilot} onClose={()=>setPicker(false)}
      onSelect={point=>{setDraft(current=>({...current,...point}));setPicker(false);}}/>}
    <p role="status">{message}</p>
    {items.map(item=><article className="inset" key={item.id}><h3>{item.name}</h3><p className="prose-text">{item.note}</p>
      <p>Hasil saat disimpan: {item.checked?.hazard_zone?.verification_label || 'Zona belum bisa diverifikasi'}</p>
      <div className="actions">
      <button className="secondary" disabled={busy} onClick={()=>setDraft(item)}>Ubah</button><button className="secondary" disabled={busy} onClick={()=>persist(items.filter(row=>row.id!==item.id))}>Hapus</button></div>
    </article>)}
  </section>;
}

export function Location() {
  const [input,setInput]=useState({});
  const [selection,setSelection]=useState(null);
  const [mode,setMode]=useState('resident');
  const [status,setStatus]=useState('');
  const [shelter,setShelter]=useState('');
  const [tab,setTab]=useState('candidates');
  const [selectedId,setSelectedId]=useState(null);
  const [radius,setRadius]=useState(8000);
  const [draft,setDraft]=useState({name:'',note:''});
  const [personal,setPersonal]=useState(()=>readLocal('shelter-notes',[]));
  const query=selection?pointQuery(selection.point,{mode:selection.mode}):'';
  const checked=useRequest(query && '/locations/check',{query});
  const results=useRequest(shelter && '/shelters/candidates',{query:shelter});
  const personalMarkers=useMemo(()=>personal.map(item=>({point:item,type:'personal',name:item.name})),[personal]);
  const visibleShelters=useMemo(()=>(results.data?.[tab]||[])
    .filter(item=>coords(item.coordinates?.lat,item.coordinates?.lng)),[results.data,tab]);
  const selectedShelter=visibleShelters.find(item=>item.osm_id===selectedId);
  function pick(point) {
    const chosen=coords(point.lat,point.lng);
    if(!chosen) {setStatus('Pilih titik dalam rentang koordinat Indonesia.');return;}
    setInput(chosen);
    setSelection({point:chosen,mode});
    setShelter('');
    setSelectedId(null);
    setStatus('');
  }
  function note(item) {
    const point=item.coordinates;
    setDraft({name:item.name||'Kandidat pengungsian',note:'',...point});
    document.querySelector('#catatan')?.scrollIntoView({behavior:'smooth'});
  }
  function gps() {
    if(!navigator.geolocation) {setStatus('GPS tidak tersedia. Klik titik di peta atau isi koordinat.');return;}
    setStatus('Meminta izin GPS…');
    navigator.geolocation.getCurrentPosition(result=>pick({lat:result.coords.latitude,lng:result.coords.longitude}),
      ()=>setStatus('Lokasi belum bisa diambil. Periksa izin browser atau pilih titik di peta.'),{timeout:10000});
  }
  return <>
    <Heading category="Peta kesiapsiagaan" title="Cek lokasi"><p>Cek rumah keluarga atau titik kegiatan di peta.</p><Link className="button secondary" to="/pantauan">Buka Lokasi Pantauan →</Link></Heading>
    <div className="split location-layout">
      <section className="surface map-surface"><p className="map-guidance">Klik atau ketuk peta untuk memilih titik dan memeriksa zona.</p>
        <InteractiveMap point={selection?.point} markers={personalMarkers} shelters={visibleShelters}
          selectedId={selectedId} onShelterSelect={id=>{
            setSelectedId(id);
            if(window.matchMedia('(max-width:849px)').matches){
              requestAnimationFrame(()=>document.querySelector('.shelter-result .candidate')?.scrollIntoView({block:'nearest'}));
            }
          }} onPick={pick}/></section>
      <div className="stack">
        <form className="surface" onSubmit={event=>{event.preventDefault();pick(input);}}>
          <label>Tujuan pemeriksaan<select value={mode} onChange={event=>{const next=event.target.value;setMode(next);if(selection)setSelection({...selection,mode:next});}}>
            <option value="resident">Lokasi warga</option><option value="activity">Titik kegiatan</option></select></label>
          <PositionFields value={input} onChange={setInput}/>
          <div className="actions"><button>Cek titik</button><button type="button" className="secondary" onClick={gps}>Gunakan GPS</button>
            <button type="button" className="secondary" onClick={()=>pick(pilot)}>Titik uji Merapi</button></div>
          {status && <p role="status">{status}</p>}
        </form>
        <section className="surface shelter-panel"><h2>Kandidat pengungsian</h2>
          <p>Fasilitas OpenStreetMap memerlukan verifikasi petugas. Kedekatan ke jalan terpetakan belum memastikan akses perjalanan.</p>
          <form className="actions shelter-form" onSubmit={event=>{event.preventDefault();
            if (!selection) return;
            const next=pointQuery(selection.point,{radius_m:radius,exclude_krb_levels:'3,2'});
            if(next===shelter) results.retry(); else setShelter(next);setTab('candidates');setSelectedId(null);}}>
            <label>Radius (meter)<input type="number" min={500} max={15000} required value={radius} onChange={event=>setRadius(event.target.value)}/></label>
            <button disabled={!selection || results.pending}>{results.pending ? 'Mencari kandidat…' : 'Cari kandidat pengungsian'}</button>
          </form>
          {!selection && <p className="notice">Pilih titik di peta, gunakan GPS, atau masukkan koordinat lalu klik Cek titik untuk mulai mencari.</p>}
          <State request={results} pendingLabel="Mencari kandidat pengungsian dan memeriksa zona. Permintaan pertama bisa memakan waktu.">{data=><>
            <div className="actions" aria-label="Filter tampilan kandidat">{[['candidates','Lolos filter KRB 2–3'],['filtered_out_candidates','Tersaring karena masuk KRB']].map(([key,label])=>
              <button className={key===tab?'':'secondary'} type="button" key={key} aria-pressed={key===tab} onClick={()=>{setTab(key);setSelectedId(null);}}>{label} ({data[key]?.length||0})</button>)}</div>
            {visibleShelters.length
              ? <p role="status">{visibleShelters.length} titik di peta. Ketuk marker untuk melihat detail.</p>
              : <p role="status">Belum ada kandidat dengan titik peta pada kelompok ini.</p>}
          </>}</State>
        </section>
      </div>
    </div>
    {results.data && <section className="shelter-result" aria-label="Detail hasil pengungsian">
      {selectedShelter && <ShelterCard item={selectedShelter} onNote={note}/>}
    </section>}
    <State request={checked}>{data=><section className="surface zone-result"><h2>Hasil cek zona</h2><Zone data={data}/>
      <div className="actions"><Link className="button secondary" to={'/pantauan?'+pointQuery(selection.point)}>Simpan sebagai lokasi pantauan →</Link></div>
    </section>}</State>
    <Personal draft={draft} setDraft={setDraft} items={personal} setItems={setPersonal} checkedPoint={selection?.point}/>
    <Meta value={checked.data?.meta} label="Cek zona"/>
    <Meta value={results.data?.meta} label="Kandidat pengungsian"/>
    {personal.map(item=><Meta key={item.id} value={item.checked?.meta} label={item.name}/>)}
  </>;
}

export function Watch() {
  const [locations,setLocations]=useState(()=>readLocal('watch',[]));
  const [label,setLabel]=useState('');
  const [point,setPoint]=useState(()=>{const url=new URLSearchParams(location.search);return coords(url.get('lat'),url.get('lng'));});
  const [picker,setPicker]=useState(false);
  const [message,setMessage]=useState('');
  const request=useRequest(locations.length?'/locations/check-batch':'',{body:JSON.stringify({locations})});
  function persist(next) {
    try {writeLocal('watch',next);setLocations(next);setMessage('');return true;}
    catch {setMessage('Lokasi belum bisa disimpan di perangkat ini.');return false;}
  }
  function add(event) {
    event.preventDefault();
    if(!point || !label.trim()) {setMessage('Isi nama dan pilih lokasi di peta.');return;}
    if(locations.length>=10) {setMessage('Maksimal 10 lokasi pantauan.');return;}
    if(persist([...locations,{client_id:crypto.randomUUID(),label:label.trim(),...point}])) {setLabel('');setPoint(null);}
  }
  return <><Heading category="Cek lokasi" title="Lokasi pantauan"><p>Simpan tempat penting di browser. Status diperiksa saat halaman dibuka.</p></Heading>
    <div className="watch-layout"><form className="surface" onSubmit={add}><h2>Tambah lokasi</h2>
      <label>Nama lokasi<input required maxLength={60} value={label} onChange={event=>setLabel(event.target.value)} placeholder="Rumah orang tua"/></label>
      <div className="actions"><button type="button" className="secondary" onClick={()=>setPicker(true)}>{point?'Ubah titik di peta':'Pilih lokasi di peta'}</button><button disabled={!point}>Simpan lokasi</button></div>
      <p role="status">{message || (point?`Titik terpilih: ${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`:'Pilih titik rumah atau tempat yang ingin dipantau.')}</p>
    </form>
    {picker && <PointPicker initialPoint={point || pilot} onClose={()=>setPicker(false)}
      onSelect={next=>{setPoint(next);setPicker(false);setMessage('');}}/>}
    <section className="stack"><div className="watch-heading"><h2>Lokasi tersimpan</h2><button disabled={!locations.length||request.pending} onClick={request.retry}>Periksa semua</button></div>
      {request.pending && <p className="surface skeleton" role="status">Memeriksa lokasi…</p>}
      {request.error && <p className="alert" role="alert">{request.error.message}</p>}
      {!locations.length && <p className="surface">Belum ada lokasi tersimpan.</p>}
      {locations.map(item=>{
        const result=request.data?.results?.find(row=>row.client_id===item.client_id);
        return <article className="surface" key={item.client_id}><h2>{item.label}</h2><p>{item.lat}, {item.lng}</p>
          {result?.ok ? <Zone compact data={result}/> : <p>{result?.ok === false ? 'Zona belum bisa diperiksa. Gunakan Periksa semua untuk mencoba lagi.' : 'Hasil zona belum tersedia.'}</p>}
          <button className="secondary" onClick={()=>persist(locations.filter(row=>row.client_id!==item.client_id))}>Hapus</button>
        </article>;
      })}
    </section></div>
    <Meta value={request.data?.meta} label="Lokasi pantauan"/>
    {request.data?.results?.some(result=>result.ok && result.cached_at) && <div className="metadata watch-cache">
      {request.data.results.filter(result=>result.ok && result.cached_at).map(result=>
        <p key={result.client_id}>{locations.find(item=>item.client_id===result.client_id)?.label} · Cache {date(result.cached_at)}</p>)}
    </div>}
  </>;
}
