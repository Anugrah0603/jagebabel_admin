-- ==============================================================================
-- JAGEBABEL - DINAS LINGKUNGAN HIDUP PROVINSI KEPULAUAN BANGKA BELITUNG
-- SKEMA BASIS DATA SUPABASE TERSATUKAN (MOBILE APP & ADMIN WEB)
-- Projek ID: niyqeqfatjdgnbfepkzp
-- Anon Key: sb_publishable_Vc-ZnRPZUHBjjYsWn_s3wg_K8nwAb4v
-- DATA RESMI TERBARU 7 KABUPATEN/KOTA (SUMBER: DATA JAGEBABEL)
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. ENUM TYPES
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('admin', 'citizen');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE report_status AS ENUM ('belum_ditangani', 'sedang_ditangani', 'sudah_ditangani');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 3. PROFILES TABLE (Tersinkronisasi dengan auth.users Supabase)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'citizen',
    phone TEXT DEFAULT '',
    domicile TEXT DEFAULT 'Kota Pangkalpinang',
    avatar_url TEXT DEFAULT '',
    fcm_token TEXT DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS domicile TEXT DEFAULT 'Kota Pangkalpinang';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_phone ON public.profiles(phone);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);

-- 4. REPORTS TABLE (Laporan Pengaduan Kerusakan Lingkungan Warga)
CREATE TABLE IF NOT EXISTS public.reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    report_code TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'sampah',
    status TEXT NOT NULL DEFAULT 'belum_ditangani',
    region TEXT NOT NULL DEFAULT 'Kota Pangkalpinang',
    location TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    photo_url TEXT NOT NULL,
    after_photo_url TEXT,
    is_anonymous BOOLEAN NOT NULL DEFAULT false,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reporter_name TEXT NOT NULL DEFAULT 'Warga Babel',
    reporter_phone TEXT DEFAULT '',
    reporter_email TEXT DEFAULT '',
    admin_notes TEXT,
    assigned_to TEXT,
    is_archived BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS after_photo_url TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS after_photo_url_2 TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS current_stage INT DEFAULT 1;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS stage_timeline JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS admin_notes TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS assigned_to TEXT;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS is_archived BOOLEAN DEFAULT false;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS reporter_email TEXT DEFAULT '';
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS ai_analysis JSONB DEFAULT NULL;
ALTER TABLE public.reports ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());

CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_category ON public.reports(category);
CREATE INDEX IF NOT EXISTS idx_reports_region ON public.reports(region);
CREATE INDEX IF NOT EXISTS idx_reports_archived ON public.reports(is_archived);
CREATE INDEX IF NOT EXISTS idx_reports_created ON public.reports(created_at DESC);

-- 5. DONATION CAMPAIGNS TABLE
CREATE TABLE IF NOT EXISTS public.donation_campaigns (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    target_amount BIGINT NOT NULL DEFAULT 50000000,
    collected_amount BIGINT NOT NULL DEFAULT 0,
    donor_count INT NOT NULL DEFAULT 0,
    days_left INT NOT NULL DEFAULT 30,
    status TEXT NOT NULL DEFAULT 'active',
    category TEXT NOT NULL DEFAULT 'Mangrove',
    region TEXT NOT NULL DEFAULT 'Kota Pangkalpinang',
    location TEXT NOT NULL,
    organizer TEXT NOT NULL DEFAULT 'Dinas Lingkungan Hidup Babel',
    latitude DOUBLE PRECISION DEFAULT -2.1528,
    longitude DOUBLE PRECISION DEFAULT 106.1685,
    cover_url TEXT NOT NULL,
    report_id UUID REFERENCES public.reports(id) ON DELETE SET NULL,
    transparency_logs JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.donation_campaigns ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION DEFAULT -2.1528;
ALTER TABLE public.donation_campaigns ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION DEFAULT 106.1685;
ALTER TABLE public.donation_campaigns ADD COLUMN IF NOT EXISTS report_id UUID REFERENCES public.reports(id) ON DELETE SET NULL;
ALTER TABLE public.donation_campaigns ADD COLUMN IF NOT EXISTS transparency_logs JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.donation_campaigns ADD COLUMN IF NOT EXISTS days_left INT DEFAULT 30;
ALTER TABLE public.donation_campaigns ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'Mangrove';
ALTER TABLE public.donation_campaigns ADD COLUMN IF NOT EXISTS region TEXT DEFAULT 'Kota Pangkalpinang';
ALTER TABLE public.donation_campaigns ADD COLUMN IF NOT EXISTS organizer TEXT DEFAULT 'Dinas Lingkungan Hidup Babel';

-- 6. DONATIONS TABLE
CREATE TABLE IF NOT EXISTS public.donations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id TEXT NOT NULL REFERENCES public.donation_campaigns(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    donor_name TEXT NOT NULL,
    donor_phone TEXT DEFAULT '',
    amount BIGINT NOT NULL,
    payment_method TEXT NOT NULL DEFAULT 'QRIS',
    payment_status TEXT NOT NULL DEFAULT 'completed',
    is_anonymous BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_donations_campaign ON public.donations(campaign_id);

-- 7. NEWS ARTICLES TABLE
CREATE TABLE IF NOT EXISTS public.news_articles (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    slug TEXT,
    content TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Berita',
    status TEXT NOT NULL DEFAULT 'published',
    cover_url TEXT NOT NULL,
    author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    author_name TEXT NOT NULL DEFAULT 'Redaksi DLH Babel',
    views_count INT NOT NULL DEFAULT 0,
    published_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.news_articles ADD COLUMN IF NOT EXISTS slug TEXT;
ALTER TABLE public.news_articles ADD COLUMN IF NOT EXISTS author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.news_articles ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now());

-- 8. NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'report_update',
    report_id UUID REFERENCES public.reports(id) ON DELETE SET NULL,
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 9. TRIGGERS
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER 
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, role, phone, domicile, avatar_url, is_active)
    VALUES (
        new.id,
        new.email,
        COALESCE(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
        'citizen',
        COALESCE(new.raw_user_meta_data->>'phone', ''),
        COALESCE(new.raw_user_meta_data->>'domicile', 'Kota Pangkalpinang'),
        COALESCE(new.raw_user_meta_data->>'avatar_url', ''),
        true
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name;
    RETURN NEW;
EXCEPTION
    WHEN OTHERS THEN
        RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.handle_new_donation()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE public.donation_campaigns
    SET 
        collected_amount = collected_amount + NEW.amount,
        donor_count = donor_count + 1
    WHERE id = NEW.campaign_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_donation_created ON public.donations;
CREATE TRIGGER on_donation_created
    AFTER INSERT ON public.donations
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_donation();

-- 10. ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donation_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.donations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.news_articles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public profiles are viewable by everyone" ON public.profiles;
CREATE POLICY "Public profiles are viewable by everyone" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users and admins can update profile" ON public.profiles;
CREATE POLICY "Users and admins can update profile" ON public.profiles FOR UPDATE USING (
    auth.uid() = id OR 
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Public reports are viewable by everyone" ON public.reports;
CREATE POLICY "Public reports are viewable by everyone" ON public.reports FOR SELECT USING (
    is_archived = false OR 
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Anyone authenticated or anonymous can submit reports" ON public.reports;
CREATE POLICY "Anyone authenticated or anonymous can submit reports" ON public.reports FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Admin or reporter can update report" ON public.reports;
CREATE POLICY "Admin or reporter can update report" ON public.reports FOR UPDATE USING (
    auth.uid() = user_id OR 
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Anyone can delete reports" ON public.reports;
DROP POLICY IF EXISTS "Only admins can delete reports" ON public.reports;
CREATE POLICY "Only admins can delete reports" ON public.reports FOR DELETE USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Public campaigns viewable by everyone" ON public.donation_campaigns;
CREATE POLICY "Public campaigns viewable by everyone" ON public.donation_campaigns FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage campaigns" ON public.donation_campaigns;
CREATE POLICY "Admins can manage campaigns" ON public.donation_campaigns FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Public can view donations" ON public.donations;
CREATE POLICY "Public can view donations" ON public.donations FOR SELECT USING (true);

DROP POLICY IF EXISTS "Anyone can donate" ON public.donations;
CREATE POLICY "Anyone can donate" ON public.donations FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Public can view news" ON public.news_articles;
CREATE POLICY "Public can view news" ON public.news_articles FOR SELECT USING (
    status = 'published' OR 
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Admins can manage news" ON public.news_articles;
CREATE POLICY "Admins can manage news" ON public.news_articles FOR ALL USING (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

DROP POLICY IF EXISTS "Users can manage own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Public can view notifications" ON public.notifications;
DROP POLICY IF EXISTS "Public can insert notifications" ON public.notifications;
DROP POLICY IF EXISTS "Public can update notifications" ON public.notifications;
CREATE POLICY "Users and admins can view notifications" ON public.notifications FOR SELECT USING (
    user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);
CREATE POLICY "Anyone can insert notifications" ON public.notifications FOR INSERT WITH CHECK (true);
CREATE POLICY "Users can update own notifications" ON public.notifications FOR UPDATE USING (
    user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
);

-- Realtime Publication for live updates
DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- 11. STORAGE BUCKETS SETUP
INSERT INTO storage.buckets (id, name, public) 
VALUES 
    ('report-photos', 'report-photos', true),
    ('avatars', 'avatars', true),
    ('news-covers', 'news-covers', true),
    ('campaign-covers', 'campaign-covers', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public Access for Storage" ON storage.objects;
CREATE POLICY "Public Access for Storage" ON storage.objects
    FOR SELECT USING (bucket_id IN ('report-photos', 'avatars', 'news-covers', 'campaign-covers'));

DROP POLICY IF EXISTS "Allow Upload to Storage" ON storage.objects;
CREATE POLICY "Allow Upload to Storage" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id IN ('report-photos', 'avatars', 'news-covers', 'campaign-covers'));

DROP POLICY IF EXISTS "Allow Update Storage" ON storage.objects;
CREATE POLICY "Allow Update Storage" ON storage.objects
    FOR UPDATE USING (bucket_id IN ('report-photos', 'avatars', 'news-covers', 'campaign-covers'));

-- 12. PEMBERSIHAN DATA LAMA (HAPUS LAPORAN DUPLIKAT / LAMA)
DELETE FROM public.reports;

-- 13. SEED 7 DATA RESMI LENGKAP DARI FOLDER "DATA JAGEBABEL"
INSERT INTO public.reports (
    id, report_code, title, description, category, status, current_stage, region, location, latitude, longitude, photo_url, after_photo_url, after_photo_url_2, is_anonymous, reporter_name, reporter_phone, admin_notes, assigned_to
) VALUES
(
    'a1b2c3d4-0001-4000-8000-000000000001',
    'JGB-PGK-2611-0042',
    'Penumpukan Sampah Plastik dan Limbah Anorganik di Garis Pasang Pantai Pasir Padi',
    'Sampah botol plastik kemasan dan limbah sisa pengunjung menumpuk di sepanjang bibir pantai 50 meter terbawa ombak pasang. Berpotensi merusak ekosistem pesisir.',
    'sampah',
    'sudah_ditangani',
    8,
    'Kota Pangkalpinang',
    'Kawasan Wisata Pesisir Pantai Pasir Padi, Kelurahan Temberan, Kecamatan Bukit Intan, Kota Pangkalpinang',
    -2.152840,
    106.168520,
    '/assets/reports/pangkalpinang_laporan_1.jpg',
    '/assets/reports/pangkalpinang_after_1.jpg',
    '/assets/reports/pangkalpinang_after_2.jpg',
    false,
    'Rian Ardiansyah',
    '0812-7890-4421',
    'Pembersihan massal oleh 12 personil Pasukan Kuning DLH Pangkalpinang tuntas. Terpasang 2 unit bak sampah pilah 3R.',
    'Satgas Kebersihan DLH Pangkalpinang'
),
(
    'a1b2c3d4-0002-4000-8000-000000000002',
    'JGB-BGK-2611-0018',
    'Penyumbatan Parit Drainase Primer dan Pendangkalan Lumpur di Kawasan Pasar Bawah Sungailiat',
    'Saluran drainase perkotaan tersumbat endapan lumpur tebal dan sampah plastik domestik, air meluap ke badan jalan ruko pasar.',
    'drainase',
    'sedang_ditangani',
    6,
    'Kab. Bangka',
    'Jl. Muhidin No. 42, Kelurahan Sungailiat, Kecamatan Sungailiat, Kabupaten Bangka',
    -1.862410,
    106.115890,
    '/assets/reports/bangka_laporan_1.jpg',
    null,
    null,
    false,
    'Hendra Gunawan',
    '0813-7744-9922',
    'Pengerukan sedimen lumpur dengan alat berat mini excavator PC50 sedang berjalan (progres 65%).',
    'Bidang SDA Dinas PUPR Kab. Bangka & UPT Pasar'
),
(
    'a1b2c3d4-0003-4000-8000-000000000003',
    'JGB-BGB-2611-0009',
    'Lubang Kolong Bekas Tambang Timah Terbengkalai Rawan Longsor di Pinggiran Muntok',
    'Kolong galian tambang terbuka berkedalaman 10 meter dengan tebing pasir curam terjal tanpa pagar pengaman dekat pekarangan rumah warga.',
    'tambang',
    'belum_ditangani',
    2,
    'Kab. Bangka Barat',
    'Kawasan Perbukitan Menumbing Sisi Barat Daya, Kelurahan Sungai Daeng, Kecamatan Muntok, Kabupaten Bangka Barat',
    -1.884230,
    105.412310,
    '/assets/reports/bangka_barat_laporan_1.jpg',
    null,
    null,
    false,
    'Anugrah Saputra',
    '0821-9988-7711',
    'Menunggu jadwal inspeksi gabungan Inspektur Tambang Cabdin ESDM Bangka Barat, BPBD, dan Satpol PP.',
    'Inspektur Tambang Cabdin ESDM Bangka Barat'
),
(
    'a1b2c3d4-0004-4000-8000-000000000004',
    'JGB-BGS-2611-0004',
    'Pembuangan Saluran Limbah Cair Tambak Udang Tanpa Instalasi IPAL ke Pesisir Pantai Nek Aji Toboali',
    'Pipa buangan air tambak udang mengeluarkan air berbusa pekat dan berbau amonia menyengat langsung ke garis laut pesisir.',
    'limbah',
    'sudah_ditangani',
    8,
    'Kab. Bangka Selatan',
    'Kawasan Pesisir Pantai Nek Aji, Kelurahan Tanjung Ketapang, Kecamatan Toboali, Kabupaten Bangka Selatan',
    -3.012540,
    106.452210,
    '/assets/reports/bangka_selatan_laporan_1.jpg',
    '/assets/reports/bangka_selatan_after_1.jpg',
    null,
    true,
    'Siti Nurhaliza (Anonim)',
    '0877-3344-5566',
    'Pipa pembuangan liar telah dipotong dan disemen permanen. Pengelola diwajibkan bangun IPAL 3 kolam.',
    'PPLH Dinas Lingkungan Hidup Kab. Bangka Selatan'
),
(
    'a1b2c3d4-0005-4000-8000-000000000005',
    'JGB-BGT-2611-0029',
    'Pencemaran dan Sedimentasi Keruh Sungai Kurau Akibat Buangan Tailing Tambang Inkonvensional',
    'Air aliran Sungai Kurau berubah keruh cokelat pekat kekuningan akibat pembuangan tailing ponton tambang apung tanpa izin.',
    'air',
    'sedang_ditangani',
    6,
    'Kab. Bangka Tengah',
    'Aliran Hulu Sungai Kurau, Desa Kurau Barat, Kecamatan Koba, Kabupaten Bangka Tengah',
    -2.352120,
    106.214430,
    '/assets/reports/bangka_tengah_laporan_1.jpg',
    null,
    null,
    true,
    'Warga Kurau (Anonim)',
    '0813-8822-1100',
    'Penyitaan 3 unit ponton TI ilegal oleh tim gabungan DLH, Satpol PP, dan Polairud. Pengambilan sampel uji lab kualitas air.',
    'Tim Gakkum Lingkungan DLH Bangka Tengah'
),
(
    'a1b2c3d4-0006-4000-8000-000000000006',
    'JGB-BLG-2611-0015',
    'Pembabatan Liar Hutan Mangrove dan Perusakan Zona Sempadan Pantai Tanjung Pendam',
    'Penebangan vegetasi mangrove di sempadan pasang surut pantai pariwisata Belitung mencapai luas 1.850 meter persegi.',
    'ekosistem',
    'sudah_ditangani',
    8,
    'Kab. Belitung',
    'Kawasan Pesisir Barat Pantai Tanjung Pendam, Kelurahan Tanjung Pendam, Kecamatan Tanjung Pandan, Kabupaten Belitung',
    -2.738820,
    107.632240,
    '/assets/reports/belitung_laporan_1.jpg',
    '/assets/reports/belitung_after_1.jpg',
    '/assets/reports/belitung_after_2.jpg',
    false,
    'Surya Pratama',
    '0819-2233-4455',
    'Perambahan dihentikan, alat gergaji mesin disita. Penanaman 2.500 bibit mangrove Rhizophora bersama komunitas dan DLH.',
    'KPHL Belitung & DLH Kab. Belitung'
),
(
    'a1b2c3d4-0007-4000-8000-000000000007',
    'JGB-BLT-2611-0015',
    'Perambahan dan Pembakaran Lahan Semak Belukar Liar di Kawasan Hutan Lindung Gunung Duren Manggar',
    'Lahan semak belukar seluas 1,4 Hektar terbakar hangus menyisakan batang abu dan asap sisa pembakaran terarah di kaki bukit hutan lindung.',
    'hutan',
    'belum_ditangani',
    1,
    'Kab. Belitung Timur',
    'Kaki Kawasan Hutan Lindung Gunung Duren, Desa Padang, Kecamatan Manggar, Kabupaten Belitung Timur',
    -2.885610,
    108.281450,
    '/assets/reports/belitung_timur_laporan_1.jpg',
    null,
    null,
    false,
    'Bambang Susilo',
    '0852-6711-3099',
    'Terkonfirmasi hotspot satelit. Koordinasi darurat ke BPBD Belitung Timur, KPHL Belantu Mendanau, dan Manggala Agni.',
    'Regu Manggala Agni Daops Belitung & BPBD Belitung Timur'
)
ON CONFLICT (report_code) DO UPDATE SET
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    status = EXCLUDED.status,
    current_stage = EXCLUDED.current_stage,
    region = EXCLUDED.region,
    location = EXCLUDED.location,
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude,
    photo_url = EXCLUDED.photo_url,
    after_photo_url = EXCLUDED.after_photo_url,
    after_photo_url_2 = EXCLUDED.after_photo_url_2,
    admin_notes = EXCLUDED.admin_notes,
    assigned_to = EXCLUDED.assigned_to;

-- 14. SEED DATA CAMPAIGNS
INSERT INTO public.donation_campaigns (
    id, title, description, target_amount, collected_amount, donor_count, days_left, status, category, region, location, organizer, latitude, longitude, cover_url, transparency_logs
) VALUES
(
    'mangrove-pasir-padi',
    'Rehabilitasi Mangrove Pasir Padi',
    'Penanaman 5.000 bibit mangrove di sepanjang garis pantai Pasir Padi untuk menahan abrasi dan memulihkan ekosistem pesisir.',
    50000000, 29000000, 214, 21, 'active', 'Mangrove', 'Kota Pangkalpinang',
    'Bukit Intan, Pangkalpinang', 'JageBabel Pangkalpinang', -2.1528, 106.1685,
    '/assets/reports/pangkalpinang_after_1.jpg',
    '[{"id":"t-1","date":"10 Nov 2026","description":"Pembelian 2.000 bibit mangrove","amount":10000000,"proofUrl":"/assets/reports/pangkalpinang_after_1.jpg"}]'::jsonb
),
(
    'kolong-kacang-pedang',
    'Normalisasi & Fitoremediasi Kolong Kacang Pedang',
    'Revitalisasi kolong bekas tambang timah bersejarah di pusat Kota Pangkalpinang melalui pembersihan eceng gondok liar.',
    50000000, 34200000, 218, 15, 'active', 'Tambang', 'Kota Pangkalpinang',
    'Kacang Pedang, Gerunggang, Kota Pangkalpinang', 'DLH Kota Pangkalpinang', -2.1280, 106.1050,
    '/assets/reports/bangka_barat_laporan_1.jpg',
    '[{"id":"t-3","date":"15 Nov 2026","description":"Sewa alat pengerukan lumpur","amount":18000000,"proofUrl":"/assets/reports/bangka_barat_laporan_1.jpg"}]'::jsonb
)
ON CONFLICT (id) DO UPDATE SET
    latitude = EXCLUDED.latitude,
    longitude = EXCLUDED.longitude,
    transparency_logs = EXCLUDED.transparency_logs,
    organizer = EXCLUDED.organizer;

-- 15. KONFIRMASI AKUN ADMINISTRATOR SUPABASE AUTH
-- Menyetujui konfirmasi email agar login password Supabase Auth langsung aktif tanpa menunggu klik verifikasi email.
UPDATE auth.users 
SET email_confirmed_at = COALESCE(email_confirmed_at, now()) 
WHERE email = 'admin.dlh@babelprov.go.id';

-- Memastikan role di tabel profiles adalah 'admin'
UPDATE public.profiles 
SET role = 'admin' 
WHERE email = 'admin.dlh@babelprov.go.id';

