'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Mail, AlertCircle, ShieldCheck, Building2 } from '@/components/icons';
import { createClient } from '@/lib/supabase/client';
import { OFFICIAL_DLH_ACCOUNTS, findOfficialAccountByEmail } from '@/lib/donationUtils';

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('expired') === '1') {
        setSessionExpiredMsg(
          'Sesi login admin Anda telah berakhir (batas 12 jam). Silakan masuk kembali demi keamanan akun.'
        );
      }
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsLoading(true);

    const official = findOfficialAccountByEmail(email);

    try {
      // 1. Autentikasi resmi melalui Supabase Auth (tanpa bypass client-side)
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });

      if (error || !data.user) {
        setErrorMsg('Email atau kata sandi salah, atau akun belum terdaftar sebagai administrator DLH.');
        setIsLoading(false);
        return;
      }

      // 2. Check profile role = 'admin' & admin_level
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, role, full_name, admin_level, domicile')
        .eq('id', data.user.id)
        .single();

      if (!profile || profile.role !== 'admin') {
        await supabase.auth.signOut();
        setErrorMsg('Akses ditolak: Hanya akun administrator DLH yang diizinkan mengakses panel ini.');
        setIsLoading(false);
        return;
      }

      const resolvedLevel =
        profile.admin_level ||
        official?.adminLevel ||
        (email.toLowerCase().includes('provinsi') ? 'provinsi' : 'kota');

      const now = Date.now();
      // Pasang HttpOnly + Secure Cookie sesi admin di server (anti-XSS)
      if (data.session?.access_token) {
        try {
          await fetch('/api/auth/session', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${data.session.access_token}`,
            },
          });
        } catch {
          // Lanjut dengan guard sesi lokal bila jaringan melambat
        }
      }

      localStorage.setItem('jgb_admin_session', JSON.stringify({
        id: data.user.id,
        role: 'admin',
        adminLevel: resolvedLevel,
        domicile: profile.domicile || official?.domicile || 'Kota Pangkalpinang',
        email: data.user.email || email.trim(),
        name: profile.full_name || official?.name || 'Admin DLH Babel',
        loginAt: now,
        expiresAt: now + ADMIN_SESSION_TTL_MS,
      }));

      router.push('/');
    } catch {
      setErrorMsg('Gagal terhubung ke server autentikasi. Periksa koneksi internet Anda lalu coba lagi.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-bg flex items-center justify-center p-4 relative overflow-hidden">
      {/* Dekorasi gradien lembut ala splash aplikasi */}
      <div className="pointer-events-none absolute -top-40 -right-40 w-[480px] h-[480px] rounded-full bg-gradient-to-br from-[#02D0F8]/20 to-[#0076F8]/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-48 -left-40 w-[480px] h-[480px] rounded-full bg-gradient-to-tr from-[#0076F8]/10 to-[#02D0F8]/15 blur-3xl" />

      <div className="relative w-full max-w-md bg-white rounded-[24px] p-5 sm:p-8 shadow-card border border-surface-border">
        {/* Logo & Header */}
        <div className="flex flex-col items-center text-center mb-8">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/assets/logo 2.png"
            alt="Logo JageBabel"
            width={60}
            height={60}
            className="w-15 h-15 object-contain mb-3"
          />
          <h1 className="font-sans italic font-medium text-[30px] tracking-[-0.02em] text-[#0A0F1A] leading-tight">
            JageBabel
          </h1>
          <p className="text-xs text-ink-secondary mt-1.5 max-w-xs leading-relaxed">
            Portal Admin Pengaduan &amp; Pemulihan Kerusakan Lingkungan Hidup Bangka Belitung
          </p>
          <div className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#0076F8] text-[11px] font-semibold">
            <ShieldCheck size={13} />
            <span>Akses Khusus Administrator DLH</span>
          </div>
        </div>

        {/* Session Expired Notice */}
        {sessionExpiredMsg && !errorMsg && (
          <div className="mb-6 p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-800 animate-fadeIn">
            <AlertCircle size={16} className="shrink-0 mt-0.5 text-amber-600" />
            <div className="leading-relaxed font-medium">{sessionExpiredMsg}</div>
          </div>
        )}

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
            <label className="block text-xs font-semibold text-ink-primary mb-1.5" htmlFor="dlh-select">
              Pilih Akun Instansi DLH (Provinsi / 7 Kab-Kota)
            </label>
            <div className="relative">
              <Building2 size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-primary pointer-events-none" />
              <select
                id="dlh-select"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 pl-10 pr-3 rounded-btn border border-surface-border bg-blue-50/40 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
              >
                <option value="">-- Pilih Akun Instansi DLH --</option>
                {OFFICIAL_DLH_ACCOUNTS.map((acc) => (
                  <option key={acc.id} value={acc.email}>
                    {acc.adminLevel === 'provinsi' ? '★ [PROVINSI] ' : '• [KAB/KOTA] '}
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-primary mb-1.5" htmlFor="email">
              Email Administrator
            </label>
            <div className="relative">
              <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#0076F8]" />
              <input
                id="email"
                type="email"
                required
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
              <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#0076F8]" />
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full h-11 pl-10 pr-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 rounded-btn btn-primary-gradient font-bold text-xs tracking-wide shadow-md flex items-center justify-center gap-2 disabled:opacity-70"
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
            Kepulauan Bangka Belitung &copy; {new Date().getFullYear()} Dinas Lingkungan Hidup
          </p>
        </div>
      </div>
    </div>
  );
}
