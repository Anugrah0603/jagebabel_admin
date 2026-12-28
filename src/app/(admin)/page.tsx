'use client';

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { 
  FileText, 
  Clock, 
  RefreshCw, 
  CheckCircle2, 
  MapPin, 
  ExternalLink, 
  ChevronRight, 
  ArrowUpRight, 
  RotateCcw,
  Activity,
  Calendar,
  Layers,
  MaterialIcon,
  Trash2
} from '@/components/icons';
import { useAppStore } from '@/lib/store';
import { REGIONS, CATEGORY_CONFIG, matchRegion, getSafeImageUrl } from '@/lib/constants';
import { CategoryKey } from '@/types';
import { CategoryBadge } from '@/components/CategoryBadge';
import { StatusBadge } from '@/components/StatusBadge';
import { PredictiveHotspotCard } from '@/components/PredictiveHotspotCard';
import { 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
  PieChart,
  Pie,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell 
} from 'recharts';

// Client-only mini map
const MiniMap = dynamic(() => import('@/components/MiniMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[220px] bg-slate-100 animate-pulse rounded-xl flex items-center justify-center text-xs text-ink-muted">
      Memuat Peta Spasial...
    </div>
  )
});

export default function DashboardPage() {
  const store = useAppStore();
  const allReports = store.getReports(false);
  const allCampaigns = store.getCampaigns();
  const allNotifications = store.getNotifications();

  // Filters state ('all' menampilkan seluruh data DB aktif secara default; chip rentang memfilter riil berdasar timestamp)
  const [timeRange, setTimeRange] = useState<'7' | '30' | '365' | 'all'>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [trendView, setTrendView] = useState<'time' | 'region'>('time');
  const [categoryView, setCategoryView] = useState<'ranked' | 'donut'>('ranked');

  // Filter berdasarkan wilayah terlebih dahulu untuk metrik mingguan
  const regionReports = useMemo(() => {
    if (selectedRegion === 'all') return allReports;
    return allReports.filter((rep) => matchRegion(rep.region, selectedRegion));
  }, [allReports, selectedRegion]);

  // Filter berdasarkan rentang waktu & wilayah secara riil dari created_at DB
  const filteredReports = useMemo(() => {
    if (timeRange === 'all') return regionReports;
    const now = Date.now();
    const cutoff =
      timeRange === '7'
        ? now - 7 * 86400000
        : timeRange === '30'
          ? now - 30 * 86400000
          : new Date(new Date().getFullYear(), 0, 1).getTime();

    return regionReports.filter((rep) => {
      const ts = new Date(rep.created_at).getTime();
      return Number.isFinite(ts) && ts >= cutoff;
    });
  }, [regionReports, timeRange]);

  // Counts & KPI riil dari database
  const totalCount = filteredReports.length;
  const pendingCount = useMemo(() => filteredReports.filter((r) => r.status === 'belum_ditangani').length, [filteredReports]);
  const inProgressCount = useMemo(() => filteredReports.filter((r) => r.status === 'sedang_ditangani').length, [filteredReports]);
  const resolvedCount = useMemo(() => filteredReports.filter((r) => r.status === 'sudah_ditangani').length, [filteredReports]);
  const resolutionRate = totalCount > 0 ? Math.round((resolvedCount / totalCount) * 100) : 0;

  const weeklyNewCount = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 86400000;
    return regionReports.filter((r) => {
      const ts = new Date(r.created_at).getTime();
      return Number.isFinite(ts) && ts >= sevenDaysAgo;
    }).length;
  }, [regionReports]);

  // Tren laporan masuk & dipulihkan berbasis algoritma agregasi timestamp DB riil
  const trendData = useMemo(() => {
    const now = new Date();
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

    if (timeRange === '7') {
      return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now);
        d.setHours(0, 0, 0, 0);
        d.setDate(d.getDate() - (6 - i));
        const start = d.getTime();
        const end = start + 86400000;
        let masuk = 0;
        let selesai = 0;
        for (const r of filteredReports) {
          const createdTs = new Date(r.created_at).getTime();
          if (createdTs >= start && createdTs < end) masuk += 1;
          if (r.status === 'sudah_ditangani') {
            const doneTs = new Date(r.updated_at || r.created_at).getTime();
            if (doneTs >= start && doneTs < end) selesai += 1;
          }
        }
        return { name: `${d.getDate()} ${monthNames[d.getMonth()]}`, masuk, selesai };
      });
    }

    if (timeRange === '30') {
      const bucketCount = 5;
      const spanMs = 6 * 86400000;
      const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
      return Array.from({ length: bucketCount }, (_, i) => {
        const end = endOfToday - (bucketCount - 1 - i) * spanMs;
        const start = end - spanMs;
        const labelDate = new Date(start);
        let masuk = 0;
        let selesai = 0;
        for (const r of filteredReports) {
          const createdTs = new Date(r.created_at).getTime();
          if (createdTs >= start && createdTs < end) masuk += 1;
          if (r.status === 'sudah_ditangani') {
            const doneTs = new Date(r.updated_at || r.created_at).getTime();
            if (doneTs >= start && doneTs < end) selesai += 1;
          }
        }
        return { name: `${labelDate.getDate()} ${monthNames[labelDate.getMonth()]}`, masuk, selesai };
      });
    }

    // Rentang '365' atau 'all': adaptif terhadap rentang tanggal riil agar grafik tidak kosong melompong
    const validTimestamps = filteredReports
      .map((r) => new Date(r.created_at).getTime())
      .filter((ts) => Number.isFinite(ts));

    if (timeRange === 'all' && validTimestamps.length > 0) {
      const minTs = Math.min(...validTimestamps);
      const maxTs = Math.max(...validTimestamps, now.getTime());
      const spanDays = Math.max(1, Math.ceil((maxTs - minTs) / 86400000));

      // Jika seluruh laporan terkonsentrasi dalam <= 60 hari, bagi menjadi 6 periode kronologis aktif
      if (spanDays <= 60) {
        const bucketCount = 6;
        const startAnchor = new Date(minTs);
        startAnchor.setHours(0, 0, 0, 0);
        const endAnchor = new Date(maxTs);
        endAnchor.setHours(23, 59, 59, 999);
        const totalSpanMs = Math.max(bucketCount * 86400000, endAnchor.getTime() - startAnchor.getTime() + 1);
        const stepMs = totalSpanMs / bucketCount;

        return Array.from({ length: bucketCount }, (_, i) => {
          const start = startAnchor.getTime() + i * stepMs;
          const end = start + stepMs;
          const labelDate = new Date(start);
          let masuk = 0;
          let diproses = 0;
          let selesai = 0;
          for (const r of filteredReports) {
            const createdTs = new Date(r.created_at).getTime();
            if (createdTs >= start && createdTs < end) {
              masuk += 1;
              if (r.status === 'sedang_ditangani') diproses += 1;
            }
            if (r.status === 'sudah_ditangani') {
              const doneTs = new Date(r.updated_at || r.created_at).getTime();
              if (doneTs >= start && doneTs < end) selesai += 1;
            }
          }
          return {
            name: `${labelDate.getDate()} ${monthNames[labelDate.getMonth()]}`,
            masuk,
            diproses,
            selesai,
          };
        });
      }
    }

    const monthsToShow = timeRange === '365' ? now.getMonth() + 1 : 6;
    const count = Math.max(6, monthsToShow);
    return Array.from({ length: count }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1);
      const start = d.getTime();
      const end = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
      let masuk = 0;
      let diproses = 0;
      let selesai = 0;
      for (const r of filteredReports) {
        const createdTs = new Date(r.created_at).getTime();
        if (createdTs >= start && createdTs < end) {
          masuk += 1;
          if (r.status === 'sedang_ditangani') diproses += 1;
        }
        if (r.status === 'sudah_ditangani') {
          const doneTs = new Date(r.updated_at || r.created_at).getTime();
          if (doneTs >= start && doneTs < end) selesai += 1;
        }
      }
      return {
        name: `${monthNames[d.getMonth()]} '${String(d.getFullYear()).slice(-2)}`,
        masuk,
        diproses,
        selesai,
      };
    });
  }, [filteredReports, timeRange]);

  // Agregasi per 7 Kabupaten/Kota Babel untuk mode "Per Wilayah"
  const regionChartData = useMemo(() => {
    const shortNames: Record<string, string> = {
      'Kota Pangkalpinang': 'PGK',
      'Kab. Bangka': 'Bangka',
      'Kab. Bangka Barat': 'Babar',
      'Kab. Bangka Tengah': 'Bateng',
      'Kab. Bangka Selatan': 'Basel',
      'Kab. Belitung': 'Belitung',
      'Kab. Belitung Timur': 'Beltim',
    };
    return REGIONS.map((reg) => {
      const items = filteredReports.filter((r) => matchRegion(r.region, reg));
      return {
        name: shortNames[reg] || reg,
        fullName: reg,
        masuk: items.length,
        diproses: items.filter((r) => r.status === 'sedang_ditangani').length,
        selesai: items.filter((r) => r.status === 'sudah_ditangani').length,
      };
    });
  }, [filteredReports]);

  // Category distribution data (9 Kategori Baku lengkap dengan ikon & persentase)
  const categoryData = useMemo(() => {
    const counts: Record<string, number> = {
      sampah: 0,
      limbah: 0,
      air: 0,
      udara: 0,
      hutan: 0,
      ekosistem: 0,
      tambang: 0,
      drainase: 0,
      lainnya: 0
    };
    
    filteredReports.forEach(r => {
      let cat = (r.category || 'lainnya').toLowerCase();
      if (cat === 'lahan') cat = 'hutan';
      if (!(cat in counts)) cat = 'lainnya';
      counts[cat] = (counts[cat] || 0) + 1;
    });

    const total = Math.max(1, filteredReports.length);
    return Object.entries(counts).map(([catKey, count]) => {
      const cfg = CATEGORY_CONFIG[catKey as CategoryKey] || CATEGORY_CONFIG.lainnya;
      return {
        key: catKey,
        name: cfg.label,
        count,
        percent: Math.round((count / total) * 100),
        color: cfg.color,
        bgSoft: cfg.bgSoft,
        materialGlyph: cfg.materialGlyph,
        materialFilled: Boolean(cfg.materialFilled),
      };
    }).sort((a, b) => b.count - a.count);
  }, [filteredReports]);

  const activeCategoryData = useMemo(() => categoryData.filter((c) => c.count > 0), [categoryData]);
  const emptyCategoryNames = useMemo(() => categoryData.filter((c) => c.count === 0).map((c) => c.name), [categoryData]);
  const maxCategoryCount = useMemo(() => Math.max(1, ...categoryData.map((c) => c.count)), [categoryData]);

  // Aktivitas Tindak Lanjut Riil dari DB (Laporan + Notifikasi + Log Transparansi Donasi)
  const recentActivities = useMemo(() => {
    const formatRelativeTime = (iso: string) => {
      const ts = new Date(iso).getTime();
      if (!Number.isFinite(ts)) return '-';
      const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
      if (diffSec < 60) return 'Baru saja';
      if (diffSec < 3600) return `${Math.floor(diffSec / 60)} mnt lalu`;
      if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} jam lalu`;
      const days = Math.floor(diffSec / 86400);
      if (days === 1) return 'Kemarin';
      if (days < 30) return `${days} hari lalu`;
      return new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
    };

    type ActivityRow = {
      id: string;
      title: string;
      desc: string;
      time: string;
      code: string;
      href: string;
      ts: number;
    };

    const items: ActivityRow[] = [];

    for (const rep of filteredReports.slice(0, 12)) {
      const refIso = rep.updated_at || rep.created_at;
      const statusText =
        rep.status === 'sudah_ditangani'
          ? 'Laporan Dipulihkan'
          : rep.status === 'sedang_ditangani'
            ? 'Sedang Ditangani'
            : 'Laporan Masuk';
      items.push({
        id: `rep-${rep.id}`,
        title: statusText,
        desc: `${rep.title} — ${rep.region}`,
        time: formatRelativeTime(refIso),
        code: rep.report_code,
        href: `/laporan/${rep.id}`,
        ts: new Date(refIso).getTime() || 0,
      });
    }

    for (const camp of allCampaigns.slice(0, 6)) {
      const logs = Array.isArray(camp.transparency_logs) ? camp.transparency_logs : [];
      for (const log of logs.slice(0, 2)) {
        const ts = new Date(log.date).getTime() || new Date(camp.created_at).getTime() || 0;
        items.push({
          id: `camp-${camp.id}-${log.id}`,
          title: 'Penyaluran Donasi',
          desc: `${log.description} (Rp ${Number(log.amount || 0).toLocaleString('id-ID')})`,
          time: formatRelativeTime(new Date(ts).toISOString()),
          code: camp.id.slice(0, 14).toUpperCase(),
          href: `/donasi/${camp.id}`,
          ts,
        });
      }
    }

    for (const n of allNotifications.slice(0, 6)) {
      if (n.type === 'new_donation' || n.type === 'report_disposition') {
        items.push({
          id: `notif-${n.id}`,
          title: n.title,
          desc: n.message,
          time: formatRelativeTime(n.created_at),
          code: n.type === 'report_disposition' ? 'DISPOSISI' : 'DONASI',
          href: n.report_id ? `/laporan/${n.report_id}` : n.campaign_id ? `/donasi/${n.campaign_id}` : '/laporan',
          ts: new Date(n.created_at).getTime() || 0,
        });
      }
    }

    return items.sort((a, b) => b.ts - a.ts).slice(0, 6);
  }, [filteredReports, allCampaigns, allNotifications]);

  const resetFilters = () => {
    setTimeRange('all');
    setSelectedRegion('all');
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      
      {/* Top Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 bg-white p-3.5 sm:p-4 rounded-card border border-surface-border shadow-subtle">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <Calendar size={16} className="text-primary shrink-0" />
            <span className="text-xs font-bold text-ink-primary">Filter Analitik:</span>
          </div>
          
          {/* Time range chips */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg overflow-x-auto max-w-full">
            {(['all', '7', '30', '365'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setTimeRange(r)}
                className={`px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-all ${
                  timeRange === r 
                    ? 'bg-white text-primary shadow-sm' 
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {r === 'all' ? 'Semua' : r === '7' ? '7 Hari' : r === '30' ? '30 Hari' : 'Tahun Ini'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Region Filter */}
          <div className="flex items-center gap-2 flex-1 sm:flex-none min-w-0">
            <Layers size={15} className="text-[#0076F8] shrink-0" />
            <select
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="h-9 w-full sm:w-auto px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:border-[#0076F8] cursor-pointer"
            >
              <option value="all">Seluruh Bangka Belitung</option>
              {REGIONS.map(reg => (
                <option key={reg} value={reg}>{reg}</option>
              ))}
            </select>
          </div>

          {(timeRange !== 'all' || selectedRegion !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-btn text-xs font-semibold text-ink-secondary hover:text-ink-primary bg-slate-100 hover:bg-slate-200 transition-colors shrink-0"
              title="Reset Filter"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 KPI Cards (Zero-Green Policy Strictly Applied!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        
        {/* KPI 1: Total Laporan */}
        <div className="card-civic p-4 sm:p-5 hover:shadow-card transition-shadow">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-ink-secondary uppercase tracking-wider">
                Total Laporan Warga
              </span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">
                {totalCount}
              </div>
              <span className="text-[11px] text-primary font-semibold mt-1 inline-flex items-center gap-1">
                <ArrowUpRight size={13} className="shrink-0" />
                {weeklyNewCount > 0 ? `+${weeklyNewCount} laporan 7 hari terakhir` : 'Belum ada laporan 7 hari terakhir'}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-primary flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
          </div>
        </div>

        {/* KPI 2: Menunggu */}
        <div className="card-civic p-4 sm:p-5 hover:shadow-card transition-shadow">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-red-600 uppercase tracking-wider">
                Menunggu Verifikasi
              </span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">
                {pendingCount}
              </div>
              <span className="text-[11px] text-red-500 font-semibold mt-1 inline-flex items-center gap-1">
                {pendingCount > 0 ? 'Perlu tinjauan petugas DLH' : 'Semua laporan telah ditinjau'}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
          </div>
        </div>

        {/* KPI 3: Diproses */}
        <div className="card-civic p-4 sm:p-5 hover:shadow-card transition-shadow">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-[#0284C7] uppercase tracking-wider">
                Sedang Ditangani
              </span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">
                {inProgressCount}
              </div>
              <span className="text-[11px] text-[#0284C7] font-semibold mt-1 inline-flex items-center gap-1">
                {inProgressCount > 0 ? 'Dalam aksi satgas & gakkum' : 'Belum ada penanganan aktif'}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
              <RefreshCw size={20} />
            </div>
          </div>
        </div>

        {/* KPI 4: Selesai (NO GREEN! Uses Primary Solid #0076F8 and Soft Blue #E8F5FF) */}
        <div className="card-civic p-4 sm:p-5 hover:shadow-card transition-shadow">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[11px] font-bold text-primary uppercase tracking-wider">
                Telah Dipulihkan
              </span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">
                {resolvedCount}
              </div>
              <span className="text-[11px] text-primary font-semibold mt-1 inline-flex items-center gap-1 tabular-nums">
                {resolutionRate}% tingkat resolusi kasus
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
          </div>
        </div>

      </div>

      {/* 2 Modern Analytics Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        
        {/* Left: Tren Laporan & Penanganan (Dual Mode: Tren Waktu + Per 7 Wilayah Babel) */}
        <div className="card-civic p-5 sm:p-6 min-w-0 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-ink-primary tracking-tight">
                Tren Laporan Masuk &amp; Penanganan
              </h3>
              <p className="text-xs text-ink-secondary mt-0.5">
                {trendView === 'time'
                  ? 'Dinamika laporan masuk vs pemulihan kasus secara kronologis'
                  : 'Perbandingan volume laporan & pemulihan di 7 wilayah Babel'}
              </p>
            </div>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => setTrendView('time')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  trendView === 'time'
                    ? 'bg-white text-[#0076F8] shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Tren Waktu
              </button>
              <button
                type="button"
                onClick={() => setTrendView('region')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  trendView === 'region'
                    ? 'bg-white text-[#0076F8] shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Per Wilayah
              </button>
            </div>
          </div>

          {/* Mini Executive Summary Strip */}
          <div className="grid grid-cols-3 gap-2 mb-4 p-2.5 rounded-2xl bg-[#F8FAFC]">
            <div className="px-2 py-1">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink-secondary">
                <span className="w-2 h-2 rounded-full bg-[#0076F8]" />
                <span>Masuk</span>
              </div>
              <div className="text-base font-extrabold text-ink-primary tabular-nums mt-0.5">
                {totalCount}
                <span className="text-[10.5px] font-medium text-ink-muted ml-1">kasus</span>
              </div>
            </div>
            <div className="px-2 py-1 border-l border-slate-200/70">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink-secondary">
                <span className="w-2 h-2 rounded-full bg-[#0284C7]" />
                <span>Diproses</span>
              </div>
              <div className="text-base font-extrabold text-ink-primary tabular-nums mt-0.5">
                {inProgressCount}
                <span className="text-[10.5px] font-medium text-ink-muted ml-1">aktif</span>
              </div>
            </div>
            <div className="px-2 py-1 border-l border-slate-200/70">
              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink-secondary">
                <span className="w-2 h-2 rounded-full bg-[#02D0F8]" />
                <span>Dipulihkan</span>
              </div>
              <div className="text-base font-extrabold text-[#0076F8] tabular-nums mt-0.5">
                {resolvedCount}
                <span className="text-[10.5px] font-bold text-[#0076F8]/80 ml-1">({resolutionRate}%)</span>
              </div>
            </div>
          </div>

          <div className="h-[235px] w-full mt-auto">
            <ResponsiveContainer width="100%" height="100%">
              {trendView === 'time' ? (
                <AreaChart data={trendData} margin={{ top: 10, right: 12, left: -22, bottom: 2 }}>
                  <defs>
                    <linearGradient id="jgbGradMasuk" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0076F8" stopOpacity={0.28} />
                      <stop offset="85%" stopColor="#0076F8" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="jgbGradSelesai" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#02D0F8" stopOpacity={0.30} />
                      <stop offset="85%" stopColor="#02D0F8" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#EEF2F7" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10.5, fill: '#64748B', fontWeight: 500 }}
                    tickLine={false}
                    axisLine={false}
                    dy={6}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10.5, fill: '#94A3B8', fontWeight: 500 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ stroke: '#0076F8', strokeWidth: 1, strokeDasharray: '4 4' }}
                    content={({ active, payload, label }) => {
                      if (!active || !payload || !payload.length) return null;
                      const masukVal = Number(payload.find((p) => p.dataKey === 'masuk')?.value || 0);
                      const selesaiVal = Number(payload.find((p) => p.dataKey === 'selesai')?.value || 0);
                      const rate = masukVal > 0 ? Math.round((selesaiVal / masukVal) * 100) : 0;
                      return (
                        <div className="bg-slate-900/95 backdrop-blur-md text-white px-3.5 py-2.5 rounded-xl shadow-xl text-xs min-w-[165px]">
                          <div className="font-bold text-slate-200 mb-1.5 text-[11px] border-b border-slate-700/70 pb-1">
                            Periode {label}
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-4">
                              <span className="inline-flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-[#0076F8]" /> Laporan Masuk
                              </span>
                              <span className="font-extrabold tabular-nums">{masukVal}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="inline-flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-[#02D0F8]" /> Dipulihkan
                              </span>
                              <span className="font-extrabold text-[#38BDF8] tabular-nums">{selesaiVal}</span>
                            </div>
                            {masukVal > 0 && (
                              <div className="pt-1 mt-1 border-t border-slate-700/70 flex items-center justify-between text-[10.5px] text-slate-400">
                                <span>Rasio Pulih</span>
                                <span className="font-bold text-white tabular-nums">{rate}%</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="masuk"
                    name="Laporan Masuk"
                    stroke="#0076F8"
                    strokeWidth={2.8}
                    fillOpacity={1}
                    fill="url(#jgbGradMasuk)"
                    dot={{ r: 3.5, fill: '#FFFFFF', stroke: '#0076F8', strokeWidth: 2.2 }}
                    activeDot={{ r: 5.5, fill: '#0076F8', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="selesai"
                    name="Dipulihkan"
                    stroke="#02D0F8"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#jgbGradSelesai)"
                    dot={{ r: 3, fill: '#FFFFFF', stroke: '#02D0F8', strokeWidth: 2 }}
                    activeDot={{ r: 5, fill: '#02D0F8', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                </AreaChart>
              ) : (
                <BarChart data={regionChartData} margin={{ top: 10, right: 8, left: -22, bottom: 2 }} barGap={4}>
                  <defs>
                    <linearGradient id="jgbBarMasuk" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0076F8" />
                      <stop offset="100%" stopColor="#3B82F6" />
                    </linearGradient>
                    <linearGradient id="jgbBarSelesai" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#02D0F8" />
                      <stop offset="100%" stopColor="#38BDF8" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#EEF2F7" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10.5, fill: '#64748B', fontWeight: 600 }}
                    tickLine={false}
                    axisLine={false}
                    dy={6}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10.5, fill: '#94A3B8', fontWeight: 500 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#F1F5F9', radius: 8 }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const row = payload[0]?.payload as { fullName: string; masuk: number; diproses: number; selesai: number };
                      return (
                        <div className="bg-slate-900/95 backdrop-blur-md text-white px-3.5 py-2.5 rounded-xl shadow-xl text-xs min-w-[175px]">
                          <div className="font-bold text-slate-200 mb-1.5 text-[11px] border-b border-slate-700/70 pb-1">
                            {row.fullName}
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-4">
                              <span className="inline-flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-[#0076F8]" /> Masuk
                              </span>
                              <span className="font-extrabold tabular-nums">{row.masuk}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="inline-flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-[#0284C7]" /> Diproses
                              </span>
                              <span className="font-bold tabular-nums">{row.diproses}</span>
                            </div>
                            <div className="flex items-center justify-between gap-4">
                              <span className="inline-flex items-center gap-1.5 text-slate-300">
                                <span className="w-2 h-2 rounded-full bg-[#02D0F8]" /> Dipulihkan
                              </span>
                              <span className="font-extrabold text-[#38BDF8] tabular-nums">{row.selesai}</span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar dataKey="masuk" name="Masuk" fill="url(#jgbBarMasuk)" radius={[6, 6, 0, 0]} maxBarSize={20} />
                  <Bar dataKey="selesai" name="Dipulihkan" fill="url(#jgbBarSelesai)" radius={[6, 6, 0, 0]} maxBarSize={20} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Distribusi 9 Kategori Lingkungan (Modern Ranked Bars + Donut Toggle) */}
        <div className="card-civic p-5 sm:p-6 min-w-0 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-ink-primary tracking-tight">
                Distribusi 9 Kategori Lingkungan
              </h3>
              <p className="text-xs text-ink-secondary mt-0.5">
                Sebaran volume pengaduan berdasarkan tipologi kerusakan baku
              </p>
            </div>
            <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 shrink-0">
              <button
                type="button"
                onClick={() => setCategoryView('ranked')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  categoryView === 'ranked'
                    ? 'bg-white text-[#0076F8] shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Peringkat
              </button>
              <button
                type="button"
                onClick={() => setCategoryView('donut')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all ${
                  categoryView === 'donut'
                    ? 'bg-white text-[#0076F8] shadow-sm'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                Donut
              </button>
            </div>
          </div>

          {activeCategoryData.length === 0 ? (
            <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center text-xs text-ink-muted">
              Belum ada laporan pada rentang filter ini.
            </div>
          ) : categoryView === 'ranked' ? (
            <div className="flex-1 flex flex-col justify-between gap-3">
              <div className="space-y-2.5">
                {activeCategoryData.map((item) => {
                  const barPct = Math.max(8, Math.round((item.count / maxCategoryCount) * 100));
                  return (
                    <Link
                      key={item.key}
                      href="/laporan"
                      className="group block rounded-xl px-2 py-1.5 -mx-2 hover:bg-slate-50/90 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
                          style={{ backgroundColor: item.bgSoft, color: item.color }}
                        >
                          {item.key === 'sampah' ? (
                            <Trash2 size={15} />
                          ) : (
                            <MaterialIcon
                              name={item.materialGlyph}
                              size={16}
                              filled={item.materialFilled}
                            />
                          )}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-xs font-semibold text-ink-primary truncate group-hover:text-[#0076F8] transition-colors">
                              {item.name}
                            </span>
                            <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                              <span className="text-xs font-extrabold text-ink-primary">
                                {item.count}
                              </span>
                              <span
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                                style={{ backgroundColor: item.bgSoft, color: item.color }}
                              >
                                {item.percent}%
                              </span>
                            </div>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-500 ease-out"
                              style={{
                                width: `${barPct}%`,
                                backgroundColor: item.color,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {emptyCategoryNames.length > 0 && (
                <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                  <span className="truncate">
                    0 laporan: <span className="font-medium text-ink-secondary">{emptyCategoryNames.join(' · ')}</span>
                  </span>
                  <span className="font-bold text-[#0076F8] bg-[#EAF4FF] px-2 py-0.5 rounded-full shrink-0">
                    9 Kategori Baku
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col sm:flex-row items-center gap-4 min-h-[275px]">
              <div className="relative w-full sm:w-[215px] h-[215px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeCategoryData}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={58}
                      outerRadius={86}
                      paddingAngle={3}
                      cornerRadius={6}
                      stroke="none"
                    >
                      {activeCategoryData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const row = payload[0].payload as { name: string; count: number; percent: number; color: string };
                        return (
                          <div className="bg-slate-900/95 text-white px-3 py-2 rounded-xl shadow-xl text-xs">
                            <div className="flex items-center gap-2 font-bold">
                              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: row.color }} />
                              <span>{row.name}</span>
                            </div>
                            <div className="text-slate-300 mt-0.5 tabular-nums">
                              <strong className="text-white">{row.count}</strong> laporan ({row.percent}%)
                            </div>
                          </div>
                        );
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-2xl font-extrabold text-ink-primary tabular-nums leading-none">
                    {totalCount}
                  </span>
                  <span className="text-[10.5px] font-semibold text-ink-muted mt-1">
                    Total Kasus
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-2 max-h-[250px] overflow-y-auto pr-1">
                {activeCategoryData.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl bg-[#F8FAFC]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-xs font-semibold text-ink-primary truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                      <span className="text-xs font-extrabold text-ink-primary">{item.count}</span>
                      <span className="text-[10.5px] font-semibold text-ink-muted">({item.percent}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

      </div>

      {/* 2 Bottom Panels: Mini Map & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        
        {/* Left: Mini Map */}
        <div className="card-civic p-4 sm:p-5 flex flex-col min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink-primary">Peta Sebaran Laporan Babel</h3>
              <p className="text-xs text-ink-secondary">Titik pemantauan spasial 7 Kabupaten/Kota</p>
            </div>
            <Link
              href="/peta"
              prefetch={true}
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
            >
              <span>Buka Peta Penuh</span>
              <ExternalLink size={13} />
            </Link>
          </div>

          <div className="flex-1 min-h-[240px]">
            <MiniMap reports={filteredReports} />
          </div>
        </div>

        {/* Right: Recent Follow-up Activity Log (100% Live DB) */}
        <div className="card-civic p-4 sm:p-5 flex flex-col min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-ink-primary">Aktivitas Tindak Lanjut Terbaru</h3>
              <p className="text-xs text-ink-secondary">Log operasional real-time dari database Supabase</p>
            </div>
            <Activity size={16} className="text-primary shrink-0" />
          </div>

          <div className="flex-1 divide-y divide-surface-border overflow-y-auto max-h-[260px]">
            {recentActivities.length === 0 ? (
              <div className="py-10 text-center text-xs text-ink-muted">
                Belum ada aktivitas terekam pada rentang filter ini.
              </div>
            ) : (
              recentActivities.map(act => (
                <Link
                  key={act.id}
                  href={act.href}
                  className="py-2.5 flex items-start justify-between gap-3 text-xs hover:bg-slate-50/80 -mx-2 px-2 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-ink-primary truncate">{act.title}</div>
                    <div className="text-[11px] text-ink-secondary mt-0.5 leading-relaxed line-clamp-2">{act.desc}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-[10px] font-bold text-primary block">{act.code}</span>
                    <span className="text-[10px] text-ink-muted">{act.time}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

      </div>

      {/* Recent Reports Table */}
      <div className="card-civic overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-surface-border flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-ink-primary">Laporan Terbaru Memerlukan Tindakan</h3>
            <p className="text-xs text-ink-secondary">Pengaduan kerusakan lingkungan terkini dari aplikasi warga</p>
          </div>
          <Link
            href="/laporan"
            prefetch={true}
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 shrink-0"
          >
            <span>Lihat Semua Laporan</span>
            <ChevronRight size={14} />
          </Link>
        </div>

        <div className="overflow-x-auto">
          {filteredReports.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs text-ink-muted mb-3">Tidak ada laporan yang sesuai dengan filter ini.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-1.5 rounded-btn bg-primary-soft text-primary text-xs font-semibold hover:bg-blue-100 transition-colors"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="bg-slate-50 border-b border-surface-border text-ink-muted font-bold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Kode Tiket</th>
                  <th className="py-3 px-4">Foto &amp; Kasus</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Wilayah</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border">
                {filteredReports.slice(0, 6).map(rep => (
                  <tr key={rep.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-primary tabular-nums">
                      {rep.report_code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 max-w-sm">
                        <img 
                          src={getSafeImageUrl(rep.photo_url, '/assets/placeholder.svg')} 
                          alt="" 
                          loading="lazy"
                          decoding="async"
                          className="w-10 h-10 rounded-lg object-cover border border-surface-border shrink-0"
                          onError={(e) => { (e.target as HTMLImageElement).src = '/assets/placeholder.svg'; }}
                        />
                        <div className="truncate">
                          <span className="font-semibold text-ink-primary block truncate">{rep.title}</span>
                          <span className="text-[11px] text-ink-secondary block truncate">{rep.location}</span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <CategoryBadge category={rep.category} size="sm" />
                    </td>
                    <td className="py-3 px-4 font-medium text-ink-primary">
                      {rep.region}
                    </td>
                    <td className="py-3 px-4 text-ink-secondary text-[11px]">
                      {new Date(rep.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={rep.status} size="sm" />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/laporan/${rep.id}`}
                        prefetch={true}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-btn bg-slate-100 hover:bg-primary-soft hover:text-primary text-ink-primary text-xs font-semibold transition-colors"
                      >
                        <span>Detail</span>
                        <ChevronRight size={13} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Analitik Prediktif Titik Rawan (AI Spasial) */}
      <PredictiveHotspotCard reports={allReports} />

    </div>
  );
}
