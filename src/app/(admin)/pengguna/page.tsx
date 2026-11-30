'use client';

import React, { useState, useMemo } from 'react';
import {
  Users,
  Search,
  CheckCircle2,
  X,
  MapPin,
  Phone,
  Mail,
  Calendar,
  FileText,
  Trash2,
  ShieldCheck,
  UserCheck,
  MessageCircle,
  ExternalLink
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { Profile } from '@/types';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ModalPortal } from '@/components/ModalPortal';
import { getSafeImageUrl } from '@/lib/constants';

function UserAvatar({
  url,
  name,
  size = 'sm'
}: {
  url?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg'
}) {
  const [hasError, setHasError] = useState(false);
  const initials = (name || 'Warga').slice(0, 2).toUpperCase();

  // Deteksi URL yang valid (bukan path cache Android lokal)
  const isLocalAndroid = url && (url.startsWith('/data/user/') || url.startsWith('data/user/'));
  const isValidUrl = Boolean(url && url.trim() && !isLocalAndroid && !hasError);

  const sizeClasses = {
    sm: 'w-9 h-9 text-xs',
    md: 'w-12 h-12 text-sm',
    lg: 'w-16 h-16 text-base'
  }[size];

  if (isValidUrl) {
    return (
      <img
        src={getSafeImageUrl(url, '/assets/avatar_profile.png')}
        alt={name}
        onError={() => setHasError(true)}
        className={`${sizeClasses} rounded-full object-cover border border-surface-border shadow-sm shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClasses} rounded-full bg-gradient-to-tr from-[#0076F8] to-[#02D0F8] text-white font-extrabold flex items-center justify-center shrink-0 shadow-sm border border-white/50`}
    >
      {initials}
    </div>
  );
}

export default function PenggunaPage() {
  const store = useAppStore();
  const profiles = store.getProfiles();
  const allReports = store.getReports();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRole, setSelectedRole] = useState<string>('all');

  // Slide-over detail state
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);

  // Delete user dialog state
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const filteredProfiles = useMemo(() => {
    const list = profiles.filter(p => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = (p.full_name || '').toLowerCase().includes(q);
        const matchEmail = (p.email || '').toLowerCase().includes(q);
        const matchPhone = p.phone ? p.phone.toLowerCase().includes(q) : false;
        const matchDom = p.domicile ? p.domicile.toLowerCase().includes(q) : false;
        if (!matchName && !matchEmail && !matchPhone && !matchDom) return false;
      }
      if (selectedRole !== 'all' && p.role !== selectedRole) return false;
      return true;
    });

    // Pengurutan: Role Admin selalu di atas (prioritas 1), kemudian nama abjad A-Z (prioritas 2)
    return [...list].sort((a, b) => {
      const roleA = a.role === 'admin' ? 0 : 1;
      const roleB = b.role === 'admin' ? 0 : 1;
      if (roleA !== roleB) {
        return roleA - roleB; // Admin (0) di atas Citizen (1)
      }
      const nameA = (a.full_name || a.email || '').trim().toLowerCase();
      const nameB = (b.full_name || b.email || '').trim().toLowerCase();
      return nameA.localeCompare(nameB, 'id', { sensitivity: 'base' });
    });
  }, [profiles, searchQuery, selectedRole]);

  const handleDeleteConfirm = () => {
    if (deleteTarget) {
      store.deleteProfile(deleteTarget.id);
      if (selectedProfile?.id === deleteTarget.id) {
        setSelectedProfile(null);
      }
      setToastMsg(`Akun "${deleteTarget.full_name}" berhasil dihapus permanen dari Supabase.`);
      setTimeout(() => setToastMsg(''), 3500);
      setDeleteTarget(null);
    }
  };

  const handleRoleChange = async (userId: string, newRole: 'admin' | 'citizen') => {
    await store.updateProfile(userId, { role: newRole });
    if (selectedProfile && selectedProfile.id === userId) {
      setSelectedProfile(prev => prev ? { ...prev, role: newRole } : null);
    }
    setToastMsg(`Peran akun berhasil diubah menjadi ${newRole.toUpperCase()}. Tabel otomatis bergeser sesuai hierarki admin.`);
    setTimeout(() => setToastMsg(''), 3000);
  };

  return (
    <div className="space-y-6">

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-ink-primary">Manajemen Pengguna &amp; Relawan Babel</h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Kelola data akun warga pelapor, relawan konservasi, dan tim administrator dari basis data Supabase.
          </p>
        </div>
      </div>

      {/* Toast Alert */}
      {toastMsg && (
        <div className="p-3 rounded-card bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs text-emerald-800 font-medium animate-fadeIn">
          <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="card-civic p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[240px]">
            <div className="relative w-full">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama warga, email, atau kontak..."
                className="w-full h-9 pl-9 pr-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
            >
              <option value="all">Semua Peran ({profiles.length})</option>
              <option value="admin">Administrator</option>
              <option value="citizen">Warga / Relawan</option>
            </select>
          </div>
        </div>

        {/* Users Table */}
        <div className="card-civic overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-surface-border text-ink-muted font-bold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Pengguna &amp; Profil</th>
                  <th className="py-3 px-4">Domisili Babel</th>
                  <th className="py-3 px-4">Kontak</th>
                  <th className="py-3 px-4">Peran (Role)</th>
                  <th className="py-3 px-4">Terdaftar</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {filteredProfiles.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-ink-muted">
                      Tidak ada akun pengguna yang cocok dengan kriteria pencarian.
                    </td>
                  </tr>
                ) : (
                  filteredProfiles.map(p => (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <UserAvatar url={p.avatar_url} name={p.full_name} size="sm" />
                          <div>
                            <span className="font-bold text-ink-primary block">{p.full_name}</span>
                            <span className="text-[11px] text-ink-muted">{p.email}</span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-ink-primary">
                        {p.domicile || 'Kepulauan Bangka Belitung'}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-ink-secondary">
                        {p.phone || '-'}
                      </td>

                      <td className="py-3.5 px-4">
                        <select
                          value={p.role}
                          onChange={(e) => handleRoleChange(p.id, e.target.value as any)}
                          className={`px-2.5 py-1 rounded text-xs font-bold border cursor-pointer ${p.role === 'admin'
                              ? 'bg-blue-50 text-primary border-blue-200'
                              : 'bg-slate-100 text-ink-secondary border-surface-border'
                            }`}
                        >
                          <option value="citizen">Warga</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>

                      <td className="py-3.5 px-4 text-ink-secondary">
                        {new Date(p.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedProfile(p)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-primary-soft hover:text-primary text-ink-secondary text-xs font-semibold transition-colors"
                          >
                            Detail
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors"
                            title="Hapus Akun Pengguna"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modern Centered Modal: Profile Detail & Report History */}
        {selectedProfile && (
          <ModalPortal>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
              <div className="w-full max-w-lg bg-white rounded-2xl shadow-dropdown border border-surface-border overflow-hidden animate-scaleUp flex flex-col max-h-[90vh]">

              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-surface-border flex items-center justify-between bg-slate-50/80 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-primary">
                    <Users size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-ink-primary">Profil Pengguna</h3>
                    <span className="text-[11px] text-ink-muted">Detail identitas &amp; riwayat aktivitas</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProfile(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-ink-secondary hover:text-ink-primary flex items-center justify-center transition-colors"
                  title="Tutup Modal"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Scrollable Content */}
              <div className="p-6 overflow-y-auto space-y-5">

                {/* User Bio Card */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-blue-50/70 to-slate-50 border border-surface-border flex items-center gap-4">
                  <UserAvatar url={selectedProfile.avatar_url} name={selectedProfile.full_name} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-bold text-sm text-ink-primary truncate capitalize">{selectedProfile.full_name}</h4>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${selectedProfile.role === 'admin'
                          ? 'bg-blue-100 text-primary border border-blue-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}>
                        {selectedProfile.role === 'admin' ? 'Administrator' : 'Warga Pelapor'}
                      </span>
                    </div>
                    <span className="text-xs text-ink-secondary block truncate mt-0.5">{selectedProfile.email}</span>
                    <span className="text-[11px] text-ink-muted mt-1 inline-flex items-center gap-1.5 font-medium">
                      <span className={`w-1.5 h-1.5 rounded-full ${selectedProfile.is_active ? 'bg-emerald-500 ring-2 ring-emerald-200' : 'bg-red-400 ring-2 ring-red-200'}`} />
                      {selectedProfile.is_active ? 'Status Akun Aktif' : 'Status Dinonaktifkan'}
                    </span>
                  </div>
                </div>

                {/* Data Rincian Pengguna Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-surface-border">
                    <span className="text-[11px] text-ink-muted block mb-0.5">Domisili Wilayah</span>
                    <div className="flex items-center gap-1.5 font-semibold text-ink-primary">
                      <MapPin size={13} className="text-primary shrink-0" />
                      <span>{selectedProfile.domicile || 'Bangka Belitung'}</span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-surface-border">
                    <span className="text-[11px] text-ink-muted block mb-0.5">Nomor WhatsApp / HP</span>
                    {selectedProfile.phone ? (
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-ink-primary">{selectedProfile.phone}</span>
                        <a
                          href={`https://wa.me/${selectedProfile.phone.replace(/\D/g, '').replace(/^0/, '62')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[10.5px] font-bold text-emerald-600 hover:underline flex items-center gap-1"
                        >
                          <MessageCircle size={12} />
                          <span>Chat WA</span>
                        </a>
                      </div>
                    ) : (
                      <span className="text-ink-muted font-bold">-</span>
                    )}
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-surface-border">
                    <span className="text-[11px] text-ink-muted block mb-0.5">Terdaftar Sejak</span>
                    <div className="flex items-center gap-1.5 text-ink-primary font-medium">
                      <Calendar size={13} className="text-slate-400 shrink-0" />
                      <span>
                        {new Date(selectedProfile.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-surface-border">
                    <span className="text-[11px] text-ink-muted block mb-0.5">Total Kontribusi Laporan</span>
                    <div className="flex items-center gap-1.5 font-bold text-primary">
                      <FileText size={13} className="shrink-0" />
                      <span>{allReports.filter(r => r.user_id === selectedProfile.id).length} Tiket Pengaduan</span>
                    </div>
                  </div>
                </div>

                {/* User Report History */}
                <div>
                  <h4 className="text-xs font-bold text-ink-primary uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <FileText size={14} className="text-primary" />
                    <span>Riwayat Laporan Terkait ({allReports.filter(r => r.user_id === selectedProfile.id).length})</span>
                  </h4>

                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {allReports.filter(r => r.user_id === selectedProfile.id).length === 0 ? (
                      <p className="text-xs text-ink-muted py-4 text-center bg-slate-50 rounded-xl border border-surface-border">
                        Belum pernah mengirimkan laporan pengaduan lingkungan.
                      </p>
                    ) : (
                      allReports.filter(r => r.user_id === selectedProfile.id).map(r => (
                        <div key={r.id} className="p-3 rounded-xl border border-surface-border bg-slate-50 text-xs hover:border-primary/40 transition-colors">
                          <div className="flex items-center justify-between mb-1">
                            <span className="font-mono font-bold text-primary">{r.report_code}</span>
                            <span className="text-[10px] text-ink-muted">
                              {new Date(r.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </span>
                          </div>
                          <p className="font-semibold text-ink-primary line-clamp-1">{r.title}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

              {/* Modal Footer */}
              <div className="px-6 py-3.5 border-t border-surface-border bg-slate-50/80 flex items-center justify-between gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(selectedProfile)}
                  className="py-2 px-3.5 rounded-btn bg-red-50 hover:bg-red-100 text-red-600 font-bold text-xs flex items-center gap-1.5 transition-colors border border-red-200"
                >
                  <Trash2 size={14} />
                  <span>Hapus Akun</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedProfile(null)}
                  className="py-2 px-4 rounded-btn bg-white hover:bg-slate-100 border border-surface-border text-ink-primary text-xs font-semibold shadow-sm"
                >
                  Tutup
                </button>
              </div>

            </div>
          </div>
        </ModalPortal>
      )}

      {/* Confirmation Dialog for Delete Account */}
        <ConfirmDialog
          isOpen={!!deleteTarget}
          title="Hapus Akun Pengguna?"
          description={`Akun "${deleteTarget?.full_name}" (${deleteTarget?.email}) akan dihapus secara permanen dari basis data Supabase. Tindakan ini tidak dapat dibatalkan.`}
          confirmLabel="Hapus Permanen"
          cancelLabel="Batal"
          isDestructive={true}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeleteTarget(null)}
        />

      </div>
      );
}
