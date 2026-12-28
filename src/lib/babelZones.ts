/**
 * Standar Zonasi Kawasan Hutan, Konservasi, Mangrove & Pascatambang Kritis
 * Provinsi Kepulauan Bangka Belitung (Mengacu standar warna pemetaan KLHK / UU No. 41/1999 & RTRW Babel).
 *
 * Digunakan bersama oleh:
 * 1. Peta Web Admin (FullMap.tsx & peta/page.tsx) — Layer Poligon Zonasi KLHK
 * 2. Geo-Consistency AI Verifier (/api/ai/verify-report) — Spatial Point-in-Polygon Check
 * 3. Satellite Alert Sync (/api/satellite/alerts) — Prioritas otomatis bila hotspot/deforestasi di dalam Hutan Lindung
 */

export type BabelZoneType =
  | 'hutan_lindung'
  | 'konservasi'
  | 'mangrove'
  | 'pascatambang';

export interface BabelZoneConfig {
  type: BabelZoneType;
  label: string;
  shortLabel: string;
  color: string;
  fillOpacity: number;
  legalBasis: string;
  description: string;
  priority: 'kritis' | 'tinggi' | 'sedang';
}

export const BABEL_ZONE_STYLES: Record<BabelZoneType, BabelZoneConfig> = {
  hutan_lindung: {
    type: 'hutan_lindung',
    label: 'Hutan Lindung (HL)',
    shortLabel: 'Hutan Lindung',
    color: '#15803D',
    fillOpacity: 0.24,
    legalBasis: 'UU No. 41/1999 & SK MenLHK Kawasan Hutan Babel',
    description: 'Kawasan hutan lindung penyangga hidrologis, pencegahan erosi, dan pelestarian keanekaragaman hayati.',
    priority: 'kritis',
  },
  konservasi: {
    type: 'konservasi',
    label: 'Kawasan Konservasi / Tahura',
    shortLabel: 'Konservasi',
    color: '#7E22CE',
    fillOpacity: 0.24,
    legalBasis: 'UU No. 5/1990 Konservasi Sumber Daya Alam Hayati',
    description: 'Taman Hutan Raya (Tahura), Taman Wisata Alam (TWA), dan geosite lindung bernilai konservasi tinggi.',
    priority: 'kritis',
  },
  mangrove: {
    type: 'mangrove',
    label: 'Ekosistem Mangrove & Pesisir',
    shortLabel: 'Mangrove',
    color: '#0E7490',
    fillOpacity: 0.26,
    legalBasis: 'Perpres No. 73/2012 & Sempadan Pantai Babel',
    description: 'Kawasan ekosistem esensial mangrove, sabuk hijau pesisir penahan abrasi, dan habitat biota laut.',
    priority: 'tinggi',
  },
  pascatambang: {
    type: 'pascatambang',
    label: 'Zona Kritis Pascatambang & Rawan Karhutla',
    shortLabel: 'Zona Kritis',
    color: '#DC2626',
    fillOpacity: 0.20,
    legalBasis: 'PP No. 78/2010 Reklamasi & Pascatambang',
    description: 'Lahan bekas tambang timah terbuka (kolong kritis) & koridor rawan kebakaran lahan/sedimentasi.',
    priority: 'tinggi',
  },
};

export interface BabelProtectedZone {
  id: string;
  name: string;
  type: BabelZoneType;
  region: string;
  areaHa: number;
  /** Ring koordinat GeoJSON [lng, lat][] (tertutup) */
  ring: [number, number][];
}

export const BABEL_PROTECTED_ZONES: BabelProtectedZone[] = [
  // ===================== 1. HUTAN LINDUNG (HL) =====================
  {
    id: 'hl-gunung-maras',
    name: 'Hutan Lindung Gunung Maras',
    type: 'hutan_lindung',
    region: 'Kab. Bangka',
    areaHa: 16806,
    ring: [
      [105.785, -1.805],
      [105.905, -1.795],
      [105.945, -1.865],
      [105.915, -1.945],
      [105.820, -1.955],
      [105.765, -1.885],
      [105.785, -1.805],
    ],
  },
  {
    id: 'hl-bukit-mangkol',
    name: 'Hutan Lindung Bukit Mangkol',
    type: 'hutan_lindung',
    region: 'Kab. Bangka Tengah',
    areaHa: 6044,
    ring: [
      [106.015, -2.148],
      [106.082, -2.145],
      [106.098, -2.198],
      [106.065, -2.238],
      [106.008, -2.225],
      [105.998, -2.180],
      [106.015, -2.148],
    ],
  },
  {
    id: 'hl-gunung-tajam',
    name: 'Hutan Lindung Gunung Tajam',
    type: 'hutan_lindung',
    region: 'Kab. Belitung',
    areaHa: 4520,
    ring: [
      [107.825, -2.745],
      [107.900, -2.742],
      [107.925, -2.795],
      [107.888, -2.838],
      [107.820, -2.825],
      [107.808, -2.780],
      [107.825, -2.745],
    ],
  },
  {
    id: 'hl-gunung-duren',
    name: 'Hutan Lindung Gunung Duren',
    type: 'hutan_lindung',
    region: 'Kab. Belitung Timur',
    areaHa: 3890,
    ring: [
      [108.135, -2.770],
      [108.210, -2.768],
      [108.232, -2.822],
      [108.192, -2.862],
      [108.128, -2.848],
      [108.118, -2.805],
      [108.135, -2.770],
    ],
  },
  {
    id: 'hl-gunung-permis',
    name: 'Hutan Lindung Gunung Permis & Nangka',
    type: 'hutan_lindung',
    region: 'Kab. Bangka Selatan',
    areaHa: 5120,
    ring: [
      [105.920, -2.635],
      [105.995, -2.632],
      [106.020, -2.695],
      [105.980, -2.740],
      [105.915, -2.725],
      [105.902, -2.675],
      [105.920, -2.635],
    ],
  },

  // ===================== 2. KAWASAN KONSERVASI / TAHURA =====================
  {
    id: 'konservasi-tahura-menumbing',
    name: 'Tahura Gunung Menumbing',
    type: 'konservasi',
    region: 'Kab. Bangka Barat',
    areaHa: 3332,
    ring: [
      [105.145, -1.985],
      [105.215, -1.982],
      [105.235, -2.030],
      [105.202, -2.065],
      [105.140, -2.055],
      [105.132, -2.015],
      [105.145, -1.985],
    ],
  },
  {
    id: 'konservasi-tanjung-kelayang',
    name: 'Kawasan Konservasi Geosite Tanjung Kelayang',
    type: 'konservasi',
    region: 'Kab. Belitung',
    areaHa: 2150,
    ring: [
      [107.628, -2.535],
      [107.695, -2.532],
      [107.708, -2.578],
      [107.668, -2.596],
      [107.620, -2.575],
      [107.628, -2.535],
    ],
  },

  // ===================== 3. EKOSISTEM MANGROVE & PESISIR =====================
  {
    id: 'mangrove-kurau-bateng',
    name: 'Ekosistem Mangrove Kurau & Pesisir Bangka Tengah',
    type: 'mangrove',
    region: 'Kab. Bangka Tengah',
    areaHa: 1840,
    ring: [
      [106.192, -2.310],
      [106.255, -2.308],
      [106.272, -2.370],
      [106.230, -2.400],
      [106.185, -2.375],
      [106.192, -2.310],
    ],
  },
  {
    id: 'mangrove-pasir-padi-pgk',
    name: 'Sempadan Pesisir & Mangrove Pantai Pasir Padi',
    type: 'mangrove',
    region: 'Kota Pangkalpinang',
    areaHa: 620,
    ring: [
      [106.150, -2.105],
      [106.188, -2.102],
      [106.196, -2.165],
      [106.162, -2.178],
      [106.144, -2.145],
      [106.150, -2.105],
    ],
  },
  {
    id: 'mangrove-tanjung-pendam',
    name: 'Kawasan Mangrove Pesisir Tanjung Pendam',
    type: 'mangrove',
    region: 'Kab. Belitung',
    areaHa: 940,
    ring: [
      [107.600, -2.715],
      [107.648, -2.712],
      [107.656, -2.768],
      [107.618, -2.780],
      [107.592, -2.752],
      [107.600, -2.715],
    ],
  },
  {
    id: 'mangrove-tukak-sadai',
    name: 'Sabuk Mangrove Pesisir Tukak Sadai',
    type: 'mangrove',
    region: 'Kab. Bangka Selatan',
    areaHa: 2420,
    ring: [
      [106.640, -2.990],
      [106.715, -2.985],
      [106.735, -3.055],
      [106.685, -3.085],
      [106.625, -3.048],
      [106.640, -2.990],
    ],
  },

  // ===================== 4. ZONA KRITIS PASCATAMBANG & RAWAN KARHUTLA =====================
  {
    id: 'kritis-sungailiat-jelitik',
    name: 'Zona Kolong & Pascatambang Kritis Sungailiat–Jelitik',
    type: 'pascatambang',
    region: 'Kab. Bangka',
    areaHa: 3180,
    ring: [
      [106.065, -1.825],
      [106.145, -1.822],
      [106.160, -1.895],
      [106.110, -1.918],
      [106.055, -1.882],
      [106.065, -1.825],
    ],
  },
  {
    id: 'kritis-koba-lubuk',
    name: 'Zona Pascatambang & Rawan Karhutla Koba',
    type: 'pascatambang',
    region: 'Kab. Bangka Tengah',
    areaHa: 4250,
    ring: [
      [106.345, -2.455],
      [106.435, -2.452],
      [106.455, -2.525],
      [106.395, -2.555],
      [106.332, -2.515],
      [106.345, -2.455],
    ],
  },
  {
    id: 'kritis-parittiga-mentok',
    name: 'Zona Kolong Pascatambang Parittiga–Jebus',
    type: 'pascatambang',
    region: 'Kab. Bangka Barat',
    areaHa: 3740,
    ring: [
      [105.485, -1.695],
      [105.575, -1.692],
      [105.595, -1.768],
      [105.535, -1.795],
      [105.472, -1.752],
      [105.485, -1.695],
    ],
  },
];

/** Bangun GeoJSON FeatureCollection lengkap untuk MapLibre GL */
export function buildBabelZonesGeoJson(): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: BABEL_PROTECTED_ZONES.map((z) => {
      const style = BABEL_ZONE_STYLES[z.type];
      return {
        type: 'Feature',
        id: z.id,
        properties: {
          id: z.id,
          name: z.name,
          type: z.type,
          label: style.label,
          shortLabel: style.shortLabel,
          region: z.region,
          areaHa: z.areaHa,
          color: style.color,
          fillOpacity: style.fillOpacity,
          legalBasis: style.legalBasis,
          priority: style.priority,
        },
        geometry: {
          type: 'Polygon',
          coordinates: [z.ring],
        },
      };
    }),
  };
}

/** Ray-casting Point-in-Polygon (lat, lng) */
function isPointInRing(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export interface DetectedZoneMatch {
  id: string;
  name: string;
  type: BabelZoneType;
  label: string;
  region: string;
  areaHa: number;
  color: string;
  legalBasis: string;
  priority: 'kritis' | 'tinggi' | 'sedang';
}

/** Cek apakah koordinat (lat, lng) berada di dalam salah satu kawasan zonasi resmi Babel */
export function detectBabelZone(lat: number, lng: number): DetectedZoneMatch | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  for (const z of BABEL_PROTECTED_ZONES) {
    if (isPointInRing(lng, lat, z.ring)) {
      const cfg = BABEL_ZONE_STYLES[z.type];
      return {
        id: z.id,
        name: z.name,
        type: z.type,
        label: cfg.label,
        region: z.region,
        areaHa: z.areaHa,
        color: cfg.color,
        legalBasis: cfg.legalBasis,
        priority: cfg.priority,
      };
    }
  }
  return null;
}

/** Deteksi nama Kabupaten/Kota terdekat di Babel untuk alert satelit */
export function detectBabelRegionFromCoords(lat: number, lng: number): string {
  const centers: Array<{ name: string; lat: number; lng: number }> = [
    { name: 'Kota Pangkalpinang', lat: -2.1316, lng: 106.1169 },
    { name: 'Kab. Bangka', lat: -1.8562, lng: 106.1157 },
    { name: 'Kab. Bangka Barat', lat: -2.0631, lng: 105.1636 },
    { name: 'Kab. Bangka Tengah', lat: -2.4908, lng: 106.4106 },
    { name: 'Kab. Bangka Selatan', lat: -3.0085, lng: 106.4533 },
    { name: 'Kab. Belitung', lat: -2.7435, lng: 107.6384 },
    { name: 'Kab. Belitung Timur', lat: -2.8712, lng: 108.2738 },
  ];
  let best = centers[0].name;
  let bestDist = Infinity;
  for (const c of centers) {
    const d = Math.hypot(lat - c.lat, lng - c.lng);
    if (d < bestDist) {
      bestDist = d;
      best = c.name;
    }
  }
  return best;
}

/** URL Layer Satelit Resmi Publik (Fase 2: GFW RADD Sentinel-1 & NASA GIBS MODIS NDVI) */
export const SATELLITE_TILE_LAYERS = {
  gfwDeforestation: {
    id: 'jgb-gfw-deforestation',
    name: 'Deforestasi Radar Sentinel-1 (GFW RADD)',
    shortName: 'Deforestasi GFW',
    url: 'https://tiles.globalforestwatch.org/gfw_integrated_alerts/latest/dynamic/{z}/{x}/{y}.png',
    attribution: 'Global Forest Watch (WUR RADD Sentinel-1 & GLAD)',
    maxzoom: 12,
  },
  nasaModisNdvi: {
    id: 'jgb-nasa-ndvi',
    name: 'Indeks Vegetasi NDVI (NASA MODIS Terra)',
    shortName: 'Vegetasi NDVI',
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_NDVI_8Day/default/default/GoogleMapsCompatible_Level9/{z}/{y}/{x}.png',
    attribution: 'NASA GIBS MODIS Terra 8-Day NDVI',
    maxzoom: 9,
  },
} as const;
