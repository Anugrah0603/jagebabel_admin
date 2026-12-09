'use client';

import React, { memo, useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Satellite, Map as MapIcon, Mountain, LocateFixed } from 'lucide-react';
import { Report } from '@/types';
import { CATEGORY_CONFIG, STATUS_CONFIG, CATEGORY_ICON_PATHS } from '@/lib/constants';
import { buildJageBabelMapStyle, JageBabelMapStyleKey } from '@/lib/mapStyles';

interface FullMapProps {
  reports: Report[];
  selectedReport: Report | null;
  onSelectReport: (report: Report) => void;
}

const DEFAULT_CENTER: [number, number] = [106.115, -2.13]; // [lng, lat] Pangkalpinang / Babel

function createPinElement(category: string, isSelected: boolean): HTMLDivElement {
  const normCat = category === 'lahan' ? 'hutan' : category;
  const cfg = CATEGORY_CONFIG[normCat as keyof typeof CATEGORY_CONFIG] || CATEGORY_CONFIG.lainnya;
  const iconPath = CATEGORY_ICON_PATHS[normCat] || CATEGORY_ICON_PATHS.lainnya;
  const w = isSelected ? 40 : 32;
  const h = isSelected ? 52 : 42;

  const el = document.createElement('div');
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  el.style.cursor = 'pointer';
  el.style.filter = isSelected
    ? 'drop-shadow(0 8px 16px rgba(0,0,0,0.45))'
    : 'drop-shadow(0 3px 6px rgba(0,0,0,0.3))';
  el.innerHTML = `
    <svg width="${w}" height="${h}" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M17 43 C 17 43 32 26 32 16 C 32 7.7 25.3 1 17 1 C 8.7 1 2 7.7 2 16 C 2 26 17 43 17 43 Z"
            fill="${cfg.color}" stroke="#FFFFFF" stroke-width="${isSelected ? '2.5' : '1.6'}" stroke-linejoin="round"/>
      <circle cx="17" cy="16" r="10.5" fill="rgba(0,0,0,0.2)"/>
      <g transform="translate(9, 8) scale(0.666)" stroke="#FFFFFF" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        ${iconPath}
      </g>
    </svg>
  `;
  return el;
}

const FullMap = memo(function FullMap({ reports, selectedReport, onSelectReport }: FullMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);

  const [userCoords, setUserCoords] = useState<[number, number]>(DEFAULT_CENTER);
  const userCoordsRef = useRef<[number, number]>(DEFAULT_CENTER);
  const selectedReportRef = useRef<Report | null>(selectedReport);
  selectedReportRef.current = selectedReport;
  const [routeInfo, setRouteInfo] = useState<{ distanceKm: string; durationMin: number } | null>(null);
  const [mapStyleMode, setMapStyleMode] = useState<JageBabelMapStyleKey>('satelit');

  const flyToAdminGps = (coords: [number, number], zoom = 14.0, duration = 950) => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: coords,
      zoom,
      pitch: 38,
      bearing: 0,
      duration,
      curve: 1.2,
      essential: true,
    });
  };

  // Deteksi lokasi GPS admin & otomatis arahkan kamera dengan smooth saat peta dibuka
  useEffect(() => {
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (lat >= -3.5 && lat <= -1.2 && lng >= 104.8 && lng <= 108.8) {
            const next: [number, number] = [lng, lat];
            userCoordsRef.current = next;
            setUserCoords(next);
            if (!selectedReportRef.current) {
              flyToAdminGps(next, 14.0, 950);
            }
          }
        },
        () => {
          // Gunakan pusat Pangkalpinang jika izin GPS ditolak
        },
        { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 }
      );
    }
  }, []);

  // Init MapLibre GL JS (Satelit Hybrid HD default, buka instan & smooth auto-fly ke titik GPS admin)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildJageBabelMapStyle('satelit'),
      center: DEFAULT_CENTER,
      zoom: 8.6,
      pitch: 18,
      bearing: 0,
      fadeDuration: 0,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.on('load', () => {
      map.resize();
      if (!selectedReportRef.current) {
        requestAnimationFrame(() => {
          flyToAdminGps(userCoordsRef.current, 13.6, 1050);
        });
      }
    });
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      userMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const handleSwitchStyle = (next: JageBabelMapStyleKey) => {
    setMapStyleMode(next);
    const map = mapRef.current;
    if (map) {
      map.setStyle(buildJageBabelMapStyle(next));
    }
  };

  // Render marker lokasi user
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    userMarkerRef.current?.remove();
    const dot = document.createElement('div');
    dot.style.width = '18px';
    dot.style.height = '18px';
    dot.style.borderRadius = '9999px';
    dot.style.background = '#0076F8';
    dot.style.border = '3px solid #FFFFFF';
    dot.style.boxShadow = '0 0 0 6px rgba(0, 118, 248, 0.25)';

    userMarkerRef.current = new maplibregl.Marker({ element: dot })
      .setLngLat(userCoords)
      .setPopup(new maplibregl.Popup({ offset: 14 }).setHTML('<div class="text-xs font-bold text-slate-900">Lokasi Anda Saat Ini</div>'))
      .addTo(map);
  }, [userCoords]);

  // Render markers laporan
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    reports.forEach((rep) => {
      const lat = Number(rep.latitude);
      const lng = Number(rep.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;

      const isSelected = selectedReport?.id === rep.id;
      const el = createPinElement(rep.category, isSelected);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onSelectReport(rep);
      });

      const statusCfg = STATUS_CONFIG[rep.status];
      const popup = new maplibregl.Popup({ offset: 36 }).setHTML(`
        <div style="font-family:Poppins,sans-serif;font-size:12px;max-width:220px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
            <strong style="color:#0076F8;font-family:monospace;">${rep.report_code}</strong>
            <span style="padding:2px 6px;border-radius:4px;font-size:10px;font-weight:700;background:${statusCfg.bgColor};color:${statusCfg.textColor};">${statusCfg.label}</span>
          </div>
          <div style="font-weight:700;color:#0F172A;line-height:1.3;margin-bottom:3px;">${rep.title}</div>
          <div style="font-size:11px;color:#64748B;">${rep.location}</div>
        </div>
      `);

      const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([lng, lat])
        .setPopup(popup)
        .addTo(map);

      markersRef.current.push(marker);
    });
  }, [reports, selectedReport, onSelectReport]);

  // Gambar Route 2 Titik (User -> Lokasi Laporan Terpilih) via OSRM
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const clearRoute = () => {
      setRouteInfo(null);
      if (map.getLayer('jgb-route-line')) map.removeLayer('jgb-route-line');
      if (map.getLayer('jgb-route-halo')) map.removeLayer('jgb-route-halo');
      if (map.getSource('jgb-route')) map.removeSource('jgb-route');
    };

    if (!selectedReport) {
      if (map.isStyleLoaded()) clearRoute();
      return;
    }

    const targetLng = Number(selectedReport.longitude);
    const targetLat = Number(selectedReport.latitude);
    if (!Number.isFinite(targetLat) || !Number.isFinite(targetLng)) return;

    let cancelled = false;

    const drawRoute = async () => {
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${userCoords[0]},${userCoords[1]};${targetLng},${targetLat}?overview=full&geometries=geojson`;
        const res = await fetch(url);
        const data = await res.json();
        if (cancelled) return;

        let coords: [number, number][] = [userCoords, [targetLng, targetLat]];
        let distKm = 0;
        let durMin = 1;

        if (data?.routes?.[0]?.geometry?.coordinates?.length) {
          coords = data.routes[0].geometry.coordinates;
          distKm = (data.routes[0].distance || 0) / 1000;
          durMin = Math.max(1, Math.round((data.routes[0].duration || 60) / 60));
        }

        const applySource = () => {
          if (cancelled || !mapRef.current) return;
          clearRoute();

          map.addSource('jgb-route', {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: coords },
            },
          });

          map.addLayer({
            id: 'jgb-route-halo',
            type: 'line',
            source: 'jgb-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#FFFFFF', 'line-width': 8, 'line-opacity': 0.9 },
          });

          map.addLayer({
            id: 'jgb-route-line',
            type: 'line',
            source: 'jgb-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#0076F8', 'line-width': 4.5, 'line-opacity': 0.95 },
          });

          const bounds = new maplibregl.LngLatBounds();
          coords.forEach((c) => bounds.extend(c));
          map.fitBounds(bounds, { padding: 70, pitch: 50, maxZoom: 15.5, duration: 900 });
          setRouteInfo({ distanceKm: distKm.toFixed(1), durationMin: durMin });
        };

        if (map.isStyleLoaded()) {
          applySource();
        } else {
          map.once('load', applySource);
        }
      } catch {
        if (!cancelled) {
          map.flyTo({ center: [targetLng, targetLat], zoom: 15, pitch: 52, duration: 900 });
        }
      }
    };

    void drawRoute();
    return () => {
      cancelled = true;
    };
  }, [selectedReport, userCoords]);

  return (
    <div className="w-full h-full min-h-[500px] relative overflow-hidden">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Switcher Jenis Peta dengan Ikon (Konsisten dengan Aplikasi Mobile) */}
      <div className="absolute bottom-4 left-4 z-20 flex items-center gap-1 p-1.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-lg">
        {(
          [
            { key: 'satelit', label: 'Satelit HD', Icon: Satellite },
            { key: 'jalan2d', label: 'Jalan 2D', Icon: MapIcon },
            { key: 'medan3d', label: 'Relief 3D', Icon: Mountain },
          ] as { key: JageBabelMapStyleKey; label: string; Icon: React.ComponentType<{ size?: number }> }[]
        ).map(({ key, label, Icon }) => {
          const active = mapStyleMode === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleSwitchStyle(key)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all ${
                active
                  ? 'bg-[#0076F8] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Tombol Fokus GPS Admin Cepat (di atas NavigationControl kanan bawah) */}
      <button
        type="button"
        onClick={() => flyToAdminGps(userCoordsRef.current, 14.2, 800)}
        title="Fokus ke Lokasi GPS Admin"
        className="absolute bottom-[114px] right-2.5 z-20 w-[30px] h-[30px] rounded-md bg-white/95 hover:bg-blue-50 text-[#0076F8] border border-slate-200 shadow-md flex items-center justify-center transition-colors"
      >
        <LocateFixed size={15} />
      </button>

      {/* Route Info Pill — diposisikan di bawah bar pencarian & filter agar tidak menutupi tombol cari */}
      {selectedReport && routeInfo && (
        <div className="absolute top-[88px] left-4 z-20 px-3.5 py-2 rounded-xl bg-white/95 backdrop-blur-md border border-blue-200 shadow-lg flex items-center gap-3 text-xs">
          <div className="w-2.5 h-2.5 rounded-full bg-[#0076F8] animate-pulse shrink-0" />
          <div>
            <div className="font-bold text-slate-900">
              Rute ke #{selectedReport.report_code}
            </div>
            <div className="text-[11px] text-slate-600">
              Jarak <b className="text-[#0076F8]">{routeInfo.distanceKm} km</b> · Estimasi{' '}
              <b>{routeInfo.durationMin} menit</b>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default FullMap;
