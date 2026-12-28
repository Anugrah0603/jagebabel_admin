import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  detectBabelZone,
  detectBabelRegionFromCoords,
  SATELLITE_TILE_LAYERS,
} from '@/lib/babelZones';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

// Bounding box Kepulauan Bangka Belitung: [west, south, east, north]
const BABEL_BBOX = { west: 105.0, south: -3.5, east: 108.8, north: -1.3 };

function getSupabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function isInsideBabel(lat: number, lng: number): boolean {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < BABEL_BBOX.south ||
    lat > BABEL_BBOX.north ||
    lng < BABEL_BBOX.west ||
    lng > BABEL_BBOX.east
  ) {
    return false;
  }
  // Pisahkan pesisir timur Sumatera Selatan di Selat Bangka
  if (lng < 106.15) {
    const selatLimit = -2.20 - 0.9565 * (lng - 105.0);
    if (lat < selatLimit) return false;
  }
  return true;
}

interface IncomingSatelliteAlert {
  external_key: string;
  source: 'nasa_firms' | 'nasa_eonet' | 'gfw_radd' | 'sentinel_ndvi';
  alert_type: 'hotspot' | 'deforestation' | 'vegetation_loss' | 'natural_event';
  title: string;
  description: string;
  region: string;
  zone_name: string | null;
  zone_type: string | null;
  latitude: number;
  longitude: number;
  confidence: 'low' | 'nominal' | 'high';
  frp_mw: number | null;
  area_ha: number | null;
  satellite_name: string;
  detected_at: string;
  metadata: Record<string, unknown>;
}

/**
 * 1. Tarik titik panas kebakaran Near Real-Time dari NASA FIRMS (VIIRS NOAA-20 & SNPP)
 * Memerlukan env NASA_FIRMS_MAP_KEY (gratis di firms.modaps.eosdis.nasa.gov/api/map_key/).
 */
async function fetchNasaFirmsHotspots(): Promise<IncomingSatelliteAlert[]> {
  const mapKey = (process.env.NASA_FIRMS_MAP_KEY || '').trim();
  if (!mapKey) return [];

  const bboxCsv = `${BABEL_BBOX.west},${BABEL_BBOX.south},${BABEL_BBOX.east},${BABEL_BBOX.north}`;
  const feeds = [
    { id: 'VIIRS_NOAA20_NRT', label: 'NASA VIIRS NOAA-20' },
    { id: 'VIIRS_SNPP_NRT', label: 'NASA VIIRS SNPP' },
  ];

  const collected: IncomingSatelliteAlert[] = [];

  for (const feed of feeds) {
    try {
      const res = await fetch(
        `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(mapKey)}/${feed.id}/${bboxCsv}/2`,
        { signal: AbortSignal.timeout(12_000) }
      );
      if (!res.ok) continue;
      const csv = await res.text();
      const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) continue;

      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const latIdx = headers.indexOf('latitude');
      const lngIdx = headers.indexOf('longitude');
      const dateIdx = headers.indexOf('acq_date');
      const timeIdx = headers.indexOf('acq_time');
      const confIdx = headers.indexOf('confidence');
      const frpIdx = headers.indexOf('frp');
      if (latIdx < 0 || lngIdx < 0) continue;

      for (const line of lines.slice(1, 60)) {
        const cols = line.split(',');
        const lat = parseFloat(cols[latIdx]);
        const lng = parseFloat(cols[lngIdx]);
        if (!isInsideBabel(lat, lng)) continue;

        const acqDate = (cols[dateIdx] || new Date().toISOString().slice(0, 10)).trim();
        const acqTimeRaw = (cols[timeIdx] || '0000').trim().padStart(4, '0');
        const hh = acqTimeRaw.slice(0, 2);
        const mm = acqTimeRaw.slice(2, 4);
        const detectedIso = `${acqDate}T${hh}:${mm}:00Z`;

        const rawConf = (cols[confIdx] || 'n').trim().toLowerCase();
        const confidence: 'low' | 'nominal' | 'high' =
          rawConf === 'h' || rawConf === 'high' || Number(rawConf) >= 80
            ? 'high'
            : rawConf === 'l' || rawConf === 'low' || (Number.isFinite(Number(rawConf)) && Number(rawConf) < 40)
              ? 'low'
              : 'nominal';

        const frp = frpIdx >= 0 && Number.isFinite(parseFloat(cols[frpIdx]))
          ? Number(parseFloat(cols[frpIdx]).toFixed(1))
          : null;

        const zone = detectBabelZone(lat, lng);
        const region = zone?.region || detectBabelRegionFromCoords(lat, lng);

        collected.push({
          external_key: `firms:${feed.id}:${lat.toFixed(4)}:${lng.toFixed(4)}:${acqDate}:${acqTimeRaw}`,
          source: 'nasa_firms',
          alert_type: 'hotspot',
          title: zone
            ? `Titik Panas Satelit di ${zone.name}`
            : `Titik Panas Kebakaran Terdeteksi — ${region}`,
          description: `Sensor termal ${feed.label} mendeteksi anomali panas${frp ? ` (FRP ${frp} MW)` : ''} dengan tingkat keyakinan ${confidence.toUpperCase()}${zone ? ` di dalam ${zone.label}` : ''}.`,
          region,
          zone_name: zone?.name ?? null,
          zone_type: zone?.type ?? null,
          latitude: lat,
          longitude: lng,
          confidence,
          frp_mw: frp,
          area_ha: null,
          satellite_name: feed.label,
          detected_at: detectedIso,
          metadata: {
            acq_date: acqDate,
            acq_time: acqTimeRaw,
            feed: feed.id,
            legal_basis: zone?.legalBasis ?? null,
          },
        });
      }
    } catch {
      // Lanjut feed berikutnya
    }
  }

  return collected;
}

/**
 * 2. Tarik kejadian alam / kebakaran terbuka dari NASA EONET v3 (100% publik tanpa API key)
 */
async function fetchNasaEonetEvents(): Promise<IncomingSatelliteAlert[]> {
  try {
    const res = await fetch(
      `https://eonet.gsfc.nasa.gov/api/v3/events?status=open&bbox=${BABEL_BBOX.west},${BABEL_BBOX.north},${BABEL_BBOX.east},${BABEL_BBOX.south}&limit=20`,
      { signal: AbortSignal.timeout(10_000) }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const events = Array.isArray(data?.events) ? data.events : [];
    const out: IncomingSatelliteAlert[] = [];

    for (const ev of events) {
      const geoms = Array.isArray(ev?.geometry) ? ev.geometry : [];
      const latest = geoms[geoms.length - 1];
      const coords = Array.isArray(latest?.coordinates) ? latest.coordinates : null;
      if (!coords || coords.length < 2) continue;
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);
      if (!isInsideBabel(lat, lng)) continue;

      const catId = String(ev?.categories?.[0]?.id || '').toLowerCase();
      const alertType: IncomingSatelliteAlert['alert_type'] =
        catId.includes('fire') ? 'hotspot' : 'natural_event';
      const zone = detectBabelZone(lat, lng);
      const region = zone?.region || detectBabelRegionFromCoords(lat, lng);

      out.push({
        external_key: `eonet:${ev.id}`,
        source: 'nasa_eonet',
        alert_type: alertType,
        title: String(ev.title || `Deteksi Kejadian Alam Satelit — ${region}`),
        description: `Terdeteksi melalui NASA Earth Observatory Natural Event Tracker (${ev?.categories?.[0]?.title || 'Anomali Alam'})${zone ? ` di kawasan ${zone.name}` : ''}.`,
        region,
        zone_name: zone?.name ?? null,
        zone_type: zone?.type ?? null,
        latitude: lat,
        longitude: lng,
        confidence: 'high',
        frp_mw: null,
        area_ha: null,
        satellite_name: 'NASA EONET v3',
        detected_at: String(latest?.date || new Date().toISOString()),
        metadata: {
          eonet_id: ev.id,
          category: ev?.categories?.[0]?.title || null,
          link: ev.link || null,
        },
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * 3. Fase 2: Tarik alert deforestasi radar Sentinel-1 (GFW WUR RADD) bila GFW_API_KEY tersedia
 */
async function fetchGfwRaddAlerts(): Promise<IncomingSatelliteAlert[]> {
  const gfwKey = (process.env.GFW_API_KEY || '').trim();
  if (!gfwKey) return [];

  try {
    const sql =
      'SELECT latitude, longitude, wur_radd_alerts__date, wur_radd_alerts__confidence FROM data WHERE wur_radd_alerts__confidence = \'high\' ORDER BY wur_radd_alerts__date DESC LIMIT 25';
    const res = await fetch(
      'https://data-api.globalforestwatch.org/dataset/wur_radd_alerts/latest/query/json',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': gfwKey,
        },
        body: JSON.stringify({
          sql,
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [BABEL_BBOX.west, BABEL_BBOX.south],
                [BABEL_BBOX.east, BABEL_BBOX.south],
                [BABEL_BBOX.east, BABEL_BBOX.north],
                [BABEL_BBOX.west, BABEL_BBOX.north],
                [BABEL_BBOX.west, BABEL_BBOX.south],
              ],
            ],
          },
        }),
        signal: AbortSignal.timeout(12_000),
      }
    );
    if (!res.ok) return [];
    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : [];
    const out: IncomingSatelliteAlert[] = [];

    for (const r of rows) {
      const lat = Number(r.latitude);
      const lng = Number(r.longitude);
      if (!isInsideBabel(lat, lng)) continue;
      const dateStr = String(r.wur_radd_alerts__date || new Date().toISOString().slice(0, 10));
      const zone = detectBabelZone(lat, lng);
      const region = zone?.region || detectBabelRegionFromCoords(lat, lng);

      out.push({
        external_key: `gfw_radd:${lat.toFixed(4)}:${lng.toFixed(4)}:${dateStr}`,
        source: 'gfw_radd',
        alert_type: 'deforestation',
        title: zone
          ? `Indikasi Pembukaan Hutan (Radar Sentinel-1) di ${zone.name}`
          : `Indikasi Deforestasi Baru — ${region}`,
        description: `Radar ESA Sentinel-1 (GFW RADD, resolusi 10m tembus awan) mendeteksi gangguan kanopi hutan baru pada ${dateStr}${zone ? ` di dalam ${zone.label}` : ''}.`,
        region,
        zone_name: zone?.name ?? null,
        zone_type: zone?.type ?? null,
        latitude: lat,
        longitude: lng,
        confidence: 'high',
        frp_mw: null,
        area_ha: 0.5,
        satellite_name: 'ESA Sentinel-1 RADD',
        detected_at: `${dateStr}T00:00:00Z`,
        metadata: {
          legal_basis: zone?.legalBasis ?? null,
        },
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function runSatelliteSync() {
  const supabase = getSupabaseServer();
  const [firms, eonet, radd] = await Promise.all([
    fetchNasaFirmsHotspots(),
    fetchNasaEonetEvents(),
    fetchGfwRaddAlerts(),
  ]);

  const incoming = [...firms, ...eonet, ...radd];
  let insertedCount = 0;
  let notifiedCount = 0;

  if (supabase && incoming.length > 0) {
    const keys = incoming.map((i) => i.external_key);
    const { data: existingRows } = await supabase
      .from('satellite_alerts')
      .select('external_key')
      .in('external_key', keys);

    const existingSet = new Set(
      (existingRows || []).map((r: { external_key: string }) => r.external_key)
    );
    const brandNew = incoming.filter((i) => !existingSet.has(i.external_key));

    if (brandNew.length > 0) {
      const { error: insertErr } = await supabase
        .from('satellite_alerts')
        .upsert(brandNew, { onConflict: 'external_key' });

      if (!insertErr) {
        insertedCount = brandNew.length;

        // Kirim notifikasi otomatis ke Admin DLH untuk setiap deteksi satelit baru (maks 5 per batch agar tidak spam)
        const toNotify = brandNew
          .filter((a) => a.confidence !== 'low')
          .slice(0, 5);

        for (const alert of toNotify) {
          const zoneTag = alert.zone_name ? ` [PRIORITAS: ${alert.zone_name}]` : '';
          const iconPrefix = alert.alert_type === 'hotspot' ? '🔥' : '🛰️';
          const { error: notifErr } = await supabase.from('notifications').insert({
            target_role: 'admin',
            user_id: null,
            type: 'satellite_alert',
            title: `${iconPrefix} ${alert.title}`.slice(0, 120),
            message: `${alert.satellite_name} (${alert.region})${zoneTag} — ${alert.description}`.slice(0, 240),
            metadata: {
              region: alert.region,
              source: alert.source,
              alert_type: alert.alert_type,
              zone_name: alert.zone_name,
              zone_type: alert.zone_type,
              latitude: alert.latitude,
              longitude: alert.longitude,
              frp_mw: alert.frp_mw,
            },
            is_read: false,
          });
          if (!notifErr) notifiedCount += 1;
        }
      }
    }
  }

  return {
    scanned: incoming.length,
    insertedCount,
    notifiedCount,
    sources: {
      nasaFirmsKeyConfigured: Boolean((process.env.NASA_FIRMS_MAP_KEY || '').trim()),
      gfwApiKeyConfigured: Boolean((process.env.GFW_API_KEY || '').trim()),
      nasaEonetLive: true,
      gfwRaddTilesLive: true,
      nasaModisNdviTilesLive: true,
    },
    syncedAt: new Date().toISOString(),
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  try {
    const shouldSync = req.nextUrl.searchParams.get('sync') === '1';
    let syncSummary = null;
    if (shouldSync) {
      syncSummary = await runSatelliteSync();
    }

    const supabase = getSupabaseServer();
    let alerts: any[] = [];
    if (supabase) {
      const { data } = await supabase
        .from('satellite_alerts')
        .select('*')
        .eq('status', 'active')
        .order('detected_at', { ascending: false })
        .limit(100);
      alerts = Array.isArray(data) ? data : [];
    }

    const hotspots = alerts.filter((a) => a.alert_type === 'hotspot').length;
    const deforestation = alerts.filter(
      (a) => a.alert_type === 'deforestation' || a.alert_type === 'vegetation_loss'
    ).length;
    const inProtectedZones = alerts.filter((a) => Boolean(a.zone_name)).length;

    return NextResponse.json(
      {
        alerts,
        stats: {
          total: alerts.length,
          hotspots,
          deforestation,
          inProtectedZones,
        },
        feeds: {
          nasaFirmsKeyConfigured: Boolean((process.env.NASA_FIRMS_MAP_KEY || '').trim()),
          gfwApiKeyConfigured: Boolean((process.env.GFW_API_KEY || '').trim()),
          nasaEonetLive: true,
          gfwRaddTilesUrl: SATELLITE_TILE_LAYERS.gfwDeforestation.url,
          nasaModisNdviTilesUrl: SATELLITE_TILE_LAYERS.nasaModisNdvi.url,
        },
        syncSummary,
      },
      { headers: CORS_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Gagal memuat data satelit.', detail: err?.message },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function POST() {
  try {
    const syncSummary = await runSatelliteSync();
    const supabase = getSupabaseServer();
    let alerts: any[] = [];
    if (supabase) {
      const { data } = await supabase
        .from('satellite_alerts')
        .select('*')
        .eq('status', 'active')
        .order('detected_at', { ascending: false })
        .limit(100);
      alerts = Array.isArray(data) ? data : [];
    }
    return NextResponse.json(
      { ok: true, alerts, syncSummary },
      { headers: CORS_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Gagal menyinkronkan sensor satelit.', detail: err?.message },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = String(body?.id || '').trim();
    const status = String(body?.status || '').trim();
    if (!id || !['active', 'verified', 'dismissed'].includes(status)) {
      return NextResponse.json(
        { error: 'Parameter id/status tidak valid.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }
    const supabase = getSupabaseServer();
    if (!supabase) {
      return NextResponse.json(
        { error: 'Supabase belum dikonfigurasi.' },
        { status: 503, headers: CORS_HEADERS }
      );
    }
    const { error } = await supabase
      .from('satellite_alerts')
      .update({ status })
      .eq('id', id);
    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500, headers: CORS_HEADERS }
      );
    }
    return NextResponse.json({ ok: true, id, status }, { headers: CORS_HEADERS });
  } catch (err: any) {
    return NextResponse.json(
      { error: 'Gagal memperbarui status alert satelit.', detail: err?.message },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
