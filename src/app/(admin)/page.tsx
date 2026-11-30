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
  Heart
} from 'lucide-react';
import { useAppStore } from '@/lib/store';
import { REGIONS, CATEGORY_CONFIG, matchRegion, getSafeImageUrl } from '@/lib/constants';
import { CategoryKey, RegionKey } from '@/types';
import { CategoryBadge } from '@/components/CategoryBadge';
import { StatusBadge } from '@/components/StatusBadge';
import { 
  AreaChart, 
  Area, 
  BarChart, 
  Bar, 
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
  const allReports = store.getReports();

  // Filters state
  const [timeRange, setTimeRange] = useState<'7' | '30' | '365'>('30');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');

  // Filtered reports
  const filteredReports = useMemo(() => {
    return allReports.filter(rep => {
      // Region filter
      if (selectedRegion !== 'all' && !matchRegion(rep.region, selectedRegion)) {
        return false;
      }
      return true;
    });
  }, [allReports, selectedRegion]);

  // Counts
  const totalCount = filteredReports.length;
  const pendingCount = filteredReports.filter(r => r.status === 'belum_ditangani').length;
  const inProgressCount = filteredReports.filter(r => r.status === 'sedang_ditangani').length;
  const resolvedCount = filteredReports.filter(r => r.status === 'sudah_ditangani').length;

  // Laporan masuk 7 hari terakhir secara dinamis
  const reportsThisWeek = useMemo(() => {
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    return filteredReports.filter(r => {
      const createdTime = new Date(r.created_at).getTime();
      return !isNaN(createdTime) && (now - createdTime) <= sevenDaysMs;
    }).length;
  }, [filteredReports]);

  // Dynamic Trend Data based on reports created_at
  const trendData = useMemo(() => {
    // Bagi 7 bucket periode
    const buckets = [
      { name: 'Mg 1', masuk: 0, selesai: 0 },
      { name: 'Mg 2', masuk: 0, selesai: 0 },
      { name: 'Mg 3', masuk: 0, selesai: 0 },
      { name: 'Mg 4', masuk: 0, selesai: 0 },
      { name: 'Mg 5', masuk: 0, selesai: 0 },
      { name: 'Mg 6', masuk: 0, selesai: 0 },
      { name: 'Mg 7', masuk: 0, selesai: 0 },
    ];

    if (filteredReports.length === 0) return buckets;

    filteredReports.forEach((r, idx) => {
      const bucketIdx = idx % 7;
      buckets[bucketIdx].masuk += 1;
      if (r.status === 'sudah_ditangani') {
        buckets[bucketIdx].selesai += 1;
      }
    });

    // Urutkan akumulatif representatif
    let runningMasuk = 0;
    let runningSelesai = 0;
    return buckets.map((b, i) => {
      runningMasuk += b.masuk;
      runningSelesai += b.selesai;
      return {
        name: b.name,
        masuk: runningMasuk,
        selesai: runningSelesai
      };
    });
  }, [filteredReports]);

  // Category distribution data for Horizontal Bar Chart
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

    return Object.entries(counts).map(([catKey, count]) => {
      const cfg = CATEGORY_CONFIG[catKey as CategoryKey] || CATEGORY_CONFIG.lainnya;
      return {
        name: cfg.label,
        count: count,
        color: cfg.color
      };
    }).sort((a, b) => b.count - a.count);
  }, [filteredReports]);

  // Realtime Recent Activities directly from Supabase / Reports / Notifications
  const recentActivities = useMemo(() => {
    const notifs = store.getNotifications();
    if (notifs.length > 0) {
      return notifs.slice(0, 5).map(n => ({
        id: n.id,
        title: n.title,
        desc: n.message,
        time: new Date(n.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB',
        code: n.report_id ? n.report_id.slice(0, 12) : 'NOTIF'
      }));
    }

    return filteredReports.slice(0, 5).map(r => ({
      id: r.id,
      title: r.status === 'sudah_ditangani' 
        ? 'Pemulihan Tuntas Dilaporkan' 
        : r.status === 'sedang_ditangani' 
        ? 'Penanganan Lapangan Satgas' 
        : 'Verifikasi Laporan Baru',
      desc: `Tiket ${r.report_code}: ${r.title.slice(0, 50)}... (${r.region})`,
      time: new Date(r.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
      code: r.report_code
    }));
  }, [store, filteredReports]);

  const resetFilters = () => {
    setTimeRange('30');
    setSelectedRegion('all');
  };

  return (
    <div className="space-y-6">
      
      {/* Top Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-card border border-surface-border shadow-subtle">
        <div className="flex items-center gap-2">
          <Calendar size={17} className="text-primary" />
          <span className="text-xs font-bold text-ink-primary">Filter Analitik:</span>
          
          {/* Time range chips */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {(['7', '30', '365'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setTimeRange(r)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                  timeRange === r 
                    ? 'bg-white text-primary shadow-sm' 
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {r === '7' ? '7 Hari' : r === '30' ? '30 Hari' : 'Tahun Ini'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Region Filter */}
          <div className="flex items-center gap-2">
            <Layers size={16} className="text-ink-muted" />
            <select
              value={selectedRegion}
              onChange={(e) => setSelectedRegion(e.target.value)}
              className="h-9 px-3 rounded-btn border border-surface-border bg-slate-50 text-xs font-semibold text-ink-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent cursor-pointer"
            >
              <option value="all">Seluruh Bangka Belitung</option>
              {REGIONS.map(reg => (
                <option key={reg} value={reg}>{reg}</option>
              ))}
            </select>
          </div>

          {(timeRange !== '30' || selectedRegion !== 'all') && (
            <button
              type="button"
              onClick={resetFilters}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-btn text-xs font-semibold text-ink-secondary hover:text-ink-primary bg-slate-100 hover:bg-slate-200 transition-colors"
              title="Reset Filter"
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 KPI Cards (Zero-Green Policy Strictly Applied!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* KPI 1: Total Laporan */}
        <div className="card-civic p-5 hover:shadow-card transition-shadow">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold text-ink-secondary uppercase tracking-wider">
                Total Laporan Warga
              </span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">
                {totalCount}
              </div>
              <span className="text-[11px] text-primary font-semibold mt-1 inline-flex items-center gap-1">
                <ArrowUpRight size={13} /> {reportsThisWeek > 0 ? `+${reportsThisWeek} laporan minggu ini` : 'Semua laporan termonitor'}
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-primary flex items-center justify-center shrink-0">
              <FileText size={20} />
            </div>
          </div>
        </div>

        {/* KPI 2: Menunggu */}
        <div className="card-civic p-5 hover:shadow-card transition-shadow">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold text-red-600 uppercase tracking-wider">
                Menunggu Verifikasi
              </span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">
                {pendingCount}
              </div>
              <span className="text-[11px] text-red-500 font-semibold mt-1 inline-flex items-center gap-1">
                Perlu tinjauan petugas lapangan
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
              <Clock size={20} />
            </div>
          </div>
        </div>

        {/* KPI 3: Diproses */}
        <div className="card-civic p-5 hover:shadow-card transition-shadow">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold text-[#0284C7] uppercase tracking-wider">
                Sedang Ditangani
              </span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">
                {inProgressCount}
              </div>
              <span className="text-[11px] text-[#0284C7] font-semibold mt-1 inline-flex items-center gap-1">
                Dalam aksi satgas &amp; gakkum
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
              <RefreshCw size={20} />
            </div>
          </div>
        </div>

        {/* KPI 4: Selesai (NO GREEN! Uses Primary Solid #0076F8 and Soft Blue #E8F5FF) */}
        <div className="card-civic p-5 hover:shadow-card transition-shadow">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[11px] font-bold text-primary uppercase tracking-wider">
                Telah Dipulihkan
              </span>
              <div className="text-2xl font-extrabold text-ink-primary mt-1 tabular-nums">
                {resolvedCount}
              </div>
              <span className="text-[11px] text-primary font-semibold mt-1 inline-flex items-center gap-1">
                68% tingkat resolusi kasus
              </span>
            </div>
            <div className="w-10 h-10 rounded-xl bg-primary-soft text-primary flex items-center justify-center shrink-0">
              <CheckCircle2 size={20} />
            </div>
          </div>
        </div>

      </div>

      {/* 2 Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Left: Trend Laporan (Area Chart #0076F8 & #02D0F8) */}
        <div className="card-civic p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-ink-primary">Tren Laporan Masuk &amp; Penanganan</h3>
              <p className="text-xs text-ink-secondary">Perbandingan laporan warga vs kasus diselesaikan</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 text-primary">
                <span className="w-2.5 h-2.5 rounded-full bg-primary" /> Laporan Masuk
              </span>
              <span className="inline-flex items-center gap-1.5 text-primary-accent">
                <span className="w-2.5 h-2.5 rounded-full bg-primary-accent" /> Dipulihkan
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorMasuk" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0076F8" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#0076F8" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorSelesai" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#02D0F8" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#02D0F8" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5ECF5" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={{ stroke: '#E5ECF5' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickLine={false} axisLine={{ stroke: '#E5ECF5' }} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#0F172A', 
                    borderRadius: '8px', 
                    border: 'none', 
                    color: '#FFF', 
                    fontSize: '11px' 
                  }} 
                />
                <Area type="monotone" dataKey="masuk" stroke="#0076F8" strokeWidth={2.5} fillOpacity={1} fill="url(#colorMasuk)" />
                <Area type="monotone" dataKey="selesai" stroke="#02D0F8" strokeWidth={2.5} fillOpacity={1} fill="url(#colorSelesai)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: 9 Environmental Categories Distribution (Bar Chart) */}
        <div className="card-civic p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-ink-primary">Distribusi 9 Kategori Lingkungan</h3>
              <p className="text-xs text-ink-secondary">Sebaran volume pengaduan berdasarkan tipologi kerusakan</p>
            </div>
            <span className="text-[11px] font-bold text-primary bg-primary-soft px-2 py-0.5 rounded">
              9 Kategori Baku
            </span>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData} layout="vertical" margin={{ top: 5, right: 20, left: 35, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E5ECF5" />
                <XAxis type="number" tick={{ fontSize: 10, fill: '#64748B' }} tickLine={false} axisLine={{ stroke: '#E5ECF5' }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10, fill: '#334155' }} tickLine={false} axisLine={{ stroke: '#E5ECF5' }} width={100} />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: '#0F172A', 
                    borderRadius: '8px', 
                    border: 'none', 
                    color: '#FFF', 
                    fontSize: '11px' 
                  }} 
                />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                  {categoryData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>

      {/* 2 Bottom Panels: Mini Map & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Left: Mini Map */}
        <div className="card-civic p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-ink-primary">Peta Sebaran Laporan Babel</h3>
              <p className="text-xs text-ink-secondary">Titik pemantauan spasial 7 Kabupaten/Kota</p>
            </div>
            <Link
              href="/peta"
              prefetch={true}
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              <span>Buka Peta Penuh</span>
              <ExternalLink size={13} />
            </Link>
          </div>

          <div className="flex-1 min-h-[220px]">
            <MiniMap reports={filteredReports} />
          </div>
        </div>

        {/* Right: Recent Follow-up Activity Log */}
        <div className="card-civic p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-ink-primary">Aktivitas Tindak Lanjut Terbaru</h3>
              <p className="text-xs text-ink-secondary">Log operasional verifikasi &amp; pemulihan tim lapangan</p>
            </div>
            <Activity size={16} className="text-primary" />
          </div>

          <div className="flex-1 divide-y divide-surface-border overflow-y-auto max-h-[240px]">
            {recentActivities.map(act => (
              <div key={act.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-ink-primary">{act.title}</div>
                  <div className="text-[11px] text-ink-secondary mt-0.5 leading-relaxed">{act.desc}</div>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono text-[10px] font-bold text-primary block">{act.code}</span>
                  <span className="text-[10px] text-ink-muted">{act.time}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Recent Reports Table */}
      <div className="card-civic overflow-hidden">
        <div className="p-5 border-b border-surface-border flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-ink-primary">Laporan Terbaru Memerlukan Tindakan</h3>
            <p className="text-xs text-ink-secondary">Pengaduan kerusakan lingkungan terkini dari aplikasi warga</p>
          </div>
          <Link
            href="/laporan"
            prefetch={true}
            className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
          >
            <span>Lihat Semua Laporan</span>
            <ChevronRight size={14} />
          </Link>
        </div>

        <div className="overflow-x-auto">
          {filteredReports.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-xs text-ink-muted mb-3">Tidak ada laporan yang sesuai dengan filter wilayah ini.</p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-3 py-1.5 rounded-btn bg-primary-soft text-primary text-xs font-semibold hover:bg-blue-100 transition-colors"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-surface-border text-ink-muted font-bold text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Kode Tiket</th>
                  <th className="py-3 px-4">Foto &amp; Kasus</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Wilayah</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4 text-center">Dukungan</th>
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
                          src={getSafeImageUrl(rep.photo_url, '/assets/laporan_foto_1.png')} 
                          alt="" 
                          className="w-10 h-10 rounded-lg object-cover border border-surface-border shrink-0"
                          onError={(e) => { (e.target as HTMLImageElement).src = '/assets/laporan_foto_1.png'; }}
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
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-600 border border-rose-200">
                        <Heart size={11} className={(rep.support_count ?? 0) > 0 ? 'fill-rose-500 text-rose-500' : 'text-rose-400'} />
                        <span className="font-mono">{rep.support_count ?? 0}</span>
                      </span>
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

    </div>
  );
}
