-- ==============================================================================
-- JAGEBABEL - UPGRADE DONASI REALTIME (END_DATE, REKONSILIASI DONATUR REAL, ORGANIZER)
-- Jalankan di Supabase SQL Editor projek niyqeqfatjdgnbfepkzp (Aman / Idempotent).
-- ==============================================================================

-- 1. Tambah kolom end_date (durasi real) & created_by (akun admin pembuat)
ALTER TABLE public.donation_campaigns
    ADD COLUMN IF NOT EXISTS end_date TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

-- Backfill end_date untuk kampanye lama berdasarkan created_at + days_left
UPDATE public.donation_campaigns
SET end_date = created_at + (GREATEST(COALESCE(days_left, 30), 1) || ' days')::interval
WHERE end_date IS NULL;

-- 2. Rekonsiliasi 100% DATA REAL: samakan collected_amount & donor_count dengan baris nyata yang lunas ('completed' / 'verified') di public.donations
UPDATE public.donation_campaigns c
SET
    collected_amount = COALESCE((
        SELECT SUM(d.amount)
        FROM public.donations d
        WHERE d.campaign_id = c.id
          AND COALESCE(NULLIF(btrim(d.payment_status), ''), 'completed') IN ('completed', 'verified')
    ), 0),
    donor_count = COALESCE((
        SELECT COUNT(*)
        FROM public.donations d
        WHERE d.campaign_id = c.id
          AND COALESCE(NULLIF(btrim(d.payment_status), ''), 'completed') IN ('completed', 'verified')
    ), 0);

-- 3. Trigger akurat: hitung ulang SUM(amount) & COUNT(*) setiap INSERT/UPDATE/DELETE di public.donations
CREATE OR REPLACE FUNCTION public.handle_new_donation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_campaign_id TEXT;
    v_camp_title TEXT;
    v_is_now_paid BOOLEAN := false;
    v_was_paid BOOLEAN := false;
BEGIN
    v_campaign_id := COALESCE(NEW.campaign_id, OLD.campaign_id);

    UPDATE public.donation_campaigns c
    SET
        collected_amount = COALESCE((
            SELECT SUM(d.amount)
            FROM public.donations d
            WHERE d.campaign_id = v_campaign_id
              AND COALESCE(NULLIF(btrim(d.payment_status), ''), 'completed') IN ('completed', 'verified')
        ), 0),
        donor_count = COALESCE((
            SELECT COUNT(*)
            FROM public.donations d
            WHERE d.campaign_id = v_campaign_id
              AND COALESCE(NULLIF(btrim(d.payment_status), ''), 'completed') IN ('completed', 'verified')
        ), 0)
    WHERE c.id = v_campaign_id
    RETURNING title INTO v_camp_title;

    IF TG_OP IN ('INSERT', 'UPDATE') THEN
        v_is_now_paid := COALESCE(NULLIF(btrim(NEW.payment_status), ''), 'completed') IN ('completed', 'verified');
    END IF;
    IF TG_OP = 'UPDATE' THEN
        v_was_paid := COALESCE(NULLIF(btrim(OLD.payment_status), ''), 'completed') IN ('completed', 'verified');
    END IF;

    IF (TG_OP = 'INSERT' AND v_is_now_paid) OR (TG_OP = 'UPDATE' AND v_is_now_paid AND NOT v_was_paid) THEN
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
    END IF;

    RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN OTHERS THEN
    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS on_donation_created ON public.donations;
CREATE TRIGGER on_donation_created
    AFTER INSERT OR UPDATE OR DELETE ON public.donations
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_donation();
