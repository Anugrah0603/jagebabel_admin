'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { 
  HeartHandshake, 
  Plus, 
  Wallet, 
  CheckCircle2, 
  Calendar, 
  MapPin, 
  Receipt, 
  Trash2, 
  Edit3, 
  X, 
  Upload, 
  AlertCircle,
  FileText,
  Search,
  RotateCcw,
  TimerOff,
  Building2,
  Clock
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { REGIONS, getSafeImageUrl, normalizeRegion, matchRegion } from '@/lib/constants';
import { getCampaignTimeState, getCurrentAdminSession, canManageCampaign } from '@/lib/donationUtils';
import { DonationCampaign, RegionKey, TransparencyLog } from '@/types';
import { ConfirmDialog } from '@/components/ConfirmDialog';

const CampaignLocationMap = dynamic(
  () => import('@/components/CampaignLocationMap'),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-44 rounded-xl shimmer-fade flex items-center justify-center text-xs text-ink-muted">
        Memuat Peta Lokasi Sasaran...
      </div>
    ),
  }
);

export default function DonasiPage() {
  const store = useAppStore();
  const searchParams = useSearchParams();
  const campaigns = store.getCampaigns();
  const allReports = store.getReports();

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');

  // Create Campaign Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [campTitle, setCampTitle] = useState('');
  const [campTarget, setCampTarget] = useState(35000000);
  const [campDays, setCampDays] = useState(30);
  const [campCategory, setCampCategory] = useState('Mangrove');
  const [campRegion, setCampRegion] = useState<RegionKey>('Kota Pangkalpinang');
  const [campLocation, setCampLocation] = useState('');
  const [campLat, setCampLat] = useState(-2.1528);
  const [campLng, setCampLng] = useState(106.1685);
  const [campDesc, setCampDesc] = useState('');
  const [campCover, setCampCover] = useState('/assets/donasi_foto_1.png');
  const [campReportId, setCampReportId] = useState<string>('');
  const currentAdmin = useMemo(() => getCurrentAdminSession(), []);

  const handleSelectTargetReport = (reportId: string) => {
    setCampReportId(reportId);
    const rep = allReports.find(r => r.id === reportId || r.report_code === reportId);
    if (rep) {
      setCampRegion(normalizeRegion(rep.region));
      setCampLocation(rep.location);
      setCampLat(rep.latitude || -2.1528);
      setCampLng(rep.longitude || 106.1685);
      if (!campTitle.trim()) {
        setCampTitle(`Restorasi: ${rep.title}`);
      }
      if (!campDesc.trim()) {
        setCampDesc(`Program pemulihan lingkungan untuk menindaklanjuti laporan #${rep.report_code} di ${rep.location}. ${rep.description}`);
      }
      if (rep.photo_url) {
        setCampCover(getSafeImageUrl(rep.photo_url, '/assets/donasi_foto_1.png'));
      }
    }
  };

  // Transparency Modal State
  const [activeCampaignForLogs, setActiveCampaignForLogs] = useState<DonationCampaign | null>(null);
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [logDesc, setLogDesc] = useState('');
  const [logAmount, setLogAmount] = useState(5000000);
  const [logProof, setLogProof] = useState('/assets/donasi_foto_1.png');

  // Delete Campaign confirmation
  const [deleteTarget, setDeleteTarget] = useState<DonationCampaign | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  // Check URL query param for report shortcut
  useEffect(() => {
    const repParam = searchParams.get('report_id');
    if (repParam) {
      const rep = allReports.find(r => r.id === repParam || r.report_code === repParam);
      if (rep) {
        setCampReportId(rep.id);
        setCampTitle('Aksi Restorasi: ' + rep.title);
        setCampRegion(normalizeRegion(rep.region));
        setCampLocation(rep.location);
        if (Number.isFinite(Number(rep.latitude)) && Number(rep.latitude) !== 0) {
          setCampLat(Number(rep.latitude));
        }
        if (Number.isFinite(Number(rep.longitude)) && Number(rep.longitude) !== 0) {
          setCampLng(Number(rep.longitude));
        }
        setCampCover(rep.photo_url || '/assets/donasi_foto_1.png');
        setCampDesc(`Program restorasi dan aksi pemulihan lingkungan bersama warga dan relawan menindaklanjuti laporan #${rep.report_code}: "${rep.description}".`);
        setShowCreateModal(true);
      }
    }
  }, [searchParams, allReports]);

  const formatCompactRupiah = (amount: number) => {
    const val = Number(amount || 0);
    if (val >= 1_000_000_000) return `Rp ${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} M`;
    if (val >= 1_000_000) return `Rp ${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')} Jt`;
    if (val >= 1_000) return `Rp ${Math.round(val / 1_000).toLocaleString('id-ID')} Rb`;
    return `Rp ${val.toLocaleString('id-ID')}`;
  };

  // Statistics
  const totalPrograms = campaigns.length;
  const totalCollected = campaigns.reduce((acc, c) => acc + c.collected_amount, 0);
  const activePrograms = campaigns.filter(c => c.status === 'active').length;

  // Filtered Campaigns
  const filteredCampaigns = useMemo(() => {
    return campaigns.filter(c => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = c.title.toLowerCase().includes(q);
        const matchLoc = c.location ? c.location.toLowerCase().includes(q) : false;
        const matchRegion = c.region ? c.region.toLowerCase().includes(q) : false;
        const matchDesc = c.description ? c.description.toLowerCase().includes(q) : false;
        const matchOrg = c.organizer ? c.organizer.toLowerCase().includes(q) : false;
        if (!matchTitle && !matchLoc && !matchRegion && !matchDesc && !matchOrg) return false;
      }
      if (selectedCategory !== 'all') {
        if (!c.category || c.category.toLowerCase() !== selectedCategory.toLowerCase()) return false;
      }
      if (selectedRegion !== 'all') {
        if (!matchRegion(c.region, selectedRegion)) return false;
      }
      return true;
    });
  }, [campaigns, searchQuery, selectedCategory, selectedRegion]);

  const handleCreateCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!campReportId) {
      setToastMsg('Pilih laporan kejadian sasaran donasi terlebih dahulu agar lokasi jelas.');
      setTimeout(() => setToastMsg(''), 3500);
      return;
    }
    const endDateIso = new Date(
      Date.now() + Math.max(1, Number(campDays)) * 24 * 60 * 60 * 1000
    ).toISOString();

    store.addCampaign({
      title: campTitle,
      description: campDesc,
      target_amount: Number(campTarget),
      days_left: Math.max(1, Number(campDays)),
      end_date: endDateIso,
      category: campCategory,
      region: campRegion,
      location: campLocation,
      latitude: campLat,
      longitude: campLng,
      organizer: currentAdmin.name,
      cover_url: campCover,
      status: 'active',
      report_id: campReportId
    });

    setShowCreateModal(false);
    setToastMsg(`Program donasi "${campTitle}" berhasil dipublikasikan atas nama ${currentAdmin.name}!`);
    setTimeout(() => setToastMsg(''), 3500);

    // Reset
    setCampTitle('');
    setCampDesc('');
    setCampReportId('');
    setCampDays(30);
  };

  const handleAddTransparencyLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCampaignForLogs) return;

    store.addTransparencyLog(activeCampaignForLogs.id, {
      date: logDate,
      description: logDesc,
      amount: Number(logAmount),
      proof_url: logProof
    });

    // Refresh active campaign reference from store
    const updated = store.getCampaignById(activeCampaignForLogs.id);
    setActiveCampaignForLogs(updated || null);

    setLogDesc('');
    setToastMsg('Log transparansi penyaluran dana berhasil dicatat!');
    setTimeout(() => setToastMsg(''), 3000);
  };

  const handleDeleteCampaign = () => {
    if (deleteTarget) {
      if (deleteTarget.collected_amount > 0) {
        alert('Program donasi yang telah mengumpulkan dana tidak dapat dihapus, hanya dapat diubah statusnya menjadi Selesai demi transparansi.');
        setDeleteTarget(null);
        return;
      }
      store.deleteCampaign(deleteTarget.id);
      setDeleteTarget(null);
      setToastMsg('Draf program donasi berhasil dihapus.');
      setTimeout(() => setToastMsg(''), 3000);
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-ink-primary">Program Donasi Restorasi Lingkungan</h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Kelola kampanye penggalangan dana konservasi mangrove, terumbu karang, dan remediasi kolong Babel.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCampReportId('');
            setCampTitle('');
            setShowCreateModal(true);
          }}
          className="btn-primary-gradient px-4 py-2.5 rounded-btn text-xs font-bold inline-flex items-center gap-2 shadow-sm self-start sm:self-auto"
        >
          <Plus size={15} />
          <span>Buat Program Donasi</span>
        </button>
      </div>

      {/* Toast Alert */}
      {toastMsg && (
        <div className="p-3 rounded-card bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-primary font-medium animate-fadeIn">
          <CheckCircle2 size={16} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* 3 Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card-civic p-5">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold text-ink-secondary uppercase tracking-wider">Total Program</span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">{totalPrograms}</div>
              <span className="text-[11px] text-ink-muted mt-1 block">Inisiatif restorasi terdaftar</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-primary flex items-center justify-center">
              <HeartHandshake size={20} />
            </div>
          </div>
        </div>

        <div className="card-civic p-5">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold text-primary uppercase tracking-wider">Total Dana Terkumpul</span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">
                {formatCompactRupiah(totalCollected)}
              </div>
              <span className="text-[11px] text-primary font-semibold mt-1 block">Dari donatur publik warga</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center">
              <Wallet size={20} />
            </div>
          </div>
        </div>

        <div className="card-civic p-5">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold text-primary uppercase tracking-wider">Program Aktif</span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">{activePrograms}</div>
              <span className="text-[11px] text-primary font-semibold mt-1 block">Sedang berjalan di lapangan</span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-primary flex items-center justify-center">
              <CheckCircle2 size={20} />
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="card-civic p-3.5 sm:p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0 sm:min-w-[240px] sm:max-w-md w-full">
          <div className="relative w-full">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari program donasi, lokasi, atau restorasi..."
              className="w-full h-9 pl-9 pr-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="h-9 flex-1 sm:flex-none px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
          >
            <option value="all">Semua Kategori</option>
            <option value="Mangrove">Mangrove</option>
            <option value="Pesisir">Pesisir &amp; Laut</option>
            <option value="Terumbu Karang">Terumbu Karang</option>
            <option value="Tambang">Pascatambang</option>
            <option value="Sampah">Sampah &amp; Drainase</option>
          </select>

          <select
            value={selectedRegion}
            onChange={(e) => setSelectedRegion(e.target.value)}
            className="h-9 flex-1 sm:flex-none px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
          >
            <option value="all">Semua Wilayah ({campaigns.length})</option>
            {REGIONS.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>

          {(searchQuery || selectedCategory !== 'all' || selectedRegion !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('all');
                setSelectedRegion('all');
              }}
              className="p-2 rounded-btn bg-slate-100 hover:bg-slate-200 text-ink-secondary transition-colors"
              title="Reset Filter"
            >
              <RotateCcw size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Campaign Cards Grid */}
      {filteredCampaigns.length === 0 ? (
        <div className="card-civic p-12 text-center text-ink-muted">
          <p className="text-sm font-semibold text-ink-primary mb-1">Tidak ada program donasi yang ditemukan</p>
          <p className="text-xs text-ink-secondary">Coba ubah kata kunci pencarian atau reset filter wilayah dan kategori.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCampaigns.map(camp => {
            const pct = Math.min(100, Math.round((camp.collected_amount / Math.max(1, camp.target_amount)) * 100));
            const timeState = getCampaignTimeState(camp);
            return (
              <div 
                key={camp.id} 
                className="card-civic overflow-hidden flex flex-col justify-between hover:shadow-card transition-all duration-200 border border-surface-border bg-white rounded-2xl group"
              >
                
                {/* Fixed-Height Locked Image Container (Klik -> Detail Pratinjau Donasi) */}
                <Link
                  href={`/donasi/${camp.id}`}
                  className="relative block w-full h-48 sm:h-52 bg-slate-900 overflow-hidden shrink-0 cursor-pointer"
                >
                  <img 
                    src={getSafeImageUrl(camp.cover_url, '/assets/donasi_foto_1.png')} 
                    alt={camp.title} 
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                    onError={(e) => { (e.target as HTMLImageElement).src = '/assets/donasi_foto_1.png'; }}
                  />

                  {/* Gradient Overlay halus untuk keterbacaan badge */}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-black/20 pointer-events-none" />

                  {/* Category Tag (Pojok Kiri Atas - Ala Mobile) */}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-md text-[10.5px] font-bold bg-white/95 text-primary shadow-sm border border-slate-100 backdrop-blur-sm">
                      {camp.category || 'Restorasi'}
                    </span>
                  </div>

                  {/* Days Left / Expired Status Badge (Pojok Kanan Atas) */}
                  <div className="absolute top-3 right-3 flex items-center gap-1.5">
                    {timeState.isExpired ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-bold bg-red-600/95 text-white backdrop-blur-sm shadow-sm">
                        <TimerOff size={11} />
                        Sesi Donasi Habis
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-slate-900/80 text-white backdrop-blur-sm shadow-sm">
                        <Clock size={11} />
                        {camp.status === 'active' ? timeState.shortLabel : 'Selesai'}
                      </span>
                    )}
                  </div>

                  {/* Linked Report Badge (Pojok Kiri Bawah) */}
                  {camp.report_id && (
                    <div className="absolute bottom-3 left-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-primary text-white shadow-sm backdrop-blur-sm">
                        Terkait Laporan
                      </span>
                    </div>
                  )}
                </Link>

                {/* Card Body */}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <Link href={`/donasi/${camp.id}`} className="block group/title">
                    {/* Title dengan tinggi terkunci 2 baris */}
                    <h3 className="text-sm font-bold text-ink-primary line-clamp-2 h-10 mb-1.5 leading-snug group-hover:text-primary transition-colors">
                      {camp.title}
                    </h3>
                    
                    {/* Location & Real Organizer */}
                    <div className="space-y-1 mb-4">
                      <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
                        <MapPin size={13} className="text-red-500 shrink-0" />
                        <span className="truncate">{camp.location}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                        <Building2 size={12} className="text-primary shrink-0" />
                        <span className="truncate font-medium">{camp.organizer || 'Dinas Lingkungan Hidup Babel'}</span>
                      </div>
                    </div>
                  </Link>

                  {/* Progress Bar & Target */}
                  <div className="pt-2 border-t border-surface-border/60">
                    <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs mb-1.5">
                      <span className="font-extrabold text-ink-primary text-sm tabular-nums">
                        Rp {camp.collected_amount.toLocaleString('id-ID')}
                      </span>
                      <span className="text-[11px] text-ink-muted tabular-nums">
                        Target: {formatCompactRupiah(camp.target_amount)}
                      </span>
                    </div>
                    
                    {/* Progress Bar Line */}
                    <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden mb-2">
                      <div 
                        className="h-full rounded-full btn-primary-gradient transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-ink-muted">
                      <span className="font-semibold text-primary">{pct}% Tercapai</span>
                      <span>{camp.donor_count || 0} Donatur Terverifikasi</span>
                    </div>

                    {/* Card Action Buttons (RBAC: DLH Kota hanya bisa ubah/hapus miliknya sendiri) */}
                    <div className="pt-4 mt-4 border-t border-surface-border flex items-center gap-2">
                      {canManageCampaign(camp, currentAdmin) ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setActiveCampaignForLogs(camp)}
                            className="flex-1 py-2 px-3 rounded-btn bg-primary-soft hover:bg-blue-100 text-primary text-xs font-bold transition-colors flex items-center justify-center gap-1.5"
                          >
                            <Receipt size={14} />
                            <span>Transparansi ({camp.transparency_logs?.length || 0})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteTarget(camp)}
                            className="p-2 rounded-btn bg-slate-50 hover:bg-red-50 hover:text-red-600 text-ink-secondary transition-colors"
                            title="Hapus Program Donasi"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      ) : (
                        <Link
                          href={`/donasi/${camp.id}`}
                          className="flex-1 py-2 px-3 rounded-btn bg-slate-50 hover:bg-slate-100 text-ink-secondary text-xs font-semibold transition-colors flex items-center justify-center gap-1.5"
                        >
                          <span>Lihat Pratinjau (Hanya Baca)</span>
                        </Link>
                      )}
                    </div>
                  </div>

                </div>

              </div>
            );
          })}
        </div>
      )}

      {/* MODAL 1: Buat Program Donasi Baru */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg bg-white rounded-card shadow-dropdown border border-surface-border overflow-hidden animate-scaleUp">
            
            <div className="p-4 border-b border-surface-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HeartHandshake size={18} className="text-primary" />
                <h3 className="text-sm font-bold text-ink-primary">Buka Program Donasi Restorasi</h3>
              </div>
              <button 
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-md text-ink-secondary hover:text-ink-primary"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateCampaign} className="p-5 space-y-3.5 max-h-[82vh] overflow-y-auto">
              {/* Info Penyelenggara Real dari Akun Admin Login */}
              <div className="p-3 rounded-lg bg-slate-50 border border-surface-border text-xs flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 size={15} className="text-primary shrink-0" />
                  <span className="truncate text-ink-secondary">
                    Penyelenggara: <b className="text-ink-primary">{currentAdmin.name}</b>
                  </span>
                </div>
                <span className="text-[10px] bg-blue-50 text-primary border border-blue-100 px-2 py-0.5 rounded font-bold shrink-0">
                  Akun Admin Aktif
                </span>
              </div>

              {/* WAJIB: Pilih Laporan Kejadian Sasaran Donasi */}
              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  Pilih Laporan Kejadian Sasaran Donasi <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={campReportId}
                  onChange={(e) => handleSelectTargetReport(e.target.value)}
                  className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
                >
                  <option value="">-- Pilih kejadian laporan warga yang menjadi sasaran --</option>
                  {allReports.map(rep => (
                    <option key={rep.id} value={rep.id}>
                      [{rep.report_code}] {rep.title} — {rep.region}
                    </option>
                  ))}
                </select>
                <p className="text-[10.5px] text-ink-muted mt-1">
                  Lokasi, wilayah, dan titik koordinat peta otomatis mengikuti kejadian laporan yang dipilih.
                </p>
              </div>

              {/* Real Interactive Map Preview di Modal Buat Donasi */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-ink-primary">
                    Peta Lokasi Sasaran (Klik peta untuk geser pin jika perlu)
                  </label>
                  <span className="text-[10px] font-mono text-ink-muted">
                    {campLat.toFixed(5)}, {campLng.toFixed(5)}
                  </span>
                </div>
                <CampaignLocationMap
                  latitude={campLat}
                  longitude={campLng}
                  title={campTitle || 'Lokasi Sasaran Donasi'}
                  location={campLocation || campRegion}
                  heightClass="h-44"
                  interactive={true}
                  onSelectCoords={(lat, lng) => {
                    setCampLat(lat);
                    setCampLng(lng);
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  Judul Program Donasi
                </label>
                <input
                  type="text"
                  required
                  value={campTitle}
                  onChange={(e) => setCampTitle(e.target.value)}
                  placeholder="Contoh: Rehabilitasi 5.000 Bibit Mangrove Pasir Padi"
                  className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-primary mb-1">
                    Kategori
                  </label>
                  <select
                    value={campCategory}
                    onChange={(e) => setCampCategory(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                  >
                    <option value="Mangrove">Mangrove</option>
                    <option value="Pesisir">Pesisir</option>
                    <option value="Terumbu Karang">Terumbu Karang</option>
                    <option value="Tambang">Tambang</option>
                    <option value="Sampah">Sampah</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-primary mb-1">
                    Target Dana (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    step="500000"
                    min="500000"
                    value={campTarget}
                    onChange={(e) => setCampTarget(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-primary mb-1">
                    Durasi (Hari)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    max="365"
                    value={campDays}
                    onChange={(e) => setCampDays(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-primary mb-1">
                    Wilayah Kab / Kota
                  </label>
                  <select
                    value={campRegion}
                    onChange={(e) => setCampRegion(e.target.value as RegionKey)}
                    className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                  >
                    {REGIONS.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-primary mb-1">
                    Lokasi Spesifik Restorasi
                  </label>
                  <input
                    type="text"
                    required
                    value={campLocation}
                    onChange={(e) => setCampLocation(e.target.value)}
                    placeholder="Otomatis dari laporan sasaran"
                    className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  Foto Sampul (Folder public-media/donations/)
                </label>
                <div className="flex gap-2 items-center">
                  <img 
                    src={campCover} 
                    alt="" 
                    className="w-12 h-9 rounded object-cover border border-surface-border shrink-0" 
                  />
                  <input
                    type="text"
                    required
                    value={campCover}
                    onChange={(e) => setCampCover(e.target.value)}
                    className="flex-1 h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  Deskripsi &amp; Rencana Restorasi
                </label>
                <textarea
                  rows={3}
                  required
                  value={campDesc}
                  onChange={(e) => setCampDesc(e.target.value)}
                  placeholder="Jelaskan kebutuhan penggalangan dana, pembelian bibit, logistik satgas relawan..."
                  className="w-full p-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              <div className="pt-3 border-t border-surface-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-btn text-xs font-medium text-ink-secondary hover:text-ink-primary hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-primary-gradient px-4 py-2 rounded-btn text-xs font-bold shadow-sm"
                >
                  Publikasikan Program Donasi
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Log Transparansi Dana */}
      {activeCampaignForLogs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-xl bg-white rounded-card shadow-dropdown border border-surface-border overflow-hidden animate-scaleUp">
            
            <div className="p-4 border-b border-surface-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink-primary">Log Transparansi Penggunaan Dana</h3>
                <p className="text-[11px] text-ink-muted truncate max-w-sm mt-0.5">{activeCampaignForLogs.title}</p>
              </div>
              <button 
                type="button"
                onClick={() => setActiveCampaignForLogs(null)}
                className="p-1 rounded-md text-ink-secondary hover:text-ink-primary"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 max-h-[80vh] overflow-y-auto space-y-5">
              
              {/* Form Tambah Log */}
              <form onSubmit={handleAddTransparencyLog} className="p-4 rounded-xl bg-slate-50 border border-surface-border space-y-3">
                <span className="text-xs font-bold text-ink-primary block mb-1">
                  Catat Penyaluran Dana Baru (Transparansi Publik)
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-ink-secondary mb-1">Tanggal</label>
                    <input
                      type="date"
                      required
                      value={logDate}
                      onChange={(e) => setLogDate(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-btn border border-surface-border bg-white text-xs text-ink-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink-secondary mb-1">Nominal (Rp)</label>
                    <input
                      type="number"
                      required
                      step="500000"
                      value={logAmount}
                      onChange={(e) => setLogAmount(Number(e.target.value))}
                      className="w-full h-8 px-2.5 rounded-btn border border-surface-border bg-white text-xs text-ink-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ink-secondary mb-1">Keterangan Pengeluaran</label>
                  <input
                    type="text"
                    required
                    value={logDesc}
                    onChange={(e) => setLogDesc(e.target.value)}
                    placeholder="Contoh: Pembelian 1.500 bibit mangrove dan ajir bambu penopang"
                    className="w-full h-8 px-2.5 rounded-btn border border-surface-border bg-white text-xs text-ink-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
                    Unggah Bukti Nota / Foto (public-media/transparency/)
                  </label>
                  <input
                    type="text"
                    required
                    value={logProof}
                    onChange={(e) => setLogProof(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-btn border border-surface-border bg-white text-xs text-ink-primary focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <div className="pt-1 flex justify-end">
                  <button
                    type="submit"
                    className="btn-primary-gradient px-3 py-1.5 rounded-btn text-xs font-bold"
                  >
                    Simpan Log Penyaluran
                  </button>
                </div>
              </form>

              {/* List of Existing Logs */}
              <div>
                <span className="text-xs font-bold text-ink-primary block mb-2">Riwayat Pengeluaran Terdokumentasi</span>
                {(!activeCampaignForLogs.transparency_logs || activeCampaignForLogs.transparency_logs.length === 0) ? (
                  <p className="text-xs text-ink-muted text-center py-4 bg-slate-50 rounded-lg">Belum ada catatan log penyaluran dana.</p>
                ) : (
                  <div className="space-y-2">
                    {activeCampaignForLogs.transparency_logs.map(log => (
                      <div key={log.id} className="p-3 rounded-lg border border-surface-border bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <img 
                            src={log.proof_url} 
                            alt="" 
                            className="w-10 h-10 rounded object-cover border border-surface-border shrink-0" 
                          />
                          <div>
                            <div className="font-semibold text-ink-primary">{log.description}</div>
                            <div className="text-[11px] text-ink-muted">{log.date}</div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-bold text-primary font-mono block">
                            Rp {log.amount.toLocaleString('id-ID')}
                          </span>
                          <span className="text-[10px] text-primary font-semibold">Tervalidasi</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

            </div>

          </div>
        </div>
      )}

      {/* Delete Campaign Confirmation */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Hapus Program Donasi?"
        description={`Program donasi "${deleteTarget?.title}" akan dihapus dari sistem. Program hanya dapat dihapus jika belum ada dana yang terkumpul.`}
        confirmLabel="Hapus Program"
        cancelLabel="Batal"
        isDestructive={true}
        onConfirm={handleDeleteCampaign}
        onCancel={() => setDeleteTarget(null)}
      />

    </div>
  );
}
