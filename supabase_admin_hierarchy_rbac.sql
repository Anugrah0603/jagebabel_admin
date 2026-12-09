-- ==============================================================================
-- JAGEBABEL - HIERARKI 8 AKUN ADMIN DLH (1 PROVINSI + 7 KAB/KOTA) & DISPOSISI RBAC
-- PERHATIAN: Script ini menghapus semua akun admin lama (role = 'admin') lalu membuat
-- 8 akun DLH resmi baru (password awal: DlhBabel2026!). Akun warga (citizen) TIDAK tersentuh.
-- Jalankan di Supabase SQL Editor projek niyqeqfatjdgnbfepkzp.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Tambah kolom hierarki admin, disposisi laporan, & kepemilikan konten (idempotent)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS admin_level TEXT DEFAULT 'kota';

ALTER TABLE public.reports
    ADD COLUMN IF NOT EXISTS assigned_admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS disposition_note TEXT;

ALTER TABLE public.donation_campaigns
    ADD COLUMN IF NOT EXISTS end_date TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.news_articles
    ADD COLUMN IF NOT EXISTS author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_reports_assigned_admin ON public.reports(assigned_admin_id);

-- 2. Hapus semua akun admin lama (hanya role = 'admin', akun citizen aman)
DELETE FROM auth.users
WHERE id IN (SELECT id FROM public.profiles WHERE role = 'admin')
   OR email IN (
     'admin.dlh@babelprov.go.id',
     'dlh.provinsi@babelprov.go.id',
     'dlh.pangkalpinang@babelprov.go.id',
     'dlh.bangka@babelprov.go.id',
     'dlh.bangkabarat@babelprov.go.id',
     'dlh.bangkatengah@babelprov.go.id',
     'dlh.bangkaselatan@babelprov.go.id',
     'dlh.belitung@babelprov.go.id',
     'dlh.belitungtimur@babelprov.go.id'
   );

DELETE FROM public.profiles WHERE role = 'admin';

-- 3. Fungsi pembantu untuk membuat akun admin di auth.users + auth.identities + public.profiles
CREATE OR REPLACE FUNCTION public._seed_dlh_admin(
    p_id UUID,
    p_email TEXT,
    p_password TEXT,
    p_full_name TEXT,
    p_domicile TEXT,
    p_phone TEXT,
    p_admin_level TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_encrypted_pw TEXT := crypt(p_password, gen_salt('bf'));
BEGIN
    INSERT INTO auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, confirmation_token, recovery_token,
        email_change_token_new, email_change
    ) VALUES (
        '00000000-0000-0000-0000-000000000000',
        p_id,
        'authenticated',
        'authenticated',
        p_email,
        v_encrypted_pw,
        now(),
        jsonb_build_object('provider', 'email', 'providers', ARRAY['email']),
        jsonb_build_object('full_name', p_full_name, 'domicile', p_domicile, 'phone', p_phone, 'role', 'admin', 'admin_level', p_admin_level),
        now(),
        now(),
        '', '', '', ''
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        encrypted_password = EXCLUDED.encrypted_password,
        email_confirmed_at = now(),
        raw_user_meta_data = EXCLUDED.raw_user_meta_data,
        updated_at = now();

    INSERT INTO auth.identities (
        id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
    ) VALUES (
        gen_random_uuid(),
        p_id,
        p_id::text,
        jsonb_build_object('sub', p_id::text, 'email', p_email),
        'email',
        now(),
        now(),
        now()
    )
    ON CONFLICT DO NOTHING;

    INSERT INTO public.profiles (id, email, full_name, role, admin_level, domicile, phone, is_active)
    VALUES (p_id, p_email, p_full_name, 'admin', p_admin_level, p_domicile, p_phone, true)
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        role = 'admin',
        admin_level = EXCLUDED.admin_level,
        domicile = EXCLUDED.domicile,
        phone = EXCLUDED.phone,
        is_active = true,
        updated_at = now();
END;
$$;

-- 4. Buat 1 Akun DLH Provinsi (Super Admin) + 7 Akun DLH Kabupaten/Kota beserta Nomor Telepon Operasional
-- Password awal semua akun: DlhBabel2026!
SELECT public._seed_dlh_admin(
    '10000000-0000-4000-8000-000000000001'::uuid,
    'dlh.provinsi@babelprov.go.id',
    'DlhBabel2026!',
    'DLH Provinsi Kepulauan Bangka Belitung',
    'Kota Pangkalpinang',
    '(0717) 439526',
    'provinsi'
);

SELECT public._seed_dlh_admin(
    '10000000-0000-4000-8000-000000000002'::uuid,
    'dlh.pangkalpinang@babelprov.go.id',
    'DlhBabel2026!',
    'DLH Kota Pangkalpinang',
    'Kota Pangkalpinang',
    '(0717) 422148',
    'kota'
);

SELECT public._seed_dlh_admin(
    '10000000-0000-4000-8000-000000000003'::uuid,
    'dlh.bangka@babelprov.go.id',
    'DlhBabel2026!',
    'DLH Kab. Bangka',
    'Kab. Bangka',
    '(0717) 92415',
    'kota'
);

SELECT public._seed_dlh_admin(
    '10000000-0000-4000-8000-000000000004'::uuid,
    'dlh.bangkabarat@babelprov.go.id',
    'DlhBabel2026!',
    'DLH Kab. Bangka Barat',
    'Kab. Bangka Barat',
    '(0716) 21184',
    'kota'
);

SELECT public._seed_dlh_admin(
    '10000000-0000-4000-8000-000000000005'::uuid,
    'dlh.bangkatengah@babelprov.go.id',
    'DlhBabel2026!',
    'DLH Kab. Bangka Tengah',
    'Kab. Bangka Tengah',
    '(0718) 7362041',
    'kota'
);

SELECT public._seed_dlh_admin(
    '10000000-0000-4000-8000-000000000006'::uuid,
    'dlh.bangkaselatan@babelprov.go.id',
    'DlhBabel2026!',
    'DLH Kab. Bangka Selatan',
    'Kab. Bangka Selatan',
    '(0718) 422019',
    'kota'
);

SELECT public._seed_dlh_admin(
    '10000000-0000-4000-8000-000000000007'::uuid,
    'dlh.belitung@babelprov.go.id',
    'DlhBabel2026!',
    'DLH Kab. Belitung',
    'Kab. Belitung',
    '(0719) 21163',
    'kota'
);

SELECT public._seed_dlh_admin(
    '10000000-0000-4000-8000-000000000008'::uuid,
    'dlh.belitungtimur@babelprov.go.id',
    'DlhBabel2026!',
    'DLH Kab. Belitung Timur',
    'Kab. Belitung Timur',
    '(0719) 910114',
    'kota'
);

DROP FUNCTION IF EXISTS public._seed_dlh_admin(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);

-- 5. RLS RBAC KETAT: DLH Provinsi akses penuh; DLH Kota hanya bisa ubah/hapus donasi & berita miliknya sendiri
DROP POLICY IF EXISTS "Admins can manage campaigns" ON public.donation_campaigns;
DROP POLICY IF EXISTS "Admins can insert campaigns" ON public.donation_campaigns;
DROP POLICY IF EXISTS "Admins can update own or province campaigns" ON public.donation_campaigns;
DROP POLICY IF EXISTS "Admins can delete own or province campaigns" ON public.donation_campaigns;

CREATE POLICY "Admins can insert campaigns" ON public.donation_campaigns
    FOR INSERT WITH CHECK (
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
    );

CREATE POLICY "Admins can update own or province campaigns" ON public.donation_campaigns
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND p.role = 'admin'
              AND (p.admin_level = 'provinsi' OR donation_campaigns.created_by = p.id OR donation_campaigns.organizer = p.full_name)
        )
    );

CREATE POLICY "Admins can delete own or province campaigns" ON public.donation_campaigns
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND p.role = 'admin'
              AND (p.admin_level = 'provinsi' OR donation_campaigns.created_by = p.id OR donation_campaigns.organizer = p.full_name)
        )
    );

DROP POLICY IF EXISTS "Admins can manage news" ON public.news_articles;
DROP POLICY IF EXISTS "Admins can insert news" ON public.news_articles;
DROP POLICY IF EXISTS "Admins can update own or province news" ON public.news_articles;
DROP POLICY IF EXISTS "Admins can delete own or province news" ON public.news_articles;

CREATE POLICY "Admins can insert news" ON public.news_articles
    FOR INSERT WITH CHECK (
        EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
    );

CREATE POLICY "Admins can update own or province news" ON public.news_articles
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND p.role = 'admin'
              AND (p.admin_level = 'provinsi' OR news_articles.author_id = p.id OR news_articles.author_name = p.full_name)
        )
    );

CREATE POLICY "Admins can delete own or province news" ON public.news_articles
    FOR DELETE USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND p.role = 'admin'
              AND (p.admin_level = 'provinsi' OR news_articles.author_id = p.id OR news_articles.author_name = p.full_name)
        )
    );
