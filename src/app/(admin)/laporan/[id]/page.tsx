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
  MessageCircle,
  Heart
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import { CATEGORY_CONFIG, STATUS_CONFIG, REPORT_STAGES, getSafeImageUrl } from '@/lib/constants';
import { StatusKey } from '@/types';
import { CategoryBadge } from '@/components/CategoryBadge';
import { StatusBadge } from '@/components/StatusBadge';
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
  const [adminNotes, setAdminNotes] = useState('');
  
  // Dual After Photos (Maksimal 2 Gambar)
  const [afterPhotoUrl, setAfterPhotoUrl] = useState('');
  const [afterPhotoUrl2, setAfterPhotoUrl2] = useState('');
  const [photoTab, setPhotoTab] = useState<'before' | 'after1' | 'after2'>('before');

  const [saveToast, setSaveToast] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isUploading1, setIsUploading1] = useState(false);
  const [isUploading2, setIsUploading2] = useState(false);

  // Data Profil Pelapor dari Supabase (terbuka khusus admin)
  const [reporterProfile, setReporterProfile] = useState<{
    full_name: string;
    phone: string;
    email: string;
    avatar_url?: string;
  } | null>(null);

  const fileInputRef1 = useRef<HTMLInputElement | null>(null);
  const fileInputRef2 = useRef<HTMLInputElement | null>(null);
  const supabase = createClient();

  // Sinkronkan data profil pelapor dari tabel profiles Supabase
  useEffect(() => {
    let isMounted = true;
    async function loadReporterProfile() {
      if (!report) return;

      // 1. Cek langsung via report.user_id jika ada
      if (report.user_id) {
        try {
          const { data, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', report.user_id)
            .limit(1);

          if (!error && data && data.length > 0 && isMounted) {
            const p = data[0];
            let foundPhone = p.phone || report.reporter_phone || '';
            
            // Jika nomor telepon masih kosong di row ini, cek row profile lain yang sama emailnya
            if (!foundPhone && p.email) {
              const { data: siblingData } = await supabase
                .from('profiles')
                .select('phone')
                .eq('email', p.email)
                .neq('phone', '')
                .limit(1);
              if (siblingData && siblingData[0]?.phone) {
                foundPhone = siblingData[0].phone;
              }
            }

            setReporterProfile({
              full_name: p.full_name || report.reporter_name || 'Warga Pelapor',
              phone: foundPhone,
              email: p.email || report.reporter_email || '',
              avatar_url: p.avatar_url || ''
            });
            return;
          }
        } catch (e) {
          console.warn('[Reporter Lookup by user_id]', e);
        }
      }

      // 2. Cek via reporter_email atau reporter_name jika user_id belum ada
      if (report.reporter_email || report.reporter_name) {
        try {
          let query = supabase.from('profiles').select('*');
          if (report.reporter_email) {
            query = query.ilike('email', report.reporter_email);
          } else {
            query = query.ilike('full_name', report.reporter_name);
          }
          const { data, error } = await query.limit(1);
          if (!error && data && data.length > 0 && isMounted) {
            const p = data[0];
            setReporterProfile({
              full_name: p.full_name || report.reporter_name || 'Warga Pelapor',
              phone: p.phone || report.reporter_phone || '',
              email: p.email || report.reporter_email || '',
              avatar_url: p.avatar_url || ''
            });
            return;
          }
        } catch (e) {
          console.warn('[Reporter Lookup by email/name]', e);
        }
      }

      // 3. Fallback ke atribut di record laporan
      if (isMounted) {
        setReporterProfile({
          full_name: report.reporter_name || 'Warga Pelapor',
          phone: report.reporter_phone || '',
          email: report.reporter_email || '',
          avatar_url: ''
        });
      }
    }

    loadReporterProfile();
    return () => { isMounted = false; };
  }, [report, supabase]);

  useEffect(() => {
    if (report) {
      setCurrentStatus(report.status);
      const stage = report.current_stage || (
        report.status === 'sudah_ditangani' ? 8 :
        report.status === 'sedang_ditangani' ? 6 : 1
      );
      setCurrentStage(stage);
      setAssignedTo(report.assigned_to || 'Satgas Lapangan');
      setAdminNotes(report.admin_notes || '');
      setAfterPhotoUrl(report.after_photo_url || '');
      setAfterPhotoUrl2(report.after_photo_url_2 || '');

      if (report.after_photo_url || report.after_photo_url_2) {
        if (report.status === 'sudah_ditangani' || stage === 8) {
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
    if (stageNum === 8 && (afterPhotoUrl || afterPhotoUrl2)) {
      setPhotoTab('after1');
    }
  };

  // Handle status selection
  const handleSelectStatus = (status: StatusKey) => {
    setCurrentStatus(status);
    if (status === 'sudah_ditangani') {
      setCurrentStage(8);
      if (afterPhotoUrl || afterPhotoUrl2) setPhotoTab('after1');
    } else if (status === 'sedang_ditangani' && (currentStage < 4 || currentStage > 7)) {
      setCurrentStage(6);
    } else if (status === 'belum_ditangani' && currentStage > 3) {
      setCurrentStage(1);
    }
  };

  // Handle Save & Kirim Notifikasi ke Warga Pelapor
  const handleSaveChanges = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    // MANDATORY VALIDATION: must upload at least 1 after-photo if status is sudah_ditangani or stage 8
    if ((currentStatus === 'sudah_ditangani' || currentStage === 8) && !afterPhotoUrl.trim() && !afterPhotoUrl2.trim()) {
      setValidationError('Wajib melampirkan minimal 1 berkas foto bukti hasil penanganan (after-photos) sebelum status laporan ditutup menjadi Selesai.');
      return;
    }

    // 1. Simpan perubahan ke Store & Supabase reports
    store.updateReport(report.id, {
      status: currentStatus,
      current_stage: currentStage,
      assigned_to: assignedTo,
      admin_notes: adminNotes,
      after_photo_url: afterPhotoUrl.trim() ? afterPhotoUrl : null,
      after_photo_url_2: afterPhotoUrl2.trim() ? afterPhotoUrl2 : null,
      updated_at: new Date().toISOString()
    });

    const activeStage = REPORT_STAGES.find(s => s.number === currentStage);
    const targetName = reporterProfile?.full_name || report.reporter_name || 'Pelapor';
    const targetEmail = reporterProfile?.email || report.reporter_email || '';

    // 2. Kirim notifikasi pembaruan ke Supabase notifications untuk user terkait
    try {
      const notifItem: any = {
        title: `Laporan #${report.report_code} Ditanggapi`,
        message: `Laporan Anda "${report.title}" telah ditanggapi. Status kini: ${STATUS_CONFIG[currentStatus].label} (Tahap ${currentStage}: ${activeStage?.title || 'Proses'}). ${adminNotes ? 'Catatan petugas: ' + adminNotes : ''}`,
        type: 'report_update',
        report_id: report.id,
        is_read: false,
        created_at: new Date().toISOString()
      };

      if (report.user_id) {
        notifItem.user_id = report.user_id;
      }

      await supabase.from('notifications').insert(notifItem);
    } catch (notifErr) {
      console.warn('[handleSaveChanges] Catatan: Insert notifikasi database:', notifErr);
    }

    // 3. Tampilkan toast konfirmasi berhasil ditanggapi & dikirim ke warga pelapor
    setSaveToast(`Laporan #${report.report_code} berhasil ditanggapi! Notifikasi status ("${STATUS_CONFIG[currentStatus].label}") & Tahap ${currentStage} otomatis dikirimkan ke pelapor (${targetName}${targetEmail ? ' · ' + targetEmail : ''}).`);
    setTimeout(() => setSaveToast(''), 5500);
  };

  // Upload Photo 1
  const handleUploadAfterPhoto1 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading1(true);
    setValidationError('');

    try {
      const fileExt = file.name.split('.').pop() || 'jpg';
      const cleanCode = report.report_code.replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = `after1_${Date.now()}_${cleanCode}.${fileExt}`;
      const filePath = `reports/${fileName}`;

      const { error } = await supabase.storage
        .from('report-photos')
        .upload(filePath, file, { cacheControl: '3600', upsert: true });

      if (error) throw error;

      const { data: publicData } = supabase.storage
        .from('report-photos')
        .getPublicUrl(filePath);

      setAfterPhotoUrl(publicData.publicUrl);
      setPhotoTab('after1');
      setSaveToast('Foto bukti after 1 berhasil diunggah ke Supabase storage!');
      setTimeout(() => setSaveToast(''), 3500);
    } catch (err: any) {
      console.warn('[Upload 1] Fallback ke local data url:', err);
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        const result = loadEvt.target?.result as string;
        if (result) {
          setAfterPhotoUrl(result);
          setPhotoTab('after1');
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsUploading1(false);
    }
  };

  // Upload Photo 2
  const handleUploadAfterPhoto2 = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading2(true);
    setValidationError('');

    try {
      const fileExt = file.name.split('.').pop() || 'jpg';
      const cleanCode = report.report_code.replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = `after2_${Date.now()}_${cleanCode}.${fileExt}`;
      const filePath = `reports/${fileName}`;

      const { error } = await supabase.storage
        .from('report-photos')
        .upload(filePath, file, { cacheControl: '3600', upsert: true });

      if (error) throw error;

      const { data: publicData } = supabase.storage
        .from('report-photos')
        .getPublicUrl(filePath);

      setAfterPhotoUrl2(publicData.publicUrl);
      setPhotoTab('after2');
      setSaveToast('Foto bukti after 2 berhasil diunggah ke Supabase storage!');
      setTimeout(() => setSaveToast(''), 3500);
    } catch (err: any) {
      console.warn('[Upload 2] Fallback ke local data url:', err);
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        const result = loadEvt.target?.result as string;
        if (result) {
          setAfterPhotoUrl2(result);
          setPhotoTab('after2');
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsUploading2(false);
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
        <div className="flex items-center gap-3">
          <Link
            href="/laporan"
            prefetch={true}
            className="p-2 rounded-btn bg-white border border-surface-border text-ink-secondary hover:text-primary transition-colors shadow-subtle"
            title="Kembali ke Daftar Laporan"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-primary bg-primary-soft px-2 py-0.5 rounded border border-blue-200 tabular-nums">
                {report.report_code}
              </span>
              <StatusBadge status={report.status} />
              <CategoryBadge category={report.category} size="sm" />
              <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                Tahap {currentStage}/8
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold bg-rose-50 text-rose-600 border border-rose-200 shadow-sm" title="Jumlah Dukungan Warga (report_supports)">
                <Heart size={12} className={(report.support_count ?? 0) > 0 ? 'fill-rose-500 text-rose-500' : 'text-rose-400'} />
                <span>{report.support_count ?? 0} Dukungan</span>
              </span>
            </div>
            <h2 className="text-base font-bold text-ink-primary mt-1">{report.title}</h2>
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
      {/* KARTU 8 ALUR PENANGANAN LAPORAN KERUSAKAN                */}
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

        {/* 8-Stage Interactive Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {REPORT_STAGES.map((st) => {
            const isDone = currentStatus === 'sudah_ditangani' 
              ? true 
              : st.number < currentStage;
            const isActive = currentStatus !== 'sudah_ditangani' && st.number === currentStage;
            const isWaiting = currentStatus !== 'sudah_ditangani' && st.number > currentStage;

            // Stage custom description matching requirements
            let stageDesc = st.defaultDesc;
            if (st.number === 1) {
              stageDesc = `${reportDateStr} · Laporan berhasil diterima sistem.`;
            } else if (st.number === 2) {
              stageDesc = `${reportDateStr} · Teridentifikasi sebagai permasalahan ${report.category}.`;
            } else if (st.number === 3) {
              stageDesc = `${reportDateStr} · Bukti dan lokasi dinyatakan sesuai.`;
            } else if (st.number === 4) {
              stageDesc = assignedTo 
                ? `Diteruskan kepada unit teknis: ${assignedTo}.` 
                : 'Diteruskan kepada unit teknis terkait.';
            } else if (st.number === 5) {
              stageDesc = 'Rencana tindak lanjut disusun oleh tim lapangan.';
            } else if (st.number === 6) {
              stageDesc = isDone 
                ? 'Petugas telah menyelesaikan tindak lanjut lapangan.' 
                : 'Petugas sedang melakukan tindak lanjut.';
            } else if (st.number === 7) {
              stageDesc = isDone 
                ? 'Pemeriksaan hasil dan mutu pemulihan telah diverifikasi.' 
                : 'Pemeriksaan hasil tindak lanjut.';
            } else if (st.number === 8) {
              stageDesc = isDone 
                ? 'Laporan ditutup dan dokumentasi bukti after diterbitkan.' 
                : 'Menunggu penutupan laporan & berkas after.';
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
                  <ChevronRight size={13} className={isActive ? 'text-primary' : 'text-slate-400'} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Grid: 2 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column (7 cols): Photos, Details, Location */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Photo Preview with Before & Dual After Tabs */}
          <div className="card-civic overflow-hidden">
            <div className="p-3 bg-slate-50 border-b border-surface-border flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon size={15} className="text-ink-secondary" />
                <span className="text-xs font-bold text-ink-primary">Dokumentasi Bukti Lapangan</span>
              </div>

              {/* Tabs: Before, After 1, After 2 */}
              <div className="flex items-center gap-1 bg-white p-1 rounded-md border border-surface-border">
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
                  src={getSafeImageUrl(report.photo_url, '/assets/laporan_foto_1.png')} 
                  alt="Foto Kerusakan Awal" 
                  className="w-full h-full object-contain"
                  onError={(e) => { (e.target as HTMLImageElement).src = '/assets/laporan_foto_1.png'; }}
                />
              ) : photoTab === 'after1' ? (
                afterPhotoUrl ? (
                  <img 
                    src={getSafeImageUrl(afterPhotoUrl, '/assets/donasi_foto_1.png')} 
                    alt="Foto Hasil Penanganan 1" 
                    className="w-full h-full object-contain"
                    onError={(e) => { (e.target as HTMLImageElement).src = '/assets/donasi_foto_1.png'; }}
                  />
                ) : (
                  <div className="p-8 text-center text-slate-400">
                    <Upload size={28} className="mx-auto mb-2 text-slate-500" />
                    <p className="text-xs">Belum ada Foto Bukti After 1.</p>
                    <p className="text-[11px] text-slate-500 mt-1">Unggah berkas foto di panel kanan.</p>
                  </div>
                )
              ) : (
                afterPhotoUrl2 ? (
                  <img 
                    src={getSafeImageUrl(afterPhotoUrl2, '/assets/donasi_foto_2.png')} 
                    alt="Foto Hasil Penanganan 2" 
                    className="w-full h-full object-contain"
                    onError={(e) => { (e.target as HTMLImageElement).src = '/assets/donasi_foto_2.png'; }}
                  />
                ) : (
                  <div className="p-8 text-center text-slate-400">
                    <Upload size={28} className="mx-auto mb-2 text-slate-500" />
                    <p className="text-xs">Belum ada Foto Bukti After 2 (Opsional).</p>
                    <p className="text-[11px] text-slate-500 mt-1">Unggah berkas foto kedua di panel kanan.</p>
                  </div>
                )
              )}
            </div>

            {/* Photo thumbnails strip */}
            <div className="p-3 bg-slate-50 border-t border-surface-border flex items-center gap-3">
              <div 
                onClick={() => setPhotoTab('before')}
                className={`cursor-pointer rounded-lg overflow-hidden border-2 w-16 h-12 relative ${
                  photoTab === 'before' ? 'border-primary ring-2 ring-primary/20' : 'border-slate-300 opacity-70'
                }`}
              >
                <img 
                  src={getSafeImageUrl(report.photo_url, '/assets/laporan_foto_1.png')} 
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
                    src={getSafeImageUrl(afterPhotoUrl, '/assets/donasi_foto_1.png')} 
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
                    src={getSafeImageUrl(afterPhotoUrl2, '/assets/donasi_foto_2.png')} 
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

              <div className="text-[11px] text-ink-muted ml-auto">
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
              <div className="h-64 sm:h-72 w-full rounded-xl overflow-hidden border border-surface-border relative shadow-subtle">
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
                  Anonim di Publik (Terbuka untuk Admin)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-primary border border-blue-200">
                  <User size={12} />
                  Pelapor Terbuka
                </span>
              )}
            </div>

            {report.is_anonymous && (
              <div className="p-2.5 mb-3.5 rounded-lg bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2 leading-relaxed">
                <ShieldCheck size={14} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  Pelapor memilih mode <strong>Anonim</strong> untuk publik. Namun hak akses administrator mengizinkan Anda melihat kontak langsung warga di bawah ini untuk keperluan koordinasi &amp; tanggapan.
                </div>
              </div>
            )}

            {(() => {
              const displayedName = reporterProfile?.full_name || report.reporter_name || 'Warga Pelapor';
              const displayedPhone = reporterProfile?.phone || report.reporter_phone || '';
              const displayedEmail = reporterProfile?.email || report.reporter_email || '';
              const cleanWaPhone = displayedPhone.replace(/\D/g, '').replace(/^0/, '62');

              return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs">
                  {/* Nama Lengkap */}
                  <div className="p-3 rounded-lg bg-slate-50 border border-surface-border">
                    <span className="text-[11px] text-ink-muted block mb-0.5">Nama Lengkap</span>
                    <span className="font-bold text-ink-primary capitalize">{displayedName}</span>
                    {report.is_anonymous && (
                      <span className="text-[10px] text-amber-600 block mt-0.5 font-medium">*Nama Asli Akun</span>
                    )}
                  </div>

                  {/* No. Telepon / WhatsApp */}
                  <div className="p-3 rounded-lg bg-slate-50 border border-surface-border">
                    <span className="text-[11px] text-ink-muted block mb-0.5">No. Telepon / WA</span>
                    {displayedPhone ? (
                      <div>
                        <span className="font-bold text-ink-primary font-mono">{displayedPhone}</span>
                        {cleanWaPhone && cleanWaPhone.length >= 8 && (
                          <a
                            href={`https://wa.me/${cleanWaPhone}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-[10.5px] font-bold text-emerald-600 hover:text-emerald-700 hover:underline mt-1"
                          >
                            <MessageCircle size={11} />
                            <span>Hubungi WA</span>
                          </a>
                        )}
                      </div>
                    ) : (
                      <span className="font-bold text-ink-muted">-</span>
                    )}
                  </div>

                  {/* Alamat Email */}
                  <div className="p-3 rounded-lg bg-slate-50 border border-surface-border">
                    <span className="text-[11px] text-ink-muted block mb-0.5">Alamat Email</span>
                    {displayedEmail ? (
                      <div>
                        <span className="font-bold text-ink-primary truncate block" title={displayedEmail}>
                          {displayedEmail}
                        </span>
                        <a
                          href={`mailto:${displayedEmail}`}
                          className="flex items-center gap-1 text-[10.5px] font-bold text-primary hover:underline mt-1"
                        >
                          <Mail size={11} />
                          <span>Kirim Email</span>
                        </a>
                      </div>
                    ) : (
                      <span className="font-bold text-ink-muted">-</span>
                    )}
                  </div>
                </div>
              );
            })()}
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
                Admin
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
                  className="w-full h-10 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-bold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
                >
                  <option value="belum_ditangani">Menunggu (Belum Ditangani)</option>
                  <option value="sedang_ditangani">Diproses / Berlangsung (Sedang Ditangani)</option>
                  <option value="sudah_ditangani">Selesai (Sudah Ditangani / Pulih)</option>
                </select>
              </div>

              {/* 2. Current Stage Selector (8 Tahapan) */}
              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  2. Alur Tahapan Penanganan (8 Tahap)
                </label>
                <select
                  value={currentStage}
                  onChange={(e) => handleSelectStage(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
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

              {/* 3. Disposisi Unit Pelaksana */}
              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  3. Disposisi Unit Pelaksana
                </label>
                <input
                  type="text"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  placeholder="Contoh: Satgas Kebersihan Kota Pangkalpinang"
                  className="w-full h-10 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              {/* 4. Dual After Photos Upload (Maksimal 2 Gambar) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-ink-primary">
                    4. Unggah Bukti After (Maksimal 2 Gambar)
                  </label>
                  {(currentStatus === 'sudah_ditangani' || currentStage === 8) && (
                    <span className="text-[11px] text-red-600 font-bold">*Wajib minimal 1</span>
                  )}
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

                {/* Foto After 1 */}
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
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={afterPhotoUrl}
                      onChange={(e) => setAfterPhotoUrl(e.target.value)}
                      placeholder="URL foto after 1 / klik pilih berkas..."
                      className="flex-1 h-8 px-2.5 rounded-btn border border-surface-border bg-white text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <button
                      type="button"
                      disabled={isUploading1}
                      onClick={() => fileInputRef1.current?.click()}
                      className="px-2.5 py-1 rounded-btn bg-blue-50 hover:bg-blue-100 text-primary border border-blue-200 text-xs font-bold shrink-0 flex items-center gap-1 disabled:opacity-50"
                    >
                      {isUploading1 ? (
                        <>
                          <Loader2 size={12} className="animate-spin" />
                          <span>Unggah...</span>
                        </>
                      ) : (
                        <>
                          <Upload size={12} />
                          <span>Pilih Foto 1</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Foto After 2 */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-700 flex items-center justify-between">
                    <span>Foto Bukti After 2 (Tambahan)</span>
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
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={afterPhotoUrl2}
                      onChange={(e) => setAfterPhotoUrl2(e.target.value)}
                      placeholder="URL foto after 2 / klik pilih berkas..."
                      className="flex-1 h-8 px-2.5 rounded-btn border border-surface-border bg-white text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-primary"
                    />
                    <button
                      type="button"
                      disabled={isUploading2}
                      onClick={() => fileInputRef2.current?.click()}
                      className="px-2.5 py-1 rounded-btn bg-blue-50 hover:bg-blue-100 text-primary border border-blue-200 text-xs font-bold shrink-0 flex items-center gap-1 disabled:opacity-50"
                    >
                      {isUploading2 ? (
                        <>
                          <Loader2 size={12} className="animate-spin" />
                          <span>Unggah...</span>
                        </>
                      ) : (
                        <>
                          <Upload size={12} />
                          <span>Pilih Foto 2</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

              </div>

              {/* 5. Catatan Tindak Lanjut Penanganan */}
              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  5. Catatan Tindak Lanjut Penanganan (Masuk ke Notifikasi Warga)
                </label>
                <textarea
                  rows={3}
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Contoh: Petugas telah melakukan pengangkutan sampah dan penyemprotan disinfektan di lokasi."
                  className="w-full p-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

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
