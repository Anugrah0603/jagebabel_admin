'use client';

import React, { memo, useEffect } from 'react';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Report } from '@/types';
import { CATEGORY_CONFIG, STATUS_CONFIG, CATEGORY_ICON_PATHS } from '@/lib/constants';

interface MiniMapProps {
  reports: Report[];
}

const BABEL_CENTER: [number, number] = [-2.45, 106.65];

function ChangeView({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], zoom);
  }, [lat, lng, zoom, map]);
  return null;
}

const miniIconCache = new Map<string, L.DivIcon>();

function getMiniGpsPinIcon(category: string): L.DivIcon {
  const normCat = category === 'lahan' ? 'hutan' : category;
  const key = `mini_${normCat}`;
  let icon = miniIconCache.get(key);
  if (!icon) {
    const cfg = CATEGORY_CONFIG[normCat as keyof typeof CATEGORY_CONFIG] || CATEGORY_CONFIG.lainnya;
    const iconPath = CATEGORY_ICON_PATHS[normCat] || CATEGORY_ICON_PATHS.lainnya;
    const w = 28;
    const h = 36;
    const html = `
      <div style="width:${w}px;height:${h}px;filter:drop-shadow(0 2px 5px rgba(0,0,0,0.32));cursor:pointer;">
        <svg width="${w}" height="${h}" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M17 43 C 17 43 32 26 32 16 C 32 7.7 25.3 1 17 1 C 8.7 1 2 7.7 2 16 C 2 26 17 43 17 43 Z" 
                fill="${cfg.color}" 
                stroke="#FFFFFF" 
                stroke-width="1.8" 
                stroke-linejoin="round"/>
          <circle cx="17" cy="16" r="10.5" fill="rgba(0,0,0,0.2)"/>
          <g transform="translate(9, 8) scale(0.666)" stroke="#FFFFFF" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            ${iconPath}
          </g>
        </svg>
      </div>
    `;
    icon = L.divIcon({
      className: 'bg-transparent border-0 outline-none',
      html: html,
      iconSize: [w, h],
      iconAnchor: [w / 2, h],
      popupAnchor: [0, -h]
    });
    miniIconCache.set(key, icon);
  }
  return icon;
}

const MiniMap = memo(function MiniMap({ reports }: MiniMapProps) {
  const hasSingleReport = reports.length === 1 && typeof reports[0].latitude === 'number' && typeof reports[0].longitude === 'number';
  const centerLat = hasSingleReport ? reports[0].latitude : BABEL_CENTER[0];
  const centerLng = hasSingleReport ? reports[0].longitude : BABEL_CENTER[1];
  const defaultZoom = hasSingleReport ? 13 : 8;

  return (
    <div className="w-full h-full rounded-xl overflow-hidden relative border border-surface-border">
      <MapContainer
        center={[centerLat, centerLng]}
        zoom={defaultZoom}
        zoomControl={false}
        scrollWheelZoom={true}
        className="w-full h-full z-10"
        attributionControl={false}
      >
        <ChangeView lat={centerLat} lng={centerLng} zoom={defaultZoom} />
        {/* Esri World Street Map - No watermark / No API key required */}
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
          maxZoom={18}
        />

        {reports.slice(0, 20).map(rep => {
          const catConfig = CATEGORY_CONFIG[rep.category] || CATEGORY_CONFIG.lainnya;
          const statusConfig = STATUS_CONFIG[rep.status];
          const pinIcon = getMiniGpsPinIcon(rep.category);

          return (
            <Marker
              key={rep.id}
              position={[rep.latitude, rep.longitude]}
              icon={pinIcon}
            >
              <Popup>
                <div className="p-1 font-sans text-xs">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-bold text-ink-primary font-mono">{rep.report_code}</span>
                    <span
                      className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold"
                      style={{ backgroundColor: statusConfig.bgColor, color: statusConfig.textColor }}
                    >
                      {statusConfig.label}
                    </span>
                  </div>
                  <h5 className="font-bold text-ink-primary text-[11px] mb-1 leading-snug">{rep.title}</h5>
                  <p className="text-[11px] text-ink-secondary mb-1 line-clamp-2">{rep.location}</p>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
});

export default MiniMap;
