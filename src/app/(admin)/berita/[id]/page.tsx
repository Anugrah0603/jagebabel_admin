'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  AlertCircle,
  Smartphone,
  User,
  Calendar,
  Eye,
  Clock,
  CheckCircle2,
  Newspaper,
  Globe,
  FileEdit,
} from '@/components/icons';
import { useAppStore } from '@/lib/store';
import { getSafeImageUrl } from '@/lib/constants';
import { canManageArticle } from '@/lib/donationUtils';

export default function BeritaDetailPage() {
  const params = useParams();
  const articleId = decodeURIComponent(String(params?.id || ''));
  const store = useAppStore();
  const article = store.getArticleById(articleId);
  const allNews = store.getNews();
  const [toast, setToast] = useState('');

  if (!article) {
    return (
      <div className="card-civic p-12 text-center">
        <AlertCircle size={32} className="mx-auto text-red-500 mb-2" />
        <h3 className="text-base font-bold text-ink-primary">
          Artikel Berita Tidak Ditemukan
        </h3>
        <p className="text-xs text-ink-secondary mt-1 mb-4">
          Berita dengan ID &ldquo;{articleId}&rdquo; tidak tersedia atau telah dihapus.
        </p>
        <Link
          href="/berita"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-btn bg-primary text-white text-xs font-semibold"
        >
          <ArrowLeft size={14} />
          <span>Kembali ke Daftar Berita</span>
        </Link>
      </div>
    );
  }

  // Mendukung format paragraf mobile ('|') maupun newline biasa ('\n')
  const paragraphs = (article.content || '')
    .split(/\||\n\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const wordCount = (article.content || '').split(/\s+/).filter(Boolean).length;
  const readMinutes = Math.max(1, Math.ceil(wordCount / 180));

  const relatedNews = allNews.filter((n) => n.id !== article.id).slice(0, 4);
  const canEditArticle = canManageArticle(article);

  const handleToggleStatus = async () => {
    const nextStatus = article.status === 'published' ? 'draft' : 'published';
    await store.saveArticle({
      ...article,
      status: nextStatus,
    });
    setToast(
      nextStatus === 'published'
        ? 'Artikel berhasil diterbitkan dan dikirim ke aplikasi warga.'
        : 'Artikel dipindahkan ke Draf.'
    );
    window.setTimeout(() => setToast(''), 3200);
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Link
            href="/berita"
            className="w-9 h-9 rounded-xl bg-white border border-surface-border flex items-center justify-center text-ink-secondary hover:text-primary hover:border-blue-200 transition-colors shrink-0"
            title="Kembali ke Daftar Berita"
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-primary text-[10.5px] font-bold border border-blue-100">
                <Smartphone size={11} />
                Pratinjau Warta di Aplikasi
              </span>
              <span className="text-[11px] font-mono text-ink-muted">#{article.id}</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-ink-primary mt-0.5 line-clamp-1">
              {article.title}
            </h2>
          </div>
        </div>

        {canEditArticle ? (
          <button
            type="button"
            onClick={handleToggleStatus}
            className={`px-3.5 py-2 rounded-btn text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              article.status === 'published'
                ? 'bg-white border border-surface-border text-ink-primary hover:bg-slate-50'
                : 'btn-primary-gradient text-white'
            }`}
          >
            {article.status === 'published' ? (
              <>
                <FileEdit size={14} />
                <span>Jadikan Draf</span>
              </>
            ) : (
              <>
                <Globe size={14} />
                <span>Terbitkan Sekarang</span>
              </>
            )}
          </button>
        ) : (
          <span className="px-3 py-1.5 rounded-btn bg-slate-100 border border-slate-200 text-[11px] font-semibold text-ink-secondary">
            Mode Lihat Saja · Penulis: {article.author_name}
          </span>
        )}
      </div>

      {toast && (
        <div className="p-3 rounded-card bg-blue-50 border border-blue-200 flex items-center gap-2.5 text-xs text-primary font-semibold">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* LEFT 2/3: Article Preview */}
        <article className="lg:col-span-2 card-civic overflow-hidden">
          <div className="relative w-full h-64 sm:h-80 bg-slate-900 overflow-hidden">
            <img
              src={getSafeImageUrl(article.cover_url, '/assets/cover_detik1.png')}
              alt={article.title}
              className="w-full h-full object-cover object-center"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/assets/cover_detik1.png';
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-black/20" />
            <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-lg text-[11px] font-bold bg-white/95 text-primary shadow-sm">
                {article.category}
              </span>
              <span
                className={`px-3 py-1 rounded-lg text-[11px] font-bold shadow-sm ${
                  article.status === 'published'
                    ? 'bg-[#0076F8] text-white'
                    : 'bg-slate-800/90 text-white'
                }`}
              >
                {article.status === 'published' ? 'Terbit (Live)' : 'Draf'}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-8 space-y-5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-ink-primary leading-snug">
              {article.title}
            </h1>

            {/* Meta Row */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pb-4 border-b border-surface-border text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
                <User size={13} className="text-primary" />
                {article.author_name}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={13} className="text-[#0076F8]" />
                {article.published_at
                  ? new Date(article.published_at).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : 'Belum diterbitkan'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock size={13} className="text-[#0076F8]" />
                {readMinutes} mnt baca
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Eye size={13} className="text-[#0076F8]" />
                {(article.views_count || 0).toLocaleString('id-ID')} pembaca
              </span>
            </div>

            {/* Article Body */}
            <div className="space-y-4 text-sm text-ink-primary leading-[1.8]">
              {paragraphs.length === 0 ? (
                <p className="text-ink-muted italic">Belum ada isi konten artikel.</p>
              ) : (
                paragraphs.map((para, i) => <p key={i}>{para}</p>)
              )}
            </div>
          </div>
        </article>

        {/* RIGHT 1/3: Metadata & Related Articles */}
        <div className="space-y-6">
          <div className="card-civic p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Status Sinkronisasi Aplikasi
            </h3>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-surface-border space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">Status Tayang</span>
                <span
                  className={`font-bold ${
                    article.status === 'published' ? 'text-primary' : 'text-amber-600'
                  }`}
                >
                  {article.status === 'published' ? 'Tayang di Mobile' : 'Tersembunyi (Draf)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">Kategori</span>
                <span className="font-semibold text-ink-primary">{article.category}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-secondary">Jumlah Paragraf</span>
                <span className="font-semibold text-ink-primary tabular-nums">
                  {paragraphs.length}
                </span>
              </div>
            </div>
          </div>

          <div className="card-civic p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
              <Newspaper size={13} className="text-primary" />
              <span>Warta Lainnya</span>
            </h3>
            <div className="space-y-2.5">
              {relatedNews.map((rel) => (
                <Link
                  key={rel.id}
                  href={`/berita/${rel.id}`}
                  className="flex items-start gap-3 p-2 rounded-xl hover:bg-slate-50 transition-colors group"
                >
                  <img
                    src={getSafeImageUrl(rel.cover_url, '/assets/cover_detik1.png')}
                    alt={rel.title}
                    className="w-14 h-12 rounded-lg object-cover border border-surface-border shrink-0"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = '/assets/cover_detik1.png';
                    }}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-ink-primary line-clamp-2 group-hover:text-primary transition-colors">
                      {rel.title}
                    </p>
                    <span className="text-[10.5px] text-ink-muted mt-0.5 block">
                      {rel.category}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
