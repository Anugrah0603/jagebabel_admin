import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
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

export async function GET(req: NextRequest) {
  try {
    const orderId = (req.nextUrl.searchParams.get('orderId') || '').trim();
    if (!orderId) {
      return NextResponse.json(
        { error: 'Parameter orderId wajib diisi.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: row } = await supabase
      .from('donations')
      .select('id, order_id, campaign_id, user_id, amount, payment_status, paid_at, expires_at')
      .eq('order_id', orderId)
      .maybeSingle();

    if (!row) {
      return NextResponse.json(
        { error: 'Transaksi tidak ditemukan.' },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    // Jika masih pending dan MIDTRANS_SERVER_KEY terpasang, cek langsung ke Midtrans API
    // (berguna saat pengembangan di localhost ketika webhook belum bisa mencapai server lokal)
    const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
    if (row.payment_status === 'pending' && serverKey) {
      try {
        const authHeader =
          'Basic ' + Buffer.from(`${serverKey}:`).toString('base64');
        const mtRes = await fetch(
          `${getMidtransBaseUrl()}/v2/${encodeURIComponent(orderId)}/status`,
          { headers: { Accept: 'application/json', Authorization: authHeader } }
        );
        if (mtRes.ok) {
          const mt = await mtRes.json();
          const st = String(mt.transaction_status || '');
          if (st === 'settlement' || st === 'capture') {
            const paidAt = new Date().toISOString();
            const { data: updated } = await supabase
              .from('donations')
              .update({
                payment_status: 'verified',
                midtrans_transaction_id: mt.transaction_id || null,
                paid_at: paidAt,
              })
              .eq('id', row.id)
              .neq('payment_status', 'verified')
              .select('id')
              .maybeSingle();

            if (updated) {
              const { data: camp } = await supabase
                .from('donation_campaigns')
                .select('id, collected_amount')
                .eq('id', row.campaign_id)
                .maybeSingle();
              if (camp) {
                await supabase
                  .from('donation_campaigns')
                  .update({
                    collected_amount:
                      Number(camp.collected_amount || 0) + Number(row.amount || 0),
                  })
                  .eq('id', camp.id);
              }
            }
            return NextResponse.json(
              { orderId, paymentStatus: 'verified', paidAt },
              { status: 200, headers: CORS_HEADERS }
            );
          }
          if (st === 'expire' || st === 'cancel' || st === 'deny') {
            const nextStatus = st === 'expire' ? 'expired' : 'failed';
            await supabase
              .from('donations')
              .update({ payment_status: nextStatus })
              .eq('id', row.id);
            return NextResponse.json(
              { orderId, paymentStatus: nextStatus },
              { status: 200, headers: CORS_HEADERS }
            );
          }
        }
      } catch {
        // Biarkan fallback ke status DB
      }
    }

    return NextResponse.json(
      {
        orderId: row.order_id,
        paymentStatus: row.payment_status,
        paidAt: row.paid_at,
        expiresAt: row.expires_at,
      },
      { status: 200, headers: CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: 'Gagal memeriksa status transaksi.',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
