'use client';

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  AlertCircle,
  MapPin,
  Loader2,
  RefreshCw,
  Navigation,
} from '@/components/icons';
import { Report } from '@/types';
import { detectBabelZone } from '@/lib/babelZones';

interface GeoAuditResult {
  overall_validity: number;
  rekomendasi_admin: 'lanjutkan_verifikasi' | 'perlu_cek_lapangan' | 'indikasi_tidak_valid';
  kesesuaian_kategori?: { skor: number; alasan: string };
  kesesuaian_deskripsi?: { skor: number; alasan: string };
  kesesuaian_lokasi_lahan?: { skor: number; alasan: string; anomali_lokasi?: boolean };
  kesesuaian_patokan_jalan?: { skor: number; alasan: string; mismatch_patokan?: boolean };
  tanda_foto_asli?: { skor: number; alasan: string };
  klaim_tidak_tampak?: string[];
  peringatan_kritis?: string[];
  osm_context?: {
    land_use_label: string;
    road: string;
    area: string;
    city: string;
    display_name: string;
  } | null;
  nearby_reports?: Array<{
    id: string;
    report_code: string;
    title: string;
    category: string;
    distance_m: number;
  }>;
  gps_pin_distance_m?: number | null;
  landmark_checked?: string | null;
  audited_at?: string;
}

export const GeoAuditPanel: React.FC<{ report: Report }> = ({ report }) => {
  const savedAi = (report.ai_analysis && typeof report.ai_analysis === 'object'
    ? report.ai_analysis
    : null) as Record<string, any> | null;

  const initialAudit = (savedAi?.geo_audit || null) as GeoAuditResult | null;
  const savedLandmark = (savedAi?.landmark || initialAudit?.landmark_checked || '') as string;
  const savedGpsDistance =
    savedAi?.gps_pin_distance_m != null
      ? Number(savedAi.gps_pin_distance_m)
      : initialAudit?.gps_pin_distance_m ?? null;
  const savedNearbyWarning = savedAi?.nearby_warning as
    | { report_code?: string; title?: string; distance_m?: number }
    | undefined;

  const [audit, setAudit] = useState<GeoAuditResult | null>(initialAudit);
  const [isAuditing, setIsAuditing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const matchedZone = detectBabelZone(Number(report.latitude), Number(report.longitude));

  useEffect(() => {
    setAudit((report.ai_analysis?.geo_audit as GeoAuditResult) || null);
  }, [report.id, report.ai_analysis]);

  const runGeoAudit = async () => {
    if (isAuditing) return;
    setIsAuditing(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/ai/verify-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportId: report.id,
          imageUrl: report.photo_url,
          title: report.title,
          category: report.category,
          description: report.description,
          location: report.location,
          region: report.region,
          landmark: savedLandmark,
          latitude: report.latitude,
          longitude: report.longitude,
          gpsPinDistanceMeters: savedGpsDistance,
          nearbyWarning: savedNearbyWarning,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error || 'Gagal menjalankan audit AI.');
      } else {
        setAudit(data as GeoAuditResult);
      }
    } catch {
      setErrorMsg('Koneksi ke server audit AI terganggu.');
    } finally {
      setIsAuditing(false);
    }
  };

  const verdictStyle = (() => {
    if (!audit) return null;
    if (audit.rekomendasi_admin === 'lanjutkan_verifikasi') {
      return {
        label: 'Konsisten & Layak Verifikasi',
        bg: 'bg-[#EAF4FF]',
        text: 'text-[#0076F8]',
        bar: '#0076F8',
        Icon: ShieldCheck,
      };
    }
    if (audit.rekomendasi_admin === 'indikasi_tidak_valid') {
      return {
        label: 'Indikasi Tidak Sesuai / Anomali',
        bg: 'bg-red-50',
        text: 'text-red-600',
        bar: '#DC2626',
        Icon: AlertCircle,
      };
    }
    return {
      label: 'Perlu Cek Lapangan',
      bg: 'bg-amber-50',
      text: 'text-amber-700',
      bar: '#D97706',
      Icon: AlertTriangle,
    };
  })();

  const scoreItems = audit
    ? [
        {
          label: 'Tipe Lahan GPS (OSM)',
          skor: audit.kesesuaian_lokasi_lahan?.skor ?? 0,
          alasan: audit.kesesuaian_lokasi_lahan?.alasan || '-',
          flagged: Boolean(audit.kesesuaian_lokasi_lahan?.anomali_lokasi),
        },
        {
          label: 'Patokan & Alamat Jalan',
          skor: audit.kesesuaian_patokan_jalan?.skor ?? 0,
          alasan: audit.kesesuaian_patokan_jalan?.alasan || '-',
          flagged: Boolean(audit.kesesuaian_patokan_jalan?.mismatch_patokan),
        },
        {
          label: 'Foto vs Deskripsi',
          skor: audit.kesesuaian_deskripsi?.skor ?? 0,
          alasan: audit.kesesuaian_deskripsi?.alasan || '-',
          flagged: (audit.kesesuaian_deskripsi?.skor ?? 100) < 50,
        },
        {
          label: 'Keaslian & Kategori',
          skor: Math.round(
            ((audit.tanda_foto_asli?.skor ?? 0) + (audit.kesesuaian_kategori?.skor ?? 0)) / 2
          ),
          alasan: audit.kesesuaian_kategori?.alasan || audit.tanda_foto_asli?.alasan || '-',
          flagged: (audit.tanda_foto_asli?.skor ?? 100) < 50,
        },
      ]
    : [];

  return (
    <div className="card-civic p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#EAF4FF] text-[#0076F8] flex items-center justify-center shrink-0 mt-0.5">
            <Sparkles size={16} />
          </span>
          <div className="min-w-0">
            <h3 className="text-xs font-bold text-ink-primary uppercase tracking-wider leading-snug">
              Audit Konsistensi Spasial &amp; AI
            </h3>
            <p className="text-[11px] text-ink-secondary leading-snug mt-0.5">
              Cek foto, lahan OSM, patokan jalan &amp; radius 1 km
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={runGeoAudit}
          disabled={isAuditing}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0076F8] hover:bg-[#005EC4] disabled:opacity-60 text-white text-[11px] font-bold transition-colors shrink-0 whitespace-nowrap"
        >
          {isAuditing ? (
            <>
              <Loader2 size={13} className="animate-spin" />
              <span>Audit...</span>
            </>
          ) : (
            <>
              <RefreshCw size={13} />
              <span>{audit ? 'Audit Ulang' : 'Jalankan Audit'}</span>
            </>
          )}
        </button>
      </div>

      {/* Deteksi Otomatis Irisan Kawasan Resmi KLHK (Point-in-Polygon) */}
      {matchedZone && (
        <div
          className="p-3 rounded-xl text-xs flex items-start gap-2.5 border"
          style={{
            backgroundColor: `${matchedZone.color}14`,
            borderColor: `${matchedZone.color}40`,
          }}
        >
          <span
            className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
            style={{ backgroundColor: matchedZone.color }}
          />
          <div className="min-w-0">
            <div className="font-extrabold text-ink-primary">
              Berada di dalam {matchedZone.name}
            </div>
            <div className="text-[11px] text-ink-secondary mt-0.5 leading-snug">
              {matchedZone.label} · Prioritas <strong className="uppercase">{matchedZone.priority}</strong> · {matchedZone.legalBasis}
            </div>
          </div>
        </div>
      )}

      {/* Ringkasan Telemetri GPS & Patokan Pelapor */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="p-3 rounded-xl bg-slate-50 flex items-start gap-2">
          <Navigation size={14} className="text-[#0076F8] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted block">
              Verifikasi GPS Perangkat
            </span>
            <span className="font-semibold text-ink-primary block mt-0.5">
              {savedGpsDistance != null
                ? `GPS Asli Babel · Jarak ke Pin ${savedGpsDistance} m`
                : 'Laporan sebelum mode GPS ketat'}
            </span>
          </div>
        </div>
        <div className="p-3 rounded-xl bg-slate-50 flex items-start gap-2">
          <MapPin size={14} className="text-[#0076F8] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-ink-muted block">
              Patokan Jalan Pelapor
            </span>
            <span className="font-semibold text-ink-primary block mt-0.5 truncate">
              {savedLandmark || 'Tidak dicantumkan terpisah'}
            </span>
          </div>
        </div>
      </div>

      {/* Flag Kedekatan Laporan dari APK (Zona Kuning 150m - 1km) */}
      {savedNearbyWarning?.report_code && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
          <AlertTriangle size={15} className="text-amber-600 shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">Catatan Kedekatan Lokasi:</span> Pelapor tetap mengirim meski ada laporan aktif{' '}
            <strong className="font-mono">{savedNearbyWarning.report_code}</strong> berjarak{' '}
            <strong>{Math.round(Number(savedNearbyWarning.distance_m || 0))} m</strong> ({savedNearbyWarning.title}).
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {errorMsg}
        </div>
      )}

      {!audit && !isAuditing && (
        <div className="p-4 rounded-xl bg-[#F8FAFC] text-center text-xs text-ink-secondary">
          Klik <strong className="text-[#0076F8]">Jalankan Audit AI</strong> untuk memeriksa kesesuaian foto dengan tipe lahan nyata (OSM), patokan jalan, dan deteksi anomali lokasi pada koordinat laporan ini.
        </div>
      )}

      {audit && verdictStyle && (
        <div className="space-y-3.5 pt-1">
          {/* Verdict Banner + Score */}
          <div className={`p-3.5 rounded-2xl ${verdictStyle.bg} flex flex-wrap items-center justify-between gap-3`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <verdictStyle.Icon size={18} className={`${verdictStyle.text} shrink-0`} />
              <div>
                <div className={`text-xs font-extrabold ${verdictStyle.text}`}>
                  {verdictStyle.label}
                </div>
                {audit.osm_context && (
                  <div className="text-[11px] text-ink-secondary mt-0.5">
                    Lahan OSM di Koordinat: <strong className="text-ink-primary">{audit.osm_context.land_use_label}</strong>
                    {audit.osm_context.road && audit.osm_context.road !== '-' ? ` · ${audit.osm_context.road}` : ''}
                    {audit.osm_context.area && audit.osm_context.area !== '-' ? `, ${audit.osm_context.area}` : ''}
                  </div>
                )}
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className={`text-xl font-extrabold tabular-nums leading-none ${verdictStyle.text}`}>
                {audit.overall_validity}
                <span className="text-[11px] font-semibold opacity-75">/100</span>
              </div>
              <span className="text-[10px] font-semibold text-ink-muted">Skor Konsistensi</span>
            </div>
          </div>

          {/* 4 Metric Bars */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {scoreItems.map((m) => {
              const color = m.flagged || m.skor < 45 ? '#DC2626' : m.skor < 70 ? '#D97706' : '#0076F8';
              return (
                <div key={m.label} className="p-3 rounded-xl bg-[#F8FAFC] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-ink-primary">{m.label}</span>
                    <span className="font-extrabold tabular-nums" style={{ color }}>
                      {m.skor}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${Math.max(6, m.skor)}%`, backgroundColor: color }}
                    />
                  </div>
                  <p className="text-[11px] text-ink-secondary leading-snug">{m.alasan}</p>
                </div>
              );
            })}
          </div>

          {/* Peringatan Kritis / Klaim Tidak Tampak */}
          {((audit.peringatan_kritis && audit.peringatan_kritis.length > 0) ||
            (audit.klaim_tidak_tampak && audit.klaim_tidak_tampak.length > 0)) && (
            <div className="p-3.5 rounded-xl bg-red-50/70 border border-red-200/80 space-y-2 text-xs">
              {audit.peringatan_kritis && audit.peringatan_kritis.length > 0 && (
                <div>
                  <div className="font-bold text-red-700 mb-1">Peringatan Anomali untuk Admin:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-red-800 text-[11.5px]">
                    {audit.peringatan_kritis.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
              {audit.klaim_tidak_tampak && audit.klaim_tidak_tampak.length > 0 && (
                <div>
                  <div className="font-bold text-amber-800 mb-1">Klaim Teks Belum Tampak di Foto:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-amber-900 text-[11.5px]">
                    {audit.klaim_tidak_tampak.map((c, idx) => (
                      <li key={idx}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Laporan Aktif Berdekatan (<1 km) hasil scan server */}
          {audit.nearby_reports && audit.nearby_reports.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-xs">
              <div className="font-bold text-amber-800 mb-1">
                Laporan Aktif Lain dalam Radius 1 km ({audit.nearby_reports.length}):
              </div>
              <div className="space-y-1">
                {audit.nearby_reports.map((nr) => (
                  <div key={nr.id} className="flex items-center justify-between gap-2 text-[11.5px] text-amber-900">
                    <span className="truncate">
                      <strong className="font-mono">{nr.report_code}</strong> — {nr.title}
                    </span>
                    <span className="font-bold shrink-0 tabular-nums">{Math.round(nr.distance_m)} m</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
