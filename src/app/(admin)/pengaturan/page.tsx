'use client';

import React, { useState } from 'react';
import { 
  Settings, 
  User, 
  Lock, 
  ShieldCheck, 
  Database, 
  CheckCircle2, 
  Server,
  Save
} from 'lucide-react';
import { useAppStore } from '@/lib/store';

export default function PengaturanPage() {
  const store = useAppStore();
  
  const [adminName, setAdminName] = useState('Ir. Rizky Firmansyah, M.Env');
  const [adminEmail, setAdminEmail] = useState('admin.dlh@babelprov.go.id');
  const [adminPhone, setAdminPhone] = useState('0812-7100-2026');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [toastMsg, setToastMsg] = useState('');

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    store.updateProfile('usr-admin-01', {
      full_name: adminName,
      phone: adminPhone
    });
    setToastMsg('Profil administrator berhasil diperbarui!');
    setTimeout(() => setToastMsg(''), 3000);
  };

  const handleUpdatePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setOldPassword('');
    setNewPassword('');
    setToastMsg('Kata sandi administrator berhasil diganti!');
    setTimeout(() => setToastMsg(''), 3000);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      
      {/* Top Header */}
      <div>
        <h2 className="text-lg font-bold text-ink-primary">Pengaturan Sistem &amp; Akun Administrator</h2>
        <p className="text-xs text-ink-secondary mt-0.5">
          Konfigurasi identitas dinas, keamanan kredensial admin, dan status integrasi basis data Supabase DLH Babel.
        </p>
      </div>

      {/* Toast Alert */}
      {toastMsg && (
        <div className="p-3 rounded-card bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-primary font-medium animate-fadeIn">
          <CheckCircle2 size={16} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Grid: Profile Edit & Password */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Profile Card */}
        <div className="card-civic p-5">
          <div className="flex items-center gap-2 pb-3 mb-4 border-b border-surface-border">
            <User size={16} className="text-primary" />
            <h3 className="text-sm font-bold text-ink-primary">Profil Administrator</h3>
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
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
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
                Nomor Telepon Operasional
              </label>
              <input
                type="text"
                required
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="btn-primary-gradient px-4 py-2 rounded-btn text-xs font-bold shadow-sm inline-flex items-center gap-2"
              >
                <Save size={14} />
                <span>Simpan Profil</span>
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
              <input
                type="password"
                required
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink-primary mb-1">
                Kata Sandi Baru
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 8 karakter kombinasi"
                className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="px-4 py-2 rounded-btn bg-slate-100 hover:bg-slate-200 text-ink-primary text-xs font-bold transition-colors inline-flex items-center gap-2"
              >
                <ShieldCheck size={14} />
                <span>Perbarui Kata Sandi</span>
              </button>
            </div>
          </form>
        </div>

      </div>

      {/* Supabase Connection Status Card */}
      <div className="card-civic p-5">
        <div className="flex items-center gap-2 pb-3 mb-4 border-b border-surface-border">
          <Database size={16} className="text-primary" />
          <h3 className="text-sm font-bold text-ink-primary">Koneksi Basis Data Supabase &amp; Storage</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border">
            <span className="text-ink-muted text-[11px] block mb-1">Status Kredensial .env.local</span>
            <div className="inline-flex items-center gap-1.5 font-bold text-primary">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span>Terkonfigurasi Otomatis</span>
            </div>
            <p className="text-[10px] text-ink-muted mt-1 truncate">NEXT_PUBLIC_SUPABASE_URL</p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border">
            <span className="text-ink-muted text-[11px] block mb-1">Storage Buckets (3)</span>
            <div className="font-bold text-ink-primary">report-photos, after-photos, public-media</div>
            <p className="text-[10px] text-primary mt-1">Siap Menerima Berkas</p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border">
            <span className="text-ink-muted text-[11px] block mb-1">Fallback Data Store</span>
            <div className="font-bold text-ink-primary">Babel Geo-Spatial Grid</div>
            <p className="text-[10px] text-primary mt-1">100% Siap Uji Luring / Daring</p>
          </div>
        </div>
      </div>

    </div>
  );
}
