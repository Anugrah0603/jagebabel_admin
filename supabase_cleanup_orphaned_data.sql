-- ==============================================================================
-- JAGEBABEL - PEMBERSIHAN DATA YATIM (AKUN TERHAPUS / TIDAK TERDATA) & CASCADE
-- PERHATIAN: Script ini menghapus permanen laporan, donasi, kampanye, berita,
-- dan notifikasi yang pemilik/pembuatnya sudah tidak ada di tabel public.profiles.
-- Jalankan di Supabase SQL Editor projek niyqeqfatjdgnbfepkzp.
-- ==============================================================================

BEGIN;

-- 1. Hapus transaksi donasi dari akun yang tidak ada / sudah dihapus
DELETE FROM public.donations
WHERE user_id IS NULL
   OR user_id NOT IN (SELECT id FROM public.profiles);

-- 2. Hapus laporan dari akun yang tidak ada / sudah dihapus
DELETE FROM public.reports
WHERE user_id IS NULL
   OR user_id NOT IN (SELECT id FROM public.profiles);

-- 3. Hapus program donasi yang pembuat/penyelenggaranya bukan akun admin aktif di profiles
DELETE FROM public.donation_campaigns
WHERE (created_by IS NOT NULL AND created_by NOT IN (SELECT id FROM public.profiles WHERE role = 'admin'))
   OR (created_by IS NULL AND organizer NOT IN (SELECT full_name FROM public.profiles WHERE role = 'admin'));

-- 4. Hapus berita yang penulisnya bukan akun admin aktif di profiles
DELETE FROM public.news_articles
WHERE (author_id IS NOT NULL AND author_id NOT IN (SELECT id FROM public.profiles WHERE role = 'admin'))
   OR (author_id IS NULL AND author_name NOT IN (SELECT full_name FROM public.profiles WHERE role = 'admin'));

-- 5. Hapus transaksi donasi yang kampanyenya ikut terhapus
DELETE FROM public.donations
WHERE campaign_id NOT IN (SELECT id FROM public.donation_campaigns);

-- 6. Hapus notifikasi milik user/laporan/donasi/berita yang sudah tidak ada
-- (Broadcast aktif dengan user_id IS NULL yang target kontennya masih ada tetap dipertahankan)
DELETE FROM public.notifications
WHERE (user_id IS NOT NULL AND user_id NOT IN (SELECT id FROM public.profiles))
   OR (report_id IS NOT NULL AND report_id NOT IN (SELECT id FROM public.reports))
   OR (campaign_id IS NOT NULL AND campaign_id NOT IN (SELECT id FROM public.donation_campaigns))
   OR (news_id IS NOT NULL AND news_id NOT IN (SELECT id FROM public.news_articles));

-- 7. Rekonsiliasi ulang total dana & jumlah donatur 1:1 dengan transaksi donasi tersisa
UPDATE public.donation_campaigns c
SET
    collected_amount = COALESCE((
        SELECT SUM(d.amount)
        FROM public.donations d
        WHERE d.campaign_id = c.id
          AND COALESCE(d.payment_status, 'completed') = 'completed'
    ), 0),
    donor_count = COALESCE((
        SELECT COUNT(*)
        FROM public.donations d
        WHERE d.campaign_id = c.id
          AND COALESCE(d.payment_status, 'completed') = 'completed'
    ), 0);

-- 8. Ubah Foreign Key menjadi ON DELETE CASCADE agar ke depan saat akun dihapus,
-- seluruh laporan, donasi, kampanye, dan berita miliknya otomatis ikut terhapus bersih
ALTER TABLE public.reports
    DROP CONSTRAINT IF EXISTS reports_user_id_fkey,
    ADD CONSTRAINT reports_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.donations
    DROP CONSTRAINT IF EXISTS donations_user_id_fkey,
    ADD CONSTRAINT donations_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.donation_campaigns
    DROP CONSTRAINT IF EXISTS donation_campaigns_created_by_fkey,
    ADD CONSTRAINT donation_campaigns_created_by_fkey
        FOREIGN KEY (created_by) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.news_articles
    DROP CONSTRAINT IF EXISTS news_articles_author_id_fkey,
    ADD CONSTRAINT news_articles_author_id_fkey
        FOREIGN KEY (author_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

COMMIT;
