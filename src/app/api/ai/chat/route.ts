import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { verifySupabaseBearerToken } from '@/lib/apiAuth';

const DAILY_MANAGED_LIMIT = 25;
const BURST_WINDOW_MS = 60_000;
const BURST_MAX_REQ = 8;
const burstBuckets = new Map<string, { count: number; resetAt: number }>();
let keyRotationCursor = 0;

function checkBurstLimit(key: string): boolean {
  const now = Date.now();
  const bucket = burstBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    burstBuckets.set(key, { count: 1, resetAt: now + BURST_WINDOW_MS });
    return true;
  }
  if (bucket.count >= BURST_MAX_REQ) return false;
  bucket.count += 1;
  return true;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-User-Gemini-Key',
};

const DEFAULT_SYSTEM_INSTRUCTION = `Anda adalah Asisten AI resmi JageBabel (Platform Pelaporan & Pemulihan Lingkungan Hidup Kepulauan Bangka Belitung).
Gaya bicara: ramah, natural, adaptif, sopan, terstruktur, dan dalam Bahasa Indonesia yang enak dibaca (tidak kaku seperti template).
Aturan ketat:
1. Jawab 100% faktual berdasarkan DATA LIVE APLIKASI & AKUN pengguna yang diberikan; jangan pernah mengarang nomor tiket, status, nama, nominal, atau data yang tidak ada.
2. Jika pengguna menanyakan topik DI LUAR cakupan JageBabel/lingkungan hidup/akun pengguna (misalnya resep masakan, skor bola, matematika, coding, gosip, dll.), JANGAN menjawab topik tersebut secara penuh. Jelaskan dengan ramah dan kalimat yang bervariasi mengapa Anda belum bisa membantu topik tersebut karena peran Anda khusus untuk ekosistem JageBabel & lingkungan Bangka Belitung, lalu tawarkan 3 rekomendasi bantuan konkret yang relevan dengan kondisi akun/aplikasi pengguna saat ini.
3. Jika pengguna mengeluhkan darurat/komplain resmi ke petugas, sarankan menekan tombol "Hubungi Admin DLH".`;

interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

interface QuotaInfo {
  used: number;
  limit: number;
  remaining: number;
  source: 'managed' | 'byok';
}

function getManagedApiKeyPool(): string[] {
  const rawList = [
    ...(process.env.GEMINI_API_KEYS || '').split(/[,;\n\r]+/),
    process.env.GEMINI_API_KEY || '',
  ]
    .map((k) => k.trim())
    .filter((k) => k.length >= 16);

  const unique = Array.from(new Set(rawList));
  if (unique.length <= 1) return unique;

  const start = keyRotationCursor % unique.length;
  keyRotationCursor = (keyRotationCursor + 1) % unique.length;
  return [...unique.slice(start), ...unique.slice(0, start)];
}

async function consumeDailyQuota(
  userId: string,
  authHeader: string
): Promise<{ allowed: boolean; quota: QuotaInfo } | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  if (!url || (!serviceKey && !anonKey) || !userId) return null;

  const uuidRegex =
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
  if (!uuidRegex.test(userId)) return null;

  try {
    const supabase = serviceKey
      ? createClient(url, serviceKey, { auth: { persistSession: false } })
      : createClient(url, anonKey, {
          auth: { persistSession: false },
          global: authHeader ? { headers: { Authorization: authHeader } } : undefined,
        });

    const { data, error } = await supabase.rpc('consume_ai_quota', {
      p_user_id: userId,
      p_daily_limit: DAILY_MANAGED_LIMIT,
    });

    if (error || !Array.isArray(data) || data.length === 0) {
      return null;
    }

    const row = data[0] as {
      allowed: boolean;
      used_count: number;
      daily_limit: number;
      remaining: number;
    };

    return {
      allowed: Boolean(row.allowed),
      quota: {
        used: Number(row.used_count ?? 0),
        limit: Number(row.daily_limit ?? DAILY_MANAGED_LIMIT),
        remaining: Number(row.remaining ?? 0),
        source: 'managed',
      },
    };
  } catch {
    return null;
  }
}

function buildGeminiContents(
  history: unknown,
  prompt: string
): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
  const sanitized: ChatHistoryTurn[] = [];
  if (Array.isArray(history)) {
    for (const item of history.slice(-10)) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const rawRole = String(rec.role ?? '').toLowerCase();
      const role: 'user' | 'model' =
        rawRole === 'model' || rawRole === 'ai' || rawRole === 'assistant'
          ? 'model'
          : 'user';
      const text = String(rec.text ?? rec.content ?? '')
        .trim()
        .slice(0, 1200);
      if (!text) continue;
      // Gabungkan turn berurutan dengan role sama agar valid di Gemini API
      if (sanitized.length > 0 && sanitized[sanitized.length - 1].role === role) {
        sanitized[sanitized.length - 1].text += `\n${text}`;
      } else {
        sanitized.push({ role, text });
      }
    }
  }

  // Gemini mengharuskan turn pertama bertipe 'user'
  while (sanitized.length > 0 && sanitized[0].role !== 'user') {
    sanitized.shift();
  }

  // Pastikan prompt terbaru selalu menjadi turn terakhir dengan role 'user'
  if (
    sanitized.length > 0 &&
    sanitized[sanitized.length - 1].role === 'user' &&
    sanitized[sanitized.length - 1].text.trim() === prompt
  ) {
    // Sudah ada di ujung riwayat
  } else if (sanitized.length > 0 && sanitized[sanitized.length - 1].role === 'user') {
    sanitized[sanitized.length - 1].text = `${sanitized[sanitized.length - 1].text}\n${prompt}`;
  } else {
    sanitized.push({ role: 'user', text: prompt });
  }

  return sanitized.map((turn) => ({
    role: turn.role,
    parts: [{ text: turn.text }],
  }));
}

async function callGeminiWithFailover(params: {
  keys: string[];
  models: string[];
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  maxOutputTokens: number;
  temperature: number;
}): Promise<{ ok: true; reply: string; model: string } | { ok: false; status: number; detail: string }> {
  let lastStatus = 502;
  let lastDetail = 'Layanan AI sedang sibuk.';

  for (const model of params.models) {
    for (const apiKey of params.keys) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 16_000);
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            model
          )}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              system_instruction: {
                parts: [{ text: params.systemInstruction }],
              },
              contents: params.contents,
              generationConfig: {
                temperature: params.temperature,
                topP: 0.92,
                maxOutputTokens: params.maxOutputTokens,
              },
            }),
            signal: controller.signal,
          }
        );

        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          const reply =
            data?.candidates?.[0]?.content?.parts
              ?.map((p: { text?: string }) => p.text ?? '')
              .join('')
              .trim() || '';

          if (reply) {
            return { ok: true, reply, model };
          }
          lastStatus = 502;
          lastDetail = 'Respons AI kosong.';
          continue;
        }

        lastStatus = res.status;
        lastDetail = (await res.text()).slice(0, 220);

        // Jika key pribadi salah/tidak sah (400/401/403), jangan retry model lain bila hanya 1 key
        if (
          params.keys.length === 1 &&
          (res.status === 400 || res.status === 401 || res.status === 403) &&
          /api[_ ]?key|invalid|permission|unauthenticated/i.test(lastDetail)
        ) {
          return { ok: false, status: 401, detail: 'Kunci API Gemini tidak valid atau belum aktif.' };
        }

        // Lanjut ke key/model cadangan bila kena limit (429), overload (503), atau model unavailable (404)
        if (res.status === 429 || res.status === 503 || res.status === 404 || res.status >= 500) {
          continue;
        }
      } catch (err) {
        clearTimeout(timeoutId);
        const isAbort = err instanceof Error && err.name === 'AbortError';
        lastStatus = isAbort ? 504 : 502;
        lastDetail = isAbort ? 'Timeout menghubungi Gemini AI.' : 'Koneksi ke Gemini AI terganggu.';
      }
    }
  }

  return { ok: false, status: lastStatus, detail: lastDetail };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const testOnly = Boolean(body?.testOnly);
    const prompt = String(body?.prompt ?? '').trim();
    const authHeader = req.headers.get('authorization') || '';
    const verifiedUser = await verifySupabaseBearerToken(req);
    const userId = verifiedUser?.id || String(body?.userId ?? '').trim();
    const systemContext = String(body?.systemContext ?? '').trim();
    const userByokKey = (req.headers.get('x-user-gemini-key') || '').trim();
    const isByok = userByokKey.length >= 16;

    // Mode uji koneksi kunci Gemini pribadi (dari halaman Pengaturan APK)
    if (testOnly) {
      if (!isByok) {
        return NextResponse.json(
          { error: 'Kunci API Gemini pribadi belum diisi.' },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      const probe = await callGeminiWithFailover({
        keys: [userByokKey],
        models: ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-flash-latest'],
        systemInstruction: 'Balas tepat satu kata: OK',
        contents: [{ role: 'user', parts: [{ text: 'Tes koneksi' }] }],
        maxOutputTokens: 16,
        temperature: 0.0,
      });
      if (!probe.ok) {
        return NextResponse.json(
          { ok: false, error: probe.detail },
          { status: probe.status === 401 ? 401 : 502, headers: CORS_HEADERS }
        );
      }
      return NextResponse.json(
        { ok: true, model: probe.model, source: 'byok' },
        { status: 200, headers: CORS_HEADERS }
      );
    }

    if (!prompt) {
      return NextResponse.json(
        { error: 'Pesan tidak boleh kosong.' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const rateKey = userId || clientIp;

    // 1. Cek burst limit singkat (hanya untuk jalur server managed)
    if (!isByok && !checkBurstLimit(rateKey)) {
      return NextResponse.json(
        {
          code: 'BURST_RATE_LIMIT',
          error:
            'Pesan terlalu cepat. Mohon tunggu beberapa detik sebelum mengirim pesan lagi.',
        },
        { status: 429, headers: CORS_HEADERS }
      );
    }

    // 2. Pilih kunci API (BYOK pribadi user vs pool multi-key server)
    const keys = isByok ? [userByokKey] : getManagedApiKeyPool();
    if (keys.length === 0) {
      return NextResponse.json(
        {
          code: 'SERVER_AI_NOT_CONFIGURED',
          error: 'GEMINI_API_KEY belum dikonfigurasi di server.',
        },
        { status: 503, headers: CORS_HEADERS }
      );
    }

    // 3. Cek & konsumsi kuota harian persisten per akun di Supabase (bila memakai jalur server)
    let quotaInfo: QuotaInfo = isByok
      ? { used: 0, limit: 0, remaining: -1, source: 'byok' }
      : { used: 0, limit: DAILY_MANAGED_LIMIT, remaining: DAILY_MANAGED_LIMIT, source: 'managed' };

    if (!isByok && userId) {
      const quotaResult = await consumeDailyQuota(userId, authHeader);
      if (quotaResult) {
        quotaInfo = quotaResult.quota;
        if (!quotaResult.allowed) {
          return NextResponse.json(
            {
              code: 'DAILY_QUOTA_EXCEEDED',
              error: `Kuota Asisten AI harian akun Anda (${quotaResult.quota.limit} pesan/hari) telah terpakai habis. Kuota otomatis diperbarui pukul 00.00 WIB, atau masukkan Kunci API Gemini pribadi (opsional) di Pengaturan untuk akses tanpa batas.`,
              quota: quotaResult.quota,
            },
            { status: 429, headers: CORS_HEADERS }
          );
        }
      }
    }

    const systemInstruction = systemContext || DEFAULT_SYSTEM_INSTRUCTION;
    const contents = buildGeminiContents(body?.history, prompt);

    const result = await callGeminiWithFailover({
      keys,
      models: ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-flash-latest'],
      systemInstruction,
      contents,
      maxOutputTokens: 1536,
      temperature: 0.65,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          code: result.status === 401 ? 'INVALID_BYOK_KEY' : 'AI_UPSTREAM_ERROR',
          error:
            result.status === 401
              ? 'Kunci API Gemini pribadi Anda tidak valid atau kuotanya habis. Periksa atau hapus kunci di Pengaturan.'
              : 'Layanan AI Gemini sedang sibuk. Silakan coba beberapa saat lagi.',
          detail: result.detail,
        },
        { status: result.status === 401 ? 401 : result.status === 504 ? 504 : 502, headers: CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        reply: result.reply,
        model: result.model,
        source: isByok ? 'byok' : 'managed',
        quota: quotaInfo,
      },
      { status: 200, headers: CORS_HEADERS }
    );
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
