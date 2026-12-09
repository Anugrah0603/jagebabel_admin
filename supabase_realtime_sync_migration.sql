-- ==============================================================================
-- JAGEBABEL - BI-DIRECTIONAL REALTIME & NOTIFICATION SYNC MIGRATION (SAFE / IDEMPOTENT)
-- Projek Supabase: niyqeqfatjdgnbfepkzp
-- Aman dijalankan langsung di Supabase SQL Editor tanpa menghapus data yang ada.
-- ==============================================================================

-- 1. UPGRADE TABEL NOTIFICATIONS (Dukung target_role, campaign_id, news_id, metadata)
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS target_role TEXT NOT NULL DEFAULT 'citizen';
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS campaign_id TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS news_id TEXT;
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_target_role ON public.notifications(target_role, created_at DESC);

-- 2. PERBAIKI RLS POLICIES NOTIFICATIONS (Izinkan broadcast user_id IS NULL untuk citizen & admin)
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users and admins can view notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Anyone can insert notifications" ON public.notifications;

CREATE POLICY "Users and admins can view notifications" ON public.notifications
    FOR SELECT USING (
        (user_id = auth.uid())
        OR (user_id IS NULL AND target_role IN ('citizen', 'all'))
        OR (target_role = 'admin')
        OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
    );

CREATE POLICY "Anyone can insert notifications" ON public.notifications
    FOR INSERT WITH CHECK (true);

CREATE POLICY "Users and admins can update notifications" ON public.notifications
    FOR UPDATE USING (
        (user_id = auth.uid())
        OR (user_id IS NULL AND target_role IN ('citizen', 'all'))
        OR (target_role = 'admin')
        OR EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin')
    );

-- 3. ATOMIC RPC: DUKUNGAN / LIKE LAPORAN (Bebas RLS & Race Condition + Trigger Notifikasi Admin)
CREATE OR REPLACE FUNCTION public.toggle_report_like(
    p_report_id UUID,
    p_user_id TEXT,
    p_target_liked BOOLEAN DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_report RECORD;
    v_timeline JSONB;
    v_new_timeline JSONB := '[]'::jsonb;
    v_item JSONB;
    v_user_ids TEXT[] := ARRAY[]::TEXT[];
    v_found_liked BOOLEAN := false;
    v_is_now_liked BOOLEAN := false;
    v_already_liked BOOLEAN := false;
    v_count INT := 0;
BEGIN
    SELECT id, report_code, title, user_id, stage_timeline
    INTO v_report
    FROM public.reports
    WHERE id = p_report_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'error', 'report_not_found');
    END IF;

    v_timeline := COALESCE(v_report.stage_timeline, '[]'::jsonb);

    FOR v_item IN SELECT * FROM jsonb_array_elements(v_timeline)
    LOOP
        IF (v_item->>'type') = 'liked_users' THEN
            v_found_liked := true;
            SELECT COALESCE(array_agg(elem::text), ARRAY[]::TEXT[])
            INTO v_user_ids
            FROM jsonb_array_elements_text(COALESCE(v_item->'user_ids', '[]'::jsonb)) AS elem;
        ELSIF (v_item->>'type') <> 'like_count' THEN
            v_new_timeline := v_new_timeline || jsonb_build_array(v_item);
        END IF;
    END LOOP;

    v_already_liked := p_user_id = ANY(v_user_ids);

    IF p_target_liked IS NOT NULL THEN
        IF p_target_liked THEN
            IF NOT v_already_liked THEN
                v_user_ids := array_append(v_user_ids, p_user_id);
            END IF;
            v_is_now_liked := true;
        ELSE
            v_user_ids := array_remove(v_user_ids, p_user_id);
            v_is_now_liked := false;
        END IF;
    ELSE
        IF v_already_liked THEN
            v_user_ids := array_remove(v_user_ids, p_user_id);
            v_is_now_liked := false;
        ELSE
            v_user_ids := array_append(v_user_ids, p_user_id);
            v_is_now_liked := true;
        END IF;
    END IF;

    v_count := COALESCE(array_length(v_user_ids, 1), 0);

    v_new_timeline := v_new_timeline || jsonb_build_array(
        jsonb_build_object(
            'type', 'liked_users',
            'user_ids', to_jsonb(v_user_ids),
            'count', v_count,
            'updated_at', timezone('utc'::text, now())
        )
    );

    UPDATE public.reports
    SET stage_timeline = v_new_timeline,
        updated_at = timezone('utc'::text, now())
    WHERE id = p_report_id;

    -- Jika dukungan baru bertambah, kirim notifikasi ke Admin & Pemilik Laporan
    IF v_is_now_liked AND NOT v_already_liked THEN
        INSERT INTO public.notifications (user_id, target_role, type, title, message, report_id, metadata)
        VALUES (
            NULL,
            'admin',
            'report_support',
            'Dukungan Baru Laporan #' || v_report.report_code,
            'Laporan "' || v_report.title || '" kini mendapat ' || v_count || ' dukungan warga.',
            v_report.id,
            jsonb_build_object('likes_count', v_count, 'supporter_id', p_user_id, 'report_code', v_report.report_code)
        );

        IF v_report.user_id IS NOT NULL AND v_report.user_id::text <> p_user_id THEN
            INSERT INTO public.notifications (user_id, target_role, type, title, message, report_id, metadata)
            VALUES (
                v_report.user_id,
                'citizen',
                'report_support',
                'Laporan #' || v_report.report_code || ' Didukung Warga',
                'Laporan Anda "' || v_report.title || '" baru saja menerima dukungan. Total sekarang ' || v_count || ' dukungan.',
                v_report.id,
                jsonb_build_object('likes_count', v_count, 'report_code', v_report.report_code)
            );
        END IF;
    END IF;

    RETURN jsonb_build_object(
        'ok', true,
        'isLiked', v_is_now_liked,
        'likesCount', v_count,
        'reportId', v_report.id,
        'reportCode', v_report.report_code,
        'userIds', to_jsonb(v_user_ids)
    );
END;
$$;

GRANT EXECUTE ON FUNCTION public.toggle_report_like(UUID, TEXT, BOOLEAN) TO anon, authenticated;

-- 4. TRIGGER: LAPORAN BARU DARI USER -> NOTIFIKASI ADMIN
CREATE OR REPLACE FUNCTION public.notify_admin_on_new_report()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.notifications (user_id, target_role, type, title, message, report_id, metadata)
    VALUES (
        NULL,
        'admin',
        'new_report',
        'Laporan Baru #' || NEW.report_code,
        COALESCE(NEW.reporter_name, 'Warga Babel') || ' melaporkan "' || NEW.title || '" di ' || NEW.location,
        NEW.id,
        jsonb_build_object('report_code', NEW.report_code, 'category', NEW.category, 'region', NEW.region)
    );
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_report_inserted_notify_admin ON public.reports;
CREATE TRIGGER on_report_inserted_notify_admin
    AFTER INSERT ON public.reports
    FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_new_report();

-- 5. TRIGGER: DONASI MASUK -> UPDATE AGGREGAT ATOMIK + NOTIFIKASI ADMIN
CREATE OR REPLACE FUNCTION public.handle_new_donation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_camp_title TEXT;
BEGIN
    UPDATE public.donation_campaigns
    SET
        collected_amount = collected_amount + NEW.amount,
        donor_count = donor_count + 1
    WHERE id = NEW.campaign_id
    RETURNING title INTO v_camp_title;

    INSERT INTO public.notifications (user_id, target_role, type, title, message, campaign_id, metadata)
    VALUES (
        NULL,
        'admin',
        'new_donation',
        'Donasi Masuk Rp ' || to_char(NEW.amount, 'FM999,999,999'),
        COALESCE(NEW.donor_name, 'Warga Babel') || ' berdonasi untuk "' || COALESCE(v_camp_title, NEW.campaign_id) || '" via ' || COALESCE(NEW.payment_method, 'QRIS'),
        NEW.campaign_id,
        jsonb_build_object('amount', NEW.amount, 'donor_name', NEW.donor_name, 'campaign_id', NEW.campaign_id)
    );

    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_donation_created ON public.donations;
CREATE TRIGGER on_donation_created
    AFTER INSERT ON public.donations
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_donation();

-- 6. TRIGGER: PROGRAM DONASI BARU DARI ADMIN -> BROADCAST NOTIFIKASI WARGA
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
            'Program Donasi Baru: ' || NEW.title,
            'Mari bantu restorasi lingkungan di ' || NEW.location || '. Target dana Rp ' || to_char(NEW.target_amount, 'FM999,999,999') || '.',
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

DROP TRIGGER IF EXISTS on_campaign_created_notify_citizens ON public.donation_campaigns;
CREATE TRIGGER on_campaign_created_notify_citizens
    AFTER INSERT ON public.donation_campaigns
    FOR EACH ROW EXECUTE FUNCTION public.notify_citizens_on_new_campaign();

-- 7. TRIGGER: BERITA BARU DITERBITKAN ADMIN -> BROADCAST NOTIFIKASI WARGA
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
            'Warta Baru: ' || NEW.title,
            'Kategori ' || COALESCE(NEW.category, 'Berita') || ' • Dipublikasikan oleh ' || COALESCE(NEW.author_name, 'Redaksi DLH Babel'),
            NEW.id,
            jsonb_build_object('news_id', NEW.id, 'category', NEW.category)
        );
    END IF;
    RETURN NEW;
EXCEPTION WHEN OTHERS THEN
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_news_published_notify_citizens ON public.news_articles;
CREATE TRIGGER on_news_published_notify_citizens
    AFTER INSERT OR UPDATE OF status ON public.news_articles
    FOR EACH ROW EXECUTE FUNCTION public.notify_citizens_on_news_published();

-- 8. AKTIFKAN SUPABASE REALTIME UNTUK SEMUA TABEL INTEGRASI (FULL REPLICA IDENTITY)
ALTER TABLE public.reports REPLICA IDENTITY FULL;
ALTER TABLE public.donation_campaigns REPLICA IDENTITY FULL;
ALTER TABLE public.donations REPLICA IDENTITY FULL;
ALTER TABLE public.news_articles REPLICA IDENTITY FULL;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.donation_campaigns;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.donations;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.news_articles;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
