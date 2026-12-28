'use client';

import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  X,
  Clock,
  Sparkles,
  FileText,
  HeartHandshake,
  Newspaper,
  Users,
  LayoutDashboard,
  Map,
  Megaphone,
  MessageSquareText,
  Settings,
  ChevronRight,
} from '@/components/icons';
import { useAppStore } from '@/lib/store';
import {
  fuzzyMatchFields,
  getDidYouMean,
  splitHighlightSegments,
  getRecentSearches,
  addRecentSearch,
  removeRecentSearch,
  POPULAR_SEARCHES_BY_SCOPE,
} from '@/lib/smartSearch';

interface PaletteItem {
  id: string;
  group: 'Laporan' | 'Program Donasi' | 'Berita' | 'Pengguna' | 'Navigasi & Aksi';
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
}

const QUICK_NAV_ACTIONS: Array<PaletteItem & { keywords: string }> = [
  { id: 'nav-dash', group: 'Navigasi & Aksi', title: 'Buka Dashboard Utama', subtitle: 'Ringkasan statistik & grafik laporan Babel', href: '/', keywords: 'dashboard beranda home ringkasan statistik' },
  { id: 'nav-laporan', group: 'Navigasi & Aksi', title: 'Kelola Manajemen Laporan', subtitle: 'Verifikasi, disposisi, dan ekspor rekap laporan warga', href: '/laporan', keywords: 'laporan tiket verifikasi disposisi ekspor pdf csv' },
  { id: 'nav-peta', group: 'Navigasi & Aksi', title: 'Buka Peta Monitoring Spasial', subtitle: 'Pantau titik kerusakan & rute lapangan se-Babel', href: '/peta', keywords: 'peta map spasial gps marker rute legenda' },
  { id: 'nav-donasi', group: 'Navigasi & Aksi', title: 'Kelola Program Donasi', subtitle: 'Pantau kampanye restorasi & transaksi QRIS Midtrans', href: '/donasi', keywords: 'donasi restorasi qris midtrans kuitansi' },
  { id: 'nav-berita', group: 'Navigasi & Aksi', title: 'Kelola Berita & Warta', subtitle: 'Terbitkan atau sunting artikel lingkungan', href: '/berita', keywords: 'berita artikel warta terbit publikasi' },
  { id: 'nav-aspirasi', group: 'Navigasi & Aksi', title: 'Tinjau Aspirasi Warga', subtitle: 'Tanggapi usulan hijau dari masyarakat', href: '/aspirasi', keywords: 'aspirasi usulan warga tanggapan dlh' },
  { id: 'nav-inbox', group: 'Navigasi & Aksi', title: 'Buka Inbox Bantuan AI', subtitle: 'Balas pesan eskalasi warga dari Asisten AI', href: '/bantuan-ai', keywords: 'inbox bantuan ai chat eskalasi pesan admin' },
  { id: 'nav-users', group: 'Navigasi & Aksi', title: 'Kelola Pengguna & Akun', subtitle: 'Daftar akun warga dan administrator DLH', href: '/pengguna', keywords: 'pengguna user akun warga admin profil' },
  { id: 'nav-settings', group: 'Navigasi & Aksi', title: 'Pengaturan & Keamanan', subtitle: 'Profil instansi, kata sandi, dan informasi aplikasi', href: '/pengaturan', keywords: 'pengaturan setting sandi password keamanan' },
];

/**
 * Global Command Palette (Ctrl+K / Cmd+K) — Upgrade ke-5 dari konsep Search Bar Pintar.
 * Mendukung live fuzzy search berkelompok (Laporan, Donasi, Berita, Pengguna, Navigasi),
 * koreksi typo ("Maksud kamu?"), Terakhir Dicari, Saran Alternatif, dan navigasi keyboard penuh.
 */
export const CommandPalette: React.FC = () => {
  const router = useRouter();
  const store = useAppStore();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    const onCustomOpen = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('jgb:open-command-palette', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('jgb:open-command-palette', onCustomOpen);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setRecent(getRecentSearches('global'));
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const trimmed = query.trim();

  const reports = store.getReports(false);
  const campaigns = store.getCampaigns();
  const articles = store.getNews();
  const profiles = store.getProfiles();

  const groupedResults = useMemo(() => {
    if (!trimmed) {
      return [{ group: 'Navigasi & Aksi' as const, items: QUICK_NAV_ACTIONS.slice(0, 6) }];
    }

    const groups: Array<{ group: PaletteItem['group']; items: PaletteItem[] }> = [];

    const matchedReports = reports
      .map((r) => ({
        r,
        m: fuzzyMatchFields(trimmed, [r.report_code, r.title, r.location, r.region, r.category]),
      }))
      .filter((x) => x.m.matched)
      .sort((a, b) => b.m.score - a.m.score)
      .slice(0, 4)
      .map(({ r }) => ({
        id: `rep-${r.id}`,
        group: 'Laporan' as const,
        title: r.title,
        subtitle: `${r.report_code} · ${r.region}`,
        href: `/laporan/${r.id}`,
        badge: r.report_code,
      }));
    if (matchedReports.length) groups.push({ group: 'Laporan', items: matchedReports });

    const matchedCamps = campaigns
      .map((c) => ({
        c,
        m: fuzzyMatchFields(trimmed, [c.title, c.location, c.region, c.category]),
      }))
      .filter((x) => x.m.matched)
      .sort((a, b) => b.m.score - a.m.score)
      .slice(0, 3)
      .map(({ c }) => ({
        id: `camp-${c.id}`,
        group: 'Program Donasi' as const,
        title: c.title,
        subtitle: `${c.category || 'Restorasi'} · ${c.location || c.region || 'Babel'}`,
        href: `/donasi/${c.id}`,
      }));
    if (matchedCamps.length) groups.push({ group: 'Program Donasi', items: matchedCamps });

    const matchedNews = articles
      .map((a) => ({
        a,
        m: fuzzyMatchFields(trimmed, [a.title, a.category, a.author_name]),
      }))
      .filter((x) => x.m.matched)
      .sort((a, b) => b.m.score - a.m.score)
      .slice(0, 3)
      .map(({ a }) => ({
        id: `news-${a.id}`,
        group: 'Berita' as const,
        title: a.title,
        subtitle: `${a.category} · ${a.author_name}`,
        href: `/berita/${a.id}`,
      }));
    if (matchedNews.length) groups.push({ group: 'Berita', items: matchedNews });

    const matchedUsers = profiles
      .map((p) => ({
        p,
        m: fuzzyMatchFields(trimmed, [p.full_name, p.email, p.domicile, p.role]),
      }))
      .filter((x) => x.m.matched)
      .sort((a, b) => b.m.score - a.m.score)
      .slice(0, 3)
      .map(({ p }) => ({
        id: `usr-${p.id}`,
        group: 'Pengguna' as const,
        title: p.full_name || p.email,
        subtitle: `${p.email} · ${p.domicile || 'Babel'}`,
        href: '/pengguna',
      }));
    if (matchedUsers.length) groups.push({ group: 'Pengguna', items: matchedUsers });

    const matchedNav = QUICK_NAV_ACTIONS.map((nav) => ({
      nav,
      m: fuzzyMatchFields(trimmed, [nav.title, nav.subtitle, nav.keywords]),
    }))
      .filter((x) => x.m.matched)
      .sort((a, b) => b.m.score - a.m.score)
      .slice(0, 4)
      .map(({ nav }) => nav);
    if (matchedNav.length) groups.push({ group: 'Navigasi & Aksi', items: matchedNav });

    return groups;
  }, [trimmed, reports, campaigns, articles, profiles]);

  const flatItems = useMemo(
    () => groupedResults.flatMap((g) => g.items),
    [groupedResults]
  );

  const didYouMean = useMemo(() => {
    if (trimmed.length < 4) return null;
    const corpus = [
      ...reports.map((r) => r.region),
      ...campaigns.map((c) => c.category || ''),
      ...articles.map((a) => a.category),
    ];
    return getDidYouMean(trimmed, corpus);
  }, [trimmed, reports, campaigns, articles]);

  useEffect(() => {
    setActiveIdx(0);
  }, [trimmed]);

  const selectItem = (item: PaletteItem) => {
    if (trimmed.length >= 2) {
      setRecent(addRecentSearch('global', trimmed));
    }
    setOpen(false);
    router.push(item.href);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatItems.length > 0) setActiveIdx((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatItems.length > 0) setActiveIdx((prev) => (prev <= 0 ? flatItems.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && flatItems.length > 0) {
      e.preventDefault();
      const target = flatItems[Math.min(activeIdx, flatItems.length - 1)];
      if (target) selectItem(target);
    }
  };

  const renderGroupIcon = (item: PaletteItem) => {
    if (item.group === 'Laporan') return <FileText size={16} className="text-[#0076F8]" />;
    if (item.group === 'Program Donasi') return <HeartHandshake size={16} className="text-[#0076F8]" />;
    if (item.group === 'Berita') return <Newspaper size={16} className="text-[#0076F8]" />;
    if (item.group === 'Pengguna') return <Users size={16} className="text-[#0076F8]" />;
    if (item.href === '/peta') return <Map size={16} className="text-[#0076F8]" />;
    if (item.href === '/aspirasi') return <Megaphone size={16} className="text-[#0076F8]" />;
    if (item.href === '/bantuan-ai') return <MessageSquareText size={16} className="text-[#0076F8]" />;
    if (item.href === '/pengaturan') return <Settings size={16} className="text-[#0076F8]" />;
    return <LayoutDashboard size={16} className="text-[#0076F8]" />;
  };

  if (!open) return null;

  let runningIndex = 0;

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-900/45 backdrop-blur-[3px] flex items-start justify-center pt-[10vh] px-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="w-full max-w-xl bg-white rounded-2xl border border-surface-border shadow-[0_24px_60px_-14px_rgba(15,23,42,0.32)] overflow-hidden">
        {/* Input Header */}
        <div className="px-4 py-3 border-b border-surface-border flex items-center gap-3">
          <Search size={18} className="text-[#0076F8] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Cari laporan, donasi, berita, pengguna, atau lompat ke halaman..."
            className="flex-1 bg-transparent text-sm text-ink-primary placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 rounded-lg hover:bg-slate-100 text-[#0076F8]"
              aria-label="Hapus kata kunci"
            >
              <X size={15} />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-500">
            ESC
          </kbd>
        </div>

        {/* Typo Correction Banner */}
        {didYouMean && (
          <button
            type="button"
            onClick={() => setQuery(didYouMean)}
            className="w-full px-4 py-2 bg-[#EAF4FF]/70 hover:bg-[#EAF4FF] border-b border-blue-100 flex items-center gap-2 text-left text-xs transition-colors"
          >
            <Sparkles size={14} className="text-[#0076F8] shrink-0" />
            <span className="text-ink-secondary">
              Maksud kamu:{' '}
              <strong className="text-[#0076F8] font-bold underline decoration-blue-300">
                {didYouMean}
              </strong>
              ?
            </span>
          </button>
        )}

        {/* Results Body */}
        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {/* Empty State Useful Section: Terakhir Dicari + Populer */}
          {!trimmed && (
            <div className="space-y-2.5 px-1 pt-1">
              {recent.length > 0 && (
                <div>
                  <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    Terakhir Dicari
                  </div>
                  <div className="space-y-0.5">
                    {recent.map((term) => (
                      <div
                        key={term}
                        onClick={() => setQuery(term)}
                        className="flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-slate-50 cursor-pointer text-xs text-ink-primary"
                      >
                        <span className="flex items-center gap-2 font-medium truncate">
                          <Clock size={13} className="text-[#0076F8]" />
                          <span>{term}</span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setRecent(removeRecentSearch('global', term));
                          }}
                          className="p-0.5 text-slate-400 hover:text-[#0076F8]"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Pencarian Populer
                </div>
                <div className="flex flex-wrap gap-1.5 px-2">
                  {POPULAR_SEARCHES_BY_SCOPE.global.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setQuery(chip)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAF4FF] hover:bg-blue-100 text-[#0076F8] text-[11px] font-semibold transition-colors"
                    >
                      <Search size={11} />
                      <span>{chip}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Grouped Results */}
          {flatItems.length > 0 ? (
            groupedResults.map((grp) => (
              <div key={grp.group}>
                <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  {grp.group}
                </div>
                <div className="space-y-0.5">
                  {grp.items.map((item) => {
                    const idx = runningIndex++;
                    const active = idx === activeIdx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onMouseEnter={() => setActiveIdx(idx)}
                        onClick={() => selectItem(item)}
                        className={`w-full text-left px-3 py-2 rounded-xl flex items-center gap-3 transition-colors ${
                          active ? 'bg-[#EAF4FF]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span className="w-8 h-8 rounded-xl bg-white shadow-sm flex items-center justify-center shrink-0">
                          {renderGroupIcon(item)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-ink-primary truncate">
                            {trimmed
                              ? splitHighlightSegments(item.title, trimmed).map((seg, sIdx) =>
                                  seg.match ? (
                                    <strong key={sIdx} className="font-extrabold text-[#0076F8]">
                                      {seg.text}
                                    </strong>
                                  ) : (
                                    <span key={sIdx}>{seg.text}</span>
                                  )
                                )
                              : item.title}
                          </div>
                          <div className="text-[11px] text-ink-muted truncate">{item.subtitle}</div>
                        </div>
                        <ChevronRight size={15} className="text-[#0076F8] shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            <div className="py-8 px-4 text-center space-y-3">
              <p className="text-xs text-ink-secondary font-medium">
                Belum ada yang cocok untuk <strong className="text-ink-primary">&ldquo;{trimmed}&rdquo;</strong>. Coba kata kunci lain:
              </p>
              <div className="flex flex-wrap justify-center gap-1.5">
                {POPULAR_SEARCHES_BY_SCOPE.global.map((alt) => (
                  <button
                    key={alt}
                    type="button"
                    onClick={() => setQuery(alt)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#EAF4FF] hover:bg-blue-100 text-[#0076F8] text-[11px] font-semibold transition-colors"
                  >
                    <Search size={11} />
                    <span>{alt}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Keyboard Hints Footer */}
        <div className="px-4 py-2 bg-slate-50 border-t border-surface-border flex items-center justify-between text-[10.5px] text-ink-muted">
          <div className="flex items-center gap-3">
            <span><kbd className="px-1 py-0.5 rounded bg-white border border-slate-200 font-bold text-slate-600">↑↓</kbd> pilih</span>
            <span><kbd className="px-1 py-0.5 rounded bg-white border border-slate-200 font-bold text-slate-600">Enter</kbd> buka</span>
            <span><kbd className="px-1 py-0.5 rounded bg-white border border-slate-200 font-bold text-slate-600">Esc</kbd> tutup</span>
          </div>
          <span className="font-semibold text-[#0076F8]">Pencarian Pintar JageBabel</span>
        </div>
      </div>
    </div>
  );
};
