'use client';

import React, { memo, useEffect, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Satellite, Map as MapIcon, LocateFixed, Compass, Layers, Flame, Trees, RefreshCw } from '@/components/icons';
import { Report, SatelliteAlert } from '@/types';
import { CATEGORY_CONFIG, STATUS_CONFIG, CLEAN_TRASH_SVG_PATH } from '@/lib/constants';
import { buildJageBabelMapStyle, JageBabelMapStyleKey } from '@/lib/mapStyles';
import {
  buildBabelZonesGeoJson,
  SATELLITE_TILE_LAYERS,
} from '@/lib/babelZones';

const MAP_STYLE_STORAGE_KEY = 'jgb_admin_map_style';

export interface RouteMetrics {
  distanceKm: number;
  carMinutes: number;
  motorMinutes: number;
}

export interface MapSearchPlace {
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  isArea: boolean;
  geojson?: GeoJSON.Geometry | null;
  bounds?: [[number, number], [number, number]] | null;
}

interface FullMapProps {
  reports: Report[];
  selectedReport: Report | null;
  onSelectReport: (report: Report | null) => void;
  isRouteMode?: boolean;
  vehicleMode?: 'motor' | 'mobil';
  onRouteMetricsChange?: (metrics: RouteMetrics | null) => void;
  searchPlace?: MapSearchPlace | null;
  satelliteAlerts?: SatelliteAlert[];
  isSyncingSatellite?: boolean;
  onSyncSatellite?: () => void;
}

const DEFAULT_CENTER: [number, number] = [106.115, -2.13]; // [lng, lat] Pangkalpinang / Babel

function createPinElement(category: string, isSelected: boolean): HTMLDivElement {
  const normCat = category === 'lahan' ? 'hutan' : category;
  const cfg = CATEGORY_CONFIG[normCat as keyof typeof CATEGORY_CONFIG] || CATEGORY_CONFIG.lainnya;
  const w = isSelected ? 40 : 34;
  const h = isSelected ? 50 : 42;
  const glyphSize = isSelected ? 18 : 15;
  const glyphTop = isSelected ? 8.5 : 7.5;

  const el = document.createElement('div');
  el.style.width = `${w}px`;
  el.style.height = `${h}px`;
  el.style.cursor = 'pointer';
  el.style.zIndex = isSelected ? '12' : '5';
  el.style.filter = isSelected
    ? 'drop-shadow(0 6px 12px rgba(15,23,42,0.34))'
    : 'drop-shadow(0 3px 6px rgba(15,23,42,0.24))';
  const glyphFill = cfg.materialFilled ? 1 : 0;
  const innerGlyphHtml =
    normCat === 'sampah'
      ? `<svg width="${glyphSize}" height="${glyphSize}" viewBox="0 0 24 24" fill="#FFFFFF" style="position:absolute;left:50%;top:${glyphTop}px;transform:translateX(-50%);pointer-events:none;"><path fill-rule="evenodd" clip-rule="evenodd" d="${CLEAN_TRASH_SVG_PATH}"/></svg>`
      : `<span class="material-symbols-rounded" style="position:absolute;left:50%;top:${glyphTop}px;transform:translateX(-50%);font-size:${glyphSize}px;width:${glyphSize}px;height:${glyphSize}px;color:#FFFFFF;pointer-events:none;font-variation-settings:'FILL' ${glyphFill},'wght' 400,'GRAD' 0,'opsz' 24;">${cfg.materialGlyph}</span>`;

  // Geometri pin 1:1 sama dengan _PinPainter di APK (highlight dalam putih transparan 0.22 + border putih 2px)
  // PENTING: Jangan beri position:relative pada root el agar .maplibregl-marker tetap position:absolute!
  el.innerHTML = `
    <div style="position:relative;width:${w}px;height:${h}px;">
      <svg width="${w}" height="${h}" viewBox="-2 -2 38 46" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;">
        <path d="M17 42 C30.6 27.3 34 18.9 34 14.7 A17 17 0 1 0 0 14.7 C0 18.9 3.4 27.3 17 42 Z"
              fill="${cfg.color}" stroke="#FFFFFF" stroke-width="${isSelected ? '2.4' : '2.0'}" stroke-linejoin="round"/>
        <circle cx="17" cy="14.7" r="11.8" fill="rgba(255,255,255,0.22)"/>
      </svg>
      ${innerGlyphHtml}
    </div>
  `;
  return el;
}

const FullMap = memo(function FullMap({
  reports,
  selectedReport,
  onSelectReport,
  isRouteMode = false,
  vehicleMode = 'motor',
  onRouteMetricsChange,
  searchPlace = null,
  satelliteAlerts = [],
  isSyncingSatellite = false,
  onSyncSatellite,
}: FullMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const satMarkersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const routeAnimFrameRef = useRef<number | null>(null);

  const [showZones, setShowZones] = useState(true);
  const [showHotspots, setShowHotspots] = useState(true);
  const [showGfwDeforestation, setShowGfwDeforestation] = useState(false);
  const [showNasaNdvi, setShowNasaNdvi] = useState(false);
  const [showLayerMenu, setShowLayerMenu] = useState(false);

  const [userCoords, setUserCoords] = useState<[number, number]>(DEFAULT_CENTER);
  const userCoordsRef = useRef<[number, number]>(DEFAULT_CENTER);
  const selectedReportRef = useRef<Report | null>(selectedReport);
  selectedReportRef.current = selectedReport;
  const onSelectReportRef = useRef(onSelectReport);
  onSelectReportRef.current = onSelectReport;
  const [routeInfo, setRouteInfo] = useState<RouteMetrics | null>(null);
  const [isCenteredOnUser, setIsCenteredOnUser] = useState(false);
  const [mapBearing, setMapBearing] = useState(0);

  // Persist jenis peta agar saat pindah halaman dan kembali, mode terakhir tetap aktif
  const [mapStyleMode, setMapStyleMode] = useState<JageBabelMapStyleKey>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(MAP_STYLE_STORAGE_KEY);
      if (saved === 'satelit' || saved === 'jalan2d') {
        return saved;
      }
      if (saved === 'medan3d') {
        localStorage.setItem(MAP_STYLE_STORAGE_KEY, 'satelit');
      }
    }
    return 'satelit';
  });

  const flyToAdminGps = (coords: [number, number], zoom = 14.2, duration = 650) => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: coords,
      zoom,
      pitch: 0,
      bearing: 0,
      duration,
      curve: 1.15,
      essential: true,
    });
    setIsCenteredOnUser(true);
  };

  const handleCompassCalibrate = () => {
    const map = mapRef.current;
    if (!map) return;
    const currentBearing = map.getBearing();
    const currentPitch = map.getPitch();
    if (Math.abs(currentBearing) > 2 || currentPitch > 5) {
      map.easeTo({ bearing: 0, pitch: 0, duration: 420, essential: true });
    } else {
      map.easeTo({ bearing: 0, pitch: 42, duration: 420, essential: true });
    }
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

  // Init MapLibre GL JS (gunakan style tersimpan dari localStorage)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialStyle: JageBabelMapStyleKey = (() => {
      if (typeof window !== 'undefined') {
        const saved = localStorage.getItem(MAP_STYLE_STORAGE_KEY);
        if (saved === 'satelit' || saved === 'jalan2d') {
          return saved;
        }
      }
      return 'satelit';
    })();

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: buildJageBabelMapStyle(initialStyle),
      center: DEFAULT_CENTER,
      zoom: 8.6,
      pitch: 0,
      maxPitch: 55,
      pitchWithRotate: true,
      bearing: 0,
      fadeDuration: 0,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right');
    map.on('load', () => {
      map.resize();
      if (!selectedReportRef.current) {
        requestAnimationFrame(() => {
          flyToAdminGps(userCoordsRef.current, 13.6, 750);
        });
      }
    });

    // Klik area kosong peta -> tutup panel detail laporan
    map.on('click', () => {
      if (selectedReportRef.current) {
        onSelectReportRef.current(null);
      }
    });

    // Pantau posisi kamera setelah selesai digeser/diputar (hindari 60fps React re-render)
    const syncCameraState = () => {
      const c = map.getCenter();
      const [uLng, uLat] = userCoordsRef.current;
      const dLat = (c.lat - uLat) * 111320;
      const dLng = (c.lng - uLng) * 111320 * Math.cos((uLat * Math.PI) / 180);
      const distMeters = Math.hypot(dLat, dLng);
      const centered = distMeters <= 180;
      const nextBearing = Math.round(map.getBearing());
      setIsCenteredOnUser((prev) => (prev === centered ? prev : centered));
      setMapBearing((prev) => (prev === nextBearing ? prev : nextBearing));
    };
    map.on('moveend', syncCameraState);
    map.on('rotateend', syncCameraState);
    map.on('pitchend', syncCameraState);

    mapRef.current = map;

    return () => {
      if (routeAnimFrameRef.current) cancelAnimationFrame(routeAnimFrameRef.current);
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      satMarkersRef.current.forEach((m) => m.remove());
      satMarkersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  const handleSwitchStyle = (next: JageBabelMapStyleKey) => {
    setMapStyleMode(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem(MAP_STYLE_STORAGE_KEY, next);
    }
    const map = mapRef.current;
    if (map) {
      map.setStyle(buildJageBabelMapStyle(next));
    }
  };

  // Render garis batas wilayah (polygon) atau titik lokasi pencarian alamat (selaras 1:1 dengan Mobile)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applySearchOverlay = () => {
      const areaSrcId = 'jgb-web-search-area';
      const pinSrcId = 'jgb-web-search-pin';
      const emptyFc: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

      const areaFc: GeoJSON.FeatureCollection =
        searchPlace?.isArea && searchPlace.geojson
          ? {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: { name: searchPlace.name },
                  geometry: searchPlace.geojson,
                },
              ],
            }
          : emptyFc;

      const pinFc: GeoJSON.FeatureCollection =
        searchPlace && !searchPlace.isArea
          ? {
              type: 'FeatureCollection',
              features: [
                {
                  type: 'Feature',
                  properties: { name: searchPlace.name },
                  geometry: {
                    type: 'Point',
                    coordinates: [searchPlace.lng, searchPlace.lat],
                  },
                },
              ],
            }
          : emptyFc;

      const existingArea = map.getSource(areaSrcId) as maplibregl.GeoJSONSource | undefined;
      if (existingArea) {
        existingArea.setData(areaFc);
      } else {
        map.addSource(areaSrcId, { type: 'geojson', data: areaFc });
        map.addLayer({
          id: 'jgb-web-search-area-fill',
          type: 'fill',
          source: areaSrcId,
          paint: { 'fill-color': '#0076F8', 'fill-opacity': 0.12 },
        });
        map.addLayer({
          id: 'jgb-web-search-area-line',
          type: 'line',
          source: areaSrcId,
          paint: { 'line-color': '#0076F8', 'line-width': 2.8, 'line-opacity': 0.92 },
        });
      }

      const existingPin = map.getSource(pinSrcId) as maplibregl.GeoJSONSource | undefined;
      if (existingPin) {
        existingPin.setData(pinFc);
      } else {
        map.addSource(pinSrcId, { type: 'geojson', data: pinFc });
        map.addLayer({
          id: 'jgb-web-search-pin-halo',
          type: 'circle',
          source: pinSrcId,
          paint: { 'circle-radius': 14, 'circle-color': '#0076F8', 'circle-opacity': 0.22 },
        });
        map.addLayer({
          id: 'jgb-web-search-pin-dot',
          type: 'circle',
          source: pinSrcId,
          paint: {
            'circle-radius': 7.5,
            'circle-color': '#0076F8',
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#FFFFFF',
          },
        });
      }

      if (searchPlace) {
        if (searchPlace.isArea && searchPlace.bounds) {
          map.fitBounds(searchPlace.bounds, { padding: 70, duration: 700, maxZoom: 13.5 });
        } else {
          map.flyTo({
            center: [searchPlace.lng, searchPlace.lat],
            zoom: searchPlace.isArea ? 12.6 : 16.2,
            duration: 650,
            essential: true,
          });
        }
      }
    };

    if (map.isStyleLoaded()) {
      applySearchOverlay();
    } else {
      map.once('styledata', applySearchOverlay);
    }
  }, [searchPlace, mapStyleMode]);

  // Fase 1 & Fase 2: Render Layer Zonasi Kawasan Resmi KLHK + Overlay Satelit Live (GFW RADD Sentinel-1 & NASA MODIS NDVI)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const applyAnalyticalLayers = () => {
      // 1. Layer Raster NASA MODIS 8-Day NDVI (Fase 2)
      const ndviId = SATELLITE_TILE_LAYERS.nasaModisNdvi.id;
      if (showNasaNdvi) {
        if (!map.getSource(ndviId)) {
          map.addSource(ndviId, {
            type: 'raster',
            tiles: [SATELLITE_TILE_LAYERS.nasaModisNdvi.url],
            tileSize: 256,
            maxzoom: SATELLITE_TILE_LAYERS.nasaModisNdvi.maxzoom,
          });
        }
        if (!map.getLayer(ndviId)) {
          map.addLayer({
            id: ndviId,
            type: 'raster',
            source: ndviId,
            paint: { 'raster-opacity': 0.56 },
          });
        } else {
          map.setLayoutProperty(ndviId, 'visibility', 'visible');
        }
      } else if (map.getLayer(ndviId)) {
        map.setLayoutProperty(ndviId, 'visibility', 'none');
      }

      // 2. Layer Raster Global Forest Watch Integrated Deforestation Alerts (ESA Sentinel-1 RADD + GLAD)
      const gfwId = SATELLITE_TILE_LAYERS.gfwDeforestation.id;
      if (showGfwDeforestation) {
        if (!map.getSource(gfwId)) {
          map.addSource(gfwId, {
            type: 'raster',
            tiles: [SATELLITE_TILE_LAYERS.gfwDeforestation.url],
            tileSize: 256,
            maxzoom: SATELLITE_TILE_LAYERS.gfwDeforestation.maxzoom,
          });
        }
        if (!map.getLayer(gfwId)) {
          map.addLayer({
            id: gfwId,
            type: 'raster',
            source: gfwId,
            paint: { 'raster-opacity': 0.85 },
          });
        } else {
          map.setLayoutProperty(gfwId, 'visibility', 'visible');
        }
      } else if (map.getLayer(gfwId)) {
        map.setLayoutProperty(gfwId, 'visibility', 'none');
      }

      // 3. Layer Poligon Zonasi Kawasan Resmi KLHK Babel (Hutan Lindung, Konservasi, Mangrove, Zona Kritis)
      const zoneSrcId = 'jgb-klhk-zones-src';
      const zoneFillId = 'jgb-klhk-zones-fill';
      const zoneLineId = 'jgb-klhk-zones-line';
      const zoneLabelId = 'jgb-klhk-zones-label';

      if (!map.getSource(zoneSrcId)) {
        map.addSource(zoneSrcId, {
          type: 'geojson',
          data: buildBabelZonesGeoJson(),
        });
      }

      if (!map.getLayer(zoneFillId)) {
        map.addLayer({
          id: zoneFillId,
          type: 'fill',
          source: zoneSrcId,
          paint: {
            'fill-color': ['get', 'color'],
            'fill-opacity': ['get', 'fillOpacity'],
          },
        });
        map.addLayer({
          id: zoneLineId,
          type: 'line',
          source: zoneSrcId,
          paint: {
            'line-color': ['get', 'color'],
            'line-width': 2.2,
            'line-opacity': 0.9,
            'line-dasharray': [2, 1.2],
          },
        });

        map.on('click', zoneFillId, (e) => {
          const feat = e.features?.[0];
          if (!feat || !feat.properties) return;
          const p = feat.properties as Record<string, any>;
          new maplibregl.Popup({ offset: 12 })
            .setLngLat(e.lngLat)
            .setHTML(`
              <div style="font-family:Poppins,sans-serif;font-size:11.5px;max-width:240px;">
                <div style="display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;background:${p.color}1F;color:${p.color};font-size:10px;font-weight:700;margin-bottom:5px;">
                  <span style="width:7px;height:7px;border-radius:999px;background:${p.color};display:inline-block;"></span>
                  ${p.label}
                </div>
                <div style="font-weight:700;color:#0F172A;line-height:1.3;">${p.name}</div>
                <div style="font-size:10.5px;color:#475569;margin-top:3px;">${p.region} · ±${Number(p.areaHa || 0).toLocaleString('id-ID')} ha</div>
                <div style="font-size:10px;color:#64748B;margin-top:4px;border-top:1px solid #F1F5F9;padding-top:4px;">Dasar: ${p.legalBasis}</div>
              </div>
            `)
            .addTo(map);
        });
        map.on('mouseenter', zoneFillId, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', zoneFillId, () => {
          map.getCanvas().style.cursor = '';
        });
      }

      const vis = showZones ? 'visible' : 'none';
      if (map.getLayer(zoneFillId)) map.setLayoutProperty(zoneFillId, 'visibility', vis);
      if (map.getLayer(zoneLineId)) map.setLayoutProperty(zoneLineId, 'visibility', vis);
      if (map.getLayer(zoneLabelId)) map.setLayoutProperty(zoneLabelId, 'visibility', vis);
    };

    if (map.isStyleLoaded()) {
      applyAnalyticalLayers();
    } else {
      map.once('styledata', applyAnalyticalLayers);
    }
  }, [showZones, showGfwDeforestation, showNasaNdvi, mapStyleMode]);

  // Render marker alert satelit live (NASA FIRMS / EONET Hotspot & GFW RADD Deforestasi)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    satMarkersRef.current.forEach((m) => m.remove());
    satMarkersRef.current = [];

    if (!showHotspots || satelliteAlerts.length === 0) return;

    satelliteAlerts.forEach((alert) => {
      const lat = Number(alert.latitude);
      const lng = Number(alert.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const isFire = alert.alert_type === 'hotspot' || alert.alert_type === 'natural_event';
      const coreColor = isFire ? '#EF4444' : '#D946EF';
      const el = document.createElement('div');
      el.style.width = '38px';
      el.style.height = '38px';
      el.style.zIndex = '14';
      el.style.cursor = 'pointer';
      el.innerHTML = `
        <div style="position:relative;width:38px;height:38px;display:flex;align-items:center;justify-content:center;">
          <div class="jgb-gps-pulse-ring" style="position:absolute;inset:1px;border-radius:9999px;background:radial-gradient(circle, ${coreColor}66 0%, ${coreColor}00 72%);border:1.5px solid ${coreColor}99;pointer-events:none;"></div>
          <div style="position:relative;z-index:2;width:22px;height:22px;border-radius:9999px;background:${coreColor};border:2.5px solid #FFFFFF;box-shadow:0 3px 10px ${coreColor}88;display:flex;align-items:center;justify-content:center;">
            <span class="material-symbols-rounded" style="font-size:13px;color:#FFFFFF;font-variation-settings:'FILL' 1,'wght' 500,'GRAD' 0,'opsz' 20;">${isFire ? 'local_fire_department' : 'satellite_alt'}</span>
          </div>
        </div>
      `;

      const detectedDate = new Date(alert.detected_at).toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });

      const popup = new maplibregl.Popup({ offset: 16 }).setHTML(`
        <div style="font-family:Poppins,sans-serif;font-size:11.5px;max-width:250px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;">
            <span style="padding:2px 7px;border-radius:999px;background:${coreColor}1F;color:${coreColor};font-size:10px;font-weight:700;">${alert.satellite_name}</span>
            <span style="font-size:10px;font-weight:700;color:#64748B;text-transform:uppercase;">${alert.confidence}</span>
          </div>
          <div style="font-weight:700;color:#0F172A;line-height:1.3;">${alert.title}</div>
          <div style="font-size:10.5px;color:#475569;margin-top:3px;line-height:1.4;">${alert.description}</div>
          ${alert.zone_name ? `<div style="margin-top:5px;padding:3px 7px;border-radius:6px;background:#FEF2F2;color:#B91C1C;font-size:10px;font-weight:700;">⚠ Zona: ${alert.zone_name}</div>` : ''}
          <div style="font-size:10px;color:#64748B;margin-top:5px;">${alert.region}${alert.frp_mw ? ` · FRP ${alert.frp_mw} MW` : ''} · ${detectedDate}</div>
        </div>
      `);

      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([lng, lat])
        .setPopup(popup)
        .addTo(map);
      satMarkersRef.current.push(marker);
    });
  }, [satelliteAlerts, showHotspots]);

  // Render marker lokasi user (Radar GPS Puck kontras tinggi + pulsa aktif + tidak pernah hilang)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.setLngLat(userCoords);
      return;
    }

    // PENTING: Jangan set position:relative pada root marker agar .maplibregl-marker tetap position:absolute
    const wrapper = document.createElement('div');
    wrapper.style.width = '58px';
    wrapper.style.height = '58px';
    wrapper.style.zIndex = '15';
    wrapper.style.cursor = 'pointer';
    wrapper.innerHTML = `
      <div style="position:relative;width:58px;height:58px;display:flex;align-items:center;justify-content:center;">
        <div class="jgb-gps-pulse-ring" style="position:absolute;inset:2px;border-radius:9999px;background:radial-gradient(circle, rgba(2,208,248,0.42) 0%, rgba(0,118,248,0.18) 58%, rgba(0,118,248,0) 75%);border:1.5px solid rgba(2,208,248,0.55);pointer-events:none;"></div>
        <div style="position:absolute;width:36px;height:36px;border-radius:9999px;background:rgba(0,118,248,0.20);border:1.5px solid rgba(255,255,255,0.65);pointer-events:none;"></div>
        <div style="position:relative;z-index:2;width:22px;height:22px;border-radius:9999px;background:linear-gradient(135deg,#02D0F8 0%,#0076F8 100%);border:3.5px solid #FFFFFF;box-shadow:0 3px 10px rgba(0,118,248,0.58),0 1px 4px rgba(15,23,42,0.48);display:flex;align-items:center;justify-content:center;">
          <div style="width:5.5px;height:5.5px;border-radius:9999px;background:#FFFFFF;opacity:0.95;"></div>
        </div>
      </div>
    `;

    userMarkerRef.current = new maplibregl.Marker({
      element: wrapper,
      anchor: 'center',
    })
      .setLngLat(userCoords)
      .setPopup(
        new maplibregl.Popup({ offset: 18 }).setHTML(
          '<div style="font-family:Poppins,sans-serif;font-size:11.5px;font-weight:700;color:#0F172A;">Lokasi GPS Anda</div>'
        )
      )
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
        onSelectReportRef.current(rep);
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
  }, [reports, selectedReport]);

  // Gambar Route 2 Titik dengan Animasi Progresif (hanya saat isRouteMode aktif)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const clearRoute = () => {
      if (routeAnimFrameRef.current) {
        cancelAnimationFrame(routeAnimFrameRef.current);
        routeAnimFrameRef.current = null;
      }
      setRouteInfo(null);
      onRouteMetricsChange?.(null);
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

    if (!isRouteMode) {
      if (map.isStyleLoaded()) clearRoute();
      map.flyTo({ center: [targetLng, targetLat], zoom: 14.8, pitch: 0, duration: 550, essential: true });
      return;
    }

    let cancelled = false;

    const drawRoute = async () => {
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${userCoords[0]},${userCoords[1]};${targetLng},${targetLat}?overview=full&geometries=geojson`;
        const res = await fetch(url);
        const data = await res.json();
        if (cancelled) return;

        let coords: [number, number][] = [userCoords, [targetLng, targetLat]];
        let distKm = 0;
        let carMin = 1;

        if (data?.routes?.[0]?.geometry?.coordinates?.length) {
          coords = data.routes[0].geometry.coordinates;
          distKm = (data.routes[0].distance || 0) / 1000;
          carMin = Math.max(1, Math.round((data.routes[0].duration || 60) / 60));
        }
        const motorMin = Math.max(1, Math.round(carMin * 0.82));
        const metrics: RouteMetrics = { distanceKm: distKm, carMinutes: carMin, motorMinutes: motorMin };

        const applySource = () => {
          if (cancelled || !mapRef.current) return;
          clearRoute();

          map.addSource('jgb-route', {
            type: 'geojson',
            data: {
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: [coords[0], coords[0]] },
            },
          });

          map.addLayer({
            id: 'jgb-route-halo',
            type: 'line',
            source: 'jgb-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#FFFFFF', 'line-width': 8.5, 'line-opacity': 0.92 },
          });

          map.addLayer({
            id: 'jgb-route-line',
            type: 'line',
            source: 'jgb-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: { 'line-color': '#0076F8', 'line-width': 4.8, 'line-opacity': 0.96 },
          });

          const bounds = new maplibregl.LngLatBounds();
          coords.forEach((c) => bounds.extend(c));
          map.fitBounds(bounds, { padding: 80, pitch: 0, maxZoom: 15.5, duration: 650 });
          setRouteInfo(metrics);
          onRouteMetricsChange?.(metrics);

          // Smooth progressive polyline draw animation (900ms easeInOutCubic)
          const startTime = performance.now();
          const animDuration = 900;
          const animateStep = (now: number) => {
            if (cancelled || !mapRef.current) return;
            const rawT = Math.min(1, (now - startTime) / animDuration);
            const eased = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
            const endIdx = Math.max(2, Math.ceil(coords.length * eased));
            const slice = coords.slice(0, endIdx);
            const src = map.getSource('jgb-route') as maplibregl.GeoJSONSource | undefined;
            if (src) {
              src.setData({
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: slice },
              });
            }
            if (rawT < 1) {
              routeAnimFrameRef.current = requestAnimationFrame(animateStep);
            }
          };
          routeAnimFrameRef.current = requestAnimationFrame(animateStep);
        };

        if (map.isStyleLoaded()) {
          applySource();
        } else {
          map.once('style.load', applySource);
        }
      } catch {
        if (!cancelled) {
          map.flyTo({ center: [targetLng, targetLat], zoom: 15, pitch: 0, duration: 600 });
        }
      }
    };

    void drawRoute();
    return () => {
      cancelled = true;
      if (routeAnimFrameRef.current) cancelAnimationFrame(routeAnimFrameRef.current);
    };
  }, [selectedReport, isRouteMode, userCoords, mapStyleMode]);

  const showFloatingTools = !selectedReport || isRouteMode;
  const activeRouteMin = routeInfo
    ? vehicleMode === 'motor'
      ? routeInfo.motorMinutes
      : routeInfo.carMinutes
    : 0;

  return (
    <div className="w-full h-full min-h-[500px] relative overflow-hidden">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Switcher Jenis Peta + Kontrol Layer Zonasi KLHK & Sensor Satelit Live */}
      <div
        className={`absolute bottom-4 left-4 z-20 flex flex-col items-start gap-2 transition-all duration-200 ${
          showFloatingTools ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        {/* Panel Popover Layer Zonasi & Satelit */}
        {showLayerMenu && (
          <div className="w-[270px] p-3.5 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-xl space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-1.5">
                <Layers size={14} className="text-[#0076F8]" />
                <span className="text-xs font-extrabold text-ink-primary">Layer Zonasi &amp; Satelit Live</span>
              </div>
              {onSyncSatellite && (
                <button
                  type="button"
                  onClick={onSyncSatellite}
                  disabled={isSyncingSatellite}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EAF4FF] hover:bg-blue-100 text-[#0076F8] text-[10px] font-bold transition-colors disabled:opacity-60"
                  title="Tarik data terbaru NASA FIRMS / EONET / GFW"
                >
                  <RefreshCw size={11} className={isSyncingSatellite ? 'animate-spin' : ''} />
                  <span>{isSyncingSatellite ? 'Sync...' : 'Sync'}</span>
                </button>
              )}
            </div>

            {[
              {
                label: 'Zonasi Kawasan KLHK',
                sub: 'Hutan Lindung, Konservasi, Mangrove, Kritis',
                active: showZones,
                onToggle: () => setShowZones((v) => !v),
                color: '#15803D',
                Icon: Trees,
              },
              {
                label: `Titik Panas & Alert Satelit (${satelliteAlerts.length})`,
                sub: 'NASA FIRMS VIIRS / EONET Near Real-Time',
                active: showHotspots,
                onToggle: () => setShowHotspots((v) => !v),
                color: '#EF4444',
                Icon: Flame,
              },
              {
                label: 'Deforestasi Radar Sentinel-1',
                sub: 'Global Forest Watch (RADD/GLAD Live Tiles)',
                active: showGfwDeforestation,
                onToggle: () => setShowGfwDeforestation((v) => !v),
                color: '#D946EF',
                Icon: Satellite,
              },
              {
                label: 'Indeks Vegetasi NDVI (NASA)',
                sub: 'MODIS Terra 8-Day tutupan hijau satelit',
                active: showNasaNdvi,
                onToggle: () => setShowNasaNdvi((v) => !v),
                color: '#0E7490',
                Icon: Layers,
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onToggle}
                className={`w-full flex items-center justify-between gap-2.5 p-2 rounded-xl text-left transition-colors ${
                  item.active ? 'bg-[#F0F7FF]' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span
                    className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                    style={{ backgroundColor: `${item.color}1C`, color: item.color }}
                  >
                    <item.Icon size={13} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-ink-primary leading-tight truncate">
                      {item.label}
                    </div>
                    <div className="text-[10px] text-ink-muted leading-tight mt-0.5 truncate">
                      {item.sub}
                    </div>
                  </div>
                </div>
                <span
                  className={`w-8 h-4.5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                    item.active ? 'bg-[#0076F8] justify-end' : 'bg-slate-300 justify-start'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full bg-white shadow-sm block" />
                </span>
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1.5 rounded-2xl bg-white/95 border border-slate-200/90 shadow-lg">
            {(
              [
                { key: 'satelit', label: 'Satelit HD', Icon: Satellite },
                { key: 'jalan2d', label: 'Jalan 2D', Icon: MapIcon },
              ] as { key: JageBabelMapStyleKey; label: string; Icon: React.ComponentType<{ size?: number; className?: string }> }[]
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
                  <Icon size={13} className={active ? 'text-white' : 'text-[#0076F8]'} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowLayerMenu((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl text-[11px] font-bold border shadow-lg transition-all ${
              showLayerMenu || showGfwDeforestation || showNasaNdvi
                ? 'bg-[#0076F8] text-white border-[#0076F8]'
                : 'bg-white/95 text-slate-700 border-slate-200/90 hover:bg-slate-50'
            }`}
          >
            <Layers
              size={14}
              className={
                showLayerMenu || showGfwDeforestation || showNasaNdvi
                  ? 'text-white'
                  : 'text-[#0076F8]'
              }
            />
            <span>Zonasi &amp; Satelit</span>
            {satelliteAlerts.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-red-500 text-white tabular-nums">
                {satelliteAlerts.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Tombol Adaptif GPS <-> Kompas (berubah otomatis sesuai posisi kamera) */}
      <button
        type="button"
        onClick={() =>
          isCenteredOnUser
            ? handleCompassCalibrate()
            : flyToAdminGps(userCoordsRef.current, 14.4, 750)
        }
        title={isCenteredOnUser ? 'Kalibrasi Kompas / Reset Utara' : 'Fokus ke Lokasi GPS Admin'}
        className={`absolute bottom-[114px] right-2.5 z-20 w-[32px] h-[32px] rounded-lg bg-white/95 hover:bg-blue-50 text-[#0076F8] border border-slate-200 shadow-md flex items-center justify-center transition-all duration-300 ${
          showFloatingTools ? 'opacity-100 scale-100' : 'opacity-0 scale-75 pointer-events-none'
        }`}
      >
        {isCenteredOnUser ? (
          <Compass
            size={16}
            style={{ transform: `rotate(${-mapBearing}deg)`, transition: 'transform 220ms ease-out' }}
          />
        ) : (
          <LocateFixed size={15} />
        )}
      </button>

      {/* Route Info Pill */}
      {selectedReport && isRouteMode && routeInfo && (
        <div className="absolute top-[88px] left-4 z-20 px-3.5 py-2 rounded-xl bg-white/95 border border-blue-200 shadow-lg flex items-center gap-3 text-xs animate-fadeIn">
          <div className="w-2.5 h-2.5 rounded-full bg-[#0076F8] animate-pulse shrink-0" />
          <div>
            <div className="font-bold text-slate-900">
              Rute {vehicleMode === 'motor' ? 'Motor' : 'Mobil'} ke #{selectedReport.report_code}
            </div>
            <div className="text-[11px] text-slate-600">
              Jarak <b className="text-[#0076F8]">{routeInfo.distanceKm.toFixed(1)} km</b> · Estimasi{' '}
              <b>{activeRouteMin} menit</b>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

export default FullMap;
