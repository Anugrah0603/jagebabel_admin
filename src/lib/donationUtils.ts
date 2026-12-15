import { AdminLevel, DonationCampaign, NewsArticle, RegionKey } from '@/types';

export interface AdminSessionInfo {
  id: string;
  name: string;
  email: string;
  role: 'admin';
  adminLevel: AdminLevel;
  domicile: RegionKey;
}

export interface OfficialDlhAccount {
  id: string;
  email: string;
  name: string;
  phone: string;
  adminLevel: AdminLevel;
  domicile: RegionKey;
}

/**
 * 8 Akun Resmi Admin DLH Kepulauan Bangka Belitung (1 Provinsi Super Admin + 7 Kab/Kota).
 * ID dan nomor telepon sinkron 1:1 dengan supabase_admin_hierarchy_rbac.sql.
 */
export const OFFICIAL_DLH_ACCOUNTS: OfficialDlhAccount[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    email: 'dlh.provinsi@babelprov.go.id',
    name: 'DLH Provinsi Kepulauan Bangka Belitung',
    phone: '(0717) 439526',
    adminLevel: 'provinsi',
    domicile: 'Kota Pangkalpinang',
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    email: 'dlh.pangkalpinang@babelprov.go.id',
    name: 'DLH Kota Pangkalpinang',
    phone: '(0717) 422148',
    adminLevel: 'kota',
    domicile: 'Kota Pangkalpinang',
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    email: 'dlh.bangka@babelprov.go.id',
    name: 'DLH Kab. Bangka',
    phone: '(0717) 92415',
    adminLevel: 'kota',
    domicile: 'Kab. Bangka',
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    email: 'dlh.bangkabarat@babelprov.go.id',
    name: 'DLH Kab. Bangka Barat',
    phone: '(0716) 21184',
    adminLevel: 'kota',
    domicile: 'Kab. Bangka Barat',
  },
  {
    id: '10000000-0000-4000-8000-000000000005',
    email: 'dlh.bangkatengah@babelprov.go.id',
    name: 'DLH Kab. Bangka Tengah',
    phone: '(0718) 7362041',
    adminLevel: 'kota',
    domicile: 'Kab. Bangka Tengah',
  },
  {
    id: '10000000-0000-4000-8000-000000000006',
    email: 'dlh.bangkaselatan@babelprov.go.id',
    name: 'DLH Kab. Bangka Selatan',
    phone: '(0718) 422019',
    adminLevel: 'kota',
    domicile: 'Kab. Bangka Selatan',
  },
  {
    id: '10000000-0000-4000-8000-000000000007',
    email: 'dlh.belitung@babelprov.go.id',
    name: 'DLH Kab. Belitung',
    phone: '(0719) 21163',
    adminLevel: 'kota',
    domicile: 'Kab. Belitung',
  },
  {
    id: '10000000-0000-4000-8000-000000000008',
    email: 'dlh.belitungtimur@babelprov.go.id',
    name: 'DLH Kab. Belitung Timur',
    phone: '(0719) 910114',
    adminLevel: 'kota',
    domicile: 'Kab. Belitung Timur',
  },
];

export function findOfficialAccountByEmail(email?: string): OfficialDlhAccount | undefined {
  if (!email) return undefined;
  const clean = email.trim().toLowerCase();
  return OFFICIAL_DLH_ACCOUNTS.find((a) => a.email.toLowerCase() === clean);
}

/**
 * Ambil identitas akun admin yang sedang login secara real (untuk penyelenggara donasi, berita & RBAC).
 */
export function getCurrentAdminSession(): AdminSessionInfo {
  const defaultProv = OFFICIAL_DLH_ACCOUNTS[0];
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem('jgb_admin_session');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const matched = findOfficialAccountByEmail(parsed.email);
          const inferredLevel: AdminLevel =
            parsed.adminLevel ||
            parsed.admin_level ||
            matched?.adminLevel ||
            (String(parsed.email || '').includes('provinsi') ? 'provinsi' : 'kota');

          return {
            id: parsed.id || matched?.id || defaultProv.id,
            name: parsed.name || parsed.full_name || matched?.name || defaultProv.name,
            email: parsed.email || matched?.email || defaultProv.email,
            role: 'admin',
            adminLevel: inferredLevel,
            domicile: parsed.domicile || matched?.domicile || defaultProv.domicile,
          };
        }
      }
    } catch {
      // Ignore parse error
    }
  }
  return {
    id: defaultProv.id,
    name: defaultProv.name,
    email: defaultProv.email,
    role: 'admin',
    adminLevel: 'provinsi',
    domicile: defaultProv.domicile,
  };
}

export function isProvinceSuperAdmin(admin?: AdminSessionInfo): boolean {
  const current = admin || getCurrentAdminSession();
  return current.adminLevel === 'provinsi';
}

const PAID_DONATION_STATUSES = new Set(['completed', 'verified']);

/**
 * Status transaksi donasi yang dihitung sebagai dana masuk terverifikasi
 * ('completed' dari donasi langsung, 'verified' dari QRIS Midtrans).
 */
export function isPaidDonationStatus(status?: string | null): boolean {
  const normalized = (status ?? 'completed').trim().toLowerCase();
  return normalized === '' || PAID_DONATION_STATUSES.has(normalized);
}

/**
 * RBAC Donasi: DLH Provinsi bisa ubah/hapus semua; DLH Kab/Kota hanya bisa ubah/hapus milik akunnya sendiri.
 */
export function canManageCampaign(
  campaign: Pick<DonationCampaign, 'created_by' | 'organizer'>,
  admin?: AdminSessionInfo
): boolean {
  const current = admin || getCurrentAdminSession();
  if (current.adminLevel === 'provinsi') return true;
  if (campaign.created_by && current.id && campaign.created_by === current.id) {
    return true;
  }
  if (
    campaign.organizer &&
    campaign.organizer.trim().toLowerCase() === current.name.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

/**
 * RBAC Berita: DLH Provinsi bisa ubah/hapus semua; DLH Kab/Kota hanya bisa ubah/hapus milik akunnya sendiri.
 */
export function canManageArticle(
  article: Pick<NewsArticle, 'author_id' | 'author_name'>,
  admin?: AdminSessionInfo
): boolean {
  const current = admin || getCurrentAdminSession();
  if (current.adminLevel === 'provinsi') return true;
  if (article.author_id && current.id && article.author_id === current.id) {
    return true;
  }
  if (
    article.author_name &&
    article.author_name.trim().toLowerCase() === current.name.trim().toLowerCase()
  ) {
    return true;
  }
  return false;
}

export interface CampaignTimeState {
  isExpired: boolean;
  days: number;
  hours: number;
  minutes: number;
  shortLabel: string;
  detailLabel: string;
  endDate: Date;
}

/**
 * Hitung durasi tersisa donasi secara realtime dari `end_date` (fallback: `created_at + days_left hari`).
 */
export function getCampaignTimeState(
  campaign: Pick<DonationCampaign, 'end_date' | 'created_at' | 'days_left' | 'status'>,
  nowMs: number = Date.now()
): CampaignTimeState {
  const createdMs = campaign.created_at ? new Date(campaign.created_at).getTime() : nowMs;
  const fallbackDays = Math.max(1, Number(campaign.days_left ?? 30));
  const endMs = campaign.end_date
    ? new Date(campaign.end_date).getTime()
    : createdMs + fallbackDays * 24 * 60 * 60 * 1000;

  const endDate = new Date(endMs);
  const diffMs = endMs - nowMs;

  if (diffMs <= 0) {
    return {
      isExpired: true,
      days: 0,
      hours: 0,
      minutes: 0,
      shortLabel: 'Sesi Donasi Habis',
      detailLabel: `Berakhir pada ${endDate.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })} WIB`,
      endDate,
    };
  }

  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  let shortLabel = `${days} hari lagi`;
  if (days === 0 && hours > 0) {
    shortLabel = `${hours} jam ${minutes} mnt lagi`;
  } else if (days === 0 && hours === 0) {
    shortLabel = `${Math.max(1, minutes)} menit lagi`;
  }

  const detailLabel =
    days > 0
      ? `${days} hari ${hours} jam tersisa`
      : hours > 0
      ? `${hours} jam ${minutes} menit tersisa`
      : `${Math.max(1, minutes)} menit tersisa`;

  return {
    isExpired: false,
    days,
    hours,
    minutes,
    shortLabel,
    detailLabel,
    endDate,
  };
}
