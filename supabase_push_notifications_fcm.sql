-- ==============================================================================
-- JAGEBABEL - UNIFIED FCM REALTIME & BACKGROUND PUSH NOTIFICATION MIGRATION
-- Arsitektur FCM (Mobile Android/iOS + Web Admin Service Worker)
-- Aman dijalankan ulang (idempotent) di Supabase SQL Editor.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pg_net";

-- 1. TABEL MULTI-DEVICE PUSH TOKENS (Per User & Per Device, Anti Kebocoran Lintas Akun)
CREATE TABLE IF NOT EXISTS public.user_push_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    platform TEXT NOT NULL DEFAULT 'android', -- 'android' | 'ios' | 'web'
    role TEXT NOT NULL DEFAULT 'citizen',     -- 'citizen' | 'admin'
    device_label TEXT DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user_active
    ON public.user_push_tokens(user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_user_push_tokens_role_active
    ON public.user_push_tokens(role, is_active);

ALTER TABLE public.user_push_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own push tokens" ON public.user_push_tokens;
CREATE POLICY "Users can view own push tokens" ON public.user_push_tokens
    FOR SELECT USING (
        auth.uid() = user_id
        OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
    );

DROP POLICY IF EXISTS "Users can manage own push tokens" ON public.user_push_tokens;
CREATE POLICY "Users can manage own push tokens" ON public.user_push_tokens
    FOR ALL USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 2. ATOMIC RPC: REGISTER & UNREGISTER DEVICE TOKEN (Mencegah Token Nyangkut di Akun Lama)
CREATE OR REPLACE FUNCTION public.register_push_token(
    p_user_id UUID,
    p_token TEXT,
    p_platform TEXT DEFAULT 'android',
    p_role TEXT DEFAULT 'citizen',
    p_device_label TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_token TEXT := btrim(COALESCE(p_token, ''));
BEGIN
    IF p_user_id IS NULL OR v_clean_token = '' THEN
        RETURN jsonb_build_object('ok', false, 'error', 'invalid_params');
    END IF;

    -- Pastikan token ini tidak lagi terikat ke profil user lain
    UPDATE public.profiles
    SET fcm_token = ''
    WHERE fcm_token = v_clean_token AND id <> p_user_id;

    -- Sinkronkan juga ke kolom profiles.fcm_token untuk kompatibilitas backward
    UPDATE public.profiles
    SET fcm_token = v_clean_token,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_user_id;

    -- Upsert ke tabel multi-device; jika token sudah ada di akun lama, pindahkan ke akun baru
    INSERT INTO public.user_push_tokens (user_id, token, platform, role, device_label, is_active, updated_at)
    VALUES (
        p_user_id,
        v_clean_token,
        COALESCE(NULLIF(btrim(p_platform), ''), 'android'),
        COALESCE(NULLIF(btrim(p_role), ''), 'citizen'),
        COALESCE(p_device_label, ''),
        true,
        timezone('utc'::text, now())
    )
    ON CONFLICT (token) DO UPDATE SET
        user_id = EXCLUDED.user_id,
        platform = EXCLUDED.platform,
        role = EXCLUDED.role,
        device_label = EXCLUDED.device_label,
        is_active = true,
        updated_at = timezone('utc'::text, now());

    RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.unregister_push_token(
    p_user_id UUID,
    p_token TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean_token TEXT := btrim(COALESCE(p_token, ''));
BEGIN
    IF v_clean_token <> '' THEN
        UPDATE public.user_push_tokens
        SET is_active = false,
            updated_at = timezone('utc'::text, now())
        WHERE token = v_clean_token
          AND (p_user_id IS NULL OR user_id = p_user_id);

        UPDATE public.profiles
        SET fcm_token = ''
        WHERE fcm_token = v_clean_token
          AND (p_user_id IS NULL OR id = p_user_id);
    ELSIF p_user_id IS NOT NULL THEN
        UPDATE public.user_push_tokens
        SET is_active = false,
            updated_at = timezone('utc'::text, now())
        WHERE user_id = p_user_id;

        UPDATE public.profiles
        SET fcm_token = ''
        WHERE id = p_user_id;
    END IF;

    RETURN jsonb_build_object('ok', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.register_push_token(UUID, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.unregister_push_token(UUID, TEXT) TO anon, authenticated;

-- 3. PEMBARUAN TRIGGER NOTIFIKASI DENGAN COPY RINGKAS, BERSIH & MUDAH DIBACA
CREATE OR REPLACE FUNCTION public.notify_admin_on_new_report()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_short_title TEXT := left(COALESCE(NEW.title, 'Laporan Lingkungan'), 52);
    v_region TEXT := COALESCE(NEW.region, 'Bangka Belitung');
BEGIN
    INSERT INTO public.notifications (user_id, target_role, type, title, message, report_id, metadata)
    VALUES (
        NULL,
        'admin',
        'new_report',
        'Laporan Baru #' || NEW.report_code,
        v_short_title || ' · ' || v_region,
        NEW.id,
        jsonb_build_object('report_code', NEW.report_code, 'category', NEW.category, 'region', v_region)
    );
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_donation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_camp_title TEXT;
    v_camp_region TEXT;
    v_donor TEXT := COALESCE(NULLIF(btrim(NEW.donor_name), ''), 'Warga Babel');
BEGIN
    UPDATE public.donation_campaigns
    SET
        collected_amount = collected_amount + NEW.amount,
        donor_count = donor_count + 1
    WHERE id = NEW.campaign_id
    RETURNING title, region INTO v_camp_title, v_camp_region;

    INSERT INTO public.notifications (user_id, target_role, type, title, message, campaign_id, metadata)
    VALUES (
        NULL,
        'admin',
        'new_donation',
        'Donasi Rp ' || to_char(NEW.amount, 'FM999,999,999'),
        v_donor || ' · ' || left(COALESCE(v_camp_title, 'Program Donasi'), 48),
        NEW.campaign_id,
        jsonb_build_object(
            'amount', NEW.amount,
            'donor_name', v_donor,
            'campaign_id', NEW.campaign_id,
            'region', COALESCE(v_camp_region, '')
        )
    );

    -- Kirim notifikasi terima kasih khusus ke akun donatur jika login
    IF NEW.user_id IS NOT NULL THEN
        INSERT INTO public.notifications (user_id, target_role, type, title, message, campaign_id, metadata)
        VALUES (
            NEW.user_id,
            'citizen',
            'donasi',
            'Donasi Rp ' || to_char(NEW.amount, 'FM999,999,999') || ' Diterima',
            'Terima kasih mendukung ' || left(COALESCE(v_camp_title, 'restorasi Babel'), 52) || '.',
            NEW.campaign_id,
            jsonb_build_object('amount', NEW.amount, 'campaign_id', NEW.campaign_id)
        );
    END IF;

    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_citizens_on_new_campaign()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.status = 'active' THEN
        INSERT INTO public.notifications (user_id, target_role, type, title, message, campaign_id, report_id, metadata)
        VALUES (
            NULL,
            'citizen',
            'donasi',
            'Donasi Baru: ' || left(NEW.title, 34),
            COALESCE(NEW.region, NEW.location) || ' · Target Rp ' || to_char(NEW.target_amount, 'FM999,999,999'),
            NEW.id,
            NEW.report_id,
            jsonb_build_object('campaign_id', NEW.id, 'region', NEW.region, 'location', NEW.location)
        );
    END IF;
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_citizens_on_news_published()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NEW.status = 'published' AND (TG_OP = 'INSERT' OR COALESCE(OLD.status, '') <> 'published') THEN
        INSERT INTO public.notifications (user_id, target_role, type, title, message, news_id, metadata)
        VALUES (
            NULL,
            'citizen',
            'news',
            left(NEW.title, 44),
            COALESCE(NEW.category, 'Warta') || ' · ' || COALESCE(NEW.author_name, 'DLH Babel'),
            NEW.id,
            jsonb_build_object('news_id', NEW.id, 'category', NEW.category)
        );
    END IF;
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
END;
$$;

-- 4. AUTO-DISPATCH PUSH EDGE FUNCTION INSTAN (ZERO DELAY) VIA PG_NET
-- Pastikan Edge Function `send-push-notification` sudah di-deploy di Supabase.
CREATE OR REPLACE FUNCTION public.dispatch_fcm_push_on_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_edge_url TEXT := 'https://niyqeqfatjdgnbfepkzp.supabase.co/functions/v1/send-push-notification';
BEGIN
    PERFORM net.http_post(
        url := v_edge_url,
        headers := jsonb_build_object('Content-Type', 'application/json'),
        body := jsonb_build_object('record', to_jsonb(NEW)),
        timeout_milliseconds := 5000
    );
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    -- Jangan pernah menggagalkan transaksi insert notifikasi jika pg_net belum aktif
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_notification_inserted_dispatch_push ON public.notifications;
CREATE TRIGGER on_notification_inserted_dispatch_push
    AFTER INSERT ON public.notifications
    FOR EACH ROW EXECUTE FUNCTION public.dispatch_fcm_push_on_notification();
