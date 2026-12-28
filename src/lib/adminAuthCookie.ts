import crypto from 'crypto';

export const ADMIN_COOKIE_NAME = 'jgb_admin_session_token';
export const ADMIN_SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 jam

export interface SignedAdminPayload {
  id: string;
  email: string;
  name: string;
  role: 'admin';
  adminLevel: 'provinsi' | 'kota';
  domicile: string;
  iat: number;
  exp: number;
}

function getSigningSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    'jagebabel-fallback-session-secret'
  );
}

export function signAdminSessionToken(
  payload: Omit<SignedAdminPayload, 'iat' | 'exp'>
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const full: SignedAdminPayload = {
    ...payload,
    iat: nowSec,
    exp: nowSec + ADMIN_SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAdminSessionToken(token?: string | null): SignedAdminPayload | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SignedAdminPayload;
    if (!parsed || parsed.role !== 'admin' || !parsed.id) return null;
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
