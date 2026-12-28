'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Sparkles, AlertTriangle, TrendingUp, MapPin, ArrowUpRight } from '@/components/icons';
import { Report, CategoryKey } from '@/types';
import { CATEGORY_CONFIG, REGIONS, matchRegion } from '@/lib/constants';

interface HotspotPrediction {
  region: string;
  riskScore: number; // 0-100
  riskLevel: 'Tinggi' | 'Sedang' | 'Terkendali';
  totalReports: number;
  unresolvedCount: number;
  dominantCategory: CategoryKey;
  clusterCount: number;
  recommendation: string;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeHotspotPredictions(reports: Report[]): HotspotPrediction[] {
  const now = Date.now();
  const predictions: HotspotPrediction[] = REGIONS.map((region) => {
    const items = reports.filter((r) => matchRegion(r.region, region));
    const total = items.length;
    if (total === 0) {
      return {
        region,
        riskScore: 10,
        riskLevel: 'Terkendali',
        totalReports: 0,
        unresolvedCount: 0,
        dominantCategory: 'sampah',
        clusterCount: 0,
        recommendation: 'Pantau rutin; belum ada anomali laporan di wilayah ini.',
      };
    }

    const unresolved = items.filter((r) => r.status !== 'sudah_ditangani');
    const recent14d = items.filter(
      (r) => now - new Date(r.created_at).getTime() <= 14 * 86400000
    );

    // Hitung kategori dominan
    const catCount = new Map<CategoryKey, number>();
    for (const r of items) {
      catCount.set(r.category, (catCount.get(r.category) || 0) + 1);
    }
    let dominantCategory: CategoryKey = 'sampah';
    let maxCat = -1;
    catCount.forEach((cnt, cat) => {
      if (cnt > maxCat) {
        maxCat = cnt;
        dominantCategory = cat;
      }
    });

    // Deteksi klaster spasial berulang (jarak <= 6 km antar laporan)
    let clusterPairs = 0;
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (
          haversineKm(
            items[i].latitude,
            items[i].longitude,
            items[j].latitude,
            items[j].longitude
          ) <= 6
        ) {
          clusterPairs++;
        }
      }
    }

    const rawScore = Math.min(
      98,
      Math.round(
        total * 10 +
          unresolved.length * 14 +
          recent14d.length * 6 +
          Math.min(clusterPairs, 4) * 7
      )
    );

    const riskLevel: HotspotPrediction['riskLevel'] =
      rawScore >= 70 ? 'Tinggi' : rawScore >= 42 ? 'Sedang' : 'Terkendali';

    const catLabel = CATEGORY_CONFIG[dominantCategory]?.label || dominantCategory;
    const recommendation =
      riskLevel === 'Tinggi'
        ? `Prioritaskan inspeksi lapangan ${catLabel} (${unresolved.length} tiket aktif).`
        : riskLevel === 'Sedang'
          ? `Jadwalkan patroli preventif isu ${catLabel} dalam 7 hari ke depan.`
          : `Kondisi stabil; pertahankan monitoring berkala ${catLabel}.`;

    return {
      region,
      riskScore: rawScore,
      riskLevel,
      totalReports: total,
      unresolvedCount: unresolved.length,
      dominantCategory,
      clusterCount: clusterPairs,
      recommendation,
    };
  });

  return predictions.sort((a, b) => b.riskScore - a.riskScore);
}

export function PredictiveHotspotCard({ reports }: { reports: Report[] }) {
  const topHotspots = useMemo(
    () => computeHotspotPredictions(reports).slice(0, 4),
    [reports]
  );

  return (
    <div className="card-civic p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-surface-border">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-blue-50 text-primary flex items-center justify-center">
            <Sparkles size={16} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-ink-primary">
              Analitik Prediktif Titik Rawan (AI Spasial)
            </h3>
            <p className="text-[11px] text-ink-muted">
              Deteksi otomatis klaster berulang (radius 6 km), beban tiket aktif &amp; rekomendasi prioritas penanganan
            </p>
          </div>
        </div>
        <Link
          href="/peta"
          className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline"
        >
          <span>Buka Peta Spasial</span>
          <ArrowUpRight size={14} />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {topHotspots.map((item) => {
          const badgeStyle =
            item.riskLevel === 'Tinggi'
              ? 'bg-red-50 text-red-700'
              : item.riskLevel === 'Sedang'
                ? 'bg-amber-50 text-amber-700'
                : 'bg-emerald-50 text-emerald-700';
          const barColor =
            item.riskLevel === 'Tinggi'
              ? 'bg-red-500'
              : item.riskLevel === 'Sedang'
                ? 'bg-amber-500'
                : 'bg-emerald-500';

          return (
            <div
              key={item.region}
              className="p-3.5 rounded-2xl bg-slate-50/90 flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <MapPin size={13} className="text-primary shrink-0" />
                    <span className="text-xs font-bold text-ink-primary truncate">
                      {item.region}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${badgeStyle}`}
                  >
                    {item.riskLevel}
                  </span>
                </div>

                <div className="flex items-baseline justify-between mb-1">
                  <span className="text-[10.5px] text-ink-muted">Indeks Risiko</span>
                  <span className="text-sm font-extrabold text-ink-primary">
                    {item.riskScore}
                    <span className="text-[10px] font-medium text-ink-muted">/100</span>
                  </span>
                </div>

                <div className="w-full h-1.5 rounded-full bg-slate-200 overflow-hidden mb-2.5">
                  <div
                    className={`h-full rounded-full transition-all ${barColor}`}
                    style={{ width: `${item.riskScore}%` }}
                  />
                </div>

                <div className="flex items-center gap-2 text-[10.5px] text-ink-secondary mb-2">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <AlertTriangle size={11} className="text-amber-600" />
                    {item.unresolvedCount} aktif
                  </span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <TrendingUp size={11} className="text-primary" />
                    {CATEGORY_CONFIG[item.dominantCategory]?.label || item.dominantCategory}
                  </span>
                </div>
              </div>

              <p className="text-[10.5px] text-ink-secondary leading-relaxed bg-white rounded-xl p-2.5">
                {item.recommendation}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
