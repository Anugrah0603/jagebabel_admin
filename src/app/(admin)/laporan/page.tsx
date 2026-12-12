'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { 
  Search, 
  Filter, 
  Download, 
  Archive, 
  Eye, 
  RotateCcw, 
  ChevronLeft, 
  ChevronRight,
  ShieldAlert,
  Calendar,
  Layers,
  CheckCircle2,
  Send,
  MapPin,
  ArrowRight,
  FileText
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { REGIONS, CATEGORY_CONFIG, STATUS_CONFIG, matchRegion, getSafeImageUrl } from '@/lib/constants';
import { getCurrentAdminSession } from '@/lib/donationUtils';
import { exportReportsRecapPdf } from '@/lib/pdfExport';
import { CategoryKey, StatusKey, RegionKey, Report } from '@/types';
import { CategoryBadge } from '@/components/CategoryBadge';
import { StatusBadge } from '@/components/StatusBadge';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export default function LaporanPage() {
  const store = useAppStore();
  const reports = store.getReports(false); // Only active (not archived)
  const currentAdmin = useMemo(() => getCurrentAdminSession(), []);

  // Antrian Tugas Disposisi Prioritas: hanya tampil jika ditugaskan ke akun ini
  // DAN belum ditindaklanjuti (status belum selesai & tahap masih <= 4 / Disposisi ke Unit).
  // Begitu unit mengubah status ke Selesai atau menaikkan tahapan (> 4), otomatis keluar dari antrian.
  const myAssignedTasks = useMemo(() => {
    const matched = reports.filter((r) => {
      const byId = Boolean(r.assigned_admin_id && r.assigned_admin_id === currentAdmin.id);
      const byName = Boolean(
        r.assigned_to &&
          r.assigned_to.trim().toLowerCase() === currentAdmin.name.trim().toLowerCase()
      );
      if (!byId && !byName) return false;
      const isAlreadyHandled =
        r.status === 'sudah_ditangani' || (r.current_stage || 1) > 2;
      return !isAlreadyHandled;
    });
    return matched.sort(
      (a, b) =>
        new Date(b.updated_at || b.created_at).getTime() -
        new Date(a.updated_at || a.created_at).getTime()
    );
  }, [reports, currentAdmin]);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');

  // Archive modal state
  const [archiveTarget, setArchiveTarget] = useState<Report | null>(null);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 8;

  // Filtered reports
  const filteredReports = useMemo(() => {
    return reports.filter(r => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchCode = r.report_code.toLowerCase().includes(q);
        const matchTitle = r.title.toLowerCase().includes(q);
        const matchLoc = r.location.toLowerCase().includes(q);
        const matchDesc = r.description.toLowerCase().includes(q);
        if (!matchCode && !matchTitle && !matchLoc && !matchDesc) return false;
      }

      // Category
      if (selectedCategory !== 'all') {
        const catA = (r.category === 'lahan' ? 'hutan' : r.category);
        const catB = (selectedCategory === 'lahan' ? 'hutan' : selectedCategory);
        if (catA !== catB) return false;
      }

      // Status
      if (selectedStatus !== 'all' && r.status !== selectedStatus) return false;

      // Region
      if (selectedRegion !== 'all' && !matchRegion(r.region, selectedRegion)) return false;

      return true;
    }).sort((a, b) => {
      const timeA = new Date(a.created_at).getTime();
      const timeB = new Date(b.created_at).getTime();
      return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
    });
  }, [reports, searchQuery, selectedCategory, selectedStatus, selectedRegion, sortOrder]);

  // Paginated records
  const totalPages = Math.ceil(filteredReports.length / pageSize) || 1;
  const paginatedReports = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredReports.slice(start, start + pageSize);
  }, [filteredReports, currentPage, pageSize]);

  // Export Rekap PDF Resmi (Kop Header + Footer selaras dengan Aplikasi Mobile)
  const handleExportPDF = () => {
    const parts: string[] = [];
    if (selectedCategory !== 'all') {
      parts.push(`Kategori ${CATEGORY_CONFIG[selectedCategory as CategoryKey]?.label || selectedCategory}`);
    }
    if (selectedStatus !== 'all') {
      parts.push(`Status ${STATUS_CONFIG[selectedStatus as StatusKey]?.label || selectedStatus}`);
    }
    if (selectedRegion !== 'all') {
      parts.push(`Wilayah ${selectedRegion}`);
    }
    if (searchQuery.trim()) {
      parts.push(`Pencarian "${searchQuery.trim()}"`);
    }

    exportReportsRecapPdf({
      reports: filteredReports,
      filterSummary: parts.length > 0 ? parts.join(' • ') : undefined,
    });
  };

  const handleArchiveConfirm = () => {
    if (archiveTarget) {
      store.archiveReport(archiveTarget.id);
      setArchiveTarget(null);
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedStatus('all');
    setSelectedRegion('all');
    setSortOrder('desc');
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      
      {/* Top Header & Export */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-ink-primary">Daftar Pengaduan &amp; Laporan Warga</h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Kelola, verifikasi, disposisi penanganan, dan arsipkan laporan kerusakan lingkungan Bangka Belitung.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportPDF}
          className="btn-primary-gradient px-4 py-2.5 rounded-btn text-xs font-bold inline-flex items-center gap-2 shadow-sm self-start sm:self-auto"
        >
          <FileText size={14} />
          <span>Export Rekap PDF</span>
        </button>
      </div>

      {/* Jendela Card: Tugas Disposisi Prioritas dari Admin Utama (DLH Provinsi) */}
      {myAssignedTasks.length > 0 && (
        <div className="rounded-2xl bg-gradient-to-br from-indigo-50/90 via-blue-50/70 to-white border border-indigo-200/80 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Send size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-ink-primary">
                    Tugas Disposisi Prioritas
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold tabular-nums">
                    {myAssignedTasks.length} Dalam Antrian
                  </span>
                </div>
                <p className="text-[11px] text-ink-secondary mt-0.5">
                  Penugasan resmi untuk <strong className="text-indigo-700">{currentAdmin.name}</strong> dari DLH Provinsi Babel (otomatis keluar antrian setelah status/tahapan ditindaklanjuti)
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {myAssignedTasks.map((task) => (
                <div
                  key={task.id}
                  className="bg-white rounded-xl border border-indigo-100 hover:border-indigo-300 p-4 flex flex-col justify-between gap-3 shadow-subtle transition-all"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10.5px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
                        {task.report_code}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">
                          Tahap {task.current_stage || 2}/4
                        </span>
                        <StatusBadge status={task.status} />
                      </div>
                    </div>

                    <h4 className="text-xs font-bold text-ink-primary line-clamp-2 leading-snug">
                      {task.title}
                    </h4>

                    <div className="flex items-center gap-1 text-[11px] text-ink-secondary">
                      <MapPin size={12} className="text-red-500 shrink-0" />
                      <span className="truncate">{task.location}</span>
                    </div>

                    {task.disposition_note && (
                      <div className="p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-100 text-[11px] text-indigo-950 leading-relaxed line-clamp-2">
                        <span className="font-bold text-indigo-700">Instruksi: </span>
                        {task.disposition_note}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <CategoryBadge category={task.category} size="sm" />
                    <Link
                      href={`/laporan/${task.id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold transition-colors"
                    >
                      <span>Tangani</span>
                      <ArrowRight size={12} />
                    </Link>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="card-civic p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          
          {/* Search Input */}
          <div className="lg:col-span-2 relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              placeholder="Cari kode JGB, judul, atau lokasi..."
              className="w-full h-9 pl-9 pr-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>

          {/* Category Filter */}
          <div>
            <select
              value={selectedCategory}
              onChange={(e) => { setSelectedCategory(e.target.value); setCurrentPage(1); }}
              className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-medium text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
            >
              <option value="all">Semua Kategori (9)</option>
              {Object.entries(CATEGORY_CONFIG)
                .filter(([key]) => key !== 'lahan')
                .map(([key, cfg]) => (
                  <option key={key} value={key}>{cfg.label}</option>
                ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <select
              value={selectedStatus}
              onChange={(e) => { setSelectedStatus(e.target.value); setCurrentPage(1); }}
              className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-medium text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
            >
              <option value="all">Semua Status</option>
              <option value="belum_ditangani">Menunggu</option>
              <option value="sedang_ditangani">Diproses</option>
              <option value="sudah_ditangani">Selesai</option>
            </select>
          </div>

          {/* Region Filter */}
          <div>
            <select
              value={selectedRegion}
              onChange={(e) => { setSelectedRegion(e.target.value); setCurrentPage(1); }}
              className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-medium text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
            >
              <option value="all">Semua Wilayah</option>
              {REGIONS.map(reg => (
                <option key={reg} value={reg}>{reg}</option>
              ))}
            </select>
          </div>

        </div>

        {/* Status Count Chips */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-surface-border/60">
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full pb-0.5 text-xs">
            <span className="text-ink-secondary text-[11px] font-semibold mr-1 whitespace-nowrap shrink-0">Status Cepat:</span>
            <button
              type="button"
              onClick={() => { setSelectedStatus('all'); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedStatus === 'all' ? 'bg-primary text-white' : 'bg-slate-100 text-ink-secondary hover:text-ink-primary'
              }`}
            >
              Semua ({reports.length})
            </button>
            <button
              type="button"
              onClick={() => { setSelectedStatus('belum_ditangani'); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedStatus === 'belum_ditangani' ? 'bg-red-600 text-white' : 'bg-red-50 text-red-600 hover:bg-red-100'
              }`}
            >
              Menunggu ({reports.filter(r => r.status === 'belum_ditangani').length})
            </button>
            <button
              type="button"
              onClick={() => { setSelectedStatus('sedang_ditangani'); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedStatus === 'sedang_ditangani' ? 'bg-[#0284C7] text-white' : 'bg-blue-50 text-[#0284C7] hover:bg-blue-100'
              }`}
            >
              Diproses ({reports.filter(r => r.status === 'sedang_ditangani').length})
            </button>
            <button
              type="button"
              onClick={() => { setSelectedStatus('sudah_ditangani'); setCurrentPage(1); }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedStatus === 'sudah_ditangani' ? 'bg-primary text-white' : 'bg-primary-soft text-primary hover:bg-blue-100'
              }`}
            >
              Selesai ({reports.filter(r => r.status === 'sudah_ditangani').length})
            </button>
          </div>

          {(searchQuery || selectedCategory !== 'all' || selectedStatus !== 'all' || selectedRegion !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs text-primary font-semibold hover:underline inline-flex items-center gap-1"
            >
              <RotateCcw size={12} />
              <span>Reset Filter</span>
            </button>
          )}
        </div>
      </div>

      {/* Reports Table Card */}
      <div className="card-civic overflow-hidden">
        <div className="overflow-x-auto">
          {paginatedReports.length === 0 ? (
            <div className="p-12 text-center">
              <ShieldAlert size={32} className="mx-auto text-slate-300 mb-2" />
              <h4 className="text-sm font-bold text-ink-primary">Tidak Ada Laporan Ditemukan</h4>
              <p className="text-xs text-ink-secondary mt-1 mb-4">
                Coba sesuaikan kata kunci pencarian atau ubah kriteria filter kategori dan status.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-btn bg-primary-soft text-primary text-xs font-semibold hover:bg-blue-100 transition-colors"
              >
                Reset Semua Filter
              </button>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-surface-border text-ink-muted font-bold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Kode Tiket</th>
                  <th className="py-3 px-4">Foto &amp; Kasus</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Wilayah &amp; Lokasi</th>
                  <th className="py-3 px-4">Tanggal Masuk</th>
                  <th className="py-3 px-4">Pelapor</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {paginatedReports.map(rep => (
                  <tr key={rep.id} className="hover:bg-slate-50/70 transition-colors">
                    {/* Ticket Code */}
                    <td className="py-3.5 px-4 font-mono font-bold text-primary tabular-nums whitespace-nowrap">
                      {rep.report_code}
                    </td>

                    {/* Photo & Title */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3 max-w-md">
                        <img 
                          src={getSafeImageUrl(rep.photo_url, '/assets/laporan_foto_1.png')} 
                          alt="" 
                          className="w-11 h-11 rounded-lg object-cover border border-surface-border shrink-0"
                          onError={(e) => { (e.target as HTMLImageElement).src = '/assets/laporan_foto_1.png'; }}
                        />
                        <div className="truncate">
                          <span className="font-semibold text-ink-primary block truncate">{rep.title}</span>
                          <span className="text-[11px] text-ink-secondary block truncate mt-0.5">{rep.description}</span>
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <CategoryBadge category={rep.category} size="sm" />
                    </td>

                    {/* Region & Location */}
                    <td className="py-3.5 px-4">
                      <div className="max-w-xs">
                        <span className="font-semibold text-ink-primary block">{rep.region}</span>
                        <span className="text-[11px] text-ink-secondary block truncate">{rep.location}</span>
                      </div>
                    </td>

                    {/* Date */}
                    <td className="py-3.5 px-4 text-ink-secondary text-[11px] whitespace-nowrap">
                      {new Date(rep.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                      <span className="block text-[10px] text-ink-muted">
                        {new Date(rep.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                      </span>
                    </td>

                    {/* Reporter */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {rep.is_anonymous ? (
                        <span className="text-[11px] font-semibold text-slate-500 italic">
                          Warga Babel (Anonim)
                        </span>
                      ) : (
                        <span className="font-medium text-ink-primary">{rep.reporter_name}</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={rep.status} size="sm" />
                      <span className="block text-[10px] text-slate-500 font-medium mt-0.5">
                        Tahap {rep.current_stage || (rep.status === 'sudah_ditangani' ? 4 : rep.status === 'sedang_ditangani' ? 3 : 1)} dari 4
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/laporan/${rep.id}`}
                          prefetch={true}
                          className="p-1.5 rounded-md text-ink-secondary hover:text-primary hover:bg-primary-soft transition-colors"
                          title="Detail Laporan"
                        >
                          <Eye size={15} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setArchiveTarget(rep)}
                          className="p-1.5 rounded-md text-ink-secondary hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Arsipkan Laporan (Soft-Delete)"
                        >
                          <Archive size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination Footer */}
        {filteredReports.length > 0 && (
          <div className="p-4 border-t border-surface-border flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
            <span>
              Menampilkan {Math.min(filteredReports.length, (currentPage - 1) * pageSize + 1)} - {Math.min(filteredReports.length, currentPage * pageSize)} dari {filteredReports.length} laporan aktif
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                className="p-1.5 rounded-md border border-surface-border hover:bg-slate-50 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft size={14} />
              </button>
              
              <span className="px-2 font-semibold tabular-nums text-ink-primary">
                {currentPage} / {totalPages}
              </span>

              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-md border border-surface-border hover:bg-slate-50 disabled:opacity-40 transition-colors"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Dialog for Soft Delete */}
      <ConfirmDialog
        isOpen={!!archiveTarget}
        title="Arsipkan Laporan Warga?"
        description={`Laporan dengan kode "${archiveTarget?.report_code}" akan dipindahkan ke arsip (soft-delete) dan disembunyikan dari daftar aktif. Laporan tidak dihapus secara permanen dari basis data.`}
        confirmLabel="Ya, Arsipkan"
        cancelLabel="Batal"
        isDestructive={true}
        onConfirm={handleArchiveConfirm}
        onCancel={() => setArchiveTarget(null)}
      />

    </div>
  );
}
