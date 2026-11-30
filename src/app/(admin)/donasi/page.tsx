'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  Loader2,
  Building2,
  Users
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import { REGIONS, getSafeImageUrl, normalizeRegion, matchRegion } from '@/lib/constants';
import { DonationCampaign, RegionKey, TransparencyLog } from '@/types';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ModalPortal } from '@/components/ModalPortal';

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
  const [campRegion, setCampRegion] = useState<RegionKey>('Kota Pangkalpinang');
  const [campLocation, setCampLocation] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campCover, setCampCover] = useState('/assets/donasi_foto_1.png');
  const [campReportId, setCampReportId] = useState<string>('');

  // Transparency Modal State
  const [activeCampaignForLogs, setActiveCampaignForLogs] = useState<DonationCampaign | null>(null);
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [logDate, setLogDate] = useState(new Date().toISOString().slice(0, 10));
  const [logDesc, setLogDesc] = useState('');
  const [logAmount, setLogAmount] = useState(5000000);
  const [logProof, setLogProof] = useState('/assets/donasi_foto_1.png');
  const [isUploadingProof, setIsUploadingProof] = useState(false);
  const proofFileRef = useRef<HTMLInputElement | null>(null);
  const supabase = createClient();

  // Donors Modal State
  const [activeCampaignForDonors, setActiveCampaignForDonors] = useState<DonationCampaign | null>(null);
  const [donorsList, setDonorsList] = useState<any[]>([]);
  const [loadingDonors, setLoadingDonors] = useState(false);

  useEffect(() => {
    if (!activeCampaignForDonors) {
      setDonorsList([]);
      return;
    }
    let isMounted = true;
    setLoadingDonors(true);

    const loadDonors = async () => {
      try {
        const { data, error } = await supabase
          .from('donations')
          .select('*')
          .eq('campaign_id', activeCampaignForDonors.id)
          .order('created_at', { ascending: false });

        if (!error && data && isMounted) {
          // Rule: Jika anonim ON, nama donatur adalah 'Warga Babel'
          const normalized = data.map((d: any) => ({
            ...d,
            donor_name: d.is_anonymous ? 'Warga Babel' : (d.donor_name || 'Warga Babel')
          }));
          setDonorsList(normalized);
        }
      } catch (err) {
        console.error('Error fetching donors from Supabase:', err);
      } finally {
        if (isMounted) setLoadingDonors(false);
      }
    };

    void loadDonors();
    return () => { isMounted = false; };
  }, [activeCampaignForDonors]);

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingProof(true);
    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const clean = file.name.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 20);
      const filePath = `transparency/tlog_${Date.now()}_${clean}.${ext}`;
      const { error } = await supabase.storage.from('report-photos').upload(filePath, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from('report-photos').getPublicUrl(filePath);
      setLogProof(data.publicUrl);
      setToastMsg('Berkas bukti nota berhasil diunggah ke Supabase!');
      setTimeout(() => setToastMsg(''), 3000);
    } catch (err: any) {
      console.warn('[Proof upload fallback]', err);
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        const result = loadEvt.target?.result as string;
        if (result) setLogProof(result);
      };
      reader.readAsDataURL(file);
    } finally {
      setIsUploadingProof(false);
      if (proofFileRef.current) proofFileRef.current.value = '';
    }
  };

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
        setCampCover(rep.photo_url || '/assets/donasi_foto_1.png');
        setCampDesc(`Program restorasi dan aksi pemulihan lingkungan bersama warga dan relawan menindaklanjuti laporan #${rep.report_code}: "${rep.description}".`);
        setShowCreateModal(true);
      }
    }
  }, [searchParams, allReports]);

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
    store.addCampaign({
      title: campTitle,
      description: campDesc,
      target_amount: Number(campTarget),
      region: campRegion,
      location: campLocation,
      cover_url: campCover,
      status: 'active',
      report_id: campReportId || null
    });

    setShowCreateModal(false);
    setToastMsg(`Program donasi "${campTitle}" berhasil dipublikasikan!`);
    setTimeout(() => setToastMsg(''), 3500);

    // Reset
    setCampTitle('');
    setCampDesc('');
    setCampReportId('');
  };

  const handleResetLogForm = () => {
    setEditingLogId(null);
    setLogDate(new Date().toISOString().slice(0, 10));
    setLogDesc('');
    setLogAmount(5000000);
    setLogProof('/assets/donasi_foto_1.png');
  };

  const handleStartEditLog = (log: TransparencyLog) => {
    setEditingLogId(log.id);
    setLogDate(log.date || new Date().toISOString().slice(0, 10));
    setLogDesc(log.description || '');
    setLogAmount(log.amount || 0);
    setLogProof(log.proof_url || (log as any).proofUrl || '/assets/donasi_foto_1.png');
  };

  const handleDeleteLog = async (logId: string) => {
    if (!activeCampaignForLogs) return;
    const currentLogs = activeCampaignForLogs.transparency_logs || [];
    const updated = currentLogs.filter(l => l.id !== logId);

    await store.setCampaignTransparencyLogs(activeCampaignForLogs.id, updated);
    const refreshed = store.getCampaignById(activeCampaignForLogs.id);
    setActiveCampaignForLogs(refreshed || null);

    if (editingLogId === logId) {
      handleResetLogForm();
    }

    setToastMsg('Log pengeluaran berhasil dihapus dari Supabase!');
    setTimeout(() => setToastMsg(''), 3000);
  };

  const handleAddOrUpdateTransparencyLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCampaignForLogs) return;

    const currentLogs = activeCampaignForLogs.transparency_logs || [];

    if (editingLogId) {
      // Mode Edit
      const updated = currentLogs.map(l =>
        l.id === editingLogId
          ? {
            ...l,
            date: logDate,
            description: logDesc,
            amount: Number(logAmount),
            proof_url: logProof,
            updated_at: new Date().toISOString()
          }
          : l
      );

      await store.setCampaignTransparencyLogs(activeCampaignForLogs.id, updated);
      const refreshed = store.getCampaignById(activeCampaignForLogs.id);
      setActiveCampaignForLogs(refreshed || null);
      handleResetLogForm();
      setToastMsg('Log transparansi berhasil diperbarui di Supabase!');
      setTimeout(() => setToastMsg(''), 3000);
    } else {
      // Mode Tambah Baru
      await store.addTransparencyLog(activeCampaignForLogs.id, {
        date: logDate,
        description: logDesc,
        amount: Number(logAmount),
        proof_url: logProof
      });

      const refreshed = store.getCampaignById(activeCampaignForLogs.id);
      setActiveCampaignForLogs(refreshed || null);
      handleResetLogForm();
      setToastMsg('Log transparansi penyaluran dana berhasil dicatat!');
      setTimeout(() => setToastMsg(''), 3000);
    }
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
                Rp {(totalCollected / 1000000).toFixed(0)} Jt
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
      <div className="card-civic p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[240px]">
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

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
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
              className="h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
            >
              <option value="all">Semua Wilayah ({filteredCampaigns.length})</option>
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
              const pct = Math.min(100, Math.round((camp.collected_amount / camp.target_amount) * 100));
              return (
                <div
                  key={camp.id}
                  className="card-civic overflow-hidden flex flex-col justify-between hover:shadow-card transition-all duration-200 border border-surface-border bg-white rounded-2xl group"
                >

                  {/* Fixed-Height Locked Image Container (Tidak Mengikuti Ukuran Gambar) */}
                  <div className="relative w-full h-48 sm:h-52 bg-slate-900 overflow-hidden shrink-0">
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

                    {/* Days Left / Status Badge (Pojok Kanan Atas - Ala Mobile) */}
                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-md text-[10.5px] font-semibold bg-slate-900/80 text-white backdrop-blur-sm shadow-sm">
                        {camp.status === 'active'
                          ? (camp.days_left ? `${camp.days_left} hari lagi` : 'Aktif')
                          : 'Selesai'}
                      </span>
                    </div>

                    {/* Linked Report Badge (Pojok Kiri Bawah) */}
                    {camp.report_id && (
                      <div className="absolute bottom-3 left-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-primary text-white shadow-sm backdrop-blur-sm">
                          Terkait Laporan
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      {/* Title dengan tinggi terkunci 2 baris */}
                      <h3 className="text-sm font-bold text-ink-primary line-clamp-2 h-10 mb-2 leading-snug group-hover:text-primary transition-colors">
                        {camp.title}
                      </h3>

                      {/* Location & Organizer Info */}
                      <div className="space-y-1.5 mb-3.5">
                        <div className="flex items-center gap-1.5 text-xs text-ink-secondary">
                          <MapPin size={13} className="text-red-500 shrink-0" />
                          <span className="truncate">{camp.location}</span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-slate-600">
                          <Building2 size={13} className="text-primary shrink-0" />
                          <span className="truncate font-medium">
                            {camp.organizer || 'Inisiatif Warga & Komunitas'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar & Target */}
                    <div className="pt-2 border-t border-surface-border/60">
                      <div className="flex items-baseline justify-between text-xs mb-1.5">
                        <span className="font-extrabold text-ink-primary text-sm tabular-nums">
                          Rp {camp.collected_amount.toLocaleString('id-ID')}
                        </span>
                        <span className="text-[11px] text-ink-muted">
                          Target: Rp {(camp.target_amount / 1000000).toFixed(0)} Jt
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

                      {/* Card Action Buttons: Donatur, Transparansi, Hapus */}
                      <div className="pt-3.5 mt-3.5 border-t border-surface-border flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveCampaignForDonors(camp)}
                          className="flex-1 h-9 px-2 rounded-btn bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] sm:text-xs font-bold transition-colors flex items-center justify-center gap-1.5 border border-emerald-200/60 whitespace-nowrap overflow-hidden"
                        >
                          <Users size={13} className="shrink-0" />
                          <span className="truncate">Donatur</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveCampaignForLogs(camp)}
                          className="flex-1 h-9 px-2 rounded-btn bg-primary-soft hover:bg-blue-100 text-primary text-[11px] sm:text-xs font-bold transition-colors flex items-center justify-center gap-1.5 border border-blue-200/50 whitespace-nowrap overflow-hidden"
                        >
                          <Receipt size={13} className="shrink-0" />
                          <span className="truncate">Transparansi ({camp.transparency_logs?.length || 0})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteTarget(camp)}
                          className="h-9 w-9 rounded-btn bg-slate-50 hover:bg-red-50 hover:text-red-600 text-ink-secondary transition-colors border border-surface-border flex items-center justify-center shrink-0"
                          title="Hapus Program Donasi"
                        >
                          <Trash2 size={14} />
                        </button>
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
          <ModalPortal>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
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

              <form onSubmit={handleCreateCampaign} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">

                {/* Linked report notification if any */}
                {campReportId && (
                  <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-primary flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileText size={15} />
                      <span>Terhubung ke Tiket: <b>{campReportId}</b></span>
                    </div>
                    <span className="text-[10px] bg-white px-2 py-0.5 rounded font-bold">Auto-Linked</span>
                  </div>
                )}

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

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-ink-primary mb-1">
                      Wilayah Kab / Kota
                    </label>
                    <select
                      value={campRegion}
                      onChange={(e) => setCampRegion(e.target.value as RegionKey)}
                      className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
                    >
                      {REGIONS.map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-ink-primary mb-1">
                      Target Dana (Rp)
                    </label>
                    <input
                      type="number"
                      required
                      step="1000000"
                      min="1000000"
                      value={campTarget}
                      onChange={(e) => setCampTarget(Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                    />
                  </div>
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
                    placeholder="Contoh: Pantai Pasir Padi, Kota Pangkalpinang"
                    className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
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
        </ModalPortal>
      )}

      {/* MODAL 2: Log Transparansi Dana */}
      {activeCampaignForLogs && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
            <div className="w-full max-w-xl bg-white rounded-2xl shadow-dropdown border border-surface-border overflow-hidden animate-scaleUp flex flex-col max-h-[92vh]">

              {/* Modal Header (Fixed) */}
              <div className="px-5 py-4 border-b border-surface-border flex items-center justify-between bg-slate-50/80 shrink-0">
                <div className="min-w-0 pr-3">
                  <h3 className="text-sm font-bold text-ink-primary">Log Transparansi Penggunaan Dana</h3>
                  <p className="text-[11px] text-ink-muted truncate mt-0.5">{activeCampaignForLogs.title}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCampaignForLogs(null);
                    handleResetLogForm();
                  }}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-ink-secondary hover:text-ink-primary flex items-center justify-center transition-colors shrink-0"
                  title="Tutup Modal"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 space-y-4 flex flex-col overflow-hidden">

                {/* Form Tambah / Edit Log (FIXED di atas riwayat) */}
                <form onSubmit={handleAddOrUpdateTransparencyLog} className="p-4 rounded-xl bg-slate-50 border border-surface-border space-y-3 shrink-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-ink-primary">
                      {editingLogId ? 'Edit Catatan Penyaluran Dana' : 'Catat Penyaluran Dana Baru (Transparansi Publik)'}
                    </span>
                    {editingLogId && (
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-200">
                        Mode Edit Aktif
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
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
                      type="file"
                      ref={proofFileRef}
                      accept="image/*"
                      className="hidden"
                      onChange={handleUploadProof}
                    />
                    <div className="flex gap-2 items-center">
                      <input
                        type="text"
                        required
                        value={logProof}
                        onChange={(e) => setLogProof(e.target.value)}
                        placeholder="URL berkas atau klik tombol pilih..."
                        className="flex-1 h-8 px-2.5 rounded-btn border border-surface-border bg-white text-xs text-ink-primary focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <button
                        type="button"
                        disabled={isUploadingProof}
                        onClick={() => proofFileRef.current?.click()}
                        className="px-2.5 py-1 rounded-btn bg-blue-50 hover:bg-blue-100 text-primary border border-blue-200 text-xs font-bold shrink-0 flex items-center gap-1 disabled:opacity-50"
                      >
                        {isUploadingProof ? (
                          <>
                            <Loader2 size={12} className="animate-spin" />
                            <span>Unggah...</span>
                          </>
                        ) : (
                          <>
                            <Upload size={12} />
                            <span>Pilih Foto/Nota</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-end gap-2">
                    {editingLogId && (
                      <button
                        type="button"
                        onClick={handleResetLogForm}
                        className="px-3 py-1.5 rounded-btn text-xs font-semibold text-ink-secondary hover:bg-slate-200 transition-colors"
                      >
                        Batal Edit
                      </button>
                    )}
                    <button
                      type="submit"
                      className="btn-primary-gradient px-3.5 py-1.5 rounded-btn text-xs font-bold shadow-sm"
                    >
                      {editingLogId ? 'Perbarui Log Penyaluran' : 'Simpan Log Penyaluran'}
                    </button>
                  </div>
                </form>

                {/* List of Existing Logs (Hanya bagian ini yang scroll vertikal jika data >= 3) */}
                <div className="flex flex-col min-h-0">
                  <div className="flex items-center justify-between mb-2 shrink-0">
                    <span className="text-xs font-bold text-ink-primary">
                      Riwayat Pengeluaran Terdokumentasi ({activeCampaignForLogs.transparency_logs?.length || 0})
                    </span>
                    {(activeCampaignForLogs.transparency_logs?.length || 0) > 2 && (
                      <span className="text-[10px] text-ink-muted">Gulir vertikal untuk riwayat lainnya &darr;</span>
                    )}
                  </div>

                  {(!activeCampaignForLogs.transparency_logs || activeCampaignForLogs.transparency_logs.length === 0) ? (
                    <p className="text-xs text-ink-muted text-center py-4 bg-slate-50 rounded-xl border border-surface-border">
                      Belum ada catatan log penyaluran dana.
                    </p>
                  ) : (
                    <div className="max-h-[152px] overflow-y-auto space-y-2 pr-1.5">
                      {activeCampaignForLogs.transparency_logs.map(log => {
                        const proofImg = log.proof_url || (log as any).proofUrl || '/assets/donasi_foto_1.png';
                        const isBeingEdited = editingLogId === log.id;

                        return (
                          <div
                            key={log.id}
                            className={`p-2.5 rounded-xl border transition-all flex items-center justify-between text-xs ${isBeingEdited
                                ? 'border-primary ring-2 ring-primary/20 bg-blue-50/50 shadow-sm'
                                : 'border-surface-border bg-white hover:border-primary/40'
                              }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={getSafeImageUrl(proofImg, '/assets/donasi_foto_1.png')}
                                alt="Bukti Pengeluaran"
                                className="w-10 h-10 rounded-lg object-cover border border-surface-border shrink-0 shadow-subtle"
                                onError={(e) => { (e.target as HTMLImageElement).src = '/assets/donasi_foto_1.png'; }}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-semibold text-ink-primary truncate" title={log.description}>
                                  {log.description}
                                </div>
                                <div className="text-[11px] text-ink-muted mt-0.5">{log.date}</div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <span className="font-bold text-primary font-mono block">
                                  Rp {log.amount.toLocaleString('id-ID')}
                                </span>
                                <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                  Tervalidasi
                                </span>
                              </div>

                              {/* Action Icons: Edit & Hapus */}
                              <div className="flex items-center gap-1 ml-1.5 pl-2 border-l border-surface-border">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditLog(log)}
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${isBeingEdited
                                      ? 'bg-primary text-white'
                                      : 'text-slate-500 hover:text-primary hover:bg-blue-50'
                                    }`}
                                  title="Edit Log Ini"
                                >
                                  <Edit3 size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteLog(log.id)}
                                  className="w-7 h-7 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                                  title="Hapus Log Ini"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

              </div>

            </div>
          </div>
        </ModalPortal>
      )}

      {/* MODAL 3: Daftar Donatur Terverifikasi */}
      {activeCampaignForDonors && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
            <div className="bg-white rounded-[24px] max-w-xl w-full shadow-2xl border border-surface-border overflow-hidden flex flex-col max-h-[88vh] animate-in fade-in zoom-in-95 duration-200">
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-surface-border flex items-center justify-between bg-slate-50/80">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shadow-sm shrink-0">
                    <Users size={20} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-base text-ink-primary">
                      Daftar Donatur Program
                    </h3>
                    <p className="text-xs text-ink-muted truncate max-w-md">
                      {activeCampaignForDonors.title}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveCampaignForDonors(null)}
                  className="w-8 h-8 rounded-full bg-white hover:bg-slate-200 text-ink-secondary hover:text-ink-primary flex items-center justify-center transition-colors border border-surface-border shadow-sm shrink-0"
                  title="Tutup"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Campaign Summary Banner */}
              <div className="p-4 bg-emerald-50/70 border-b border-emerald-100/80 flex items-center justify-between text-xs shrink-0">
                <div>
                  <span className="text-emerald-800 font-semibold block">Total Donasi Terkumpul</span>
                  <span className="text-base font-extrabold text-emerald-950 font-mono">
                    Rp {activeCampaignForDonors.collected_amount.toLocaleString('id-ID')}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-emerald-800 font-semibold block">Partisipasi Donatur</span>
                  <span className="text-sm font-bold text-emerald-900">
                    {donorsList.length > 0 ? donorsList.length : (activeCampaignForDonors.donor_count || 0)} Donatur
                  </span>
                </div>
              </div>

              {/* Donors List Container */}
              <div className="p-5 flex-1 overflow-y-auto space-y-3">
                {loadingDonors ? (
                  <div className="py-12 flex flex-col items-center justify-center text-ink-muted gap-2">
                    <Loader2 size={24} className="animate-spin text-emerald-600" />
                    <span className="text-xs font-semibold">Memuat data donatur dari Supabase...</span>
                  </div>
                ) : donorsList.length === 0 ? (
                  <div className="py-12 text-center text-ink-muted bg-slate-50 rounded-2xl border border-surface-border p-6">
                    <HeartHandshake size={36} className="mx-auto mb-2 text-slate-300" />
                    <p className="text-sm font-bold text-ink-primary mb-1">Belum Ada Transaksi Donatur</p>
                    <p className="text-xs text-ink-secondary max-w-sm mx-auto">
                      Data partisipasi donasi dari warga melalui aplikasi mobile (QRIS, Transfer VA) yang terhubung ke program ini akan otomatis tercatat di sini.
                    </p>
                  </div>
                ) : (
                  donorsList.map((donor, idx) => {
                    const isAnon = donor.is_anonymous;
                    const displayName = isAnon ? 'Warga Babel' : (donor.donor_name || 'Warga Babel');
                    const formattedDate = donor.created_at
                      ? new Date(donor.created_at).toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : '-';

                    return (
                      <div
                        key={donor.id || idx}
                        className="p-3.5 rounded-2xl border border-surface-border bg-white hover:border-emerald-200 hover:shadow-subtle transition-all flex items-center justify-between gap-3"
                      >
                        {/* Left: Avatar & Info */}
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 shadow-sm ${
                              isAnon
                                ? 'bg-slate-100 text-slate-600 border border-slate-200'
                                : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {isAnon ? 'WB' : displayName.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-xs text-ink-primary truncate">
                                {displayName}
                              </span>
                              {isAnon ? (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                  Mode Anonim
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                  Publik
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-[11px] text-ink-muted mt-0.5">
                              <span>{formattedDate}</span>
                              <span>&bull;</span>
                              <span className="font-medium text-slate-600">{donor.payment_method || 'QRIS'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Right: Amount & Status */}
                        <div className="text-right shrink-0">
                          <span className="font-extrabold text-xs sm:text-sm text-emerald-600 font-mono block">
                            Rp {Number(donor.amount || 0).toLocaleString('id-ID')}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 mt-0.5">
                            <CheckCircle2 size={10} />
                            <span>{donor.payment_status === 'completed' ? 'Berhasil' : (donor.payment_status || 'Berhasil')}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-slate-50 border-t border-surface-border flex items-center justify-between shrink-0">
                <span className="text-[11px] text-ink-muted">
                  Data donatur tersimpan &amp; terverifikasi langsung dari Supabase
                </span>
                <button
                  type="button"
                  onClick={() => setActiveCampaignForDonors(null)}
                  className="px-4 py-2 rounded-btn bg-slate-200 hover:bg-slate-300 text-ink-primary text-xs font-bold transition-colors"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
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
