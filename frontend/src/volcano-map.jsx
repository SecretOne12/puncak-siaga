import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import indonesia from './assets/indonesia.geojson.json';
import {coords} from './ui.jsx';

const levels = [
  {label:'I · Normal',color:'#9ebbd3'},
  {label:'II · Waspada',color:'#f3cf69'},
  {label:'III · Siaga',color:'#ff9d62'},
  {label:'IV · Awas',color:'#ff796d'}
];

export function VolcanoMap({items,loading}) {
  const container=useRef(null);
  const layers=useRef(null);

  useEffect(()=>{
    const map=L.map(container.current,{zoomControl:false,scrollWheelZoom:false,attributionControl:false,zoomSnap:0.2});
    const land=L.geoJSON(indonesia,{interactive:false,style:{color:'#728982',weight:1,fillColor:'#3a514d',fillOpacity:1}}).addTo(map);
    const fit=()=>{map.invalidateSize({pan:false});map.fitBounds(land.getBounds(),{padding:[16,20],animate:false});};
    fit();
    const observer=new ResizeObserver(fit);
    observer.observe(container.current);
    layers.current=L.layerGroup().addTo(map);
    return ()=>{observer.disconnect();map.remove();};
  },[]);

  useEffect(()=>{
    const layer=layers.current;
    layer.clearLayers();
    for(const volcano of items) {
      const point=coords(volcano.coordinates?.lat,volcano.coordinates?.lng);
      if(!point) continue;
      const color=levels[Number(volcano.activity_level)-1]?.color || '#e5e7eb';
      const popup=document.createElement('div');
      const name=document.createElement('strong');
      name.textContent=volcano.name || volcano.code;
      const label=document.createElement('div');
      label.textContent=volcano.activity_label || 'Level belum tersedia';
      const report=document.createElement('a');
      report.href='/volcano/'+encodeURIComponent(volcano.code);
      report.textContent='Buka laporan →';
      popup.append(name,label,report);
      const pin=L.marker(point,{
        title:volcano.name || volcano.code,
        alt:volcano.name || volcano.code,
        icon:L.divIcon({className:'volcano-pin',html:`<span style="background:${color}"></span>`,iconSize:[16,16],iconAnchor:[8,8]})
      }).addTo(layer);
      pin.bindPopup(popup);
    }
  },[items]);

  return <figure className="volcano-atlas">
    <figcaption><strong>Peta gunung api Indonesia</strong>
      <span>{loading?'Memuat titik gunung…':'Pilih marker untuk melihat laporan.'}</span>
    </figcaption>
    <div ref={container} className="volcano-atlas-map" aria-label="Peta gunung api Indonesia"/>
    <div className="atlas-legend">{levels.map(level=><span key={level.label}><i style={{background:level.color}}/>{level.label}</span>)}</div>
  </figure>;
}
