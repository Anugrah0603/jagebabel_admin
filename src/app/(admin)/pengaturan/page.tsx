'use client';

import React, { useEffect, useState } from 'react';
import {
  User,
  Lock,
  ShieldCheck,
  Database,
  CheckCircle2,
  AlertCircle,
  Save,
  Building2,
  Users,
} from '@/components/icons';
import { useAppStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import { getCurrentAdminSession, findOfficialAccountByEmail } from '@/lib/donationUtils';

export default function PengaturanPage() {
  const store = useAppStore();
  const profiles = store.getProfiles();
  const supabase = createClient();

  const [adminId, setAdminId] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminDomicile, setAdminDomicile] = useState('');
  const [adminLevel, setAdminLevel] = useState<'provinsi' | 'kota'>('kota');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const session = getCurrentAdminSession();
    const dbProfile = profiles.find(
      (p) =>
        p.id === session.id ||
        p.email.toLowerCase() === session.email.toLowerCase()
    );
    const official = findOfficialAccountByEmail(session.email);

    setAdminId(dbProfile?.id || session.id);
    setAdminName(dbProfile?.full_name || official?.name || session.name);
    setAdminEmail(dbProfile?.email || session.email);
    setAdminPhone(dbProfile?.phone || official?.phone || '');
    setAdminDomicile(dbProfile?.domicile || session.domicile);
    setAdminLevel(dbProfile?.admin_level || session.adminLevel);
  }, [profiles]);

  const showToast = (msg: string) => {
    setErrorMsg('');
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 3500);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminId) return;
    setSavingProfile(true);
    setErrorMsg('');

    try {
      await store.updateProfile(adminId, {
        full_name: adminName.trim(),
        phone: adminPhone.trim(),
      });

      // Sinkronkan juga session localStorage agar header & penyelenggara donasi ikut berubah instan
      if (typeof window !== 'undefined') {
        const current = getCurrentAdminSession();
        localStorage.setItem(
          'jgb_admin_session',
          JSON.stringify({
            ...current,
            id: adminId,
            name: adminName.trim(),
            email: adminEmail,
            phone: adminPhone.trim(),
            domicile: adminDomicile,
            adminLevel,
          })
        );
      }

      showToast(`Profil ${adminName.trim()} berhasil disimpan ke Supabase!`);
    } catch {
      setErrorMsg('Gagal menyimpan perubahan profil ke Supabase.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (newPassword.length < 8) {
      setErrorMsg('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        const raw = (error.message || '').toLowerCase();
        if (raw.includes('different from the old password') || raw.includes('same_password')) {
          setErrorMsg('Kata sandi baru harus berbeda dari kata sandi sebelumnya.');
        } else if (raw.includes('weak') || raw.includes('at least')) {
          setErrorMsg('Kata sandi terlalu lemah. Gunakan minimal 8 karakter kombinasi huruf dan angka.');
        } else if (raw.includes('rate limit') || raw.includes('too many')) {
          setErrorMsg('Terlalu banyak percobaan. Mohon tunggu sebentar lalu coba lagi.');
        } else {
          setErrorMsg('Gagal memperbarui kata sandi. Silakan coba lagi.');
        }
      } else {
        setNewPassword('');
        setConfirmPassword('');
        showToast('Kata sandi akun berhasil diperbarui di Supabase Auth!');
      }
    } catch {
      setErrorMsg('Terjadi kendala koneksi saat memperbarui kata sandi.');
    } finally {
      setSavingPassword(false);
    }
  };

  const realtimeStatus = store.getRealtimeStatus();

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-ink-primary">
            Pengaturan Akun &amp; Instansi Administrator
          </h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Data profil instansi DLH tersinkronisasi 100% langsung dengan tabel{' '}
            <code className="font-mono bg-slate-100 px-1 rounded">profiles</code> Supabase.
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
            adminLevel === 'provinsi'
              ? 'bg-blue-50 text-primary border-blue-200'
              : 'bg-slate-100 text-slate-700 border-slate-200'
          }`}
        >
          <Building2 size={13} />
          {adminLevel === 'provinsi' ? 'DLH Provinsi (Akses Penuh)' : `DLH Wilayah · ${adminDomicile}`}
        </span>
      </div>

      {/* Alerts */}
      {toastMsg && (
        <div className="p-3 rounded-card bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-primary font-semibold">
          <CheckCircle2 size={16} />
          <span>{toastMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-card bg-red-50 border border-red-200 flex items-center gap-2.5 text-xs text-red-700 font-semibold">
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Grid: Profile Edit & Password */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Profile Card */}
        <div className="card-civic p-5">
          <div className="flex items-center gap-2 pb-3 mb-4 border-b border-surface-border">
            <User size={16} className="text-primary" />
            <h3 className="text-sm font-bold text-ink-primary">Profil Instansi DLH</h3>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Nama Instansi / Profil Admin
              </label>
              <input
                type="text"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                placeholder="Contoh: DLH Kab. Bangka"
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Alamat Email Kedinasan
              </label>
              <input
                type="email"
                disabled
                value={adminEmail}
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-100 text-xs text-ink-muted cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Nomor Telepon Operasional DLH
              </label>
              <input
                type="text"
                required
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                placeholder="Contoh: (0717) 92415"
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="btn-primary-gradient px-4 py-2 rounded-btn text-xs font-bold shadow-sm inline-flex items-center gap-2 disabled:opacity-60"
              >
                <Save size={14} />
                <span>{savingProfile ? 'Menyimpan...' : 'Simpan Profil ke Supabase'}</span>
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
                Kata Sandi Baru
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 8 karakter kombinasi"
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Konfirmasi Kata Sandi Baru
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi kata sandi baru"
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingPassword}
                className="px-4 py-2 rounded-btn bg-slate-100 hover:bg-slate-200 text-ink-primary text-xs font-bold transition-colors inline-flex items-center gap-2 disabled:opacity-60"
              >
                <ShieldCheck size={14} />
                <span>{savingPassword ? 'Memperbarui...' : 'Perbarui Kata Sandi'}</span>
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Supabase Live Connection Status Card */}
      <div className="card-civic p-5">
        <div className="flex items-center gap-2 pb-3 mb-4 border-b border-surface-border">
          <Database size={16} className="text-primary" />
          <h3 className="text-sm font-bold text-ink-primary">
            Status Koneksi Real-Time Supabase
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border">
            <span className="text-ink-muted text-[11px] block mb-1">Supabase Realtime</span>
            <div className="inline-flex items-center gap-1.5 font-bold text-primary">
              <span
                className={`w-2 h-2 rounded-full ${
                  realtimeStatus === 'connected' ? 'bg-primary animate-pulse' : 'bg-amber-500'
                }`}
              />
              <span>{realtimeStatus === 'connected' ? 'Terhubung Live' : 'Menghubungkan...'}</span>
            </div>
            <p className="text-[10px] text-ink-muted mt-1 font-mono truncate">
              {(process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/^https?:\/\//, '').split('.')[0] || 'supabase'}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border">
            <span className="text-ink-muted text-[11px] block mb-1">Sumber Data Web Admin</span>
            <div className="font-bold text-ink-primary">100% Database Supabase</div>
            <p className="text-[10px] text-primary mt-1">Tanpa data dummy lokal</p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border">
            <span className="text-ink-muted text-[11px] block mb-1">ID Akun Aktif</span>
            <div className="font-mono text-[11px] font-bold text-ink-primary truncate">
              {adminId || '-'}
            </div>
            <p className="text-[10px] text-ink-muted mt-1 truncate break-all">{adminEmail}</p>
          </div>
        </div>
      </div>

      {/* Tentang Aplikasi & Tim Pengembang JageBabel */}
      <div className="card-civic p-5">
        <div className="flex items-center gap-2 pb-3 mb-4 border-b border-surface-border">
          <Users size={16} className="text-primary" />
          <h3 className="text-sm font-bold text-ink-primary">
            Tentang Aplikasi &amp; Tim Pengembang JageBabel
          </h3>
        </div>

        <p className="text-xs text-ink-secondary leading-relaxed mb-4">
          <strong className="text-ink-primary">JageBabel</strong> adalah platform pelaporan, pemantauan geospasial, dan pemulihan lingkungan Kepulauan Bangka Belitung. Seluruh dokumen digital (PDF/CSV) diterbitkan langsung atas nama aplikasi JageBabel.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          {['Sandi', 'Akbar', 'Roni'].map((member) => (
            <div
              key={member}
              className="p-3 rounded-xl bg-blue-50/70 flex items-center gap-2.5"
            >
              <div className="w-8 h-8 rounded-full bg-primary text-white text-xs font-bold flex items-center justify-center shrink-0">
                {member[0]}
              </div>
              <div>
                <div className="text-xs font-bold text-ink-primary">{member}</div>
                <div className="text-[10px] text-primary font-semibold">Tim Pengembang JageBabel</div>
              </div>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-ink-muted">
          Syarat &amp; Ketentuan serta Kebijakan Privasi dikelola oleh Tim Pengembang JageBabel (Sandi, Akbar, Roni). JageBabel menjunjung tinggi privasi pengguna dan tidak mengumpulkan NIK.
        </p>
      </div>
    </div>
  );
}
