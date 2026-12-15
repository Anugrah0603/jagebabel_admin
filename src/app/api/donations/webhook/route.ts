import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const orderId = String(body?.order_id ?? '');
    const statusCode = String(body?.status_code ?? '');
    const grossAmount = String(body?.gross_amount ?? '');
    const signatureKey = String(body?.signature_key ?? '');
    const transactionStatus = String(body?.transaction_status ?? '');
    const fraudStatus = String(body?.fraud_status ?? '');
    const transactionId = body?.transaction_id ? String(body.transaction_id) : null;

    if (!orderId || !statusCode || !grossAmount || !signatureKey) {
      return NextResponse.json({ error: 'Payload webhook tidak lengkap.' }, { status: 400 });
    }

    const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
    if (!serverKey) {
      return NextResponse.json(
        { error: 'MIDTRANS_SERVER_KEY belum dikonfigurasi.' },
        { status: 503 }
      );
    }

    // Verifikasi kriptografi SHA-512 resmi Midtrans (anti pemalsuan webhook)
    const expectedSignature = crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest('hex');

    if (expectedSignature !== signatureKey) {
      return NextResponse.json({ error: 'Signature tidak valid.' }, { status: 403 });
    }

    const supabase = getSupabaseAdmin();
    const { data: existing } = await supabase
      .from('donations')
      .select('id, campaign_id, user_id, amount, payment_status, donor_name')
      .eq('order_id', orderId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ ok: true, note: 'Order tidak ditemukan.' });
    }

    const isPaid =
      transactionStatus === 'settlement' ||
      (transactionStatus === 'capture' && fraudStatus !== 'challenge');
    const isFailed =
      transactionStatus === 'expire' ||
      transactionStatus === 'cancel' ||
      transactionStatus === 'deny';

    if (isPaid && existing.payment_status !== 'verified') {
      // Idempoten: update status hanya sekali jika belum verified
      const { data: updated } = await supabase
        .from('donations')
        .update({
          payment_status: 'verified',
          midtrans_transaction_id: transactionId,
          paid_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .neq('payment_status', 'verified')
        .select('id')
        .maybeSingle();

      if (updated) {
        // Tambahkan collected_amount kampanye secara akurat
        const { data: camp } = await supabase
          .from('donation_campaigns')
          .select('id, title, collected_amount')
          .eq('id', existing.campaign_id)
          .maybeSingle();

        if (camp) {
          await supabase
            .from('donation_campaigns')
            .update({
              collected_amount: Number(camp.collected_amount || 0) + Number(existing.amount || 0),
            })
            .eq('id', camp.id);
        }

        // Kirim notifikasi E-Kuitansi ke warga terkait
        if (existing.user_id) {
          await supabase.from('notifications').insert({
            user_id: existing.user_id,
            title: 'Donasi Berhasil • LUNAS',
            message: `Donasi Rp ${Number(existing.amount || 0).toLocaleString('id-ID')} untuk ${
              camp?.title || 'Program Donasi JageBabel'
            } telah terverifikasi otomatis. E-Kuitansi tersedia di Profil.`,
            type: 'donation',
            is_read: false,
          });
        }
      }
    } else if (isFailed && existing.payment_status === 'pending') {
      await supabase
        .from('donations')
        .update({
          payment_status: transactionStatus === 'expire' ? 'expired' : 'failed',
          midtrans_transaction_id: transactionId,
        })
        .eq('id', existing.id);
    }

    return NextResponse.json({ ok: true, orderId, transactionStatus });
  } catch (err) {
    return NextResponse.json(
      {
        error: 'Gagal memproses webhook Midtrans.',
        detail: err instanceof Error ? err.message : String(err),
      },
      { status: 500 }
    );
  }
}
