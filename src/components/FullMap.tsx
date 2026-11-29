'use client';

import React, { memo, useEffect } from 'react';
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Report } from '@/types';
import { CATEGORY_CONFIG, STATUS_CONFIG, CATEGORY_ICON_PATHS } from '@/lib/constants';

interface FullMapProps {
  reports: Report[];
  selectedReport: Report | null;
  onSelectReport: (report: Report) => void;
}

const DEFAULT_CENTER: [number, number] = [-2.45, 106.65]; // Pusat Kepulauan Babel

function MapUpdater({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], zoom);
  }, [lat, lng, zoom, map]);
  return null;
}

// Memory cache for Leaflet DivIcons to prevent re-instantiation overhead
const iconCache = new Map<string, L.DivIcon>();

function getGpsPinIcon(category: string, isSelected: boolean): L.DivIcon {
  const normCat = category === 'lahan' ? 'hutan' : category;
  const key = `${normCat}_${isSelected ? 'sel' : 'norm'}`;
  let icon = iconCache.get(key);
  if (!icon) {
    const cfg = CATEGORY_CONFIG[normCat as keyof typeof CATEGORY_CONFIG] || CATEGORY_CONFIG.lainnya;
    const iconPath = CATEGORY_ICON_PATHS[normCat] || CATEGORY_ICON_PATHS.lainnya;

    const w = isSelected ? 40 : 34;
    const h = isSelected ? 52 : 44;
    const anchorX = w / 2;
    const anchorY = h;

    const html = `
      <div style="width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);${
        isSelected
          ? 'transform:scale(1.15) translateY(-4px);filter:drop-shadow(0 8px 16px rgba(0,0,0,0.5));z-index:9999;'
          : 'filter:drop-shadow(0 3px 6px rgba(0,0,0,0.3));'
      }">
        <svg width="${w}" height="${h}" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M17 43 C 17 43 32 26 32 16 C 32 7.7 25.3 1 17 1 C 8.7 1 2 7.7 2 16 C 2 26 17 43 17 43 Z" 
                fill="${cfg.color}" 
                stroke="${isSelected ? '#FFFFFF' : 'rgba(255,255,255,0.9)'}" 
                stroke-width="${isSelected ? '2.5' : '1.5'}" 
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
      iconAnchor: [anchorX, anchorY],
      popupAnchor: [0, -anchorY]
    });
    iconCache.set(key, icon);
  }
  return icon;
}

const FullMap = memo(function FullMap({ reports, selectedReport, onSelectReport }: FullMapProps) {
  const lat = selectedReport ? selectedReport.latitude : DEFAULT_CENTER[0];
  const lng = selectedReport ? selectedReport.longitude : DEFAULT_CENTER[1];
  const zoom = selectedReport ? 13 : 8;

  return (
    <div className="w-full h-full relative">
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={8}
        className="w-full h-full z-10"
        attributionControl={false}
      >
        <MapUpdater lat={lat} lng={lng} zoom={zoom} />
        {/* Esri World Street Map */}
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}"
          maxZoom={19}
        />

        {reports.map(rep => {
          const catConfig = CATEGORY_CONFIG[rep.category] || CATEGORY_CONFIG.lainnya;
          const statusConfig = STATUS_CONFIG[rep.status];
          const isSelected = selectedReport?.id === rep.id;
          const pinIcon = getGpsPinIcon(rep.category, isSelected);

          return (
            <Marker
              key={rep.id}
              position={[rep.latitude, rep.longitude]}
              icon={pinIcon}
              eventHandlers={{
                click: () => onSelectReport(rep)
              }}
            >
              <Popup>
                <div className="p-1 font-sans text-xs max-w-xs">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-mono font-bold text-primary">{rep.report_code}</span>
                    <span 
                      className="px-2 py-0.5 rounded text-[10px] font-bold"
                      style={{ backgroundColor: statusConfig.bgColor, color: statusConfig.textColor }}
                    >
                      {statusConfig.label}
                    </span>
                  </div>
                  <h4 className="font-bold text-ink-primary leading-tight mb-1">{rep.title}</h4>
                  <div className="flex items-center gap-1.5 mb-2">
                    <span 
                      className="w-2.5 h-2.5 rounded-full shrink-0" 
                      style={{ backgroundColor: catConfig.color }}
                    />
                    <span className="text-[11px] font-semibold text-ink-secondary">{catConfig.label}</span>
                  </div>
                  <p className="text-[11px] text-ink-secondary mb-2 line-clamp-2">{rep.location}</p>
                  <button
                    type="button"
                    onClick={() => onSelectReport(rep)}
                    className="w-full py-1.5 rounded-lg bg-primary text-white font-semibold text-[11px] hover:bg-primary-hover shadow-sm transition-all"
                  >
                    Buka Panel Laporan
                  </button>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
});

export default FullMap;
