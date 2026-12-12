import React, {useEffect, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import QRCode from 'qrcode';
import {api, posterPath, readLocal, useRequest, volcanoPath, writeLocal} from './api.js';
import {Heading, Level, Meta, State, date} from './ui.jsx';

function SavedReports() {
  let snapshots=[];
  try {
    snapshots=Object.keys(localStorage).filter(key=>key.startsWith('ps:bundle:'))
      .map(key=>readLocal(key.slice(3),null)).filter(item=>item?.bundle?.volcano);
  } catch {
    return null;
  }
  return snapshots.length>0 && <section className="surface"><h2>Salinan tersimpan</h2>
    {snapshots.map(({bundle,savedAt})=><p key={bundle.volcano.code}>
      <Link className="button secondary" to={'/volcano/'+encodeURIComponent(bundle.volcano.code)+'?offline=1'}>{bundle.volcano.name}</Link> · Disimpan {date(savedAt)}
    </p>)}</section>;
}

export function Home() {
  const request = useRequest('/volcanoes');
  const [term,setTerm]=useState('');
  const [level,setLevel]=useState('');
  return <>
    <section className="hero">
      <div><p className="eyebrow">PUNCAK SIAGA</p><h1>Pantau gunung api.</h1><p>Baca pembaruan resmi, periksa zona di lokasi penting, dan temukan kandidat shelter di sekitarmu.</p>
      <div className="actions"><Link className="button" to="/lokasi">Cek lokasi</Link><a className="button secondary" href="#daftar">Lihat laporan ↓</a></div></div>
      <div className="terrain" aria-hidden="true"><span>MERAPI</span><i/><i/><i/><i/></div>
    </section>
    <SavedReports/>
    <section id="daftar"><Heading category="Laporan MAGMA" title="Daftar gunung api"/>
    <div className="filters"><label>Cari gunung<input value={term} onChange={event=>setTerm(event.target.value)} placeholder="Misalnya Merapi"/></label><label>Level aktivitas<select value={level} onChange={event=>setLevel(event.target.value)}><option value="">Semua level</option>{[1,2,3,4].map(i=><option key={i} value={i}>Level {i}</option>)}</select></label></div>
    <State request={request}>{data=>{
      const items=(data.volcanoes||[]).filter(v=> (!level || String(v.activity_level)===level) &&
        [v.name,v.code,v.regency,v.province].some(value=>String(value||'').toLowerCase().includes(term.trim().toLowerCase())));
      return <><Meta value={data.meta}/><div className="stack">{items.length ? items.map(v=>
        <Link className="surface list-row" key={v.code} to={'/volcano/'+encodeURIComponent(v.code)}><div><h2>{v.name}</h2><p>{v.province}</p></div><Level item={v}/><span className="button secondary">Buka laporan →</span></Link>)
        : <p className="surface">{data.volcanoes.length ? 'Tidak ada gunung yang cocok dengan filter.' : 'Daftar gunung belum tersedia dari backend.'} {!data.volcanoes.length && <button type="button" className="secondary" onClick={request.retry}>Coba lagi</button>}</p>}</div></>;
    }}</State></section>
  </>;
}

function OfficialImage({value}) {
  const [bad,setBad]=useState(false);
  const parsed = value?.match(/\]\((https:\/\/[^\s)]+)\)/)?.[1] || value;
  if (!parsed?.startsWith('https://') || bad) return null;
  return <img className="report-image" src={parsed} alt="Foto pengamatan dari laporan PVMBG" onError={()=>setBad(true)}/>;
}

function ReportBody({volcano,report,meta}) {
  return <article className="surface report">
    <Level item={report || volcano}/>
    <p>Terbit {date(report?.report_date)}{report?.notice_number && <> · Versi {report.notice_number}</>}</p>
    <Meta value={meta}/>
    <h2>Rekomendasi resmi PVMBG</h2><p className="prose-text">{report?.recommendation_official || 'Rekomendasi belum tersedia.'}</p>
    <div className="report-extra">
      <h2>Pengamatan visual</h2><OfficialImage key={report?.visual?.photo_url} value={report?.visual?.photo_url}/>
      <p className="prose-text">{report?.visual?.summary || 'Ringkasan visual belum tersedia.'}</p>
      {report?.visual?.other && <p className="prose-text">{report.visual.other}</p>}
      <h2>Kegempaan</h2>{report?.seismic?.length ? <ul>{report.seismic.map((item,i)=><li key={i}>{item}</li>)}</ul> : <p>Data kegempaan belum tersedia.</p>}
    </div>
  </article>;
}

function Diff({changes}) {
  if (!changes) return null;
  const fields=[['Rekomendasi resmi',changes.recommendation_diff],['Ringkasan visual',changes.visual_summary_diff],['Pengamatan lain',changes.visual_other_diff]];
  return <div className="stack">
    <p>{({ESCALATED:'Level aktivitas naik',DEESCALATED:'Level aktivitas turun',UNCHANGED:'Level aktivitas tetap'})[changes.activity_direction]}</p>
    {!changes.has_any_change && <p>Tidak ada perubahan isi yang terdeteksi pada bagian yang dibandingkan.</p>}
    {fields.filter(([,segments])=>segments?.length).map(([label,segments])=><section key={label}><h3>{label}</h3><p className="prose-text">{segments.map((segment,index)=>
      segment.type==='added' ? <ins key={index}>{segment.text}</ins> : segment.type==='removed' ? <del key={index}>{segment.text}</del> : <React.Fragment key={index}>{segment.text}</React.Fragment>)}</p></section>)}
  </div>;
}

function ComparePanel({code,versions}) {
  const [pair,setPair]=useState({from:versions[1]?.notice_number || '',to:versions[0]?.notice_number || ''});
  const [query,setQuery]=useState('');
  const request=useRequest(query && volcanoPath(code)+'/compare',{query});
  return <section className="surface"><h2>Apa yang berubah?</h2>
    {versions.length<2 ? <p>Perlu dua versi laporan yang tersedia untuk membandingkan.</p> :
      <form onSubmit={event=>{event.preventDefault();setQuery(new URLSearchParams(pair).toString());}}>
        <div className="filters">{[['from','Versi awal'],['to','Versi pembanding']].map(([key,label])=>
          <label key={key}>{label}<select value={pair[key]} onChange={event=>setPair({...pair,[key]:event.target.value})}>{versions.map(item=>
            <option key={item.notice_number} value={item.notice_number}>{date(item.report_date)} · {item.notice_number}</option>)}</select></label>)}</div>
        <div className="actions"><button disabled={pair.from===pair.to}>Bandingkan</button><Link className="button secondary" to={posterPath(code,pair.from)}>Cek QR versi awal →</Link></div>
      </form>}
    <State request={request}>{data=><><Diff changes={data.changes}/><Meta value={data.meta}/></>}</State>
  </section>;
}

function ReportTools({data, reachable, snapshot}) {
  const {volcano,latest_report:report,meta}=data;
  const [qr,setQr]=useState('');
  const [message,setMessage]=useState('');
  const [busy,setBusy]=useState(false);
  const link=report?.notice_number ? window.location.origin + posterPath(volcano.code,report.notice_number) : '';
  useEffect(()=>{
    let active=true;
    if (link) QRCode.toDataURL(link,{margin:4,width:360}).then(value=>{if(active)setQr(value);}).catch(()=>{if(active){setQr('');setMessage('QR belum bisa dibuat. Muat ulang halaman lalu coba lagi.');}});
    return ()=>{active=false;};
  },[link]);
  async function save() {
    setBusy(true);
    try {
      if (!import.meta.env.PROD || !('serviceWorker' in navigator)) throw new Error('Salinan offline tersedia pada build produksi atau npm run preview.');
      const bundle=await api('/offline-bundle/'+encodeURIComponent(volcano.code));
      await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Cache aplikasi belum siap. Coba lagi.')),5000))]);
      const shell=await caches.match('/index.html');
      if (!shell) throw new Error('Cache aplikasi belum siap. Coba lagi.');
      writeLocal('bundle:'+volcano.code,{bundle,savedAt:new Date().toISOString()});
      setMessage('Salinan offline disimpan di perangkat ini.');
    } catch(error) {setMessage(error.message);}
    finally {setBusy(false);}
  }
  return <><div className="actions report-tools">
    {link && <button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(link);setMessage('Tautan QR disalin.');}catch{setMessage(link);}}}>Salin tautan QR</button>}
    <button className="secondary" disabled={!qr} onClick={()=>window.print()}>Cetak poster QR</button>
    <button className="secondary" disabled={!reachable||busy} onClick={save}>{busy?'Menyimpan…':'Simpan offline'}</button>
    {snapshot && <Link className="button secondary" to={'/volcano/'+encodeURIComponent(volcano.code)+'?offline=1'}>Buka salinan</Link>}
  </div><p role="status" className="break-link">{message}</p>
  <section className="print-poster">
    <div className="poster-title"><p>Puncak Siaga · Laporan aktivitas gunung api</p>
      <h1>Gunung {volcano.name}</h1><Level item={report}/>
      <p>Terbit {date(report?.report_date)} · Versi {report?.notice_number}</p></div>
    <div className="poster-qr">{qr && <img src={qr} alt="QR untuk memeriksa versi laporan"/>}
      <h2>Periksa versi laporan</h2><p>Pindai QR untuk membaca rekomendasi lengkap dan memeriksa pembaruan.</p></div>
    <Meta value={meta}/>{data.offline_notice && <p>{data.offline_notice}</p>}
  </section></>;
}

export function Volcano({offline}) {
  const {code}=useParams();
  const direct=new URLSearchParams(window.location.search).has('offline');
  const request=useRequest(!direct && !offline && volcanoPath(code)+'/latest');
  const stored=readLocal('bundle:'+code,null);
  const snapshot=stored?.bundle?.volcano && stored.bundle.latest_report ? stored : null;
  const cached=Boolean(snapshot && (direct || offline || request.error));
  const display=(data)=><>
    <Heading category="Laporan aktivitas" title={'Gunung '+data.volcano.name}><p>{data.volcano.province}</p></Heading>
    {cached && <div className="alert">Salinan offline · Disimpan {date(snapshot.savedAt)}<p>{data.offline_notice}</p></div>}
    <ReportTools key={data.latest_report?.notice_number} data={data} reachable={!offline&&!cached} snapshot={!cached&&snapshot}/>
    <ReportBody volcano={data.volcano} report={data.latest_report} meta={data.meta}/>
    {!cached && <ComparePanel key={data.latest_report?.notice_number} code={code} versions={data.recent_versions||[]}/>}
  </>;
  return <>
    <Link className="button secondary report-back" to="/#daftar">← Kembali ke daftar gunung</Link>
    {cached ? display(snapshot.bundle) : direct || offline
      ? <div className="surface">Belum ada salinan tersimpan untuk gunung ini.</div>
      : <State request={request}>{display}</State>}
  </>;
}

export function Poster() {
  const {code,noticeNumber}=useParams();
  const request=useRequest(volcanoPath(code)+'/compare',{query:new URLSearchParams({from:noticeNumber}).toString()});
  return <><Heading category="Validasi QR" title="Cek versi poster"><p>Versi pada poster: {noticeNumber}</p></Heading>
    {request.error?.status===404 ? <section className="surface"><p>{request.error.message}</p>
      {request.error.data?.latest_notice_number && <p>Versi terbaru: {request.error.data.latest_notice_number}</p>}
      <Link className="button" to={'/volcano/'+encodeURIComponent(code)}>Buka laporan terbaru</Link></section>
    : <State request={request}>{data=><>
      <p className={data.comparison_status==='OUTDATED'?'alert':'notice'}>{
        data.comparison_status==='OUTDATED'?'Ada laporan yang lebih baru.':data.meta?.is_stale?'Versi cocok dengan salinan cache yang tersedia.':'Versi cocok dengan laporan terbaru yang tersedia.'}</p>
      <ReportBody volcano={data.volcano} report={data.to_report} meta={data.meta}/>
      <section className="surface"><h2>Perubahan dari versi poster</h2><Diff changes={data.changes}/></section>
      <div className="actions"><Link className="button secondary" to={'/volcano/'+encodeURIComponent(code)}>Detail laporan terbaru</Link></div>
    </>}</State>}
  </>;
}
