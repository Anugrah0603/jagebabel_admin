'use client';

import React, { memo, useEffect, useRef } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Report } from '@/types';
import { CATEGORY_CONFIG, STATUS_CONFIG, CLEAN_TRASH_SVG_PATH } from '@/lib/constants';
import { buildJageBabelMapStyle } from '@/lib/mapStyles';

interface MiniMapProps {
  reports: Report[];
}

const BABEL_CENTER: [number, number] = [106.65, -2.45]; // [lng, lat]

function createMiniPin(category: string): HTMLDivElement {
  const normCat = category === 'lahan' ? 'hutan' : category;
  const cfg = CATEGORY_CONFIG[normCat as keyof typeof CATEGORY_CONFIG] || CATEGORY_CONFIG.lainnya;
  const el = document.createElement('div');
  el.style.width = '28px';
  el.style.height = '36px';
  el.style.cursor = 'pointer';
  el.style.filter = 'drop-shadow(0 2px 5px rgba(15,23,42,0.26))';
  const glyphFill = cfg.materialFilled ? 1 : 0;
  const innerGlyphHtml =
    normCat === 'sampah'
      ? `<svg width="13" height="13" viewBox="0 0 24 24" fill="#FFFFFF" style="position:absolute;left:50%;top:6px;transform:translateX(-50%);pointer-events:none;"><path fill-rule="evenodd" clip-rule="evenodd" d="${CLEAN_TRASH_SVG_PATH}"/></svg>`
      : `<span class="material-symbols-rounded" style="position:absolute;left:50%;top:6px;transform:translateX(-50%);font-size:13px;width:13px;height:13px;color:#FFFFFF;pointer-events:none;font-variation-settings:'FILL' ${glyphFill},'wght' 400,'GRAD' 0,'opsz' 24;">${cfg.materialGlyph}</span>`;
  el.innerHTML = `
    <div style="position:relative;width:28px;height:36px;">
      <svg width="28" height="36" viewBox="-2 -2 38 46" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;">
        <path d="M17 42 C30.6 27.3 34 18.9 34 14.7 A17 17 0 1 0 0 14.7 C0 18.9 3.4 27.3 17 42 Z"
              fill="${cfg.color}" stroke="#FFFFFF" stroke-width="2.0" stroke-linejoin="round"/>
        <circle cx="17" cy="14.7" r="11.8" fill="rgba(255,255,255,0.22)"/>
      </svg>
      ${innerGlyphHtml}
    </div>
  `;
  return el;
}

const MiniMap = memo(function MiniMap({ reports }: MiniMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const lastSignatureRef = useRef<string>('');

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildJageBabelMapStyle('satelit'),
      center: BABEL_CENTER,
      zoom: 7.8,
      pitch: 0,
      maxPitch: 0,
      pitchWithRotate: false,
      bearing: 0,
      fadeDuration: 0,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
    map.on('load', () => map.resize());
    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const valid = reports.filter(
      (r) =>
        Number.isFinite(Number(r.latitude)) &&
        Number.isFinite(Number(r.longitude)) &&
        (Number(r.latitude) !== 0 || Number(r.longitude) !== 0)
    );

    const signature = valid
      .slice(0, 50)
      .map((r) => `${r.id}:${r.status}:${r.category}:${r.latitude}:${r.longitude}`)
      .join('|');
    if (signature === lastSignatureRef.current) return;
    lastSignatureRef.current = signature;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    valid.slice(0, 50).forEach((rep) => {
      const lat = Number(rep.latitude);
      const lng = Number(rep.longitude);
      const statusCfg = STATUS_CONFIG[rep.status];
      const popup = new maplibregl.Popup({ offset: 30 }).setHTML(`
        <div style="font-family:Poppins,sans-serif;font-size:11px;max-width:200px;">
          <strong style="color:#0076F8;font-family:monospace;">${rep.report_code}</strong>
          <span style="margin-left:6px;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:700;background:${statusCfg.bgColor};color:${statusCfg.textColor};">${statusCfg.label}</span>
          <div style="font-weight:700;color:#0F172A;margin-top:3px;">${rep.title}</div>
          <div style="color:#64748B;margin-top:2px;">${rep.location}</div>
        </div>
      `);

      const marker = new maplibregl.Marker({ element: createMiniPin(rep.category), anchor: 'bottom' })
        .setLngLat([lng, lat])
        .setPopup(popup)
        .addTo(map);
      markersRef.current.push(marker);
    });

    const raf = window.requestAnimationFrame(() => {
      map.resize();
      const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
      if (valid.length === 1) {
        map.flyTo({
          center: [Number(valid[0].longitude), Number(valid[0].latitude)],
          zoom: 14.5,
          pitch: 0,
          duration: 600,
          easing: easeOutCubic,
          essential: true,
        });
      } else if (valid.length > 1) {
        const bounds = new maplibregl.LngLatBounds();
        valid.slice(0, 50).forEach((r) => bounds.extend([Number(r.longitude), Number(r.latitude)]));
        map.fitBounds(bounds, {
          padding: 36,
          maxZoom: 13.5,
          pitch: 0,
          duration: 650,
          easing: easeOutCubic,
          essential: true,
        });
      }
    });

    return () => window.cancelAnimationFrame(raf);
  }, [reports]);

  return (
    <div className="w-full h-full rounded-xl overflow-hidden relative border border-surface-border">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />
      <div className="absolute bottom-2 left-2 z-20 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[9.5px] font-bold pointer-events-none">
        Satelit HD
      </div>
    </div>
  );
});

export default MiniMap;
