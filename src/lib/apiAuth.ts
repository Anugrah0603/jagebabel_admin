import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export interface VerifiedApiUser {
  id: string;
  email: string;
}

/**
 * Memverifikasi JWT Supabase dari header `Authorization: Bearer <token>`.
 * Mengembalikan identitas user sah jika token valid, atau null bila tidak ada/tidak valid.
 */
export async function verifySupabaseBearerToken(
  req: NextRequest
): Promise<VerifiedApiUser | null> {
  const authHeader = req.headers.get('authorization') || '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!url || !anonKey) return null;

  try {
    const client = createClient(url, anonKey, { auth: { persistSession: false } });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data?.user) return null;
    return {
      id: data.user.id,
      email: data.user.email || '',
    };
  } catch {
    return null;
  }
}
