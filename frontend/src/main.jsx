import brandLogo from './assets/puncak-siaga-logo.webp';
import React, {useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Link, NavLink, Route, Routes, useLocation} from 'react-router-dom';
import {Home, Poster, Volcano} from './reports.jsx';
import {Location, Watch} from './locations.jsx';
import {disclaimer} from './ui.jsx';
import './style.css';

function App() {
  const [offline,setOffline]=useState(!navigator.onLine);
  const route=useLocation();
  useEffect(()=>{
    function status(){setOffline(!navigator.onLine);}
    window.addEventListener('online',status);
    window.addEventListener('offline',status);
    return ()=>{window.removeEventListener('online',status);window.removeEventListener('offline',status);};
  },[]);
  useEffect(()=>{
    if (route.hash === '#daftar') document.getElementById('daftar')?.scrollIntoView();
    else if (!route.hash) window.scrollTo(0,0);
  },[route.pathname,route.hash]);
  return <>
    <header><div className="shell mast"><Link to="/" className="brand"><img src={brandLogo} alt="" width="34" height="38"/> Puncak Siaga</Link>
      <nav aria-label="Navigasi utama"><NavLink to="/" end>Beranda</NavLink><NavLink to="/lokasi">Cek Lokasi</NavLink><NavLink to="/pantauan">Pantauan</NavLink></nav>
    </div></header>
    <main className="shell">
      {offline && <p role="status" className="alert offline-banner">Mode offline · Laporan yang sudah disimpan dapat dibuka dari tautan detailnya.</p>}
      <Routes>
        <Route path="/" element={<Home/>}/><Route path="/volcano/:code" element={<Volcano offline={offline}/>}/>
        <Route path="/v/:code/n/:noticeNumber" element={<Poster/>}/><Route path="/lokasi" element={<Location/>}/>
        <Route path="/pantauan" element={<Watch/>}/><Route path="*" element={<section className="surface"><h1>Halaman tidak ditemukan</h1><Link className="button secondary" to="/">Kembali ke beranda</Link></section>}/>
      </Routes>
    </main>
    <footer className="shell"><strong>Puncak Siaga</strong><p>{disclaimer}</p></footer>
  </>;
}

createRoot(document.querySelector('#root')).render(<BrowserRouter><App/></BrowserRouter>);
if(import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
