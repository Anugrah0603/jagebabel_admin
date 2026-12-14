'use client';

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { 
  Search, 
  MapPin, 
  X, 
  ChevronRight, 
  Info,
  RotateCcw,
  Wrench,
  CheckCircle2,
  AlertCircle,
  Navigation,
  Car,
  Bike,
  ArrowLeft,
  Map as MapIcon
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { REGIONS, CATEGORY_CONFIG, STATUS_CONFIG, CATEGORY_ICON_PATHS, matchRegion, getSafeImageUrl } from '@/lib/constants';
import { CategoryKey, Report } from '@/types';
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

// Official 9 Categories aligned with Mobile App _showMapLegendModal
const LEGEND_CATEGORIES = [
  {
    key: 'sampah',
    title: 'Sampah (Orange)',
    color: '#EA8A24',
    bg: '#FFF7ED',
    desc: 'Timbunan sampah liar, plastik pesisir, dan TPS tidak terkelola.',
    iconPath: CATEGORY_ICON_PATHS.sampah
  },
  {
    key: 'limbah',
    title: 'Limbah (Amber)',
    color: '#9A3412',
    bg: '#FFEDD5',
    desc: 'Pembuangan limbah B3 industri, tumpahan oli, dan zat berbahaya.',
    iconPath: CATEGORY_ICON_PATHS.limbah
  },
  {
    key: 'air',
    title: 'Pencemaran Air (Biru)',
    color: '#0284C7',
    bg: '#F0F9FF',
    desc: 'Limbah kolong tambang timah, pencemaran sungai, dan abrasi laut.',
    iconPath: CATEGORY_ICON_PATHS.air
  },
  {
    key: 'udara',
    title: 'Pencemaran Udara (Teal)',
    color: '#0D9488',
    bg: '#F0FDFA',
    desc: 'Asap pembakaran gambut liar, debu cerobong peleburan, dan polusi udara.',
    iconPath: CATEGORY_ICON_PATHS.udara
  },
  {
    key: 'hutan',
    title: 'Kerusakan Hutan & Lahan (Hijau)',
    color: '#16A34A',
    bg: '#DCFCE7',
    desc: 'Pembalakan liar, perambahan hutan lindung, dan deforestasi.',
    iconPath: CATEGORY_ICON_PATHS.hutan
  },
  {
    key: 'ekosistem',
    title: 'Kerusakan Ekosistem (Cyan)',
    color: '#0891B2',
    bg: '#CFFAFE',
    desc: 'Kerusakan terumbu karang, abrasi ekosistem mangrove, dan habitat pesisir.',
    iconPath: CATEGORY_ICON_PATHS.ekosistem
  },
  {
    key: 'tambang',
    title: 'Tambang & Pascatambang (Bronze)',
    color: '#C2410C',
    bg: '#FFEDD5',
    desc: 'Galian tambang timah ilegal (TI sebar) dan kolong eks tambang terbengkalai.',
    iconPath: CATEGORY_ICON_PATHS.tambang
  },
  {
    key: 'drainase',
    title: 'Genangan & Drainase (Indigo)',
    color: '#4F46E5',
    bg: '#EEF2FF',
    desc: 'Saluran air tersumbat, genangan banjir rob, dan luapan drainase pemukiman.',
    iconPath: CATEGORY_ICON_PATHS.drainase
  },
  {
    key: 'lainnya',
    title: 'Lainnya (Slate)',
    color: '#64748B',
    bg: '#F1F5F9',
    desc: 'Laporan kerusakan lingkungan lainnya yang memerlukan tinjauan verifikator.',
    iconPath: CATEGORY_ICON_PATHS.lainnya
  }
];

// Official 3 Statuses aligned with Mobile App _showMapLegendModal
const LEGEND_STATUSES = [
  {
    title: 'Menunggu (Dalam Verifikasi)',
    color: '#0369A1',
    bg: '#E0F2FE',
    border: '#BAE6FD',
    desc: 'Tahap verifikasi awal citra satelit dan filter kecerdasan AI.',
    Icon: Search
  },
  {
    title: 'Diproses (Sedang Ditangani)',
    color: '#B45309',
    bg: '#FEF3C7',
    border: '#FDE68A',
    desc: 'Investigasi lapangan tim verifikator atau tindakan armada kebersihan.',
    Icon: Wrench
  },
  {
    title: 'Dipulihkan (Selesai Ditangani)',
    color: '#15803D',
    bg: '#DCFCE7',
    border: '#BBF7D0',
    desc: 'Kerusakan telah dituntaskan dengan dokumentasi After terbit.',
    Icon: CheckCircle2
  }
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

  // Filter logic
  const filteredReports = useMemo(() => {
    return allReports.filter(rep => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCode = rep.report_code.toLowerCase().includes(q);
        const matchTitle = rep.title.toLowerCase().includes(q);
        const matchLoc = rep.location.toLowerCase().includes(q);
        if (!matchCode && !matchTitle && !matchLoc) return false;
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

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedStatus('all');
    setSelectedRegion('all');
    setSelectedReport(null);
    setIsRouteMode(false);
    setRouteMetrics(null);
    setActiveSearchPlace(null);
    setPlaceSuggestions([]);
    setShowPlaceDropdown(false);
  };

  const handleSelectReport = useCallback((rep: Report | null) => {
    setSelectedReport(rep);
    setIsRouteMode(false);
    if (!rep) setRouteMetrics(null);
  }, []);

  return (
    <div className="relative w-full h-[calc(100dvh-100px)] sm:h-[calc(100dvh-116px)] lg:h-[calc(100dvh-128px)] min-h-[520px] rounded-card overflow-hidden border border-surface-border shadow-subtle flex flex-col">
      
      {/* Top Floating Control Bar */}
      <div className="absolute top-2.5 left-2.5 right-2.5 sm:top-4 sm:left-4 sm:right-4 z-20 flex flex-wrap items-center justify-between gap-2 sm:gap-3 bg-white/95 p-2.5 sm:p-3 rounded-card border border-surface-border shadow-card">
        
        {/* Search Wilayah (Polygon) & Alamat/Tiket */}
        <div className="relative flex-1 min-w-[160px] sm:min-w-[210px] max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setShowPlaceDropdown(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowPlaceDropdown(true);
              if (!e.target.value.trim()) setActiveSearchPlace(null);
            }}
            placeholder="Cari wilayah, jalan, atau kode JGB-..."
            className="w-full h-9 pl-9 pr-8 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
          />
          {(searchQuery || activeSearchPlace) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveSearchPlace(null);
                setPlaceSuggestions([]);
                setShowPlaceDropdown(false);
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
          {showPlaceDropdown && placeSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-11 z-40 bg-white rounded-xl shadow-dropdown border border-surface-border overflow-hidden max-h-64 overflow-y-auto">
              {placeSuggestions.map((p, idx) => (
                <button
                  key={`${p.name}-${idx}`}
                  type="button"
                  onClick={() => {
                    setActiveSearchPlace(p);
                    setSearchQuery(p.name);
                    setShowPlaceDropdown(false);
                    setSelectedReport(null);
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-blue-50/70 flex items-center gap-2.5 border-b border-slate-100 last:border-b-0 cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-lg bg-[#EAF4FF] text-[#0076F8] flex items-center justify-center shrink-0">
                    {p.isArea ? <MapIcon size={14} /> : <MapPin size={14} />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-ink-primary truncate">{p.name}</div>
                    <div className="text-[10.5px] text-ink-secondary truncate">
                      {p.isArea ? 'Batas Wilayah' : 'Titik Lokasi'} • {p.displayName}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Filters (Kategori disembunyikan saat mode Rute aktif agar fokus ke rute) */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full pb-0.5 sm:pb-0 sm:flex-wrap">
          {!isRouteMode && (
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-9 px-2.5 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer shrink-0"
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
            className="h-9 px-2.5 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer shrink-0"
          >
            <option value="all">Semua Status</option>
            <option value="belum_ditangani">Menunggu</option>
            <option value="sedang_ditangani">Diproses</option>
            <option value="sudah_ditangani">Selesai</option>
          </select>

          <select
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className="h-9 px-2.5 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer shrink-0"
          >
            <option value="all">7 Wilayah Babel</option>
            {REGIONS.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>

          {(searchQuery || selectedCategory !== 'all' || selectedStatus !== 'all' || selectedRegion !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="p-2 rounded-btn bg-slate-100 hover:bg-slate-200 text-ink-secondary shrink-0"
              title="Reset Filter"
            >
              <RotateCcw size={14} />
            </button>
          )}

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
                    src={getSafeImageUrl(selectedReport.photo_url, '/assets/laporan_foto_1.png')} 
                    alt="" 
                    className="w-full h-full object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).src = '/assets/laporan_foto_1.png'; }}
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
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-ink-secondary transition-colors"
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

                <div className="space-y-2">
                  {LEGEND_CATEGORIES.map(cat => (
                    <div 
                      key={cat.key}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-3.5 hover:bg-white hover:shadow-subtle transition-all"
                    >
                      {/* Teardrop GPS Pin Preview */}
                      <div className="w-8 h-10 shrink-0 flex items-center justify-center pt-0.5">
                        <svg width="28" height="36" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path 
                            d="M17 43 C 17 43 32 26 32 16 C 32 7.7 25.3 1 17 1 C 8.7 1 2 7.7 2 16 C 2 26 17 43 17 43 Z" 
                            fill={cat.color} 
                            stroke="#FFFFFF" 
                            strokeWidth="1.8" 
                            strokeLinejoin="round"
                          />
                          <circle cx="17" cy="16" r="10.5" fill="rgba(0,0,0,0.2)"/>
                          <g 
                            transform="translate(9, 8) scale(0.666)" 
                            stroke="#FFFFFF" 
                            fill="none" 
                            strokeWidth="2.2" 
                            strokeLinecap="round" 
                            strokeLinejoin="round" 
                            dangerouslySetInnerHTML={{ __html: cat.iconPath }}
                          />
                        </svg>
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

                <div className="space-y-2">
                  {LEGEND_STATUSES.map(st => (
                    <div 
                      key={st.title}
                      className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-start gap-3.5 hover:bg-white hover:shadow-subtle transition-all"
                    >
                      <div 
                        className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border"
                        style={{ backgroundColor: st.bg, borderColor: st.border, color: st.color }}
                      >
                        <st.Icon size={18} />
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
