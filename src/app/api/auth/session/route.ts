import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  ADMIN_COOKIE_NAME,
  ADMIN_SESSION_TTL_SECONDS,
  signAdminSessionToken,
  verifyAdminSessionToken,
} from '@/lib/adminAuthCookie';
import { findOfficialAccountByEmail } from '@/lib/donationUtils';

function getSupabaseServer() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    '';
  return createClient(url, key, { auth: { persistSession: false } });
}

/**
 * GET /api/auth/session — Memvalidasi HttpOnly Cookie sesi admin secara server-side.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const verified = verifyAdminSessionToken(token);
  if (!verified) {
    return NextResponse.json(
      { authenticated: false, reason: 'expired_or_missing' },
      { status: 401 }
    );
  }
  return NextResponse.json(
    {
      authenticated: true,
      session: {
        id: verified.id,
        email: verified.email,
        name: verified.name,
        role: verified.role,
        adminLevel: verified.adminLevel,
        domicile: verified.domicile,
        expiresAt: verified.exp * 1000,
      },
    },
    { status: 200 }
  );
}

/**
 * POST /api/auth/session — Verifikasi Supabase JWT + role admin, lalu pasang HttpOnly + Secure Cookie (12 jam).
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const accessToken = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (!accessToken) {
      return NextResponse.json(
        { error: 'Token autentikasi tidak ditemukan.' },
        { status: 401 }
      );
    }

    const supabase = getSupabaseServer();
    const { data: userData, error: userErr } = await supabase.auth.getUser(accessToken);
    if (userErr || !userData?.user) {
      return NextResponse.json(
        { error: 'Sesi Supabase tidak valid.' },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, role, full_name, admin_level, domicile')
      .eq('id', userData.user.id)
      .single();

    if (!profile || profile.role !== 'admin') {
      return NextResponse.json(
        { error: 'Akses ditolak: Akun bukan administrator.' },
        { status: 403 }
      );
    }

    const email = userData.user.email || '';
    const official = findOfficialAccountByEmail(email);
    const adminLevel: 'provinsi' | 'kota' =
      profile.admin_level === 'provinsi' ||
      official?.adminLevel === 'provinsi' ||
      email.toLowerCase().includes('provinsi')
        ? 'provinsi'
        : 'kota';

    const sessionPayload = {
      id: userData.user.id,
      email,
      name: profile.full_name || official?.name || 'Admin JageBabel',
      role: 'admin' as const,
      adminLevel,
      domicile: profile.domicile || official?.domicile || 'Kota Pangkalpinang',
    };

    const signedToken = signAdminSessionToken(sessionPayload);
    const res = NextResponse.json(
      {
        authenticated: true,
        session: {
          ...sessionPayload,
          expiresAt: Date.now() + ADMIN_SESSION_TTL_SECONDS * 1000,
        },
      },
      { status: 200 }
    );

    res.cookies.set({
      name: ADMIN_COOKIE_NAME,
      value: signedToken,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: ADMIN_SESSION_TTL_SECONDS,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: 'Gagal membuat sesi cookie admin.' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/auth/session — Hapus HttpOnly Cookie saat logout / sesi habis.
 */
export async function DELETE() {
  const res = NextResponse.json({ cleared: true }, { status: 200 });
  res.cookies.set({
    name: ADMIN_COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return res;
}
