'use client';

import React, { useState, useMemo, useRef } from 'react';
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
  Layers,
  Upload,
  Image as ImageIcon,
  Loader2
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { createClient } from '@/lib/supabase/client';
import { NewsArticle } from '@/types';
import { getSafeImageUrl } from '@/lib/constants';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ModalPortal } from '@/components/ModalPortal';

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
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const supabase = createClient();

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
        cover_url: '',
        content: ''
      });
    }
    setShowEditor(true);
  };

  // Upload Cover Image via Drag & Drop or File Picker directly to Supabase Storage
  const handleUploadCoverFile = async (file: File) => {
    if (!file || !file.type.startsWith('image/')) {
      alert('Mohon pilih berkas gambar yang valid (JPG, PNG, atau WebP).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Ukuran berkas gambar maksimal 5 MB.');
      return;
    }

    setIsUploadingCover(true);

    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const cleanName = file.name.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 25);
      const filePath = `news/cover_${Date.now()}_${cleanName}.${ext}`;

      const { error: uploadError } = await supabase.storage
        .from('report-photos')
        .upload(filePath, file, { cacheControl: '3600', upsert: true });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from('report-photos')
        .getPublicUrl(filePath);

      setEditingArticle(prev => prev ? { ...prev, cover_url: publicData.publicUrl } : null);
      setToastMsg('Foto sampul berhasil diunggah ke Supabase Storage!');
      setTimeout(() => setToastMsg(''), 3000);
    } catch (err: any) {
      console.warn('[Berita Cover Upload Fallback]', err);
      // Fallback local data reader jika storage offline
      const reader = new FileReader();
      reader.onload = (loadEvt) => {
        const result = loadEvt.target?.result as string;
        if (result) {
          setEditingArticle(prev => prev ? { ...prev, cover_url: result } : null);
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setIsUploadingCover(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArticle) return;

    await store.saveArticle({
      ...editingArticle,
      cover_url: editingArticle.cover_url?.trim() ? editingArticle.cover_url : '/assets/donasi_foto_1.png'
    });
    setShowEditor(false);
    setToastMsg(`Artikel "${editingArticle.title}" berhasil disimpan ke Supabase!`);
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
      <div className="card-civic p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[240px]">
            <div className="relative w-full">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul atau isi artikel..."
                className="w-full h-9 pl-9 pr-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={selectedCat}
              onChange={(e) => setSelectedCat(e.target.value)}
              className="h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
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
              className="h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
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
                        <div className="flex items-center gap-3 max-w-md">
                          <img
                            src={getSafeImageUrl(art.cover_url, '/assets/cover_detik1.png')}
                            alt=""
                            className="w-12 h-10 rounded-lg object-cover border border-surface-border shrink-0"
                            onError={(e) => { (e.target as HTMLImageElement).src = '/assets/cover_detik1.png'; }}
                          />
                          <div className="truncate">
                            <span className="font-bold text-ink-primary block truncate">{art.title}</span>
                            <span className="text-[11px] text-ink-muted block">Dibaca {art.views_count.toLocaleString('id-ID')} kali</span>
                          </div>
                        </div>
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
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(art)}
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors ${art.status === 'published'
                              ? 'bg-blue-50 text-primary border-blue-200'
                              : 'bg-slate-100 text-ink-muted border-slate-200'
                            }`}
                          title="Klik untuk ubah status terbit"
                        >
                          {art.status === 'published' ? 'Terbit' : 'Draf'}
                        </button>
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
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
          <ModalPortal>
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn">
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

                <div className="grid grid-cols-2 gap-3">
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

                {/* Unggah Foto Sampul Berita (Drag & Drop + Supabase Storage) */}
                <div>
                  <label className="block text-xs font-semibold text-ink-primary mb-1">
                    Foto Sampul Berita (Drag &amp; Drop / Supabase Storage)
                  </label>

                  {/* Hidden File Input */}
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadCoverFile(f);
                    }}
                  />

                  {editingArticle.cover_url ? (
                    <div className="relative group rounded-xl overflow-hidden border border-surface-border bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={editingArticle.cover_url}
                        alt="Sampul Berita"
                        className="w-full h-40 object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/assets/donasi_foto_1.png';
                        }}
                      />
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-4">
                        <button
                          type="button"
                          disabled={isUploadingCover}
                          onClick={() => fileInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-btn bg-white/90 hover:bg-white text-ink-primary text-xs font-bold shadow flex items-center gap-1.5"
                        >
                          <Upload size={13} />
                          <span>Ganti Gambar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingArticle(prev => prev ? { ...prev, cover_url: '' } : null)}
                          className="px-3 py-1.5 rounded-btn bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow flex items-center gap-1.5"
                        >
                          <Trash2 size={13} />
                          <span>Hapus</span>
                        </button>
                      </div>

                      {isUploadingCover && (
                        <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center text-white gap-2">
                          <Loader2 size={24} className="animate-spin text-primary-accent" />
                          <span className="text-xs font-bold">Mengunggah ke Supabase...</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                      }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) handleUploadCoverFile(file);
                      }}
                      onClick={() => fileInputRef.current?.click()}
                      className={`p-6 rounded-xl border-2 border-dashed cursor-pointer transition-all flex flex-col items-center justify-center text-center gap-2 ${isDragging
                          ? 'border-primary bg-blue-50/80 ring-2 ring-primary/20'
                          : 'border-slate-300 hover:border-primary/70 hover:bg-slate-50 bg-slate-50/60'
                        }`}
                    >
                      {isUploadingCover ? (
                        <>
                          <Loader2 size={24} className="animate-spin text-primary" />
                          <span className="text-xs font-bold text-primary">Mengunggah ke Supabase Storage...</span>
                        </>
                      ) : (
                        <>
                          <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-primary">
                            <Upload size={18} />
                          </div>
                          <div>
                            <p className="text-xs font-bold text-ink-primary">
                              Tarik &amp; Lepas file gambar ke sini, atau <span className="text-primary underline">Pilih Berkas</span>
                            </p>
                            <p className="text-[11px] text-ink-muted mt-0.5">
                              Format didukung: JPG, PNG, WebP (Maks. 5 MB) · Tersimpan otomatis ke Supabase
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Alternatif URL Input */}
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-[11px] text-ink-muted shrink-0">Atau tautan URL:</span>
                    <input
                      type="text"
                      value={editingArticle.cover_url || ''}
                      onChange={(e) => setEditingArticle({ ...editingArticle, cover_url: e.target.value })}
                      placeholder="https://... atau /assets/cover.jpg"
                      className="flex-1 h-7 px-2.5 rounded border border-surface-border bg-white text-[11px] text-ink-primary focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                  </div>
                </div>

                {/* Konten Lengkap Berita / Edukasi dengan tinggi min-max yang dapat di-adjust */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-semibold text-ink-primary">
                      Konten Lengkap Berita / Edukasi
                    </label>
                    <span className="text-[10px] text-ink-muted">
                      Tinggi kotak dapat diatur (Min. 140px &mdash; Maks. 360px)
                    </span>
                  </div>
                  <textarea
                    rows={6}
                    required
                    value={editingArticle.content || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, content: e.target.value })}
                    placeholder="Tuliskan berita lengkap, kutipan narasumber, atau panduan edukasi kelestarian lingkungan..."
                    className="w-full min-h-[140px] max-h-[360px] resize-y p-3 rounded-btn border border-surface-border bg-slate-50 text-xs text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent leading-relaxed"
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
        </ModalPortal>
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
