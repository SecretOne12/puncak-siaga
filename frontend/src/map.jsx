import React, {useEffect, useRef, useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {coords} from './ui.jsx';

const pilot={lat:-7.605,lng:110.425};
const merapi={lat:-7.542,lng:110.442};
const markerTypes={
  selected:{color:'#1149dc',label:'Titik yang diperiksa'},
  summit:{color:'#24304c',label:'Puncak Merapi'},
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

const facilityStyles={
  HEALTH:{color:'#526879',glyph:'+'},
  EDUCATION:{color:'#286648',glyph:'▤'},
  OTHER:{color:'#26313b',glyph:'◆'}
};

export function InteractiveMap({point,markers,shelters,selectedId,onShelterSelect,onPick}) {
  const container=useRef(null),map=useRef(null),group=useRef(null),shelterGroup=useRef(null);
  const handlers=useRef({});
  handlers.current={onPick,onShelterSelect};
  useEffect(()=>{
    const instance=createMap(container.current,point || pilot,12);
    instance.on('click',event=>handlers.current.onPick(event.latlng));
    map.current=instance;
    group.current=L.layerGroup().addTo(instance);
    shelterGroup.current=L.layerGroup().addTo(instance);
    const observer=new ResizeObserver(()=>instance.invalidateSize({pan:false}));
    observer.observe(container.current);
    return ()=>{observer.disconnect();instance.remove();map.current=null;};
  },[]);
  useEffect(()=>{
    const layer=group.current;
    layer.clearLayers();
    const all=[{point:merapi,type:'summit',name:'Puncak Merapi'},...markers];
    if(point) all.push({point,type:'selected',name:'Titik yang diperiksa'});
    for(const marker of all) {
      const location=coords(marker.point?.lat,marker.point?.lng);
      if(!location) continue;
      L.circleMarker(location,{radius:marker.type==='selected'?9:7,color:'#fff',weight:2,
        fillColor:markerTypes[marker.type].color,fillOpacity:1,bubblingMouseEvents:false})
        .bindPopup(popupText(marker)).addTo(layer);
    }
  },[point,markers]);
  useEffect(()=>{
    const instance=map.current;
    const layer=shelterGroup.current;
    layer.clearLayers();
    const bounds=L.latLngBounds(point?[point]:[]);
    for(const shelter of shelters) {
      const location=coords(shelter.coordinates?.lat,shelter.coordinates?.lng);
      if(!location) continue;
      const style=facilityStyles[shelter.category] || facilityStyles.OTHER;
      const shape=shelter.is_official_shelter===true?'official':'candidate';
      const pin=L.marker(location,{
        title:shelter.name || 'Fasilitas publik',
        alt:shelter.name || 'Fasilitas publik',
        icon:L.divIcon({
          className:'shelter-pin-wrap',
          iconSize:[26,26],iconAnchor:[13,13],
          html:`<span class="shelter-pin ${shape}" style="background:${style.color}">${style.glyph}</span>`
        })
      }).addTo(layer);
      const element=pin.getElement();
      element.dataset.shelterId=shelter.osm_id;
      pin.on('click',()=>handlers.current.onShelterSelect(shelter.osm_id));
      bounds.extend(location);
    }
    if (shelters.length && bounds.isValid()) instance.fitBounds(bounds,{padding:[27,27],maxZoom:15,animate:false});
    else if(point) instance.panTo(point);
  },[point,shelters]);
  useEffect(()=>{
    for(const pin of shelterGroup.current.getLayers()) {
      const element=pin.getElement();
      const active=element.dataset.shelterId===String(selectedId);
      element.classList.toggle('is-selected',active);
      element.setAttribute('aria-pressed',String(active));
      pin.setZIndexOffset(active?1000:0);
    }
  },[selectedId,shelters,point]);
  return <><div className="leaflet-frame" ref={container} aria-label="Peta cek lokasi dan kandidat pengungsian"/>
    <div className="legend">{['selected','summit','personal'].map(id=><span key={id}><i style={{background:markerTypes[id].color}}/>{markerTypes[id].label}</span>)}</div>
    {shelters.length>0 && <div className="legend shelter-legend">
      {Object.entries({HEALTH:'Kesehatan',EDUCATION:'Sekolah',OTHER:'Fasilitas lain'}).map(([id,label])=><span key={id}><i style={{background:facilityStyles[id].color}}>{facilityStyles[id].glyph}</i>{label}</span>)}
      <span>○ Kandidat perlu verifikasi</span>
      {shelters.some(item=>item.is_official_shelter===true) && <span>□ Pengungsian resmi</span>}
    </div>}
  </>;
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
