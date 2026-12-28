'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { 
  ArrowLeft, 
  MapPin, 
  Calendar, 
  User, 
  Phone, 
  Mail, 
  ShieldCheck, 
  HeartHandshake, 
  CheckCircle2, 
  Upload, 
  Clock, 
  AlertCircle,
  FileCheck2,
  Image as ImageIcon,
  Loader2,
  Workflow,
  Sparkles,
  Layers,
  ChevronRight,
  Trash2,
  ExternalLink,
  Send,
  Building2
} from '@/components/icons';
import { useAppStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import { CATEGORY_CONFIG, STATUS_CONFIG, REPORT_STAGES, normalizeStageNumber, getSafeImageUrl } from '@/lib/constants';
import { OFFICIAL_DLH_ACCOUNTS, getCurrentAdminSession } from '@/lib/donationUtils';
import { StatusKey } from '@/types';
import { CategoryBadge } from '@/components/CategoryBadge';
import { StatusBadge } from '@/components/StatusBadge';
import { GeoAuditPanel } from '@/components/GeoAuditPanel';
import dynamic from 'next/dynamic';

const MiniMap = dynamic(() => import('@/components/MiniMap'), { ssr: false });

export default function LaporanDetailPage() {
  const params = useParams();
  const router = useRouter();
  const store = useAppStore();
  const reportId = params?.id as string;

  const report = store.getReportById(reportId);

  // Form states
  const [currentStatus, setCurrentStatus] = useState<StatusKey>('belum_ditangani');
  const [currentStage, setCurrentStage] = useState<number>(1);
  const [assignedTo, setAssignedTo] = useState('');
  const [assignedAdminId, setAssignedAdminId] = useState('');
  const [dispositionNote, setDispositionNote] = useState('');

  const currentAdmin = getCurrentAdminSession();
  const isProvinsiAdmin = currentAdmin.adminLevel === 'provinsi';
  const allProfiles = store.getProfiles();
  const dbAdminProfiles = allProfiles.filter((p) => p.role === 'admin' && p.is_active);

  // Cari profil asli pelapor dari Supabase profiles (agar data asli tetap tampil di Web Admin meski laporan anonim di publik)
  const reporterProfile = React.useMemo(() => {
    if (!report) return undefined;
    if (report.user_id) {
      const byId = allProfiles.find((p) => p.id === report.user_id);
      if (byId) return byId;
    }
    if (report.reporter_email) {
      const cleanEmail = report.reporter_email.trim().toLowerCase();
      const byEmail = allProfiles.find((p) => p.email.trim().toLowerCase() === cleanEmail);
      if (byEmail) return byEmail;
    }
    if (report.reporter_phone) {
      const cleanPhone = report.reporter_phone.trim();
      const byPhone = allProfiles.find((p) => p.phone && p.phone.trim() === cleanPhone);
      if (byPhone) return byPhone;
    }
    return undefined;
  }, [report, allProfiles]);

  const realReporterName = reporterProfile?.full_name || report?.reporter_name || '-';
  const realReporterPhone = reporterProfile?.phone || report?.reporter_phone || '-';
  const realReporterEmail = reporterProfile?.email || report?.reporter_email || '-';
  const realReporterLocation = reporterProfile?.domicile || '-';

  // Gabungkan akun admin dari Supabase profiles + akun resmi DLH, kecualikan akun DLH sendiri / DLH Provinsi
  const adminUnitOptions = React.useMemo(() => {
    const currentEmailLower = (currentAdmin.email || '').trim().toLowerCase();
    const currentNameLower = (currentAdmin.name || '').trim().toLowerCase();
    const map = new Map<string, { id: string; name: string; domicile: string; level: string }>();

    OFFICIAL_DLH_ACCOUNTS.forEach((acc) => {
      const isSelf =
        acc.id === currentAdmin.id ||
        acc.email.trim().toLowerCase() === currentEmailLower ||
        acc.name.trim().toLowerCase() === currentNameLower ||
        (isProvinsiAdmin && acc.adminLevel === 'provinsi');
      if (isSelf) return;

      map.set(acc.id, {
        id: acc.id,
        name: acc.name,
        domicile: acc.domicile,
        level: acc.adminLevel,
      });
    });

    dbAdminProfiles.forEach((p) => {
      const pLevel = p.admin_level || 'kota';
      const isSelf =
        p.id === currentAdmin.id ||
        (p.email || '').trim().toLowerCase() === currentEmailLower ||
        (p.full_name || '').trim().toLowerCase() === currentNameLower ||
        (isProvinsiAdmin && pLevel === 'provinsi');
      if (isSelf) return;

      if (!map.has(p.id)) {
        map.set(p.id, {
          id: p.id,
          name: p.full_name,
          domicile: p.domicile,
          level: pLevel,
        });
      }
    });

    return Array.from(map.values());
  }, [dbAdminProfiles, currentAdmin.id, currentAdmin.email, currentAdmin.name, isProvinsiAdmin]);
  
  // Dual After Photos (Maksimal 2 Gambar)
  const [afterPhotoUrl, setAfterPhotoUrl] = useState('');
  const [afterPhotoUrl2, setAfterPhotoUrl2] = useState('');
  const [photoTab, setPhotoTab] = useState<'before' | 'after1' | 'after2'>('before');
  const [isDragging1, setIsDragging1] = useState(false);
  const [isDragging2, setIsDragging2] = useState(false);

  const [saveToast, setSaveToast] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isUploading1, setIsUploading1] = useState(false);
  const [isUploading2, setIsUploading2] = useState(false);

  const fileInputRef1 = useRef<HTMLInputElement | null>(null);
  const fileInputRef2 = useRef<HTMLInputElement | null>(null);
  const supabase = createClient();

  useEffect(() => {
    if (report) {
      setCurrentStatus(report.status);
      const stage = normalizeStageNumber(report.current_stage, report.status);
      setCurrentStage(stage);
      setAssignedTo(report.assigned_to || '');
      setAssignedAdminId(report.assigned_admin_id || '');
      setDispositionNote(report.disposition_note || '');
      setAfterPhotoUrl(report.after_photo_url || '');
      setAfterPhotoUrl2(report.after_photo_url_2 || '');

      if (report.after_photo_url || report.after_photo_url_2) {
        if (report.status === 'sudah_ditangani' || stage === 4) {
          setPhotoTab('after1');
        }
      }
    }
  }, [report]);

  if (!report) {
    return (
      <div className="card-civic p-12 text-center">
        <AlertCircle size={32} className="mx-auto text-red-500 mb-2" />
        <h3 className="text-base font-bold text-ink-primary">Laporan Tidak Ditemukan</h3>
        <p className="text-xs text-ink-secondary mt-1 mb-4">
          Tiket pengaduan yang Anda cari tidak tersedia atau telah dihapus.
        </p>
        <Link
          href="/laporan"
          className="px-4 py-2 rounded-btn bg-primary text-white text-xs font-semibold"
        >
          Kembali ke Daftar Laporan
        </Link>
      </div>
    );
  }

  // Handle stage selection
  const handleSelectStage = (stageNum: number) => {
    setCurrentStage(stageNum);
    const stageCfg = REPORT_STAGES.find(s => s.number === stageNum);
    if (stageCfg) {
      setCurrentStatus(stageCfg.statusGroup);
    }
    if (stageNum === 4 && (afterPhotoUrl || afterPhotoUrl2)) {
      setPhotoTab('after1');
    }
  };

  // Handle status selection
  const handleSelectStatus = (status: StatusKey) => {
    setCurrentStatus(status);
    if (status === 'sudah_ditangani') {
      setCurrentStage(4);
      if (afterPhotoUrl || afterPhotoUrl2) setPhotoTab('after1');
    } else if (status === 'sedang_ditangani' && (currentStage < 2 || currentStage > 3)) {
      setCurrentStage(2);
    } else if (status === 'belum_ditangani' && currentStage !== 1) {
      setCurrentStage(1);
    }
  };

  // Handle Save
  const handleSaveChanges = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    // MANDATORY VALIDATION: must upload at least 1 after-photo if status is sudah_ditangani or stage 4
    if ((currentStatus === 'sudah_ditangani' || currentStage === 4) && !afterPhotoUrl.trim() && !afterPhotoUrl2.trim()) {
      setValidationError('Wajib melampirkan minimal 1 berkas foto bukti hasil perbaikan (after-photos) sebelum status laporan ditutup menjadi Selesai.');
      return;
    }

    const canDispose = isProvinsiAdmin && currentStage === 2;
    store.updateReport(report.id, {
      status: currentStatus,
      current_stage: currentStage,
      assigned_to: canDispose ? (assignedTo || null) : (report.assigned_to ?? null),
      assigned_admin_id: canDispose ? (assignedAdminId || null) : (report.assigned_admin_id ?? null),
      disposition_note: canDispose ? (dispositionNote.trim() || null) : (report.disposition_note ?? null),
      after_photo_url: (currentStatus === 'sudah_ditangani' || currentStage === 4) && afterPhotoUrl.trim() ? afterPhotoUrl : null,
      after_photo_url_2: (currentStatus === 'sudah_ditangani' || currentStage === 4) && afterPhotoUrl2.trim() ? afterPhotoUrl2 : null,
      updated_at: new Date().toISOString()
    });

    const activeStage = REPORT_STAGES.find(s => s.number === currentStage);
    const dispSuffix = canDispose && assignedAdminId && assignedTo
      ? ` & Notifikasi disposisi tugas dikirim ke ${assignedTo}!`
      : '!';
    setSaveToast(`Perubahan status ("${STATUS_CONFIG[currentStatus].label}") & Tahap ${currentStage} (${activeStage?.title}) tersimpan ke Supabase${dispSuffix}`);
    setTimeout(() => setSaveToast(''), 4500);
  };

  // Shared upload helper for both file picker and drag-and-drop
  const uploadAfterPhotoFile = async (file: File, slot: 1 | 2) => {
    if (!file.type.startsWith('image/')) {
      setValidationError('Format berkas tidak didukung. Harap unggah berkas gambar (JPG, PNG, WEBP).');
      return;
    }

    if (slot === 1) setIsUploading1(true);
    else setIsUploading2(true);
    setValidationError('');

    try {
      const fileExt = file.name.split('.').pop() || 'jpg';
      const cleanCode = report.report_code.replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = `after${slot}_${Date.now()}_${cleanCode}.${fileExt}`;
      const filePath = `reports/${fileName}`;

      const { error } = await supabase.storage
        .from('report-photos')
        .upload(filePath, file, { cacheControl: '3600', upsert: true });

      if (error) throw error;

      const { data: publicData } = supabase.storage
        .from('report-photos')
        .getPublicUrl(filePath);

      if (slot === 1) {
        setAfterPhotoUrl(publicData.publicUrl);
        setPhotoTab('after1');
      } else {
        setAfterPhotoUrl2(publicData.publicUrl);
        setPhotoTab('after2');
      }
      setSaveToast(`Foto bukti after ${slot} berhasil diunggah ke Supabase storage!`);
      setTimeout(() => setSaveToast(''), 3500);
    } catch (err: any) {
      console.warn(`[Upload ${slot}] Fallback ke local data url:`, err);
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        const result = loadEvt.target?.result as string;
        if (result) {
          if (slot === 1) {
            setAfterPhotoUrl(result);
            setPhotoTab('after1');
          } else {
            setAfterPhotoUrl2(result);
            setPhotoTab('after2');
          }
        }
      };
      reader.readAsDataURL(file);
    } finally {
      if (slot === 1) setIsUploading1(false);
      else setIsUploading2(false);
    }
  };

  const handleUploadAfterPhoto1 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadAfterPhotoFile(file, 1);
    e.target.value = '';
  };

  const handleUploadAfterPhoto2 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadAfterPhotoFile(file, 2);
    e.target.value = '';
  };

  const handleDropAfterPhoto = async (e: React.DragEvent<HTMLDivElement>, slot: 1 | 2) => {
    e.preventDefault();
    e.stopPropagation();
    if (slot === 1) setIsDragging1(false);
    else setIsDragging2(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await uploadAfterPhotoFile(file, slot);
    }
  };

  // Helper date formatter for stage descriptions
  const reportDateStr = new Date(report.created_at).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long'
  });

  return (
    <div className="space-y-6">
      
      {/* Navigation Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-2.5 min-w-0">
          <Link
            href="/laporan"
            prefetch={true}
            className="w-9 h-9 mt-0.5 rounded-xl inline-flex items-center justify-center text-[#0076F8] hover:bg-[#EAF4FF] transition-colors shrink-0"
            title="Kembali ke Daftar Laporan"
            aria-label="Kembali ke Daftar Laporan"
          >
            <ArrowLeft size={18} />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#0076F8] bg-[#EAF4FF] px-2.5 py-0.5 rounded-lg tabular-nums">
                {report.report_code}
              </span>
              <StatusBadge status={report.status} />
              <CategoryBadge category={report.category} size="sm" />
              <span className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-700">
                Tahap {currentStage}/4
              </span>
            </div>
            <h2 className="text-base font-bold text-ink-primary mt-1.5 leading-snug">{report.title}</h2>
          </div>
        </div>

        {/* Action button */}
        <div className="flex items-center gap-2">
          <Link
            href={`/donasi?report_id=${report.id}`}
            prefetch={true}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-btn bg-blue-50 border border-blue-200 text-primary text-xs font-bold hover:bg-blue-100 transition-colors shadow-sm"
            title="Hubungkan laporan ini ke program donasi publik"
          >
            <HeartHandshake size={15} />
            <span>Buka Program Donasi</span>
          </Link>
        </div>
      </div>

      {/* Notification Toast */}
      {saveToast && (
        <div className="p-3.5 rounded-card bg-blue-50 border border-blue-200 flex items-center gap-3 text-xs text-primary font-medium animate-fadeIn">
          <CheckCircle2 size={16} className="shrink-0 text-primary" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* KARTU 4 ALUR PENANGANAN LAPORAN KERUSAKAN                */}
      {/* ======================================================== */}
      <div className="card-civic p-5 bg-white border border-surface-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-surface-border">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-primary">
              <Workflow size={17} />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-ink-primary">
                Alur Penanganan Laporan Kerusakan
              </h3>
              <p className="text-[11px] text-ink-secondary">
                Klik salah satu tahapan di bawah untuk mengatur dan memutakhirkan progres penanganan ke aplikasi warga.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] font-semibold text-slate-600">
              Tahap Aktif:
            </span>
            <span className="px-2.5 py-1 rounded-md bg-primary text-white font-bold text-xs shadow-sm">
              {currentStage}. {REPORT_STAGES[currentStage - 1]?.title}
            </span>
          </div>
        </div>

        {/* 4-Stage Interactive Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {REPORT_STAGES.map((st) => {
            const isDone = currentStatus === 'sudah_ditangani' 
              ? true 
              : st.number < currentStage;
            const isActive = currentStatus !== 'sudah_ditangani' && st.number === currentStage;

            // Stage custom description matching 4-stage workflow
            let stageDesc = st.defaultDesc;
            if (st.number === 1) {
              stageDesc = `${reportDateStr} · Bukti dan lokasi laporan diverifikasi petugas DLH.`;
            } else if (st.number === 2) {
              stageDesc = assignedTo 
                ? `Diteruskan kepada unit teknis: ${assignedTo}.` 
                : 'Diteruskan kepada unit teknis DLH terkait.';
            } else if (st.number === 3) {
              stageDesc = isDone 
                ? 'Petugas telah menyelesaikan tindak lanjut lapangan.' 
                : 'Petugas sedang melakukan tindak lanjut di lapangan.';
            } else if (st.number === 4) {
              stageDesc = isDone 
                ? 'Laporan ditutup dan dokumentasi bukti after diterbitkan.' 
                : 'Menunggu penutupan laporan & foto bukti after perbaikan.';
            }

            return (
              <button
                key={st.number}
                type="button"
                onClick={() => handleSelectStage(st.number)}
                className={`text-left p-3.5 rounded-xl border transition-all relative flex flex-col justify-between ${
                  isActive 
                    ? 'bg-blue-50/90 border-blue-500 ring-2 ring-blue-500/30 shadow-md' 
                    : isDone 
                    ? 'bg-emerald-50/50 border-emerald-200 hover:border-emerald-300' 
                    : 'bg-slate-50 border-slate-200 hover:border-slate-300 opacity-80'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded ${
                      isActive ? 'bg-primary text-white' :
                      isDone ? 'bg-emerald-100 text-emerald-800' :
                      'bg-slate-200 text-slate-700'
                    }`}>
                      TAHAP 0{st.number}
                    </span>

                    {/* Status Badge */}
                    {isDone ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 size={11} className="text-emerald-700" />
                        Selesai
                      </span>
                    ) : isActive ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                        Berlangsung
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-600">
                        <Clock size={10} />
                        Menunggu
                      </span>
                    )}
                  </div>

                  <h4 className={`text-xs font-bold leading-snug ${
                    isActive ? 'text-primary' : isDone ? 'text-emerald-950' : 'text-slate-800'
                  }`}>
                    {st.title}
                  </h4>

                  <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed line-clamp-2">
                    {stageDesc}
                  </p>
                </div>

                <div className="mt-2.5 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[10.5px]">
                  <span className={`font-semibold ${
                    isActive ? 'text-primary' : 'text-slate-500'
                  }`}>
                    {isActive ? '● Sedang Aktif' : 'Klik untuk Pilih'}
                  </span>
                  <ChevronRight size={13} className={isActive ? 'text-primary' : 'text-[#0076F8]'} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Grid: 2 Balanced Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        
        {/* Left Column (7 cols): Photos, Details, Location */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Photo Preview with Before & Dual After Tabs */}
          <div className="card-civic overflow-hidden">
            <div className="p-3 bg-slate-50 border-b border-surface-border flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon size={15} className="text-[#0076F8]" />
                <span className="text-xs font-bold text-ink-primary">Dokumentasi Bukti Lapangan</span>
              </div>

              {/* Tabs: Before, After 1, After 2 */}
              <div className="flex items-center gap-1 bg-white p-1 rounded-md border border-surface-border overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setPhotoTab('before')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all ${
                    photoTab === 'before' ? 'bg-primary text-white shadow-sm' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  Foto Masuk (Before)
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoTab('after1')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all flex items-center gap-1 ${
                    photoTab === 'after1' ? 'bg-primary text-white shadow-sm' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <span>Bukti After 1</span>
                  {afterPhotoUrl && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoTab('after2')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold transition-all flex items-center gap-1 ${
                    photoTab === 'after2' ? 'bg-primary text-white shadow-sm' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <span>Bukti After 2</span>
                  {afterPhotoUrl2 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                </button>
              </div>
            </div>

            <div className="relative aspect-video w-full bg-slate-900 flex items-center justify-center overflow-hidden">
              {photoTab === 'before' ? (
                <img 
                  src={getSafeImageUrl(report.photo_url, '/assets/placeholder.svg')} 
                  alt="Foto Kerusakan Awal" 
                  className="w-full h-full object-contain"
                  onError={(e) => { (e.target as HTMLImageElement).src = '/assets/placeholder.svg'; }}
                />
              ) : photoTab === 'after1' ? (
                afterPhotoUrl ? (
                  <img 
                    src={getSafeImageUrl(afterPhotoUrl, '/assets/placeholder.svg')} 
                    alt="Foto Hasil Penanganan 1" 
                    className="w-full h-full object-contain"
                    onError={(e) => { (e.target as HTMLImageElement).src = '/assets/placeholder.svg'; }}
                  />
                ) : (
                  <div className="p-8 text-center text-slate-400">
                    <Upload size={28} className="mx-auto mb-2 text-[#0076F8]" />
                    <p className="text-xs">Belum ada Foto Bukti After 1.</p>
                    <p className="text-[11px] text-slate-500 mt-1">Unggah berkas foto di panel kanan.</p>
                  </div>
                )
              ) : (
                afterPhotoUrl2 ? (
                  <img 
                    src={getSafeImageUrl(afterPhotoUrl2, '/assets/placeholder.svg')} 
                    alt="Foto Hasil Penanganan 2" 
                    className="w-full h-full object-contain"
                    onError={(e) => { (e.target as HTMLImageElement).src = '/assets/placeholder.svg'; }}
                  />
                ) : (
                  <div className="p-8 text-center text-slate-400">
                    <Upload size={28} className="mx-auto mb-2 text-[#0076F8]" />
                    <p className="text-xs">Belum ada Foto Bukti After 2 (Opsional).</p>
                    <p className="text-[11px] text-slate-500 mt-1">Unggah berkas foto kedua di panel kanan.</p>
                  </div>
                )
              )}
            </div>

            {/* Photo thumbnails strip */}
            <div className="p-3 bg-slate-50 border-t border-surface-border flex flex-wrap items-center gap-3">
              <div 
                onClick={() => setPhotoTab('before')}
                className={`cursor-pointer rounded-lg overflow-hidden border-2 w-16 h-12 relative ${
                  photoTab === 'before' ? 'border-primary ring-2 ring-primary/20' : 'border-slate-300 opacity-70'
                }`}
              >
                <img 
                  src={getSafeImageUrl(report.photo_url, '/assets/placeholder.svg')} 
                  alt="Before" 
                  className="w-full h-full object-cover" 
                />
                <span className="absolute bottom-0 inset-x-0 bg-black/60 text-[9px] text-white text-center font-bold">
                  Before
                </span>
              </div>

              <div 
                onClick={() => setPhotoTab('after1')}
                className={`cursor-pointer rounded-lg overflow-hidden border-2 w-16 h-12 relative ${
                  photoTab === 'after1' ? 'border-primary ring-2 ring-primary/20' : 'border-slate-300 opacity-70'
                }`}
              >
                {afterPhotoUrl ? (
                  <img 
                    src={getSafeImageUrl(afterPhotoUrl, '/assets/placeholder.svg')} 
                    alt="After 1" 
                    className="w-full h-full object-cover" 
                  />
                ) : (
                  <div className="w-full h-full bg-slate-200 flex items-center justify-center text-[9px] text-slate-500 font-bold">
                    Kosong
                  </div>
                )}
                <span className="absolute bottom-0 inset-x-0 bg-blue-900/70 text-[9px] text-white text-center font-bold">
                  After 1
                </span>
              </div>

              <div 
                onClick={() => setPhotoTab('after2')}
                className={`cursor-pointer rounded-lg overflow-hidden border-2 w-16 h-12 relative ${
                  photoTab === 'after2' ? 'border-primary ring-2 ring-primary/20' : 'border-slate-300 opacity-70'
                }`}
              >
                {afterPhotoUrl2 ? (
                  <img 
                    src={getSafeImageUrl(afterPhotoUrl2, '/assets/placeholder.svg')} 
                    alt="After 2" 
                    className="w-full h-full object-cover" 
                  />
                ) : (
                  <div className="w-full h-full bg-slate-200 flex items-center justify-center text-[9px] text-slate-500 font-bold">
                    Kosong
                  </div>
                )}
                <span className="absolute bottom-0 inset-x-0 bg-blue-900/70 text-[9px] text-white text-center font-bold">
                  After 2
                </span>
              </div>

              <div className="text-[11px] text-ink-muted sm:ml-auto w-full sm:w-auto">
                Maksimal 2 foto bukti pemulihan tersambung ke Supabase Storage.
              </div>
            </div>
          </div>

          {/* Description & Location */}
          <div className="card-civic p-5 space-y-4">
            <div>
              <h3 className="text-xs font-bold text-ink-secondary uppercase tracking-wider mb-1.5">
                Uraian Kerusakan Lingkungan
              </h3>
              <p className="text-xs text-ink-primary leading-relaxed">
                {report.description}
              </p>
            </div>

            <div className="pt-3 border-t border-surface-border">
              <h3 className="text-xs font-bold text-ink-secondary uppercase tracking-wider mb-2">
                Titik Lokasi &amp; Koordinat
              </h3>
              <div className="flex items-start gap-2 text-xs text-ink-primary mb-3">
                <MapPin size={15} className="text-red-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">{report.region}</span> — {report.location}
                  <span className="block font-mono text-[11px] text-ink-muted mt-0.5">
                    Lat: {report.latitude}, Long: {report.longitude}
                  </span>
                </div>
              </div>

              {/* Mini Map Preview */}
              <div className="h-64 sm:h-72 w-full rounded-xl overflow-hidden">
                <MiniMap reports={[report]} />
              </div>
            </div>
          </div>

          {/* Reporter Identity */}
          <div className="card-civic p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-ink-secondary uppercase tracking-wider">
                Identitas &amp; Kontak Pelapor
              </h3>
              {report.is_anonymous ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                  <ShieldCheck size={12} />
                  Anonim di Publik
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-primary border border-blue-200">
                  <User size={12} />
                  Pelapor Terbuka
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-surface-border">
                <span className="text-[11px] text-ink-muted block mb-0.5">
                  Nama Asli Pelapor {report.is_anonymous ? '(Terlihat Khusus Admin)' : ''}
                </span>
                <span className="font-bold text-ink-primary">{realReporterName}</span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-surface-border">
                <span className="text-[11px] text-ink-muted block mb-0.5">No. Telepon / WA</span>
                <span className="font-bold text-ink-primary font-mono">{realReporterPhone}</span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-surface-border">
                <span className="text-[11px] text-ink-muted block mb-0.5">Alamat Email Pelapor</span>
                <span className="font-bold text-ink-primary truncate block">{realReporterEmail}</span>
              </div>
            </div>

            <div className="mt-3 p-3 rounded-lg bg-blue-50/60 border border-blue-100 text-xs flex items-start gap-2">
              <MapPin size={14} className="text-primary shrink-0 mt-0.5" />
              <div>
                <span className="text-[11px] text-ink-muted block mb-0.5">Lokasi GPS Pelapor (Verifikasi Admin)</span>
                <span className="font-semibold text-ink-primary leading-relaxed">{realReporterLocation}</span>
              </div>
            </div>
          </div>

        </div>

        {/* Right Column (5 cols): Follow-up, Stages & Status Panel */}
        <div className="lg:col-span-5 space-y-6">
          
          <div className="card-civic p-5">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-surface-border">
              <h3 className="text-sm font-bold text-ink-primary">
                Panel Kontrol Penanganan Laporan
              </h3>
              <span className="text-[11px] font-bold text-primary bg-primary-soft px-2 py-0.5 rounded">
                Admin DLH
              </span>
            </div>

            {validationError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2 animate-fadeIn">
                <AlertCircle size={15} className="shrink-0 mt-0.5 text-red-600" />
                <div className="leading-relaxed font-medium">{validationError}</div>
              </div>
            )}

            <form onSubmit={handleSaveChanges} className="space-y-4">
              
              {/* 1. Status Selector (3 Status) */}
              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  1. Status Laporan Utama (3 Status)
                </label>
                <select
                  value={currentStatus}
                  onChange={(e) => handleSelectStatus(e.target.value as StatusKey)}
                  className="w-full h-10 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-bold text-ink-primary focus:bg-white focus:outline-none focus:border-[#0076F8] cursor-pointer"
                >
                  <option value="belum_ditangani">Menunggu (Belum Ditangani)</option>
                  <option value="sedang_ditangani">Diproses / Berlangsung (Sedang Ditangani)</option>
                  <option value="sudah_ditangani">Selesai (Sudah Ditangani / Pulih)</option>
                </select>
              </div>

              {/* 2. Current Stage Selector (4 Tahapan) */}
              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  2. Alur Tahapan Penanganan (4 Tahap)
                </label>
                <select
                  value={currentStage}
                  onChange={(e) => handleSelectStage(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:border-[#0076F8] cursor-pointer"
                >
                  {REPORT_STAGES.map(s => (
                    <option key={s.number} value={s.number}>
                      Tahap {s.number}: {s.title} ({s.statusGroup === 'belum_ditangani' ? 'Menunggu' : s.statusGroup === 'sedang_ditangani' ? 'Berlangsung' : 'Selesai'})
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-ink-muted mt-1 block">
                  Perubahan tahap akan disinkronkan langsung ke kartu linimasa aplikasi mobile warga.
                </span>
              </div>

              {/* 3. Disposisi Unit Pelaksana — HANYA MUNCUL di Tahap 2 (Disposisi ke Unit) untuk DLH Provinsi */}
              {isProvinsiAdmin && currentStage === 2 && (
              <div className="p-3.5 rounded-xl bg-indigo-50/40 border border-indigo-100 space-y-2.5 animate-fadeIn">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-ink-primary flex items-center gap-1.5">
                    <Building2 size={14} className="text-indigo-600" />
                    <span>3. Disposisi Unit Pelaksana</span>
                  </label>
                  <span className="text-[10px] font-bold text-indigo-600 bg-white px-2 py-0.5 rounded border border-indigo-200">
                    Notif Tugas Otomatis
                  </span>
                </div>

                <select
                  value={assignedAdminId}
                  onChange={(e) => {
                    const selectedId = e.target.value;
                    setAssignedAdminId(selectedId);
                    const unit = adminUnitOptions.find((u) => u.id === selectedId);
                    setAssignedTo(unit ? unit.name : '');
                  }}
                  className="w-full h-10 px-3 rounded-btn border border-surface-border bg-white text-xs font-semibold text-ink-primary focus:outline-none focus:border-[#0076F8] cursor-pointer"
                >
                  <option value="">-- Pilih Instansi / Admin DLH Pelaksana --</option>
                  {adminUnitOptions.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      • [WILAYAH] {unit.name} ({unit.domicile})
                    </option>
                  ))}
                </select>

                {assignedAdminId && (
                  <div>
                    <label className="block text-[11px] font-semibold text-ink-secondary mb-1">
                      Pesan / Instruksi Penugasan untuk {assignedTo}
                    </label>
                    <textarea
                      rows={2}
                      value={dispositionNote}
                      onChange={(e) => setDispositionNote(e.target.value)}
                      placeholder={`Contoh: Mohon ${assignedTo} segera lakukan verifikasi lapangan dan penanganan di ${report.location}.`}
                      className="w-full p-2.5 rounded-btn border border-indigo-200 bg-white text-xs text-ink-primary focus:outline-none focus:border-[#0076F8]"
                    />
                    <span className="text-[10.5px] text-indigo-700 mt-1 flex items-center gap-1">
                      <Send size={11} />
                      Notifikasi tugas akan langsung muncul di panel admin {assignedTo}.
                    </span>
                  </div>
                )}

                {report.assigned_to && report.disposition_note && (
                  <div className="p-2.5 rounded-lg bg-white border border-indigo-100 text-[11px] text-ink-secondary">
                    <span className="font-bold text-indigo-700 block">Disposisi Aktif ({report.assigned_to}):</span>
                    <span className="mt-0.5 block">{report.disposition_note}</span>
                  </div>
                )}
              </div>
              )}

              {/* 4. Dual After Photos Upload (Drag & Drop) — HANYA MUNCUL di Tahap 4 / Laporan Selesai */}
              {(currentStatus === 'sudah_ditangani' || currentStage === 4) && (
              <div className="p-3.5 rounded-xl bg-blue-50/50 border border-blue-200 space-y-3 animate-fadeIn">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-ink-primary">
                    Unggah Bukti After Perbaikan (Drag &amp; Drop)
                  </label>
                  <span className="text-[11px] text-red-600 font-bold">*Wajib minimal 1</span>
                </div>

                {/* Hidden File Inputs */}
                <input 
                  type="file" 
                  ref={fileInputRef1} 
                  accept="image/*" 
                  className="hidden" 
                  onChange={handleUploadAfterPhoto1} 
                />
                <input 
                  type="file" 
                  ref={fileInputRef2} 
                  accept="image/*" 
                  className="hidden" 
                  onChange={handleUploadAfterPhoto2} 
                />

                {/* Foto After 1 Dropzone */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-700 flex items-center justify-between">
                    <span>Foto Bukti After 1 (Utama)</span>
                    {afterPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setAfterPhotoUrl('')}
                        className="text-red-500 hover:text-red-700 text-[10px] flex items-center gap-0.5"
                      >
                        <Trash2 size={11} /> Hapus
                      </button>
                    )}
                  </span>
                  <div
                    onDragOver={(e) => { e.preventDefault(); setIsDragging1(true); }}
                    onDragLeave={(e) => { e.preventDefault(); setIsDragging1(false); }}
                    onDrop={(e) => handleDropAfterPhoto(e, 1)}
                    onClick={() => !isUploading1 && fileInputRef1.current?.click()}
                    className={`cursor-pointer rounded-xl border-2 border-dashed p-3 transition-all text-center ${
                      isDragging1
                        ? 'border-primary bg-blue-100/70 scale-[1.01]'
                        : afterPhotoUrl
                        ? 'border-emerald-300 bg-white'
                        : 'border-blue-300 bg-white/80 hover:bg-blue-50/70 hover:border-primary'
                    }`}
                  >
                    {isUploading1 ? (
                      <div className="py-3 flex flex-col items-center gap-1.5 text-primary">
                        <Loader2 size={20} className="animate-spin" />
                        <span className="text-[11px] font-semibold">Mengunggah Foto After 1...</span>
                      </div>
                    ) : afterPhotoUrl ? (
                      <div className="flex items-center gap-3 text-left">
                        <img
                          src={getSafeImageUrl(afterPhotoUrl, '/assets/placeholder.svg')}
                          alt="Preview After 1"
                          className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-bold text-emerald-700 block">Foto After 1 Terlampir</span>
                          <span className="text-[10px] text-slate-500 block truncate">Tarik &amp; lepas atau klik untuk mengganti</span>
                        </div>
                      </div>
                    ) : (
                      <div className="py-2 flex flex-col items-center gap-1 text-slate-600">
                        <Upload size={18} className="text-primary" />
                        <span className="text-[11px] font-semibold text-ink-primary">
                          Tarik &amp; lepas foto di sini, atau klik untuk memilih
                        </span>
                        <span className="text-[10px] text-ink-muted">Format JPG, PNG, WEBP</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Foto After 2 Dropzone */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-700 flex items-center justify-between">
                    <span>Foto Bukti After 2 (Tambahan / Opsional)</span>
                    {afterPhotoUrl2 && (
                      <button
                        type="button"
                        onClick={() => setAfterPhotoUrl2('')}
                        className="text-red-500 hover:text-red-700 text-[10px] flex items-center gap-0.5"
                      >
                        <Trash2 size={11} /> Hapus
                      </button>
                    )}
                  </span>
                  <div
                    onDragOver={(e) => { e.preventDefault(); setIsDragging2(true); }}
                    onDragLeave={(e) => { e.preventDefault(); setIsDragging2(false); }}
                    onDrop={(e) => handleDropAfterPhoto(e, 2)}
                    onClick={() => !isUploading2 && fileInputRef2.current?.click()}
                    className={`cursor-pointer rounded-xl border-2 border-dashed p-3 transition-all text-center ${
                      isDragging2
                        ? 'border-primary bg-blue-100/70 scale-[1.01]'
                        : afterPhotoUrl2
                        ? 'border-emerald-300 bg-white'
                        : 'border-slate-300 bg-white/80 hover:bg-blue-50/70 hover:border-primary'
                    }`}
                  >
                    {isUploading2 ? (
                      <div className="py-3 flex flex-col items-center gap-1.5 text-primary">
                        <Loader2 size={20} className="animate-spin" />
                        <span className="text-[11px] font-semibold">Mengunggah Foto After 2...</span>
                      </div>
                    ) : afterPhotoUrl2 ? (
                      <div className="flex items-center gap-3 text-left">
                        <img
                          src={getSafeImageUrl(afterPhotoUrl2, '/assets/placeholder.svg')}
                          alt="Preview After 2"
                          className="w-16 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-[11px] font-bold text-emerald-700 block">Foto After 2 Terlampir</span>
                          <span className="text-[10px] text-slate-500 block truncate">Tarik &amp; lepas atau klik untuk mengganti</span>
                        </div>
                      </div>
                    ) : (
                      <div className="py-2 flex flex-col items-center gap-1 text-slate-600">
                        <Upload size={18} className="text-[#0076F8]" />
                        <span className="text-[11px] font-semibold text-ink-primary">
                          Tarik &amp; lepas foto kedua di sini, atau klik untuk memilih
                        </span>
                        <span className="text-[10px] text-ink-muted">Opsional — Format JPG, PNG, WEBP</span>
                      </div>
                    )}
                  </div>
                </div>

              </div>
              )}

              {/* Submit CTA */}
              <div className="pt-2">
                <button
                  type="submit"
                  className="w-full h-11 rounded-btn btn-primary-gradient font-bold text-xs tracking-wide shadow-md flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
                >
                  <FileCheck2 size={16} />
                  <span>Simpan Perubahan &amp; Kirim Notifikasi ke Warga</span>
                </button>
              </div>

            </form>
          </div>

          {/* Audit Konsistensi Spasial & AI (sejajar rapi di kolom kanan) */}
          <GeoAuditPanel report={report} />

          {/* Quick Info Box */}
          <div className="card-civic p-4 bg-slate-50 border border-surface-border">
            <h4 className="text-xs font-bold text-ink-primary mb-2 flex items-center gap-1.5">
              <Sparkles size={14} className="text-primary" />
              <span>Sinkronisasi Otomatis Aplikasi Warga</span>
            </h4>
            <p className="text-[11px] text-ink-secondary leading-relaxed">
              Setiap kali admin menekan tombol Simpan, data di Supabase (tabel <code className="font-mono bg-white px-1 py-0.5 rounded border">reports</code> dan <code className="font-mono bg-white px-1 py-0.5 rounded border">notifications</code>) otomatis terbarukan sehingga gawai pelapor menerima notifikasi pembaruan secara real-time.
            </p>
          </div>

        </div>

      </div>

    </div>
  );
}
