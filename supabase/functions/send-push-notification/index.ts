// Supabase Edge Function: send-push-notification
// Arsitektur FCM HTTP v1 (Zero-Delay Foreground & Background Push untuk Mobile & Web Admin)
//
// Required Secrets (supabase secrets set):
// - FIREBASE_PROJECT_ID
// - FIREBASE_CLIENT_EMAIL
// - FIREBASE_PRIVATE_KEY
// - SUPABASE_URL (auto)
// - SUPABASE_SERVICE_ROLE_KEY (auto)

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.48.1';

interface NotificationRecord {
  id: string;
  user_id?: string | null;
  target_role?: string;
  type: string;
  title: string;
  message: string;
  report_id?: string | null;
  campaign_id?: string | null;
  news_id?: string | null;
  metadata?: Record<string, unknown> | null;
}

function cleanText(input: string, maxLen: number): string {
  const normalized = String(input || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (normalized.length <= maxLen) return normalized;
  return `${normalized.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function normalizeRegionKey(region: string): string {
  return String(region || '')
    .toLowerCase()
    .replace(/^(kabupaten|kab\.?|kota)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveDeepLink(record: NotificationRecord): string {
  if (record.report_id) return `/laporan/${record.report_id}`;
  if (record.campaign_id) return `/donasi/${record.campaign_id}`;
  if (record.news_id) return `/berita/${record.news_id}`;
  if (record.type === 'new_donation' || record.type === 'donasi') return '/donasi';
  if (record.type === 'news') return '/berita';
  return '/laporan';
}

async function getGoogleAccessToken(clientEmail: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const payload = btoa(
    JSON.stringify({
      iss: clientEmail,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const signingInput = `${header}.${payload}`;
  const cleanPem = privateKeyPem
    .replace(/\\n/g, '\n')
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s+/g, '');
  const keyDer = Uint8Array.from(atob(cleanPem), (c) => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyDer.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );

  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const jwt = `${signingInput}.${sigB64}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) {
    throw new Error(`FCM OAuth error: ${JSON.stringify(tokenData)}`);
  }
  return tokenData.access_token;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

async function sendFcmSingle(
  fcmUrl: string,
  accessToken: string,
  target: { token?: string; topic?: string },
  title: string,
  body: string,
  dataPayload: Record<string, string>,
  deepLink: string
): Promise<{ ok: boolean; unregistered?: boolean; status: number; result: unknown }> {
  const res = await fetch(fcmUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        ...target,
        notification: { title, body },
        data: dataPayload,
        android: {
          priority: 'HIGH',
          ttl: '86400s',
          notification: {
            channel_id: 'jagebabel_updates',
            sound: 'default',
            default_vibrate_timings: true,
          },
        },
        apns: {
          headers: {
            'apns-priority': '10',
          },
          payload: {
            aps: {
              sound: 'default',
              badge: 1,
              'mutable-content': 1,
            },
          },
        },
        webpush: {
          headers: {
            Urgency: 'high',
            TTL: '86400',
          },
          notification: {
            title,
            body,
            icon: '/icon.png',
            badge: '/icon.png',
            tag: dataPayload.notification_id || dataPayload.type,
            renotify: true,
          },
          fcm_options: {
            link: deepLink,
          },
        },
      },
    }),
  });

  const json = await res.json().catch(() => ({}));
  const errStr = JSON.stringify(json);
  const unregistered =
    !res.ok &&
    (errStr.includes('UNREGISTERED') ||
      errStr.includes('registration-token-not-registered') ||
      errStr.includes('INVALID_ARGUMENT'));

  return { ok: res.ok, unregistered, status: res.status, result: json };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const raw = body.record ?? body;
    const record: NotificationRecord | undefined = raw
      ? {
          ...raw,
          message: raw.message ?? raw.body ?? '',
        }
      : undefined;

    if (!record || !record.title) {
      return new Response(JSON.stringify({ ok: false, reason: 'missing_record' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const projectId = Deno.env.get('FIREBASE_PROJECT_ID');
    const clientEmail = Deno.env.get('FIREBASE_CLIENT_EMAIL');
    const privateKey = Deno.env.get('FIREBASE_PRIVATE_KEY');

    if (!projectId || !clientEmail || !privateKey) {
      return new Response(JSON.stringify({ ok: false, reason: 'fcm_secrets_not_configured' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    const accessToken = await getGoogleAccessToken(clientEmail, privateKey);
    const fcmUrl = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

    const cleanTitle = cleanText(record.title, 48);
    const cleanBody = cleanText(record.message, 100);
    const deepLink = resolveDeepLink(record);

    const dataPayload: Record<string, string> = {
      notification_id: String(record.id ?? ''),
      user_id: String(record.user_id ?? ''),
      target_role: String(record.target_role ?? 'citizen'),
      type: String(record.type ?? 'info'),
      title: cleanTitle,
      body: cleanBody,
      report_id: String(record.report_id ?? ''),
      campaign_id: String(record.campaign_id ?? ''),
      news_id: String(record.news_id ?? ''),
      link: deepLink,
    };

    const targetTokens = new Set<string>();
    let sendToCitizenTopic = false;

    const collectTokensForUsers = async (userIds: string[]) => {
      if (userIds.length === 0) return;

      const { data: tokenRows } = await supabase
        .from('user_push_tokens')
        .select('token')
        .in('user_id', userIds)
        .eq('is_active', true);

      if (Array.isArray(tokenRows)) {
        for (const r of tokenRows) {
          if (r?.token && String(r.token).trim()) {
            targetTokens.add(String(r.token).trim());
          }
        }
      }

      // Backward compatibility fallback via profiles.fcm_token
      const { data: profRows } = await supabase
        .from('profiles')
        .select('fcm_token')
        .in('id', userIds);

      if (Array.isArray(profRows)) {
        for (const p of profRows) {
          if (p?.fcm_token && String(p.fcm_token).trim()) {
            targetTokens.add(String(p.fcm_token).trim());
          }
        }
      }
    };

    if (record.user_id) {
      // Strict per-user delivery (Citizen atau Admin Kab/Kota penerima disposisi)
      await collectTokensForUsers([String(record.user_id)]);
    } else if (record.target_role === 'admin') {
      // Admin-scoped delivery: DLH Provinsi + DLH Kab/Kota yang cocok wilayahnya (jika ada metadata.region)
      const { data: admins } = await supabase
        .from('profiles')
        .select('id, admin_level, domicile')
        .eq('role', 'admin')
        .eq('is_active', true);

      const metaRegion = normalizeRegionKey(String(record.metadata?.region ?? ''));
      const matchedAdminIds: string[] = [];

      if (Array.isArray(admins)) {
        for (const adm of admins) {
          const isProv = String(adm.admin_level || '').toLowerCase() === 'provinsi';
          const admRegion = normalizeRegionKey(String(adm.domicile || ''));
          if (isProv || !metaRegion || admRegion === metaRegion) {
            matchedAdminIds.push(String(adm.id));
          }
        }
      }

      await collectTokensForUsers(matchedAdminIds);
    } else {
      // Broadcast warga (Program Donasi Baru / Warta Baru)
      sendToCitizenTopic = true;
    }

    const results: unknown[] = [];
    const staleTokens: string[] = [];

    if (sendToCitizenTopic) {
      const topicRes = await sendFcmSingle(
        fcmUrl,
        accessToken,
        { topic: 'jagebabel_citizens' },
        cleanTitle,
        cleanBody,
        dataPayload,
        deepLink
      );
      results.push({ topic: 'jagebabel_citizens', ok: topicRes.ok });
    }

    if (targetTokens.size > 0) {
      const deliveries = await Promise.all(
        Array.from(targetTokens).map(async (token) => {
          const r = await sendFcmSingle(
            fcmUrl,
            accessToken,
            { token },
            cleanTitle,
            cleanBody,
            dataPayload,
            deepLink
          );
          if (r.unregistered) staleTokens.push(token);
          return { ok: r.ok, status: r.status };
        })
      );
      results.push(...deliveries);
    }

    // Bersihkan token mati agar delivery berikutnya tetap cepat & bersih
    if (staleTokens.length > 0) {
      await supabase
        .from('user_push_tokens')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .in('token', staleTokens);
    }

    return new Response(
      JSON.stringify({
        ok: true,
        delivered_tokens: targetTokens.size,
        sent_topic: sendToCitizenTopic,
        cleaned_stale: staleTokens.length,
        results,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
