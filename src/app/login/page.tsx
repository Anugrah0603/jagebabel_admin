'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, AlertCircle, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { authenticateAdmin } from '@/lib/auth';
import { useAppStore } from '@/lib/store';

export default function LoginPage() {
  const router = useRouter();
  const store = useAppStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Kunci route: Jika sudah login, otomatis dialihkan ke dashboard dan tidak bisa akses login
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const sessionStr = localStorage.getItem('jgb_admin_session');
      if (sessionStr) {
        try {
          const parsed = JSON.parse(sessionStr);
          if (parsed?.role === 'admin' && parsed?.expires_at && Date.now() < parsed.expires_at) {
            router.replace('/');
          } else {
            localStorage.removeItem('jgb_admin_session');
          }
        } catch {
          localStorage.removeItem('jgb_admin_session');
        }
      }
    }
  }, [router]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);

    try {
      const res = await authenticateAdmin(email, password);

      if (!res.success || !res.profile) {
        setErrorMsg(res.error || 'Autentikasi gagal. Periksa kembali email dan kata sandi Anda.');
        setIsLoading(false);
        return;
      }

      // Validasi role admin
      if (res.profile.role !== 'admin') {
        setErrorMsg('Akses ditolak: Akun terdaftar sebagai warga (role: citizen). Hanya akun dengan role administrator yang diizinkan masuk.');
        setIsLoading(false);
        return;
      }

      // Simpan session admin lengkap dengan atribut dari Supabase
      const sessionData = {
        id: res.profile.id,
        email: res.profile.email,
        role: res.profile.role,
        name: res.profile.full_name,
        phone: res.profile.phone || '',
        domicile: res.profile.domicile || '',
        avatar_url: res.profile.avatar_url || '',
        expires_at: Date.now() + 8 * 60 * 60 * 1000 // Sesi berlaku 8 jam
      };

      localStorage.setItem('jgb_admin_session', JSON.stringify(sessionData));
      store.setCurrentAdmin(res.profile);

      // Gunakan replace agar riwayat browser tidak menyimpan halaman login
      router.replace('/');
    } catch (err: any) {
      console.error('[Login] Error:', err);
      setErrorMsg('Terjadi kendala saat memproses login. Pastikan koneksi internet aktif.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-bg flex items-center justify-center p-4 relative overflow-hidden">
      {/* Dekorasi gradien lembut ala splash aplikasi */}
      <div className="pointer-events-none absolute -top-40 -right-40 w-[480px] h-[480px] rounded-full bg-gradient-to-br from-[#02D0F8]/20 to-[#0076F8]/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -left-40 w-[480px] h-[480px] rounded-full bg-gradient-to-tr from-[#0076F8]/10 to-[#02D0F8]/15 blur-3xl" />

      <div className="relative w-full max-w-md bg-white rounded-[24px] p-8 shadow-card border border-surface-border">
        {/* Logo & Header */}
        <div className="flex flex-col items-center text-center mb-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/jagebabel-app-icon.png"
            alt="Logo JageBabel"
            width={64}
            height={64}
            className="w-16 h-16 rounded-2xl shadow-md mb-3"
          />
            <h1 className="font-sans text-2xl font-semibold text-black tracking-tight">
              JageBabel
            </h1>
            <p className="text-xs text-ink-secondary mt-1.5 max-w-xs leading-relaxed">
              Portal Admin Pengaduan &amp; Pemulihan Kerusakan Lingkungan Hidup Bangka Belitung
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#0076F8] text-[11px] font-semibold">
              <ShieldCheck size={13} />
              <span>Akses Khusus Administrator</span>
            </div>
        </div>

        {/* Error Alert */}
        {errorMsg && (
          <div className="mb-6 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700 animate-fadeIn">
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-red-600" />
            <div className="leading-relaxed font-medium">{errorMsg}</div>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink-primary mb-1.5" htmlFor="email">
              Email Administrator
            </label>
            <div className="relative">
              <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="email"
                type="email"
                required
                autoComplete="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@babelprov.go.id"
                className="w-full h-11 pl-10 pr-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-primary mb-1.5" htmlFor="password">
              Kata Sandi
            </label>
            <div className="relative">
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full h-11 pl-10 pr-10 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-ink-primary transition-colors focus:outline-none"
                title={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 rounded-btn btn-primary-gradient font-bold text-xs tracking-wide shadow-md flex items-center justify-center gap-2 disabled:opacity-70 transition-all"
            >
              {isLoading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                'Masuk ke Panel Kendali'
              )}
            </button>
          </div>
        </form>

        {/* Footer info */}
        <div className="mt-8 pt-4 border-t border-surface-border text-center">
          <p className="text-[11px] text-ink-muted">
            Kepulauan Bangka Belitung &copy; 2026 Dinas Lingkungan Hidup
          </p>
        </div>
      </div>
    </div>
  );
}
