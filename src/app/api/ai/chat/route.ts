import { NextRequest, NextResponse } from 'next/server';
import { verifySupabaseBearerToken } from '@/lib/apiAuth';

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 20;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_MAX_REQ) return false;
  bucket.count += 1;
  return true;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const prompt = String(body?.prompt ?? '').trim();
    const verifiedUser = await verifySupabaseBearerToken(req);
    const userId = verifiedUser?.id || String(body?.userId ?? '').trim();
    const systemContext = String(body?.systemContext ?? '').trim();

    if (!prompt) {
      return NextResponse.json(
        { error: 'Pesan tidak boleh kosong.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const rateKey = userId || clientIp;
    if (!checkRateLimit(rateKey)) {
      return NextResponse.json(
        {
          error:
            'Terlalu banyak permintaan. Mohon tunggu sebentar sebelum mengirim pesan lagi.',
        },
        { status: 429, headers: CORS_HEADERS }
      );
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY belum dikonfigurasi di server.' },
        { status: 503, headers: CORS_HEADERS }
      );
    }

    const fullPrompt = systemContext
      ? `${systemContext}\n\nPertanyaan warga: ${prompt}`
      : `Anda adalah Asisten AI resmi JageBabel (Dinas Lingkungan Hidup Provinsi Kepulauan Bangka Belitung). Jawab ramah, singkat, akurat, dalam Bahasa Indonesia baku.\n\nPertanyaan warga: ${prompt}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 16_000);

    try {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: fullPrompt }] }],
            generationConfig: {
              temperature: 0.4,
              maxOutputTokens: 1536,
            },
          }),
          signal: controller.signal,
        }
      );

      clearTimeout(timeoutId);

      if (!geminiRes.ok) {
        const errText = await geminiRes.text();
        return NextResponse.json(
          { error: 'Layanan AI sedang sibuk.', detail: errText.slice(0, 200) },
          { status: 502, headers: CORS_HEADERS }
        );
      }

      const data = await geminiRes.json();
      const reply =
        data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text ?? '')
          .join('')
          .trim() || '';

      if (!reply) {
        return NextResponse.json(
          { error: 'Respons AI kosong.' },
          { status: 502, headers: CORS_HEADERS }
        );
      }

      return NextResponse.json({ reply }, { status: 200, headers: CORS_HEADERS });
    } finally {
      clearTimeout(timeoutId);
    }
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return NextResponse.json(
      {
        error: isAbort
          ? 'Permintaan ke AI melewati batas waktu.'
          : 'Terjadi kesalahan saat memproses pesan.',
      },
      { status: isAbort ? 504 : 500, headers: CORS_HEADERS }
    );
  }
}
