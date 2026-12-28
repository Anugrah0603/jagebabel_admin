import { CategoryKey, StatusKey, RegionKey } from '@/types';

/** Path resmi Material Icons `delete_outline_rounded` (bersih tanpa garis vertikal) */
export const CLEAN_TRASH_SVG_PATH =
  'M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2H8c-1.1 0-2 .9-2 2v10zm3-10h6c.55 0 1 .45 1 1v8c0 .55-.45 1-1 1H9c-.55 0-1-.45-1-1v-8c0-.55.45-1 1-1zm6.5-5l-.71-.71c-.18-.18-.44-.29-.7-.29H9.91c-.26 0-.52.11-.7.29L8.5 4H6c-.55 0-1 .45-1 1s.45 1 1 1h12c.55 0 1-.45 1-1s-.45-1-1-1h-2.5z';

export const CATEGORY_CONFIG: Record<CategoryKey, {
  label: string;
  color: string;
  bgSoft: string;
  iconName: string;
  materialGlyph: string;
  materialFilled?: boolean;
  desc: string;
}> = {
  sampah: {
    label: 'Sampah',
    color: '#EA580C',
    bgSoft: '#FFF7ED',
    iconName: 'Trash2',
    materialGlyph: 'delete',
    desc: 'Timbunan sampah liar, plastik pesisir, dan TPS tidak terkelola.'
  },
  limbah: {
    label: 'Limbah',
    color: '#9333EA',
    bgSoft: '#FAF5FF',
    iconName: 'FlaskConical',
    materialGlyph: 'science',
    desc: 'Pembuangan limbah B3 industri, tumpahan oli, dan limbah cair.'
  },
  air: {
    label: 'Pencemaran Air',
    color: '#0284C7',
    bgSoft: '#F0F9FF',
    iconName: 'Droplet',
    materialGlyph: 'water_drop',
    desc: 'Limbah kolong tambang timah, pencemaran sungai, dan abrasi laut.'
  },
  udara: {
    label: 'Pencemaran Udara',
    color: '#0D9488',
    bgSoft: '#F0FDFA',
    iconName: 'Wind',
    materialGlyph: 'air',
    desc: 'Asap pembakaran gambut liar, debu cerobong peleburan, dan polusi udara.'
  },
  hutan: {
    label: 'Kerusakan Hutan & Lahan',
    color: '#16A34A',
    bgSoft: '#DCFCE7',
    iconName: 'Trees',
    materialGlyph: 'forest',
    desc: 'Pembalakan liar, perambahan hutan lindung, dan deforestasi.'
  },
  lahan: {
    label: 'Kerusakan Hutan & Lahan',
    color: '#16A34A',
    bgSoft: '#DCFCE7',
    iconName: 'Trees',
    materialGlyph: 'forest',
    desc: 'Pembalakan liar, perambahan hutan lindung, dan deforestasi.'
  },
  ekosistem: {
    label: 'Kerusakan Ekosistem',
    color: '#0891B2',
    bgSoft: '#CFFAFE',
    iconName: 'Leaf',
    materialGlyph: 'eco',
    desc: 'Kerusakan terumbu karang, abrasi ekosistem mangrove, dan habitat pesisir.'
  },
  tambang: {
    label: 'Tambang & Pascatambang',
    color: '#B45309',
    bgSoft: '#FEF3C7',
    iconName: 'Mountain',
    materialGlyph: 'terrain',
    materialFilled: true,
    desc: 'Galian tambang timah ilegal (TI sebar) dan kolong eks tambang terbengkalai.'
  },
  drainase: {
    label: 'Genangan & Drainase',
    color: '#4F46E5',
    bgSoft: '#EEF2FF',
    iconName: 'Waves',
    materialGlyph: 'waves',
    desc: 'Saluran air tersumbat, genangan banjir rob, dan luapan drainase pemukiman.'
  },
  lainnya: {
    label: 'Lainnya',
    color: '#475569',
    bgSoft: '#F1F5F9',
    iconName: 'AlertCircle',
    materialGlyph: 'error',
    desc: 'Laporan kerusakan lingkungan lainnya yang memerlukan tinjauan verifikator.'
  }
};

export const CATEGORY_ICON_PATHS: Record<string, string> = {
  sampah: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>',
  limbah: '<path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><line x1="8.5" y1="2" x2="15.5" y2="2"/><path d="M8.5 14h7"/>',
  air: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
  udara: '<path d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"/>',
  hutan: '<path d="M12 22v-7"/><path d="M17 14h.3a1 1 0 0 0 .7-1.7L15 8h.3a1 1 0 0 0 .8-1.7L12 2 7.9 6.3a1 1 0 0 0 .8 1.7H9l-3 4.3a1 1 0 0 0 .7 1.7H7v8"/>',
  lahan: '<path d="M12 22v-7"/><path d="M17 14h.3a1 1 0 0 0 .7-1.7L15 8h.3a1 1 0 0 0 .8-1.7L12 2 7.9 6.3a1 1 0 0 0 .8 1.7H9l-3 4.3a1 1 0 0 0 .7 1.7H7v8"/>',
  ekosistem: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
  tambang: '<path d="m8 3 4 8 5-5 5 15H2L8 3z"/>',
  drainase: '<path d="M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/><path d="M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"/>',
  lainnya: '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>'
};

export const STATUS_CONFIG: Record<StatusKey, {
  label: string;
  textColor: string;
  bgColor: string;
  badgeBorder: string;
}> = {
  belum_ditangani: {
    label: 'Menunggu',
    textColor: '#1D4ED8',
    bgColor: '#EEF4FF',
    badgeBorder: '#BFDBFE'
  },
  sedang_ditangani: {
    label: 'Diproses',
    textColor: '#9A5513',
    bgColor: '#FFF4E0',
    badgeBorder: '#FDE68A'
  },
  sudah_ditangani: {
    label: 'Selesai',
    textColor: '#047857',
    bgColor: '#E9F9F1',
    badgeBorder: '#A7F3D0'
  }
};

export const REGIONS: RegionKey[] = [
  'Kota Pangkalpinang',
  'Kab. Bangka',
  'Kab. Bangka Barat',
  'Kab. Bangka Tengah',
  'Kab. Bangka Selatan',
  'Kab. Belitung',
  'Kab. Belitung Timur'
];

/**
 * Normalizes any variation of region name to official format
 */
export function normalizeRegion(r?: string): RegionKey {
  if (!r) return 'Kota Pangkalpinang';
  const clean = r.replace(/^(Kota|Kab\.)\s+/i, '').trim().toLowerCase();
  switch (clean) {
    case 'pangkalpinang': return 'Kota Pangkalpinang';
    case 'bangka': return 'Kab. Bangka';
    case 'bangka barat': return 'Kab. Bangka Barat';
    case 'bangka tengah': return 'Kab. Bangka Tengah';
    case 'bangka selatan': return 'Kab. Bangka Selatan';
    case 'belitung': return 'Kab. Belitung';
    case 'belitung timur': return 'Kab. Belitung Timur';
    default: return r as RegionKey;
  }
}

/**
 * Checks if a given item region matches the filter selection
 */
export function matchRegion(itemRegion?: string, filterRegion?: string): boolean {
  if (!filterRegion || filterRegion === 'all') return true;
  if (!itemRegion) return false;
  if (itemRegion === filterRegion) return true;
  const normItem = itemRegion.replace(/^(Kota|Kab\.)\s+/i, '').trim().toLowerCase();
  const normFilter = filterRegion.replace(/^(Kota|Kab\.)\s+/i, '').trim().toLowerCase();
  return normItem === normFilter;
}

/**
 * Returns safe image url with leading slash and fallback
 */
export function getSafeImageUrl(url?: string | null, fallback = '/assets/placeholder.svg'): string {
  if (!url || typeof url !== 'string' || !url.trim()) return fallback;
  let trimmed = url.trim();

  // Mobile Android local cache path cannot be loaded in browser
  if (trimmed.startsWith('/data/user/') || trimmed.startsWith('data/user/')) {
    return fallback;
  }

  // Map mobile asset paths to web public assets
  if (trimmed.includes('assets/images/data/')) {
    trimmed = trimmed.replace('assets/images/data/', 'assets/reports/')
      .replace('blg_after_1', 'belitung_after_1')
      .replace('blg_after_2', 'belitung_after_2')
      .replace('blg_before_1', 'belitung_laporan_1')
      .replace('pgk_before_1', 'pangkalpinang_laporan_1')
      .replace('pgk_after_1', 'pangkalpinang_after_1')
      .replace('bgb_before_1', 'bangka_barat_laporan_1')
      .replace('bgt_before_1', 'bangka_tengah_laporan_1')
      .replace('bgs_before_1', 'bangka_selatan_laporan_1')
      .replace('bgk_before_1', 'bangka_laporan_1')
      .replace('blt_before_1', 'belitung_timur_laporan_1');
  } else if (trimmed.includes('assets/images/')) {
    trimmed = trimmed.replace('assets/images/', 'assets/');
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export const STORAGE_BUCKETS = {
  reportPhotos: 'report-photos',
  afterPhotos: 'after-photos',
  publicMedia: 'public-media'
};

export interface ReportStageConfig {
  number: number;
  title: string;
  defaultDesc: string;
  statusGroup: StatusKey;
}

export const REPORT_STAGES: ReportStageConfig[] = [
  {
    number: 1,
    title: 'Verifikasi Laporan',
    defaultDesc: 'Bukti dan lokasi laporan sedang diverifikasi oleh petugas DLH.',
    statusGroup: 'belum_ditangani'
  },
  {
    number: 2,
    title: 'Disposisi ke Unit',
    defaultDesc: 'Laporan diteruskan kepada unit teknis DLH pelaksana terkait.',
    statusGroup: 'sedang_ditangani'
  },
  {
    number: 3,
    title: 'Penanganan Lapangan',
    defaultDesc: 'Petugas DLH sedang melakukan tindak lanjut pemulihan di lapangan.',
    statusGroup: 'sedang_ditangani'
  },
  {
    number: 4,
    title: 'Laporan Selesai',
    defaultDesc: 'Laporan ditutup dan dokumentasi bukti perbaikan diterbitkan.',
    statusGroup: 'sudah_ditangani'
  }
];

/**
 * Normalizes stage number (including legacy 8-stage values) into the 4-stage workflow (1..4).
 */
export function normalizeStageNumber(stage?: number | null, status?: StatusKey): number {
  if (status === 'sudah_ditangani') return 4;
  if (typeof stage === 'number' && !Number.isNaN(stage)) {
    if (stage >= 8) return 4;
    if (stage >= 5) return 3;
    if (stage >= 1 && stage <= 4) return stage;
  }
  if (status === 'sedang_ditangani') return 3;
  return 1;
}

