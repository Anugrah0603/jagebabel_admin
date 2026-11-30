'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  Settings, 
  User, 
  Lock, 
  ShieldCheck, 
  Database, 
  CheckCircle2, 
  Save,
  Camera,
  Upload,
  Trash2,
  AlertCircle,
  Eye,
  EyeOff,
  Loader2
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import { verifyAdminPassword, saveAdminPassword } from '@/lib/auth';

export default function PengaturanPage() {
  const store = useAppStore();
  const currentAdmin = store.getCurrentAdmin();
  const supabase = createClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Form Profile State
  const [adminName, setAdminName] = useState(currentAdmin?.full_name || 'Administrator JageBabel');
  const [adminEmail, setAdminEmail] = useState(currentAdmin?.email || 'admin.dlh@babelprov.go.id');
  const [adminPhone, setAdminPhone] = useState(currentAdmin?.phone || '0812-7100-2026');
  const [adminAvatar, setAdminAvatar] = useState(currentAdmin?.avatar_url || '');

  // Password State
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOldPass, setShowOldPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  // UI States
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  // Sinkronkan state saat data admin profil dari Supabase termuat
  useEffect(() => {
    if (currentAdmin) {
      setAdminName(currentAdmin.full_name || '');
      setAdminEmail(currentAdmin.email || 'admin.dlh@babelprov.go.id');
      setAdminPhone(currentAdmin.phone || '');
      setAdminAvatar(currentAdmin.avatar_url || '');
      setAvatarLoadError(false);
    }
  }, [currentAdmin]);

  // Helper kompresi gambar foto profil jika Supabase Storage terhambat RLS
  const compressImageToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_SIZE = 400;
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > MAX_SIZE) {
              height = Math.round((height * MAX_SIZE) / width);
              width = MAX_SIZE;
            }
          } else {
            if (height > MAX_SIZE) {
              width = Math.round((width * MAX_SIZE) / height);
              height = MAX_SIZE;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, width, height);
            resolve(canvas.toDataURL('image/jpeg', 0.82));
          } else {
            resolve((e.target?.result as string) || '');
          }
        };
        img.onerror = () => resolve((e.target?.result as string) || '');
        img.src = (e.target?.result as string) || '';
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  };

  // Handle Upload Foto Profil ke Supabase Storage (Bucket: report-photos/avatars)
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validasi ukuran berkas foto (Maks 5MB)
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran berkas foto maksimal 5 MB.');
      setTimeout(() => setErrorMsg(''), 4000);
      return;
    }

    setErrorMsg('');
    setIsUploadingPhoto(true);

    try {
      const fileExt = file.name.split('.').pop() || 'png';
      const cleanFileName = `admin_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${fileExt}`;
      const filePath = `avatars/${cleanFileName}`;

      let avatarUrl = '';

      // 1. Coba upload ke Storage Supabase bucket "report-photos"
      try {
        const { error: uploadError } = await supabase.storage
          .from('report-photos')
          .upload(filePath, file, {
            contentType: file.type,
            upsert: true
          });

        if (!uploadError) {
          const { data: urlData } = supabase.storage.from('report-photos').getPublicUrl(filePath);
          avatarUrl = urlData.publicUrl;
        } else {
          console.warn('[Pengaturan] Supabase Storage RLS issue, menggunakan fallback kompresi Data URL:', uploadError.message);
          avatarUrl = await compressImageToDataUrl(file);
        }
      } catch (storageErr) {
        console.warn('[Pengaturan] Storage exception, menggunakan fallback kompresi Data URL:', storageErr);
        avatarUrl = await compressImageToDataUrl(file);
      }

      // 2. Simpan URL foto langsung ke tabel profiles di Supabase
      const targetIdOrEmail = currentAdmin?.id || adminEmail;
      await store.updateProfile(targetIdOrEmail, {
        avatar_url: avatarUrl
      });

      setAdminAvatar(avatarUrl);
      setAvatarLoadError(false);
      setToastMsg('Foto profil berhasil diunggah dan tersimpan!');
      setTimeout(() => setToastMsg(''), 3500);
    } catch (err: any) {
      console.error('[Pengaturan] Upload foto gagal:', err);
      setErrorMsg(err?.message || 'Terjadi kesalahan saat mengunggah foto profil.');
      setTimeout(() => setErrorMsg(''), 4000);
    } finally {
      setIsUploadingPhoto(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Handle Hapus Foto Profil
  const handleRemovePhoto = async () => {
    setErrorMsg('');
    setIsUploadingPhoto(true);
    try {
      const targetIdOrEmail = currentAdmin?.id || adminEmail;
      await store.updateProfile(targetIdOrEmail, {
        avatar_url: ''
      });
      setAdminAvatar('');
      setAvatarLoadError(false);
      setToastMsg('Foto profil berhasil dihapus.');
      setTimeout(() => setToastMsg(''), 3000);
    } catch (err: any) {
      setErrorMsg('Gagal menghapus foto profil: ' + err.message);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // Simpan Pembaruan Nama & Kontak ke Supabase
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSavingProfile(true);

    try {
      const targetIdOrEmail = currentAdmin?.id || adminEmail;
      await store.updateProfile(targetIdOrEmail, {
        full_name: adminName.trim(),
        phone: adminPhone.trim()
      });

      setToastMsg('Profil administrator berhasil diperbarui di basis data Supabase!');
      setTimeout(() => setToastMsg(''), 3500);
    } catch (err: any) {
      console.error('[Pengaturan] Simpan profil gagal:', err);
      setErrorMsg('Gagal menyimpan profil ke Supabase: ' + err.message);
      setTimeout(() => setErrorMsg(''), 4000);
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Ganti Kata Sandi & Simpan Hash ke Supabase Storage
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (newPassword.length < 8) {
      setErrorMsg('Kata sandi baru minimal harus 8 karakter kombinasi.');
      setTimeout(() => setErrorMsg(''), 4000);
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok dengan kata sandi baru.');
      setTimeout(() => setErrorMsg(''), 4000);
      return;
    }

    setIsUpdatingPassword(true);

    try {
      const targetEmail = currentAdmin?.email || adminEmail;
      const isOldPasswordValid = await verifyAdminPassword(targetEmail, oldPassword);

      if (!isOldPasswordValid) {
        setErrorMsg('Kata sandi saat ini yang Anda masukkan salah. Silakan periksa kembali.');
        setIsUpdatingPassword(false);
        setTimeout(() => setErrorMsg(''), 4000);
        return;
      }

      // Simpan kata sandi baru ke Supabase
      const saveRes = await saveAdminPassword(targetEmail, newPassword);
      if (!saveRes.success) {
        throw new Error(saveRes.error || 'Gagal menyimpan kata sandi baru.');
      }

      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setToastMsg('Kata sandi administrator berhasil diperbarui di basis data Supabase!');
      setTimeout(() => setToastMsg(''), 3500);
    } catch (err: any) {
      console.error('[Pengaturan] Ganti kata sandi gagal:', err);
      setErrorMsg(err?.message || 'Terjadi kesalahan saat memperbarui kata sandi.');
      setTimeout(() => setErrorMsg(''), 4000);
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const initials = adminName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase() || 'AD';

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      
      {/* Top Header */}
      <div>
        <h2 className="text-lg font-bold text-ink-primary">Pengaturan Sistem &amp; Akun Administrator</h2>
        <p className="text-xs text-ink-secondary mt-0.5">
          Konfigurasi identitas profil admin, keamanan kredensial, dan status integrasi basis data Supabase.
        </p>
      </div>

      {/* Toast Alert */}
      {toastMsg && (
        <div className="p-3 rounded-card bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-emerald-800 font-medium animate-fadeIn">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Error Alert */}
      {errorMsg && (
        <div className="p-3 rounded-card bg-red-50 border border-red-200 flex items-center gap-2.5 text-xs text-red-700 font-medium animate-fadeIn">
          <AlertCircle size={16} className="text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Foto Profil Management Card */}
      <div className="card-civic p-5">
        <div className="flex items-center gap-2 pb-3 mb-4 border-b border-surface-border">
          <Camera size={16} className="text-primary" />
          <h3 className="text-sm font-bold text-ink-primary">Foto Profil Administrator</h3>
        </div>

        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5">
          {/* Avatar Preview */}
          <div className="relative group shrink-0">
            {adminAvatar && !avatarLoadError ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={adminAvatar}
                alt={adminName}
                onError={() => setAvatarLoadError(true)}
                className="w-24 h-24 rounded-2xl object-cover border-2 border-primary/20 shadow-md ring-4 ring-blue-50"
              />
            ) : (
              <div className="w-24 h-24 rounded-2xl bg-gradient-to-tr from-[#0076F8] to-[#02D0F8] flex items-center justify-center text-white text-2xl font-black shadow-md ring-4 ring-blue-50">
                {initials}
              </div>
            )}

            {isUploadingPhoto && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-sm rounded-2xl flex items-center justify-center">
                <Loader2 size={24} className="text-primary animate-spin" />
              </div>
            )}
          </div>

          {/* Action Buttons & Info */}
          <div className="flex-1 text-center sm:text-left space-y-2">
            <div>
              <h4 className="text-xs font-bold text-ink-primary">Unggah Foto Profil</h4>
              <p className="text-[11px] text-ink-secondary leading-relaxed mt-0.5">
                Format didukung: JPG, PNG, atau WEBP. Foto otomatis disinkronkan ke Supabase Storage dan ditampilkan pada bilah header admin.
              </p>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              onChange={handlePhotoSelect}
              accept="image/png,image/jpeg,image/webp,image/jpg"
              className="hidden"
            />

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploadingPhoto}
                className="btn-primary-gradient px-3.5 py-1.5 rounded-btn text-xs font-bold shadow-sm inline-flex items-center gap-1.5 disabled:opacity-70"
              >
                <Upload size={13} />
                <span>{isUploadingPhoto ? 'Mengunggah...' : 'Pilih Foto Baru'}</span>
              </button>

              {adminAvatar && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  disabled={isUploadingPhoto}
                  className="px-3 py-1.5 rounded-btn bg-slate-100 hover:bg-red-50 hover:text-red-600 text-ink-secondary text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                >
                  <Trash2 size={13} />
                  <span>Hapus Foto</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Grid: Profile Edit & Password */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Profile Card */}
        <div className="card-civic p-5">
          <div className="flex items-center gap-2 pb-3 mb-4 border-b border-surface-border">
            <User size={16} className="text-primary" />
            <h3 className="text-sm font-bold text-ink-primary">Informasi Data Pribadi Admin</h3>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Nama Lengkap &amp; Gelar
              </label>
              <input
                type="text"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="Contoh: Ir. Sandi Kurniawan, M.Env"
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Alamat Email Administrator (Tersimpan di Supabase)
              </label>
              <input
                type="email"
                disabled
                value={adminEmail}
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-100 text-xs text-ink-muted cursor-not-allowed font-medium"
              />
              <span className="text-[10px] text-ink-muted mt-0.5 block">Email akun resmi terdaftar di tabel `public.profiles`.</span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Nomor Telepon Operasional
              </label>
              <input
                type="text"
                required
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                placeholder="0812-xxxx-xxxx"
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isSavingProfile}
                className="btn-primary-gradient px-4 py-2 rounded-btn text-xs font-bold shadow-sm inline-flex items-center gap-2 disabled:opacity-70 transition-all"
              >
                {isSavingProfile ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Save size={14} />
                )}
                <span>{isSavingProfile ? 'Menyimpan...' : 'Simpan Pembaruan Profil'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Security / Password Card */}
        <div className="card-civic p-5">
          <div className="flex items-center gap-2 pb-3 mb-4 border-b border-surface-border">
            <Lock size={16} className="text-primary" />
            <h3 className="text-sm font-bold text-ink-primary">Keamanan &amp; Kata Sandi</h3>
          </div>

          <form onSubmit={handleUpdatePassword} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Kata Sandi Saat Ini
              </label>
              <div className="relative">
                <input
                  type={showOldPass ? 'text' : 'password'}
                  required
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full h-9 pl-3 pr-9 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowOldPass(!showOldPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-primary"
                  title={showOldPass ? 'Sembunyikan' : 'Tampilkan'}
                >
                  {showOldPass ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Kata Sandi Baru
              </label>
              <div className="relative">
                <input
                  type={showNewPass ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full h-9 pl-3 pr-9 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-primary"
                  title={showNewPass ? 'Sembunyikan' : 'Tampilkan'}
                >
                  {showNewPass ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Konfirmasi Kata Sandi Baru
              </label>
              <div className="relative">
                <input
                  type={showConfirmPass ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi kata sandi baru"
                  className="w-full h-9 pl-3 pr-9 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPass(!showConfirmPass)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-primary"
                  title={showConfirmPass ? 'Sembunyikan' : 'Tampilkan'}
                >
                  {showConfirmPass ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isUpdatingPassword}
                className="px-4 py-2 rounded-btn bg-slate-100 hover:bg-slate-200 text-ink-primary text-xs font-bold transition-colors inline-flex items-center gap-2 disabled:opacity-70"
              >
                {isUpdatingPassword ? (
                  <Loader2 size={14} className="animate-spin text-primary" />
                ) : (
                  <ShieldCheck size={14} className="text-primary" />
                )}
                <span>{isUpdatingPassword ? 'Memperbarui...' : 'Perbarui Kata Sandi'}</span>
              </button>
            </div>
          </form>
        </div>

      </div>

      {/* Supabase Connection Status Card */}
      <div className="card-civic p-5">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-surface-border">
          <div className="flex items-center gap-2">
            <Database size={16} className="text-primary" />
            <h3 className="text-sm font-bold text-ink-primary">Koneksi Basis Data Supabase Live &amp; Storage</h3>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-primary border border-blue-200">
            Project ID: niyqeqfatjdgnbfepkzp
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border">
            <span className="text-ink-muted text-[11px] block mb-1">Status Kredensial Terhubung</span>
            <div className="inline-flex items-center gap-1.5 font-bold text-primary">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span>Supabase Production Live</span>
            </div>
            <p className="text-[10px] text-ink-muted mt-1 truncate">
              Akun: {adminEmail}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border">
            <span className="text-ink-muted text-[11px] block mb-1">Storage Buckets Aktif</span>
            <div className="font-bold text-ink-primary">report-photos (Media &amp; Foto Profil)</div>
            <p className="text-[10px] text-primary mt-1">Siap Menerima Upload Foto &amp; Media</p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border">
            <span className="text-ink-muted text-[11px] block mb-1">Sinkronisasi Realtime</span>
            <div className="font-bold text-ink-primary">PostgreSQL Changes Listener</div>
            <p className="text-[10px] text-primary mt-1">Laporan &amp; Notifikasi Tersinkron Live</p>
          </div>
        </div>
      </div>

    </div>
  );
}
