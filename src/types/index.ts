export type CategoryKey = 
  | 'sampah'
  | 'limbah'
  | 'air'
  | 'udara'
  | 'hutan'
  | 'lahan'
  | 'ekosistem'
  | 'tambang'
  | 'drainase'
  | 'lainnya';

export type StatusKey = 'belum_ditangani' | 'sedang_ditangani' | 'sudah_ditangani';

export type RegionKey = 
  | 'Kota Pangkalpinang'
  | 'Kab. Bangka'
  | 'Kab. Bangka Barat'
  | 'Kab. Bangka Tengah'
  | 'Kab. Bangka Selatan'
  | 'Kab. Belitung'
  | 'Kab. Belitung Timur'
  | 'Pangkalpinang'
  | 'Bangka'
  | 'Bangka Barat'
  | 'Bangka Tengah'
  | 'Bangka Selatan'
  | 'Belitung'
  | 'Belitung Timur';

export type UserRole = 'admin' | 'citizen';
export type AdminLevel = 'provinsi' | 'kota';

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  admin_level?: AdminLevel;
  phone: string;
  domicile: RegionKey;
  avatar_url?: string;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface ReportStageLog {
  stage: number;
  title: string;
  status: 'selesai' | 'berlangsung' | 'menunggu';
  description?: string;
  date?: string;
  updated_at?: string;
}

export interface Report {
  id: string;
  report_code: string; // JGB-XXX-YYYY-XXXX
  title: string;
  description: string;
  category: CategoryKey;
  status: StatusKey;
  region: RegionKey;
  location: string;
  latitude: number;
  longitude: number;
  photo_url: string;
  after_photo_url?: string | null;
  after_photo_url_2?: string | null;
  current_stage?: number;
  stage_timeline?: ReportStageLog[];
  is_anonymous: boolean;
  user_id?: string | null;
  reporter_name: string;
  reporter_phone: string;
  reporter_email: string;
  admin_notes?: string | null;
  assigned_to?: string | null;
  assigned_admin_id?: string | null;
  disposition_note?: string | null;
  ai_analysis?: Record<string, any> | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface TransparencyLog {
  id: string;
  date: string;
  description: string;
  amount: number;
  proof_url?: string;
  proofUrl?: string;
  created_at?: string;
}

export interface DonationCampaign {
  id: string;
  title: string;
  description: string;
  target_amount: number;
  collected_amount: number;
  donor_count: number;
  days_left?: number;
  end_date?: string | null;
  status: 'active' | 'completed';
  category?: string;
  region: RegionKey;
  location: string;
  organizer?: string;
  latitude?: number;
  longitude?: number;
  cover_url: string;
  report_id?: string | null;
  created_by?: string | null;
  transparency_logs?: TransparencyLog[];
  created_at: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  slug?: string;
  content: string;
  category: string;
  status: 'draft' | 'published';
  cover_url: string;
  author_id?: string;
  author_name: string;
  views_count: number;
  published_at?: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type:
    | 'report_update'
    | 'new_report'
    | 'new_donation'
    | 'report_support'
    | 'news'
    | 'donasi'
    | 'report_disposition'
    | 'satellite_alert';
  target_role?: 'admin' | 'citizen' | 'all';
  user_id?: string | null;
  report_id?: string | null;
  campaign_id?: string | null;
  news_id?: string | null;
  metadata?: Record<string, any> | null;
  is_read: boolean;
  created_at: string;
}

export interface SatelliteAlert {
  id: string;
  external_key: string;
  source: 'nasa_firms' | 'nasa_eonet' | 'gfw_radd' | 'sentinel_ndvi';
  alert_type: 'hotspot' | 'deforestation' | 'vegetation_loss' | 'natural_event';
  title: string;
  description: string;
  region: string;
  zone_name?: string | null;
  zone_type?: string | null;
  latitude: number;
  longitude: number;
  confidence: 'low' | 'nominal' | 'high';
  frp_mw?: number | null;
  area_ha?: number | null;
  satellite_name: string;
  detected_at: string;
  status: 'active' | 'verified' | 'dismissed';
  metadata?: Record<string, any> | null;
  created_at: string;
}
