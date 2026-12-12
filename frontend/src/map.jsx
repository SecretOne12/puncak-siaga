import React, {useEffect, useRef, useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {coords} from './ui.jsx';

const pilot={lat:-7.605,lng:110.425};
const merapi={lat:-7.542,lng:110.442};
const markerTypes={
  selected:{color:'#1149dc',label:'Titik yang diperiksa'},
  summit:{color:'#24304c',label:'Puncak Merapi'},
  candidate:{color:'#176982',label:'Kandidat lolos filter KRB'},
  excluded:{color:'#ab3b29',label:'Kandidat tersaring KRB'},
  personal:{color:'#8058aa',label:'Titik pribadi'}
};

function createMap(container, point, zoom) {
  const map=L.map(container).setView(point,zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
  }).addTo(map);
  return map;
}

function popupText(marker) {
  const content=document.createElement('div');
  const name=document.createElement('strong');
  name.textContent=marker.name || markerTypes[marker.type].label;
  content.append(name);
  for (const line of marker.details || []) {
    const row=document.createElement('div');
    row.textContent=line;
    content.append(row);
  }
  return content;
}

export function InteractiveMap({point,markers,focus,onPick,resultsOnly=false}) {
  const container=useRef(null),map=useRef(null),group=useRef(null),picker=useRef(onPick),pins=useRef(new Map());
  picker.current=onPick;
  useEffect(()=>{
    const instance=createMap(container.current,point || pilot,12);
    if(onPick) instance.on('click',event=>picker.current?.(event.latlng));
    map.current=instance;
    group.current=L.layerGroup().addTo(instance);
    return ()=>{instance.remove();map.current=null;};
  },[]);
  useEffect(()=>{
    const instance=map.current;
    const layer=group.current;
    pins.current.clear();
    layer.clearLayers();
    const all=resultsOnly ? [...markers] : [{point:merapi,type:'summit',name:'Puncak Merapi'},...markers];
    if(point) all.push({point,type:'selected',name:'Titik yang diperiksa'});
    const bounds=L.latLngBounds([]);
    for(const marker of all) {
      const location=coords(marker.point?.lat,marker.point?.lng);
      if(!location) continue;
      const pin=L.circleMarker(location,{radius:marker.type==='selected'?9:7,color:'#fff',weight:2,
        fillColor:markerTypes[marker.type].color,fillOpacity:1,bubblingMouseEvents:false})
        .bindPopup(popupText(marker)).addTo(layer);
      if(marker.id) pins.current.set(marker.id,pin);
      if(resultsOnly) bounds.extend(location);
    }
    if (resultsOnly && bounds.isValid()) {
      instance.fitBounds(bounds,{padding:[24,24],maxZoom:15,animate:false});
    } else if (point) {
      instance.panTo(point);
    }
  },[point,markers,resultsOnly]);
  useEffect(()=>{
    const pin=focus && pins.current.get(focus.id);
    if (!pin) return;
    map.current.setView(pin.getLatLng(),Math.max(map.current.getZoom(),15),{animate:false});
    pin.openPopup();
  },[focus,markers]);
  const legend=resultsOnly ? ['selected',markers[0]?.type].filter(Boolean) : ['selected','summit','personal'];
  return <><div className="leaflet-frame" ref={container} aria-label={resultsOnly?'Peta kandidat shelter':'Peta cek lokasi'}/>
    <div className="legend">{legend.map(id=><span key={id}><i style={{background:markerTypes[id].color}}/>{markerTypes[id].label}</span>)}</div></>;
}

export function PointPicker({initialPoint,onClose,onSelect}) {
  const dialog=useRef(null),container=useRef(null),map=useRef(null);
  const [point,setPoint]=useState(initialPoint);
  const [status,setStatus]=useState('');
  const valid=coords(point.lat,point.lng);
  useEffect(()=>{
    dialog.current.showModal();
    const instance=createMap(container.current,initialPoint,15);
    map.current=instance;
    instance.on('moveend',()=>{
      const center=instance.getCenter();
      setPoint({lat:center.lat,lng:center.lng});
    });
    instance.on('click',event=>instance.panTo(event.latlng));
    return ()=>{instance.remove();map.current=null;};
  },[]);

  function locate() {
    if(!navigator.geolocation){setStatus('GPS tidak tersedia. Geser peta untuk memilih titik.');return;}
    setStatus('Meminta izin GPS…');
    navigator.geolocation.getCurrentPosition(result=>{
      if(!map.current) return;
      const {latitude,longitude}=result.coords;
      if(!coords(latitude,longitude)){setStatus('Pilih titik dalam rentang koordinat Indonesia.');return;}
      map.current.setView([latitude,longitude],16);
      setStatus('');
    },()=>{if(map.current)setStatus('Lokasi belum bisa diambil. Periksa izin GPS atau geser peta.');},{timeout:10000});
  }

  return <dialog className="point-dialog" ref={dialog} aria-labelledby="picker-title" onCancel={onClose}>
    <div className="picker-header"><h2 id="picker-title">Pilih lokasi di peta</h2><button type="button" className="secondary" onClick={onClose}>Tutup</button></div>
    <p>Geser peta atau ketuk titik. Pin di tengah menandai lokasi yang akan dipakai.</p>
    <div className="picker-map"><div className="leaflet-frame" ref={container} aria-label="Peta pemilih titik catatan"/><span className="picker-pin" aria-hidden="true"/></div>
    <p role="status">{status || (valid?`${valid.lat.toFixed(6)}, ${valid.lng.toFixed(6)}`:'Pilih titik dalam rentang koordinat Indonesia.')}</p>
    <div className="actions"><button type="button" className="secondary" onClick={locate}>Gunakan lokasi saya</button>
      <button type="button" disabled={!valid} onClick={()=>onSelect({lat:Number(valid.lat.toFixed(6)),lng:Number(valid.lng.toFixed(6))})}>Pakai titik ini</button></div>
  </dialog>;
}
