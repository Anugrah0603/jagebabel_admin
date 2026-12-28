'use client';

import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { 
  Search, 
  MapPin, 
  X, 
  ChevronRight, 
  Info,
  Radio,
  Wrench,
  CheckCircle2,
  AlertCircle,
  Navigation,
  Car,
  Bike,
  ArrowLeft,
  Map as MapIcon,
  MaterialIcon,
  Trash2,
  Clock,
  Sparkles,
  FileText
} from '@/components/icons';
import { useAppStore } from '@/lib/store';
import { REGIONS, CATEGORY_CONFIG, matchRegion, getSafeImageUrl } from '@/lib/constants';
import {
  fuzzyMatchFields,
  getDidYouMean,
  splitHighlightSegments,
  getRecentSearches,
  addRecentSearch,
  removeRecentSearch,
  POPULAR_SEARCHES_BY_SCOPE,
} from '@/lib/smartSearch';
import { CategoryKey, Report, SatelliteAlert } from '@/types';
import { BABEL_ZONE_STYLES } from '@/lib/babelZones';
import { CategoryBadge } from '@/components/CategoryBadge';
import { StatusBadge } from '@/components/StatusBadge';
import type { RouteMetrics, MapSearchPlace } from '@/components/FullMap';

const FullMap = dynamic(() => import('@/components/FullMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[500px] bg-slate-100 flex items-center justify-center text-xs font-semibold text-ink-muted">
      Memuat Peta Spasial Bangka Belitung...
    </div>
  )
});

// Official 9 Categories aligned 1:1 with Mobile App _showMapLegendModal & _getCategoryColor/_getCategoryIcon
const LEGEND_CATEGORIES = [
  {
    key: 'sampah',
    title: 'Sampah (Oranye)',
    color: CATEGORY_CONFIG.sampah.color,
    desc: CATEGORY_CONFIG.sampah.desc,
    glyph: CATEGORY_CONFIG.sampah.materialGlyph,
  },
  {
    key: 'limbah',
    title: 'Limbah (Ungu)',
    color: CATEGORY_CONFIG.limbah.color,
    desc: CATEGORY_CONFIG.limbah.desc,
    glyph: CATEGORY_CONFIG.limbah.materialGlyph,
  },
  {
    key: 'air',
    title: 'Pencemaran Air (Biru)',
    color: CATEGORY_CONFIG.air.color,
    desc: CATEGORY_CONFIG.air.desc,
    glyph: CATEGORY_CONFIG.air.materialGlyph,
  },
  {
    key: 'udara',
    title: 'Pencemaran Udara (Teal)',
    color: CATEGORY_CONFIG.udara.color,
    desc: CATEGORY_CONFIG.udara.desc,
    glyph: CATEGORY_CONFIG.udara.materialGlyph,
  },
  {
    key: 'hutan',
    title: 'Kerusakan Hutan & Lahan (Hijau)',
    color: CATEGORY_CONFIG.hutan.color,
    desc: CATEGORY_CONFIG.hutan.desc,
    glyph: CATEGORY_CONFIG.hutan.materialGlyph,
  },
  {
    key: 'ekosistem',
    title: 'Kerusakan Ekosistem (Cyan)',
    color: CATEGORY_CONFIG.ekosistem.color,
    desc: CATEGORY_CONFIG.ekosistem.desc,
    glyph: CATEGORY_CONFIG.ekosistem.materialGlyph,
  },
  {
    key: 'tambang',
    title: 'Tambang & Pascatambang (Cokelat)',
    color: CATEGORY_CONFIG.tambang.color,
    desc: CATEGORY_CONFIG.tambang.desc,
    glyph: CATEGORY_CONFIG.tambang.materialGlyph,
    filled: true,
  },
  {
    key: 'drainase',
    title: 'Genangan & Drainase (Indigo)',
    color: CATEGORY_CONFIG.drainase.color,
    desc: CATEGORY_CONFIG.drainase.desc,
    glyph: CATEGORY_CONFIG.drainase.materialGlyph,
  },
  {
    key: 'lainnya',
    title: 'Lainnya (Slate)',
    color: CATEGORY_CONFIG.lainnya.color,
    desc: CATEGORY_CONFIG.lainnya.desc,
    glyph: CATEGORY_CONFIG.lainnya.materialGlyph,
  },
];

// Official 3 Statuses aligned 1:1 with Mobile App ReportStatusPill & _showMapLegendModal
const LEGEND_STATUSES = [
  {
    title: 'Menunggu (Dalam Verifikasi)',
    color: '#1D4ED8',
    bg: '#EEF4FF',
    desc: 'Tahap verifikasi awal citra satelit dan filter kecerdasan AI.',
    Icon: Radio,
    filled: false,
  },
  {
    title: 'Diproses (Sedang Ditangani)',
    color: '#9A5513',
    bg: '#FFF4E0',
    desc: 'Investigasi lapangan tim verifikator atau tindakan armada kebersihan.',
    Icon: Wrench,
    filled: true,
  },
  {
    title: 'Selesai (Telah Dipulihkan)',
    color: '#047857',
    bg: '#E9F9F1',
    desc: 'Kerusakan telah dituntaskan dengan dokumentasi sesudah perbaikan.',
    Icon: CheckCircle2,
    filled: true,
  },
];

export default function PetaPage() {
  const store = useAppStore();
  const allReports = store.getReports(false);

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  
  // Slide-in detail & route panel
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [isRouteMode, setIsRouteMode] = useState(false);
  const [vehicleMode, setVehicleMode] = useState<'motor' | 'mobil'>('motor');
  const [routeMetrics, setRouteMetrics] = useState<RouteMetrics | null>(null);

  // Modal Legenda Peta state
  const [showLegendModal, setShowLegendModal] = useState(false);

  // Fase 1 & 2: Alert Satelit Live (NASA FIRMS / EONET / GFW RADD)
  const [satelliteAlerts, setSatelliteAlerts] = useState<SatelliteAlert[]>([]);
  const [isSyncingSatellite, setIsSyncingSatellite] = useState(false);

  const loadSatelliteAlerts = useCallback(async () => {
    try {
      const resp = await fetch('/api/satellite/alerts?limit=60', { cache: 'no-store' });
      if (!resp.ok) return;
      const data = await resp.json();
      if (Array.isArray(data?.alerts)) {
        setSatelliteAlerts(data.alerts);
      }
    } catch {
      // Ignore network errors
    }
  }, []);

  const handleSyncSatellite = useCallback(async () => {
    if (isSyncingSatellite) return;
    setIsSyncingSatellite(true);
    try {
      await fetch('/api/satellite/alerts', { method: 'POST' });
      await loadSatelliteAlerts();
    } catch {
      // Ignore
    } finally {
      setIsSyncingSatellite(false);
    }
  }, [isSyncingSatellite, loadSatelliteAlerts]);

  useEffect(() => {
    loadSatelliteAlerts();
  }, [loadSatelliteAlerts]);

  // Filter logic (toleran typo + multi-kata)
  const filteredReports = useMemo(() => {
    return allReports.filter(rep => {
      if (searchQuery.trim()) {
        const res = fuzzyMatchFields(searchQuery, [
          rep.report_code,
          rep.title,
          rep.location,
          rep.region,
          rep.category,
        ]);
        if (!res.matched) return false;
      }
      if (selectedCategory !== 'all') {
        const catA = (rep.category === 'lahan' ? 'hutan' : rep.category);
        const catB = (selectedCategory === 'lahan' ? 'hutan' : selectedCategory);
        if (catA !== catB) return false;
      }
      if (selectedStatus !== 'all' && rep.status !== selectedStatus) return false;
      if (selectedRegion !== 'all' && !matchRegion(rep.region, selectedRegion)) return false;
      return true;
    });
  }, [allReports, searchQuery, selectedCategory, selectedStatus, selectedRegion]);

  const [placeSuggestions, setPlaceSuggestions] = useState<MapSearchPlace[]>([]);
  const [activeSearchPlace, setActiveSearchPlace] = useState<MapSearchPlace | null>(null);
  const [showPlaceDropdown, setShowPlaceDropdown] = useState(false);
  const [recentMapSearches, setRecentMapSearches] = useState<string[]>([]);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setRecentMapSearches(getRecentSearches('peta'));
  }, []);

  useEffect(() => {
    const handleOutside = (e: Event) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowPlaceDropdown(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('focusin', handleOutside, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('focusin', handleOutside, true);
    };
  }, []);

  const mapDidYouMean = useMemo(() => {
    const q = searchQuery.trim();
    if (q.length < 4) return null;
    return getDidYouMean(q, allReports.map((r) => r.region));
  }, [searchQuery, allReports]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setPlaceSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const hasRegionHint = /bangka|belitung|pangkalpinang|pangkal pinang/i.test(q);
        const queryStr = hasRegionHint ? q : `${q}, Bangka Belitung`;
        const resp = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(queryStr)}&format=jsonv2&addressdetails=1&polygon_geojson=1&countrycodes=id&viewbox=105.0,-1.3,109.0,-3.6&bounded=1&limit=5`,
          { headers: { 'Accept-Language': 'id' } }
        );
        if (!resp.ok) return;
        const raw = await resp.json();
        if (!Array.isArray(raw)) return;
        const isExplicitStreet = /\b(jl\.?|jalan|gg\.?|gang|rt\.?|rw\.?|no\.?|nomor|km\.?)\b/i.test(q);
        const areaTypes = new Set([
          'administrative', 'city', 'town', 'village', 'suburb', 'municipality',
          'county', 'state', 'island', 'archipelago', 'hamlet', 'quarter', 'neighbourhood', 'district', 'regency'
        ]);
        const mapped: MapSearchPlace[] = [];
        for (const item of raw) {
          const lat = parseFloat(item.lat);
          const lng = parseFloat(item.lon);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          const gj = item.geojson;
          const hasPoly = gj && (gj.type === 'Polygon' || gj.type === 'MultiPolygon');
          const cat = String(item.category || item.class || '').toLowerCase();
          const typ = String(item.type || '').toLowerCase();
          const isArea = !isExplicitStreet && hasPoly && (cat === 'boundary' || cat === 'place' || areaTypes.has(typ));
          const bb = Array.isArray(item.boundingbox) && item.boundingbox.length >= 4
            ? ([[parseFloat(item.boundingbox[2]), parseFloat(item.boundingbox[0])], [parseFloat(item.boundingbox[3]), parseFloat(item.boundingbox[1])]] as [[number, number], [number, number]])
            : null;
          mapped.push({
            name: String(item.name || String(item.display_name || '').split(',')[0] || q),
            displayName: String(item.display_name || '').replace(/,?\s*Indonesia$/i, '').trim(),
            lat,
            lng,
            isArea,
            geojson: isArea ? gj : null,
            bounds: bb,
          });
        }
        setPlaceSuggestions(mapped);
      } catch {
        // Ignore network errors
      }
    }, 420);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectReport = useCallback((rep: Report | null) => {
    setSelectedReport(rep);
    setIsRouteMode(false);
    if (!rep) setRouteMetrics(null);
  }, []);

  return (
    <div className="relative w-full h-[calc(100dvh-100px)] sm:h-[calc(100dvh-116px)] lg:h-[calc(100dvh-128px)] min-h-[520px] rounded-card overflow-hidden border border-surface-border shadow-subtle flex flex-col">
      
      {/* Top Floating Control Bar */}
      <div className="absolute top-2.5 left-2.5 right-2.5 sm:top-4 sm:left-4 sm:right-4 z-20 flex flex-wrap items-center gap-2 sm:gap-2.5 bg-white/95 p-2.5 sm:p-3 rounded-card border border-surface-border shadow-card">
        
        {/* Search Wilayah (Polygon) & Alamat/Tiket */}
        <div ref={searchBoxRef} className="relative flex-1 min-w-[180px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0076F8] pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => setShowPlaceDropdown(true)}
            onClick={() => setShowPlaceDropdown(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setShowPlaceDropdown(false);
                searchInputRef.current?.blur();
              }
              if (e.key === 'Enter' && searchQuery.trim().length >= 2) {
                setRecentMapSearches(addRecentSearch('peta', searchQuery.trim()));
                setShowPlaceDropdown(false);
                searchInputRef.current?.blur();
              }
            }}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowPlaceDropdown(true);
              if (!e.target.value.trim()) setActiveSearchPlace(null);
            }}
            placeholder="Cari wilayah, jalan, atau kode JGB-..."
            className="w-full h-9 pl-9 pr-8 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:border-[#0076F8]"
          />
          {(searchQuery || activeSearchPlace) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveSearchPlace(null);
                setPlaceSuggestions([]);
                setShowPlaceDropdown(false);
                searchInputRef.current?.blur();
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#0076F8] hover:opacity-75 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
          {showPlaceDropdown && (
            <div className="absolute left-0 right-0 top-11 z-40 bg-white rounded-2xl shadow-dropdown border border-surface-border overflow-hidden max-h-80 overflow-y-auto">
              {/* Kosong tetap berguna: Terakhir Dicari + Wilayah Populer */}
              {searchQuery.trim().length < 2 ? (
                <div className="p-2.5 space-y-2.5">
                  {recentMapSearches.length > 0 && (
                    <div>
                      <div className="px-1.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                        Terakhir Dicari
                      </div>
                      {recentMapSearches.map((term) => (
                        <div
                          key={term}
                          onClick={() => {
                            setSearchQuery(term);
                            setShowPlaceDropdown(true);
                          }}
                          className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-ink-primary"
                        >
                          <span className="flex items-center gap-2 font-medium truncate">
                            <Clock size={13} className="text-[#0076F8] shrink-0" />
                            <span className="truncate">{term}</span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRecentMapSearches(removeRecentSearch('peta', term));
                            }}
                            className="p-0.5 text-slate-400 hover:text-[#0076F8]"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div>
                    <div className="px-1.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                      Wilayah &amp; Topik Populer
                    </div>
                    <div className="flex flex-wrap gap-1.5 px-1">
                      {POPULAR_SEARCHES_BY_SCOPE.peta.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => {
                            setSearchQuery(chip);
                            setRecentMapSearches(addRecentSearch('peta', chip));
                            setShowPlaceDropdown(true);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF4FF] hover:bg-blue-100 text-[#0076F8] text-[11px] font-semibold"
                        >
                          <Search size={11} />
                          <span>{chip}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {mapDidYouMean && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery(mapDidYouMean);
                        setRecentMapSearches(addRecentSearch('peta', mapDidYouMean));
                      }}
                      className="w-full px-3 py-2 bg-[#EAF4FF]/70 hover:bg-[#EAF4FF] border-b border-blue-100 flex items-center gap-2 text-left text-xs"
                    >
                      <Sparkles size={13} className="text-[#0076F8] shrink-0" />
                      <span className="text-ink-secondary">
                        Maksud kamu:{' '}
                        <strong className="text-[#0076F8] font-bold underline decoration-blue-300">
                          {mapDidYouMean}
                        </strong>
                        ?
                      </span>
                    </button>
                  )}

                  {/* Grup 1: Wilayah & Lokasi */}
                  {placeSuggestions.length > 0 && (
                    <div>
                      <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted bg-slate-50/70">
                        Wilayah &amp; Lokasi
                      </div>
                      {placeSuggestions.map((p, idx) => (
                        <button
                          key={`${p.name}-${idx}`}
                          type="button"
                          onClick={() => {
                            setActiveSearchPlace(p);
                            setSearchQuery(p.name);
                            setRecentMapSearches(addRecentSearch('peta', p.name));
                            setShowPlaceDropdown(false);
                            setSelectedReport(null);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-blue-50/70 flex items-center gap-2.5 border-b border-slate-100 cursor-pointer"
                        >
                          <span className="w-7 h-7 rounded-lg bg-[#EAF4FF] text-[#0076F8] flex items-center justify-center shrink-0">
                            {p.isArea ? <MapIcon size={14} /> : <MapPin size={14} />}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ink-primary truncate">
                              {splitHighlightSegments(p.name, searchQuery).map((s, si) =>
                                s.match ? (
                                  <strong key={si} className="font-extrabold text-[#0076F8]">{s.text}</strong>
                                ) : (
                                  <span key={si}>{s.text}</span>
                                )
                              )}
                            </div>
                            <div className="text-[10.5px] text-ink-secondary truncate">
                              {p.isArea ? 'Batas Wilayah' : 'Titik Lokasi'} • {p.displayName}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Grup 2: Laporan Warga */}
                  {filteredReports.length > 0 && (
                    <div>
                      <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted bg-slate-50/70">
                        Laporan Warga ({filteredReports.length})
                      </div>
                      {filteredReports.slice(0, 4).map((rep) => (
                        <button
                          key={rep.id}
                          type="button"
                          onClick={() => {
                            setSelectedReport(rep);
                            setActiveSearchPlace(null);
                            setRecentMapSearches(addRecentSearch('peta', rep.report_code));
                            setShowPlaceDropdown(false);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-blue-50/70 flex items-center gap-2.5 border-b border-slate-100 last:border-b-0 cursor-pointer"
                        >
                          <span className="w-7 h-7 rounded-lg bg-[#EAF4FF] text-[#0076F8] flex items-center justify-center shrink-0">
                            <FileText size={14} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-ink-primary truncate">
                              {splitHighlightSegments(rep.title, searchQuery).map((s, si) =>
                                s.match ? (
                                  <strong key={si} className="font-extrabold text-[#0076F8]">{s.text}</strong>
                                ) : (
                                  <span key={si}>{s.text}</span>
                                )
                              )}
                            </div>
                            <div className="text-[10.5px] text-ink-secondary truncate">
                              {rep.report_code} • {rep.location}
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Zero Result Helpful Fallback */}
                  {placeSuggestions.length === 0 && filteredReports.length === 0 && (
                    <div className="p-3.5 text-center space-y-2">
                      <p className="text-xs text-ink-secondary">
                        Belum ada lokasi/laporan cocok. Coba wilayah ini:
                      </p>
                      <div className="flex flex-wrap justify-center gap-1.5">
                        {POPULAR_SEARCHES_BY_SCOPE.peta.slice(0, 4).map((alt) => (
                          <button
                            key={alt}
                            type="button"
                            onClick={() => {
                              setSearchQuery(alt);
                              setRecentMapSearches(addRecentSearch('peta', alt));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF4FF] text-[#0076F8] text-[11px] font-semibold"
                          >
                            <Search size={11} />
                            <span>{alt}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Filters (Kategori disembunyikan saat mode Rute aktif agar fokus ke rute) */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full py-0.5 sm:py-0 sm:flex-wrap">
          {!isRouteMode && (
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-9 px-2.5 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:border-[#0076F8] cursor-pointer shrink-0"
            >
              <option value="all">Semua Kategori</option>
              {Object.entries(CATEGORY_CONFIG)
                .filter(([k]) => k !== 'lahan')
                .map(([k, cfg]) => (
                  <option key={k} value={k}>{cfg.label}</option>
                ))}
            </select>
          )}

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-9 px-2.5 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:border-[#0076F8] cursor-pointer shrink-0"
          >
            <option value="all">Semua Status</option>
            <option value="belum_ditangani">Menunggu</option>
            <option value="sedang_ditangani">Diproses</option>
            <option value="sudah_ditangani">Selesai</option>
          </select>

          <select
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className="h-9 px-2.5 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:border-[#0076F8] cursor-pointer shrink-0"
          >
            <option value="all">7 Wilayah Babel</option>
            {REGIONS.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>

          {/* Quick Trigger Button for Legenda */}
          <button
            type="button"
            onClick={() => setShowLegendModal(true)}
            className="h-9 px-2.5 sm:px-3 rounded-btn bg-primary/10 hover:bg-primary/20 text-primary text-xs font-bold flex items-center gap-1.5 transition-colors border border-primary/20 whitespace-nowrap shrink-0"
          >
            <Info size={14} />
            <span className="hidden sm:inline">Legenda Peta</span>
            <span className="sm:hidden">Legenda</span>
          </button>
        </div>

        {/* Summary Count Badge */}
        <div className="hidden xl:flex items-center gap-2 pl-3 border-l border-surface-border text-xs font-semibold text-ink-secondary">
          <span className="font-bold text-primary tabular-nums">{filteredReports.length}</span> Titik Terpantau
        </div>
      </div>

      {/* Main Interactive Map */}
      <div className="flex-1 w-full h-full">
        <FullMap 
          reports={filteredReports} 
          selectedReport={selectedReport} 
          isRouteMode={isRouteMode}
          vehicleMode={vehicleMode}
          onRouteMetricsChange={setRouteMetrics}
          onSelectReport={handleSelectReport}
          searchPlace={activeSearchPlace}
          satelliteAlerts={satelliteAlerts}
          isSyncingSatellite={isSyncingSatellite}
          onSyncSatellite={handleSyncSatellite}
        />
      </div>

      {/* Slide-in Detail / Route Panel (Bottom Sheet di Mobile, Side Panel di Desktop/Tablet) */}
      {selectedReport && (
        <div className="absolute inset-x-2.5 bottom-2.5 max-h-[60%] md:inset-x-auto md:top-[84px] md:right-4 md:bottom-4 md:max-h-none md:w-80 lg:w-96 z-30 bg-white rounded-card border border-surface-border shadow-dropdown p-4 sm:p-5 flex flex-col justify-between overflow-y-auto animate-slideInRight">
          {isRouteMode ? (
            <div className="flex flex-col h-full justify-between">
              <div>
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-surface-border">
                  <button
                    type="button"
                    onClick={() => setIsRouteMode(false)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-secondary hover:text-primary"
                  >
                    <ArrowLeft size={15} />
                    <span>Kembali ke Detail</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsRouteMode(false);
                      setSelectedReport(null);
                      setRouteMetrics(null);
                    }}
                    className="p-1 rounded-md text-ink-secondary hover:text-ink-primary hover:bg-slate-100"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="mb-4">
                  <span className="font-mono text-[11px] font-bold text-primary bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    {selectedReport.report_code}
                  </span>
                  <h3 className="text-base font-extrabold text-ink-primary mt-2">
                    {routeMetrics
                      ? `${routeMetrics.distanceKm.toFixed(1)} km · ${
                          vehicleMode === 'motor'
                            ? routeMetrics.motorMinutes
                            : routeMetrics.carMinutes
                        } menit`
                      : 'Mengkalibrasi rute...'}
                  </h3>
                  <p className="text-xs text-ink-secondary mt-1 line-clamp-2">
                    Menuju {selectedReport.title}
                  </p>
                </div>

                {/* Pilihan Kendaraan: Motor / Mobil */}
                <div className="grid grid-cols-2 gap-2.5 mb-4">
                  <button
                    type="button"
                    onClick={() => setVehicleMode('motor')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                      vehicleMode === 'motor'
                        ? 'bg-blue-50 border-primary text-primary shadow-sm'
                        : 'bg-slate-50 border-surface-border text-ink-secondary hover:bg-white'
                    }`}
                  >
                    <Bike size={18} />
                    <div>
                      <div className="text-xs font-bold">Motor</div>
                      <div className="text-[11px]">
                        {routeMetrics ? `${routeMetrics.motorMinutes} mnt` : '—'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVehicleMode('mobil')}
                    className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                      vehicleMode === 'mobil'
                        ? 'bg-blue-50 border-primary text-primary shadow-sm'
                        : 'bg-slate-50 border-surface-border text-ink-secondary hover:bg-white'
                    }`}
                  >
                    <Car size={18} />
                    <div>
                      <div className="text-xs font-bold">Mobil</div>
                      <div className="text-[11px]">
                        {routeMetrics ? `${routeMetrics.carMinutes} mnt` : '—'}
                      </div>
                    </div>
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-surface-border text-xs space-y-1.5">
                  <div className="flex items-start gap-2">
                    <MapPin size={14} className="text-red-500 shrink-0 mt-0.5" />
                    <span className="text-ink-primary">{selectedReport.region} — {selectedReport.location}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-surface-border space-y-2">
                <Link
                  href={`/laporan/${selectedReport.id}`}
                  className="w-full h-10 rounded-btn btn-primary-gradient text-xs font-bold shadow-sm flex items-center justify-center gap-1.5"
                >
                  <span>Buka Detail &amp; Tindak Lanjut</span>
                  <ChevronRight size={14} />
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div>
                {/* Panel Header */}
                <div className="flex items-start justify-between pb-3 mb-3 border-b border-surface-border">
                  <div>
                    <span className="font-mono text-xs font-bold text-primary tabular-nums">
                      {selectedReport.report_code}
                    </span>
                    <div className="flex items-center gap-1.5 mt-1">
                      <StatusBadge status={selectedReport.status} size="sm" />
                      <CategoryBadge category={selectedReport.category} size="sm" />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedReport(null)}
                    className="p-1 rounded-md text-ink-secondary hover:text-ink-primary hover:bg-slate-100"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Photo Thumbnail */}
                <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-surface-border mb-3 bg-slate-900">
                  <img 
                    src={getSafeImageUrl(selectedReport.photo_url, '/assets/placeholder.svg')} 
                    alt="" 
                    className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).src = '/assets/placeholder.svg'; }}
                  />
                </div>

                {/* Title & Description */}
                <h3 className="text-sm font-bold text-ink-primary mb-1 leading-snug">
                  {selectedReport.title}
                </h3>
                <p className="text-xs text-ink-secondary leading-relaxed mb-3">
                  {selectedReport.description}
                </p>

                {/* Location & Reporter */}
                <div className="space-y-2 text-xs bg-slate-50 p-3 rounded-lg border border-surface-border mb-4">
                  <div className="flex items-start gap-2">
                    <MapPin size={14} className="text-red-500 shrink-0 mt-0.5" />
                    <span className="text-ink-primary">{selectedReport.region} — {selectedReport.location}</span>
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    Pelapor: <b className="text-ink-primary">{selectedReport.is_anonymous ? 'Warga Babel (Anonim)' : selectedReport.reporter_name}</b>
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    Tanggal: {new Date(selectedReport.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                  </div>
                </div>
              </div>

              {/* Action Buttons: Rute & Detail */}
              <div className="pt-3 border-t border-surface-border space-y-2">
                <button
                  type="button"
                  onClick={() => setIsRouteMode(true)}
                  className="w-full h-10 rounded-btn bg-blue-50 hover:bg-blue-100 text-primary border border-blue-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Navigation size={14} />
                  <span>Rute ke Lokasi</span>
                </button>
                <Link
                  href={`/laporan/${selectedReport.id}`}
                  className="w-full h-10 rounded-btn btn-primary-gradient text-xs font-bold shadow-sm flex items-center justify-center gap-1.5"
                >
                  <span>Buka Detail &amp; Tindak Lanjut</span>
                  <ChevronRight size={14} />
                </Link>
              </div>
            </>
          )}
        </div>
      )}

      {/* MODAL: INFORMASI & LEGENDA PETA (Sesuai Aplikasi Mobile _showMapLegendModal) */}
      {showLegendModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[85vh] bg-white rounded-3xl border border-surface-border shadow-2xl flex flex-col overflow-hidden animate-scaleIn">
            
            {/* Header Sticky */}
            <div className="px-6 pt-4 pb-3 border-b border-surface-border bg-white flex flex-col items-center relative">
              {/* Drag Handle Bar ala Mobile */}
              <div className="w-11 h-1.5 rounded-full bg-slate-300 mb-3" />
              
              <div className="w-full flex items-center justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-ink-primary">
                    Informasi &amp; Legenda Peta
                  </h3>
                  <p className="text-[11px] text-ink-muted mt-0.5">
                    Standar Resmi Simbol Marker Spasial DLH Babel
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLegendModal(false)}
                  className="w-8 h-8 rounded-full bg-[#EAF4FF] hover:bg-blue-100 flex items-center justify-center text-[#0076F8] transition-colors"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-6">
              
              {/* Bagian 1: Kategori Marker Kerusakan */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
                  <span>Kategori Marker Kerusakan (Aturan Resmi)</span>
                  <span className="h-px flex-1 bg-slate-200" />
                </h4>

                <div className="space-y-2.5">
                  {LEGEND_CATEGORIES.map(cat => (
                    <div 
                      key={cat.key}
                      className="p-3 rounded-2xl bg-[#F8FAFC] flex items-center gap-3.5"
                    >
                      {/* Teardrop GPS Pin Preview — 1:1 identik dengan _PinPainter di APK (highlight dalam putih 0.22) */}
                      <div className="relative w-9 h-11 shrink-0 flex items-center justify-center">
                        <svg width="36" height="44" viewBox="-2 -2 38 46" fill="none" xmlns="http://www.w3.org/2000/svg" className="block drop-shadow-sm">
                          <path 
                            d="M17 42 C30.6 27.3 34 18.9 34 14.7 A17 17 0 1 0 0 14.7 C0 18.9 3.4 27.3 17 42 Z" 
                            fill={cat.color} 
                            stroke="#FFFFFF" 
                            strokeWidth="2.0" 
                            strokeLinejoin="round"
                          />
                          <circle cx="17" cy="14.7" r="11.8" fill="rgba(255,255,255,0.22)"/>
                        </svg>
                        {cat.key === 'sampah' ? (
                          <Trash2
                            size={15}
                            color="#FFFFFF"
                            className="absolute top-[8px] left-1/2 -translate-x-1/2 pointer-events-none"
                          />
                        ) : (
                          <MaterialIcon
                            name={cat.glyph}
                            size={15}
                            color="#FFFFFF"
                            filled={Boolean((cat as { filled?: boolean }).filled)}
                            style={{
                              fontVariationSettings: `'FILL' ${(cat as { filled?: boolean }).filled ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' 24`,
                            }}
                            className="absolute top-[8px] left-1/2 -translate-x-1/2 pointer-events-none"
                          />
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-bold text-ink-primary">
                            {cat.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-secondary leading-relaxed">
                          {cat.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bagian 2: Status Penanganan Laporan */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
                  <span>Status Penanganan Laporan</span>
                  <span className="h-px flex-1 bg-slate-200" />
                </h4>

                <div className="space-y-2.5">
                  {LEGEND_STATUSES.map(st => (
                    <div 
                      key={st.title}
                      className="p-3 rounded-2xl bg-[#F8FAFC] flex items-center gap-3.5"
                    >
                      <div 
                        className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center"
                        style={{ backgroundColor: st.bg, color: st.color }}
                      >
                        <st.Icon size={19} filled={st.filled} />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-xs font-bold text-ink-primary">
                            {st.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-secondary leading-relaxed">
                          {st.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bagian 3: Zonasi Kawasan Resmi KLHK & Sensor Satelit */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-2">
                  <span>Zonasi Kawasan Resmi (KLHK) &amp; Sensor Satelit</span>
                  <span className="h-px flex-1 bg-slate-200" />
                </h4>

                <div className="space-y-2.5">
                  {Object.entries(BABEL_ZONE_STYLES).map(([key, st]) => (
                    <div
                      key={key}
                      className="p-3 rounded-2xl bg-[#F8FAFC] flex items-center gap-3.5"
                    >
                      <div
                        className="w-10 h-10 rounded-xl shrink-0 border-2 border-dashed flex items-center justify-center"
                        style={{
                          backgroundColor: `${st.color}28`,
                          borderColor: st.color,
                        }}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={{ backgroundColor: st.color }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-ink-primary mb-0.5">
                          {st.label}
                        </div>
                        <p className="text-[11px] text-ink-secondary leading-relaxed">
                          {st.description} <span className="text-ink-muted">({st.legalBasis})</span>
                        </p>
                      </div>
                    </div>
                  ))}

                  <div className="p-3 rounded-2xl bg-[#FFF7ED] flex items-center gap-3.5">
                    <div className="w-10 h-10 rounded-xl shrink-0 bg-gradient-to-br from-[#F97316] to-[#DC2626] text-white flex items-center justify-center font-bold text-xs shadow-sm">
                      SAT
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-ink-primary mb-0.5">
                        Sensor Satelit Live (NASA FIRMS/EONET, GFW RADD &amp; MODIS NDVI)
                      </div>
                      <p className="text-[11px] text-ink-secondary leading-relaxed">
                        Overlay radar deforestasi ESA Sentinel-1 (pink), indeks vegetasi hijau NASA MODIS NDVI, serta titik panas/anomali otomatis yang langsung mengirim notifikasi ke Admin DLH.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* Footer */}
            <div className="px-6 py-3 border-t border-surface-border bg-slate-50 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setShowLegendModal(false)}
                className="px-5 py-2 rounded-btn bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-all shadow-sm"
              >
                Tutup Legenda
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
