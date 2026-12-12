'use client';

import React, { useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { buildJageBabelMapStyle } from '@/lib/mapStyles';

interface CampaignLocationMapProps {
  latitude: number;
  longitude: number;
  title?: string;
  location?: string;
  heightClass?: string;
  interactive?: boolean;
  onSelectCoords?: (lat: number, lng: number) => void;
}

function createBluePin(): HTMLDivElement {
  const el = document.createElement('div');
  el.style.width = '32px';
  el.style.height = '42px';
  el.style.cursor = 'pointer';
  el.style.filter = 'drop-shadow(0 3px 6px rgba(0,118,248,0.4))';
  el.innerHTML = `
    <svg width="32" height="42" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M17 43 C 17 43 32 26 32 16 C 32 7.7 25.3 1 17 1 C 8.7 1 2 7.7 2 16 C 2 26 17 43 17 43 Z"
            fill="#0076F8" stroke="#FFFFFF" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="17" cy="16" r="6" fill="#FFFFFF"/>
    </svg>
  `;
  return el;
}

export default function CampaignLocationMap({
  latitude,
  longitude,
  title,
  location,
  heightClass = 'h-56',
  interactive = false,
  onSelectCoords,
}: CampaignLocationMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onSelectRef = useRef(onSelectCoords);
  onSelectRef.current = onSelectCoords;

  const safeLat = Number.isFinite(latitude) && latitude !== 0 ? latitude : -2.1528;
  const safeLng = Number.isFinite(longitude) && longitude !== 0 ? longitude : 106.1685;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildJageBabelMapStyle('satelit'),
      center: [safeLng, safeLat],
      zoom: 14.8,
      pitch: 0,
      maxPitch: 0,
      pitchWithRotate: false,
      bearing: 0,
      fadeDuration: 0,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), 'bottom-right');
    map.on('load', () => map.resize());

    if (interactive) {
      map.on('click', (e: maplibregl.MapMouseEvent) => {
        onSelectRef.current?.(
          Number(e.lngLat.lat.toFixed(6)),
          Number(e.lngLat.lng.toFixed(6))
        );
      });
    }

    mapRef.current = map;

    return () => {
      markerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, [interactive]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markerRef.current?.remove();
    const marker = new maplibregl.Marker({ element: createBluePin(), anchor: 'bottom' })
      .setLngLat([safeLng, safeLat]);

    if (title || location) {
      marker.setPopup(
        new maplibregl.Popup({ offset: 34 }).setHTML(`
          <div style="font-family:Poppins,sans-serif;font-size:11px;">
            ${title ? `<strong style="color:#0F172A;display:block;">${title}</strong>` : ''}
            ${location ? `<span style="color:#64748B;">${location}</span>` : ''}
          </div>
        `)
      );
    }
    marker.addTo(map);
    markerRef.current = marker;

    const timer = window.setTimeout(() => {
      map.resize();
      map.flyTo({ center: [safeLng, safeLat], zoom: 15, pitch: 0, duration: 500 });
    }, 60);

    return () => window.clearTimeout(timer);
  }, [safeLat, safeLng, title, location]);

  return (
    <div className={`w-full ${heightClass} rounded-xl overflow-hidden relative border border-surface-border`}>
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />
      <div className="absolute bottom-2 left-2 z-20 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[9.5px] font-bold pointer-events-none">
        Satelit HD
      </div>
    </div>
  );
}
