import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import { verifySupabaseBearerToken } from '@/lib/apiAuth';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  return createClient(url, key, { auth: { persistSession: false } });
}

function getMidtransBaseUrl() {
  return process.env.MIDTRANS_IS_PRODUCTION === 'true'
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com';
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const campaignId = String(body?.campaignId ?? '').trim();
    const campaignTitle = String(body?.campaignTitle ?? 'Donasi JageBabel').trim();
    const amount = Math.round(Number(body?.amount ?? 0));
    const verifiedUser = await verifySupabaseBearerToken(req);
    const userId = verifiedUser?.id || String(body?.userId ?? '').trim() || null;
    const isAnonymous = Boolean(body?.isAnonymous);
    const donorName = isAnonymous
      ? 'Warga Babel (Anonim)'
      : String(body?.donorName ?? 'Warga Babel').trim() || 'Warga Babel';
    const donorPhone = String(body?.donorPhone ?? '').trim();

    if (!campaignId || !Number.isFinite(amount) || amount < 10000) {
      return NextResponse.json(
        { error: 'Program donasi tidak valid atau nominal minimal Rp 10.000.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const now = new Date();
    const ymd = now.toISOString().slice(0, 10).replace(/-/g, '');
    const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
    const orderId = `JGB-DON-${ymd}-${rand}`;
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();

    const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
    let qrString = '';
    let qrUrl = '';
    let midtransTxId: string | null = null;
    let mode: 'midtrans_live' | 'midtrans_sandbox' | 'sandbox_preview' =
      'sandbox_preview';

    if (serverKey) {
      const authHeader =
        'Basic ' + Buffer.from(`${serverKey}:`).toString('base64');
      const midtransRes = await fetch(`${getMidtransBaseUrl()}/v2/charge`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: authHeader,
        },
        body: JSON.stringify({
          payment_type: 'qris',
          transaction_details: {
            order_id: orderId,
            gross_amount: amount,
          },
          qris: {
            acquirer: 'gopay',
          },
          custom_expiry: {
            expiry_duration: 10,
            unit: 'minute',
          },
          item_details: [
            {
              id: campaignId.slice(0, 48),
              price: amount,
              quantity: 1,
              name: campaignTitle.slice(0, 50),
            },
          ],
          customer_details: {
            first_name: donorName.slice(0, 50),
            phone: donorPhone || undefined,
          },
        }),
      });

      const mtData = await midtransRes.json();
      if (!midtransRes.ok || (mtData.status_code && !String(mtData.status_code).startsWith('2'))) {
        return NextResponse.json(
          {
            error: mtData?.status_message || 'Gagal membuat QRIS Midtrans.',
            detail: mtData,
          },
          { status: 502, headers: CORS_HEADERS }
        );
      }

      qrString = String(mtData.qr_string || '');
      const qrAction = Array.isArray(mtData.actions)
        ? mtData.actions.find(
            (a: { name?: string; url?: string }) =>
              a.name === 'generate-qr-code' || a.name === 'generate-qr-code-v2'
          )
        : null;
      qrUrl =
        qrAction?.url ||
        (qrString
          ? `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(
              qrString
            )}`
          : '');
      midtransTxId = mtData.transaction_id ? String(mtData.transaction_id) : null;
      mode =
        process.env.MIDTRANS_IS_PRODUCTION === 'true'
          ? 'midtrans_live'
          : 'midtrans_sandbox';
    } else {
      // Fallback preview saat MIDTRANS_SERVER_KEY belum diisi di .env.local
      qrString = `00020101021226580016ID.CO.JAGEBABEL.WWW01189360091430000000010210${orderId}52048398530336054${String(
        amount
      ).length
        .toString()
        .padStart(2, '0')}${amount}5802ID5914JAGEBABEL DLH6013PANGKALPINANG6304ABCD`;
      qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(
        qrString
      )}`;
    }

    const supabase = getSupabaseAdmin();
    const { data: inserted, error: dbErr } = await supabase
      .from('donations')
      .insert({
        campaign_id: campaignId,
        user_id: userId,
        donor_name: donorName,
        donor_phone: donorPhone,
        amount,
        payment_method: 'QRIS Midtrans',
        payment_status: 'pending',
        is_anonymous: isAnonymous,
        order_id: orderId,
        qr_string: qrString,
        qr_url: qrUrl,
        midtrans_transaction_id: midtransTxId,
        expires_at: expiresAt,
      })
      .select('id, order_id, amount, payment_status, expires_at')
      .single();

    if (dbErr) {
      return NextResponse.json(
        { error: 'Gagal menyimpan transaksi donasi.', detail: dbErr.message },
        { status: 500, headers: CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        donationId: inserted.id,
        orderId,
        amount,
        qrString,
        qrUrl,
        expiresAt,
        paymentStatus: 'pending',
        mode,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: 'Kesalahan server saat membuat QRIS donasi.',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
