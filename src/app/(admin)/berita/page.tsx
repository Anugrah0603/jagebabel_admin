'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import { 
  Newspaper, 
  Plus, 
  Search, 
  Edit3, 
  Trash2, 
  Eye, 
  CheckCircle2, 
  X, 
  FileText,
  Clock,
  Layers
} from '@/components/icons';
import { useAppStore } from '@/lib/store';
import { NewsArticle } from '@/types';
import { getSafeImageUrl } from '@/lib/constants';
import { canManageArticle } from '@/lib/donationUtils';
import { ConfirmDialog } from '@/components/ConfirmDialog';

export default function BeritaPage() {
  const store = useAppStore();
  const articles = store.getNews();

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');

  // Modal State
  const [showEditor, setShowEditor] = useState(false);
  const [editingArticle, setEditingArticle] = useState<Partial<NewsArticle> | null>(null);

  // Confirm delete
  const [deleteTarget, setDeleteTarget] = useState<NewsArticle | null>(null);
  const [toastMsg, setToastMsg] = useState('');

  const filteredArticles = useMemo(() => {
    return articles.filter(a => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (!a.title.toLowerCase().includes(q) && !a.content.toLowerCase().includes(q)) return false;
      }
      if (selectedCat !== 'all' && a.category !== selectedCat) return false;
      if (selectedStatus !== 'all' && a.status !== selectedStatus) return false;
      return true;
    });
  }, [articles, searchQuery, selectedCat, selectedStatus]);

  const handleOpenEditor = (art?: NewsArticle) => {
    if (art) {
      setEditingArticle({ ...art });
    } else {
      setEditingArticle({
        title: '',
        category: 'Berita',
        status: 'published',
        cover_url: '/assets/placeholder.svg',
        content: ''
      });
    }
    setShowEditor(true);
  };

  const handleSaveArticle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArticle) return;

    store.saveArticle(editingArticle);
    setShowEditor(false);
    setToastMsg(`Artikel "${editingArticle.title}" berhasil disimpan!`);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const handleDeleteArticle = () => {
    if (deleteTarget) {
      store.deleteArticle(deleteTarget.id);
      setDeleteTarget(null);
      setToastMsg('Artikel berhasil dihapus.');
      setTimeout(() => setToastMsg(''), 3000);
    }
  };

  const handleTogglePublish = (art: NewsArticle) => {
    const newStatus = art.status === 'published' ? 'draft' : 'published';
    store.saveArticle({
      ...art,
      status: newStatus,
      published_at: newStatus === 'published' ? new Date().toISOString() : null
    });
    setToastMsg(`Status artikel diubah menjadi ${newStatus === 'published' ? 'Terbit' : 'Draf'}.`);
    setTimeout(() => setToastMsg(''), 2500);
  };

  return (
    <div className="space-y-6">
      
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-ink-primary">Manajemen Berita &amp; Edukasi Lingkungan</h2>
          <p className="text-xs text-ink-secondary mt-0.5">
            Publikasikan artikel, rilis pers penegakan hukum, tips pemulihan, dan edukasi bagi warga Bangka Belitung.
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleOpenEditor()}
          className="btn-primary-gradient px-4 py-2.5 rounded-btn text-xs font-bold inline-flex items-center gap-2 shadow-sm self-start sm:self-auto"
        >
          <Plus size={15} />
          <span>Buat Konten Baru</span>
        </button>
      </div>

      {/* Toast Alert */}
      {toastMsg && (
        <div className="p-3 rounded-card bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-primary font-medium animate-fadeIn">
          <CheckCircle2 size={16} />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="card-civic p-3.5 sm:p-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1 min-w-0 sm:min-w-[240px] sm:max-w-md w-full">
          <div className="relative w-full">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0076F8]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul atau isi artikel..."
              className="w-full h-9 pl-9 pr-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={selectedCat}
            onChange={(e) => setSelectedCat(e.target.value)}
            className="h-9 flex-1 sm:flex-none px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
          >
            <option value="all">Semua Kategori</option>
            <option value="Berita">Berita</option>
            <option value="Edukasi">Edukasi</option>
            <option value="Konservasi">Konservasi</option>
            <option value="Penegakan Hukum">Penegakan Hukum</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-9 flex-1 sm:flex-none px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
          >
            <option value="all">Semua Status</option>
            <option value="published">Terbit (Published)</option>
            <option value="draft">Draf (Draft)</option>
          </select>
        </div>
      </div>

      {/* Articles Table */}
      <div className="card-civic overflow-hidden">
        <div className="overflow-x-auto">
          {filteredArticles.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              Tidak ada artikel yang sesuai kriteria pencarian.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-surface-border text-ink-muted font-bold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Sampul &amp; Judul Artikel</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Penulis</th>
                  <th className="py-3 px-4">Tanggal Terbit</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {filteredArticles.map(art => (
                  <tr key={art.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4">
                      <Link
                        href={`/berita/${art.id}`}
                        className="flex items-center gap-3 max-w-md group"
                      >
                        <img 
                          src={getSafeImageUrl(art.cover_url, '/assets/cover_detik1.png')} 
                          alt="" 
                          className="w-12 h-10 rounded-lg object-cover border border-surface-border shrink-0 group-hover:opacity-90 transition-opacity"
                          onError={(e) => { (e.target as HTMLImageElement).src = '/assets/cover_detik1.png'; }}
                        />
                        <div className="truncate">
                          <span className="font-bold text-ink-primary group-hover:text-primary transition-colors block truncate">{art.title}</span>
                          <span className="text-[11px] text-ink-muted block">Dibaca {art.views_count.toLocaleString('id-ID')} kali</span>
                        </div>
                      </Link>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-ink-secondary border border-surface-border">
                        {art.category}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 font-medium text-ink-primary whitespace-nowrap">
                      {art.author_name}
                    </td>

                    <td className="py-3.5 px-4 text-ink-secondary text-[11px] whitespace-nowrap">
                      {art.published_at ? new Date(art.published_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'}
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {canManageArticle(art) ? (
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(art)}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors ${
                            art.status === 'published' 
                              ? 'bg-blue-50 text-primary border-blue-200' 
                              : 'bg-slate-100 text-ink-muted border-slate-200'
                          }`}
                          title="Klik untuk ubah status terbit"
                        >
                          {art.status === 'published' ? 'Terbit' : 'Draf'}
                        </button>
                      ) : (
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            art.status === 'published' 
                              ? 'bg-blue-50 text-primary border-blue-200' 
                              : 'bg-slate-100 text-ink-muted border-slate-200'
                          }`}
                        >
                          {art.status === 'published' ? 'Terbit' : 'Draf'}
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/berita/${art.id}`}
                          className="p-1.5 rounded-md text-ink-secondary hover:text-primary hover:bg-blue-50 transition-colors"
                          title="Lihat Detail & Pratinjau"
                        >
                          <Eye size={15} />
                        </Link>
                        {canManageArticle(art) && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleOpenEditor(art)}
                              className="p-1.5 rounded-md text-ink-secondary hover:text-primary hover:bg-slate-100 transition-colors"
                              title="Edit Artikel"
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(art)}
                              className="p-1.5 rounded-md text-ink-secondary hover:text-red-600 hover:bg-red-50 transition-colors"
                              title="Hapus Artikel"
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Editor Modal */}
      {showEditor && editingArticle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-2xl bg-white rounded-card shadow-dropdown border border-surface-border overflow-hidden animate-scaleUp">
            
            <div className="p-4 border-b border-surface-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Newspaper size={18} className="text-primary" />
                <h3 className="text-sm font-bold text-ink-primary">
                  {editingArticle.id ? 'Edit Artikel Berita' : 'Tulis Artikel Lingkungan Baru'}
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setShowEditor(false)}
                className="p-1 rounded-md text-ink-secondary hover:text-ink-primary"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveArticle} className="p-5 space-y-3.5 max-h-[80vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  Judul Artikel
                </label>
                <input
                  type="text"
                  required
                  value={editingArticle.title || ''}
                  onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                  placeholder="Contoh: Aksi Bersih Pantai Pasir Padi Kumpulkan Sampah..."
                  className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink-primary mb-1">
                    Kategori Konten
                  </label>
                  <select
                    value={editingArticle.category || 'Berita'}
                    onChange={(e) => setEditingArticle({ ...editingArticle, category: e.target.value as any })}
                    className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
                  >
                    <option value="Berita">Berita</option>
                    <option value="Edukasi">Edukasi</option>
                    <option value="Konservasi">Konservasi</option>
                    <option value="Penegakan Hukum">Penegakan Hukum</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-primary mb-1">
                    Status Publikasi
                  </label>
                  <select
                    value={editingArticle.status || 'published'}
                    onChange={(e) => setEditingArticle({ ...editingArticle, status: e.target.value as any })}
                    className="w-full h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
                  >
                    <option value="published">Terbitkan Langsung (Published)</option>
                    <option value="draft">Simpan Sebagai Draf</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  URL / Foto Sampul (public-media/news/)
                </label>
                <div className="flex gap-2 items-center">
                  <img 
                    src={editingArticle.cover_url || '/assets/placeholder.svg'} 
                    alt="" 
                    className="w-12 h-9 rounded object-cover border border-surface-border shrink-0" 
                  />
                  <input
                    type="text"
                    required
                    value={editingArticle.cover_url || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, cover_url: e.target.value })}
                    className="flex-1 h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-primary mb-1">
                  Konten Lengkap Berita / Edukasi
                </label>
                <textarea
                  rows={6}
                  required
                  value={editingArticle.content || ''}
                  onChange={(e) => setEditingArticle({ ...editingArticle, content: e.target.value })}
                  placeholder="Tuliskan berita lengkap, kutipan pejabat DLH, atau panduan edukasi kelestarian lingkungan..."
                  className="w-full p-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              <div className="pt-3 border-t border-surface-border flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditor(false)}
                  className="px-4 py-2 rounded-btn text-xs font-medium text-ink-secondary hover:text-ink-primary hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn-primary-gradient px-4 py-2 rounded-btn text-xs font-bold shadow-sm"
                >
                  Simpan Artikel
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Hapus Artikel Berita?"
        description={`Artikel "${deleteTarget?.title}" akan dihapus secara permanen dari portal informasi.`}
        confirmLabel="Hapus Artikel"
        cancelLabel="Batal"
        isDestructive={true}
        onConfirm={handleDeleteArticle}
        onCancel={() => setDeleteTarget(null)}
      />

    </div>
  );
}
