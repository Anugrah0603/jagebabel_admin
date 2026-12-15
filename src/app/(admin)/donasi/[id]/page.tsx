'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  MapPin,
  Users,
  Clock,
  TimerOff,
  HeartHandshake,
  Receipt,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Smartphone,
  ShieldCheck,
  Plus,
  Wallet,
  Building2,
  Pencil,
  Trash2,
  Check,
  X,
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import { getSafeImageUrl } from '@/lib/constants';
import { getCampaignTimeState, canManageCampaign, isPaidDonationStatus } from '@/lib/donationUtils';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { PhotoDropzone } from '@/components/PhotoDropzone';

const CampaignLocationMap = dynamic(
  () => import('@/components/CampaignLocationMap'),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-60 rounded-xl shimmer-fade flex items-center justify-center text-xs text-ink-muted">
        Memuat Peta Lokasi Restorasi...
      </div>
    ),
  }
);

interface DonationTx {
  id: string;
  campaign_id: string;
  donor_name: string;
  donor_phone?: string;
  amount: number;
  payment_method: string;
  payment_status: string;
  is_anonymous: boolean;
  created_at: string;
}

export default function DonasiDetailPage() {
  const params = useParams();
  const campaignId = decodeURIComponent(String(params?.id || ''));
  const store = useAppStore();
  const supabase = useMemo(() => createClient(), []);

  const campaign = store.getCampaignById(campaignId);
  const linkedReport = campaign?.report_id
    ? store.getReportById(campaign.report_id)
    : undefined;

  const [donations, setDonations] = useState<DonationTx[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toast, setToast] = useState('');

  // Add transparency log state
  const [showLogForm, setShowLogForm] = useState(false);
  const [logDesc, setLogDesc] = useState('');
  const [logAmount, setLogAmount] = useState('');
  const [logProof, setLogProof] = useState('');
  const [logDate, setLogDate] = useState(() =>
    new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  );

  // Edit & Delete transparency log state
  const [editingLogId, setEditingLogId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editAmount, setEditAmount] = useState('');
  const [deleteLogId, setDeleteLogId] = useState<string | null>(null);

  // Live clock tick setiap 30 detik agar durasi donasi selalu realtime
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!campaignId) return;
    let active = true;

    const loadDonations = async () => {
      setLoadingTx(true);
      try {
        const { data } = await supabase
          .from('donations')
          .select('*')
          .eq('campaign_id', campaignId)
          .order('created_at', { ascending: false });
        if (active && Array.isArray(data)) {
          setDonations(data as DonationTx[]);
        }
      } catch {
        // Ignore
      } finally {
        if (active) setLoadingTx(false);
      }
    };

    void loadDonations();

    // Realtime daftar transaksi donasi untuk kampanye ini
    const channel = supabase
      .channel(`campaign-donors-real-${campaignId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'donations',
          filter: `campaign_id=eq.${campaignId}`,
        },
        () => {
          void loadDonations();
        }
      )
      .subscribe();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [campaignId, supabase]);

  if (!campaign) {
    return (
      <div className="card-civic p-12 text-center">
        <AlertCircle size={32} className="mx-auto text-red-500 mb-2" />
        <h3 className="text-base font-bold text-ink-primary">
          Program Donasi Tidak Ditemukan
        </h3>
        <p className="text-xs text-ink-secondary mt-1 mb-4">
          Program donasi dengan ID &ldquo;{campaignId}&rdquo; tidak tersedia atau telah dihapus.
        </p>
        <Link
          href="/donasi"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-btn bg-primary text-white text-xs font-semibold"
        >
          <ArrowLeft size={14} />
          <span>Kembali ke Program Donasi</span>
        </Link>
      </div>
    );
  }

  // 100% DATA REAL dari tabel public.donations (status lunas: 'completed' & 'verified')
  const completedTx = donations.filter((d) => isPaidDonationStatus(d.payment_status));
  const realDonorCount = loadingTx ? campaign.donor_count : completedTx.length;
  const realCollected = loadingTx
    ? campaign.collected_amount
    : completedTx.reduce((sum, d) => sum + Number(d.amount || 0), 0);

  const pct = Math.min(
    100,
    Math.round((realCollected / Math.max(1, campaign.target_amount)) * 100)
  );
  const timeState = getCampaignTimeState(campaign, nowMs);
  const logs = campaign.transparency_logs || [];
  const totalDisbursed = logs.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);

  const mapLat = campaign.latitude ?? linkedReport?.latitude ?? -2.1528;
  const mapLng = campaign.longitude ?? linkedReport?.longitude ?? 106.1685;
  const canEditCampaign = canManageCampaign(campaign);

  const showToastMsg = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 3200);
  };

  const handleToggleStatus = async () => {
    const nextStatus = campaign.status === 'active' ? 'completed' : 'active';
    await store.updateCampaign(campaign.id, { status: nextStatus });
    showToastMsg(
      nextStatus === 'active'
        ? 'Program donasi diaktifkan kembali.'
        : 'Program donasi ditandai selesai.'
    );
  };

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(logAmount.replace(/[^0-9]/g, ''));
    if (!logDesc.trim() || !numericAmount) return;

    await store.addTransparencyLog(campaign.id, {
      date: logDate,
      description: logDesc.trim(),
      amount: numericAmount,
      proof_url: logProof || campaign.cover_url,
    });
    setLogDesc('');
    setLogAmount('');
    setLogProof('');
    setShowLogForm(false);
    showToastMsg('Log transparansi penyaluran dana berhasil disimpan ke Supabase.');
  };

  const startEditLog = (log: any) => {
    setEditingLogId(log.id);
    setEditDate(log.date || '');
    setEditDesc(log.description || '');
    setEditAmount(String(log.amount || 0));
  };

  const handleSaveEditLog = async (logId: string) => {
    const numericAmount = Number(editAmount.replace(/[^0-9]/g, ''));
    if (!editDesc.trim() || !numericAmount) return;

    await store.updateTransparencyLog(campaign.id, logId, {
      date: editDate.trim(),
      description: editDesc.trim(),
      amount: numericAmount,
    });
    setEditingLogId(null);
    showToastMsg('Log transparansi berhasil diperbarui di Supabase.');
  };

  const handleConfirmDeleteLog = async () => {
    if (!deleteLogId) return;
    await store.deleteTransparencyLog(campaign.id, deleteLogId);
    setDeleteLogId(null);
    showToastMsg('Log transparansi berhasil dihapus dari Supabase.');
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Link
            href="/donasi"
            className="w-9 h-9 rounded-xl bg-white border border-surface-border flex items-center justify-center text-ink-secondary hover:text-primary hover:border-blue-200 transition-colors shrink-0"
            title="Kembali ke Daftar Donasi"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-primary text-[10.5px] font-bold border border-blue-100">
                <Smartphone size={11} />
                Pratinjau Aplikasi Mobile
              </span>
              {timeState.isExpired && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 text-red-600 text-[10.5px] font-bold border border-red-200">
                  <TimerOff size={11} />
                  Sesi Donasi Habis (Disembunyikan di Aplikasi)
                </span>
              )}
              <span className="text-[11px] font-mono text-ink-muted">#{campaign.id}</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-ink-primary mt-0.5 line-clamp-1">
              {campaign.title}
            </h2>
          </div>
        </div>

        {canEditCampaign ? (
          <button
            type="button"
            onClick={handleToggleStatus}
            className={`px-3.5 py-2 rounded-btn text-xs font-bold border transition-colors ${
              campaign.status === 'active'
                ? 'bg-white border-surface-border text-ink-primary hover:bg-slate-50'
                : 'btn-primary-gradient border-transparent text-white'
            }`}
          >
            {campaign.status === 'active' ? 'Tandai Program Selesai' : 'Aktifkan Kembali'}
          </button>
        ) : (
          <span className="px-3 py-1.5 rounded-btn bg-slate-100 border border-slate-200 text-[11px] font-semibold text-ink-secondary">
            Mode Lihat Saja · Milik {campaign.organizer || 'Instansi Lain'}
          </span>
        )}
      </div>

      {toast && (
        <div className="p-3 rounded-card bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-primary font-semibold">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LEFT 2/3 */}
        <div className="lg:col-span-2 space-y-6">
          {/* Hero Cover + Main Info */}
          <div className="card-civic overflow-hidden">
            <div className="relative w-full h-64 sm:h-80 bg-slate-900 overflow-hidden">
              <img
                src={getSafeImageUrl(campaign.cover_url, '/assets/donasi_foto_1.png')}
                alt={campaign.title}
                className="w-full h-full object-cover object-center"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = '/assets/donasi_foto_1.png';
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />

              <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-lg text-[11px] font-bold bg-white/95 text-primary shadow-sm">
                  {campaign.category || 'Restorasi'}
                </span>
                {timeState.isExpired ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold bg-red-600 text-white shadow-sm">
                    <TimerOff size={12} />
                    Sesi Donasi Habis
                  </span>
                ) : (
                  <span
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold shadow-sm ${
                      campaign.status === 'active'
                        ? 'bg-[#0076F8] text-white'
                        : 'bg-slate-800/90 text-white'
                    }`}
                  >
                    {campaign.status === 'active' ? 'Aktif Menggalang Dana' : 'Program Selesai'}
                  </span>
                )}
              </div>

              <div className="absolute bottom-3 left-4 right-4 sm:bottom-4 sm:left-5 sm:right-5 text-white">
                <h1 className="text-lg sm:text-2xl font-extrabold leading-snug line-clamp-2">
                  {campaign.title}
                </h1>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2 text-xs text-slate-200">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin size={13} className="text-sky-300" />
                    {campaign.location} ({campaign.region})
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                    <Building2 size={13} className="text-sky-300" />
                    Penyelenggara: {campaign.organizer || 'Dinas Lingkungan Hidup Babel'}
                  </span>
                </div>
              </div>
            </div>

            {/* Real Funding Progress Block */}
            <div className="p-4 sm:p-6 space-y-5">
              <div className="p-4 rounded-2xl bg-slate-50 border border-surface-border">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <div>
                    <span className="text-[11px] font-semibold text-ink-muted block">
                      Dana Terkumpul (Real dari Transaksi)
                    </span>
                    <span className="text-2xl font-extrabold text-primary tabular-nums">
                      Rp {realCollected.toLocaleString('id-ID')}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-semibold text-ink-muted block">
                      Target Restorasi
                    </span>
                    <span className="text-sm font-bold text-ink-primary tabular-nums">
                      Rp {campaign.target_amount.toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>

                <div className="w-full h-3 rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className="h-full rounded-full btn-primary-gradient transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-3 border-t border-slate-200/70">
                  <div>
                    <span className="text-[10.5px] text-ink-muted block">Tercapai</span>
                    <span className="text-sm font-extrabold text-primary tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[10.5px] text-ink-muted block">Total Donatur Real</span>
                    <span className="text-sm font-extrabold text-ink-primary tabular-nums inline-flex items-center gap-1">
                      <Users size={13} className="text-primary" />
                      {realDonorCount}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10.5px] text-ink-muted block">Durasi Sesi (Live)</span>
                    {timeState.isExpired ? (
                      <span className="text-xs font-extrabold text-red-600 inline-flex items-center gap-1">
                        <TimerOff size={13} />
                        Sesi Habis
                      </span>
                    ) : (
                      <span className="text-xs font-extrabold text-ink-primary tabular-nums inline-flex items-center gap-1">
                        <Clock size={13} className="text-amber-600" />
                        {timeState.shortLabel}
                      </span>
                    )}
                    <span className="text-[10px] text-ink-muted block mt-0.5">
                      {timeState.detailLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Description */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
                  Deskripsi Program (Tampil di Aplikasi Warga)
                </h3>
                <p className="text-sm text-ink-primary leading-relaxed whitespace-pre-line">
                  {campaign.description}
                </p>
              </div>

              {/* Real Interactive Location Map */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
                    <MapPin size={13} className="text-primary" />
                    <span>Peta Lokasi Sasaran Restorasi</span>
                  </h3>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${mapLat},${mapLng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <span>Buka Google Maps</span>
                    <ExternalLink size={11} />
                  </a>
                </div>
                <CampaignLocationMap
                  latitude={mapLat}
                  longitude={mapLng}
                  title={campaign.title}
                  location={campaign.location}
                  heightClass="h-60"
                />
                <p className="text-[11px] font-mono text-ink-muted">
                  Koordinat: {mapLat.toFixed(6)}, {mapLng.toFixed(6)} · {campaign.region}
                </p>
              </div>

              {/* Linked Report Callout */}
              {linkedReport && (
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[10.5px] font-bold uppercase tracking-wider text-primary block">
                      Sasaran Laporan Warga #{linkedReport.report_code}
                    </span>
                    <p className="text-xs font-bold text-ink-primary truncate mt-0.5">
                      {linkedReport.title}
                    </p>
                  </div>
                  <Link
                    href={`/laporan/${linkedReport.id}`}
                    className="px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-primary text-xs font-bold inline-flex items-center gap-1 shrink-0 hover:bg-blue-50"
                  >
                    <span>Buka Laporan</span>
                    <ExternalLink size={12} />
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Transparency Logs Section (Icon-only Edit & Delete) */}
          <div className="card-civic p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-ink-primary flex items-center gap-2">
                  <Receipt size={16} className="text-primary" />
                  <span>Log Transparansi Penyaluran Dana ({logs.length})</span>
                </h3>
                <p className="text-[11px] text-ink-secondary mt-0.5">
                  Total tersalurkan tercatat:{' '}
                  <strong className="text-ink-primary tabular-nums">
                    Rp {totalDisbursed.toLocaleString('id-ID')}
                  </strong>
                </p>
              </div>

              {canEditCampaign && (
                <button
                  type="button"
                  onClick={() => setShowLogForm(!showLogForm)}
                  className="px-3 py-1.5 rounded-btn bg-primary-soft hover:bg-blue-100 text-primary text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Plus size={14} />
                  <span>Tambah Log</span>
                </button>
              )}
            </div>

            {showLogForm && (
              <form
                onSubmit={handleAddLog}
                className="p-4 rounded-xl bg-slate-50 border border-surface-border space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-ink-primary mb-1">
                      Tanggal Penyaluran
                    </label>
                    <input
                      type="text"
                      required
                      value={logDate}
                      onChange={(e) => setLogDate(e.target.value)}
                      className="w-full h-9 px-3 rounded-btn border border-surface-border bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-ink-primary mb-1">
                      Nominal (Rp)
                    </label>
                    <input
                      type="number"
                      required
                      min={1000}
                      value={logAmount}
                      onChange={(e) => setLogAmount(e.target.value)}
                      placeholder="Contoh: 5000000"
                      className="w-full h-9 px-3 rounded-btn border border-surface-border bg-white text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-ink-primary mb-1">
                    Rincian Penggunaan Dana
                  </label>
                  <input
                    type="text"
                    required
                    value={logDesc}
                    onChange={(e) => setLogDesc(e.target.value)}
                    placeholder="Contoh: Pembelian 1.500 bibit mangrove Rhizophora"
                    className="w-full h-9 px-3 rounded-btn border border-surface-border bg-white text-xs"
                  />
                </div>
                <PhotoDropzone
                  value={logProof || campaign.cover_url}
                  onChange={setLogProof}
                  bucket="campaign-covers"
                  folder="transparency"
                  label="Unggah Bukti Nota / Foto Penyaluran"
                  defaultFallback={campaign.cover_url || '/assets/donasi_foto_1.png'}
                  compact
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLogForm(false)}
                    className="px-3 py-1.5 rounded-btn text-xs font-semibold text-ink-secondary hover:bg-slate-200/70"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="btn-primary-gradient px-4 py-1.5 rounded-btn text-xs font-bold"
                  >
                    Simpan Log
                  </button>
                </div>
              </form>
            )}

            {logs.length === 0 ? (
              <p className="text-xs text-ink-muted py-4 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                Belum ada catatan penyaluran dana untuk program ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {logs.map((log, idx) => {
                  const isEditing = editingLogId === log.id;
                  if (isEditing) {
                    return (
                      <div
                        key={log.id || idx}
                        className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2.5"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={editDate}
                            onChange={(e) => setEditDate(e.target.value)}
                            placeholder="Tanggal"
                            className="h-8 px-2.5 rounded-lg border border-surface-border bg-white text-xs"
                          />
                          <input
                            type="number"
                            min={1000}
                            value={editAmount}
                            onChange={(e) => setEditAmount(e.target.value)}
                            placeholder="Nominal (Rp)"
                            className="h-8 px-2.5 rounded-lg border border-surface-border bg-white text-xs"
                          />
                        </div>
                        <input
                          type="text"
                          value={editDesc}
                          onChange={(e) => setEditDesc(e.target.value)}
                          placeholder="Rincian penggunaan dana"
                          className="w-full h-8 px-2.5 rounded-lg border border-surface-border bg-white text-xs"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingLogId(null)}
                            aria-label="Batal edit"
                            title="Batal"
                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:text-slate-800"
                          >
                            <X size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditLog(log.id)}
                            aria-label="Simpan perubahan log"
                            title="Simpan"
                            className="p-1.5 rounded-lg bg-[#0076F8] text-white hover:bg-[#005EC4]"
                          >
                            <Check size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={log.id || idx}
                      className="p-3.5 rounded-xl bg-slate-50 border border-surface-border flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        {log.proof_url ? (
                          <a
                            href={getSafeImageUrl(log.proof_url, '/assets/donasi_foto_1.png')}
                            target="_blank"
                            rel="noreferrer"
                            title="Lihat bukti foto"
                            className="shrink-0"
                          >
                            <img
                              src={getSafeImageUrl(log.proof_url, '/assets/donasi_foto_1.png')}
                              alt="Bukti penyaluran"
                              className="w-10 h-10 rounded-lg object-cover border border-surface-border"
                              onError={(e) => {
                                (e.target as HTMLImageElement).src = '/assets/donasi_foto_1.png';
                              }}
                            />
                          </a>
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-blue-50 text-primary flex items-center justify-center shrink-0 mt-0.5">
                            <ShieldCheck size={15} />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-ink-primary">
                            {log.description}
                          </p>
                          <span className="text-[11px] text-ink-muted block mt-0.5">
                            {log.date}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-extrabold text-primary tabular-nums whitespace-nowrap">
                          Rp {Number(log.amount || 0).toLocaleString('id-ID')}
                        </span>
                        {canEditCampaign && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditLog(log)}
                              aria-label="Edit log transparansi"
                              title="Edit log"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#0076F8] hover:bg-blue-50 transition-colors"
                            >
                              <Pencil size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteLogId(log.id)}
                              aria-label="Hapus log transparansi"
                              title="Hapus log"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT 1/3: Live Real Donor Feed */}
        <div className="space-y-6">
          <div className="card-civic p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-ink-primary flex items-center gap-2">
                  <Wallet size={16} className="text-primary" />
                  <span>Transaksi Donasi Real</span>
                </h3>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Sinkron 1:1 dengan total donatur &amp; dana
                </p>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-blue-50 text-primary text-[10.5px] font-bold tabular-nums">
                {completedTx.length} transaksi
              </span>
            </div>

            {loadingTx ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-14 rounded-xl shimmer-fade" />
                ))}
              </div>
            ) : completedTx.length === 0 ? (
              <div className="py-8 px-4 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <HeartHandshake size={22} className="mx-auto text-slate-300 mb-1.5" />
                <p className="text-xs font-semibold text-ink-secondary">
                  Belum ada transaksi masuk
                </p>
                <p className="text-[11px] text-ink-muted mt-0.5">
                  Donasi baru dari warga di aplikasi akan langsung muncul di sini.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto pr-1">
                {completedTx.map((tx) => (
                  <div key={tx.id} className="py-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink-primary truncate">
                        {tx.is_anonymous ? 'Hamba Allah (Anonim)' : tx.donor_name}
                      </p>
                      <p className="text-[10.5px] text-ink-muted mt-0.5">
                        {tx.payment_method || 'QRIS'} ·{' '}
                        {new Date(tx.created_at).toLocaleString('id-ID', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        WIB
                      </p>
                    </div>
                    <span className="text-xs font-extrabold text-primary tabular-nums whitespace-nowrap">
                      +Rp {Number(tx.amount || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(deleteLogId)}
        title="Hapus Log Transparansi"
        description="Log penyaluran dana ini akan dihapus permanen dari Supabase dan tidak lagi tampil di aplikasi warga. Lanjutkan?"
        confirmLabel="Ya, Hapus"
        cancelLabel="Batal"
        isDestructive={true}
        onConfirm={handleConfirmDeleteLog}
        onCancel={() => setDeleteLogId(null)}
      />
    </div>
  );
}
