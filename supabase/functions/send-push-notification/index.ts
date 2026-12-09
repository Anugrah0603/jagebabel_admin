// Supabase Edge Function: send-push-notification
// Trigger via Supabase Database Webhook on INSERT to public.notifications
// Kirim push notification FCM HTTP v1 ke user spesifik (via profiles.fcm_token)
// atau broadcast topic 'jagebabel_citizens' saat aplikasi mobile di background / tertutup.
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
}

async function getGoogleAccessToken(clientEmail: string, privateKeyPem: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const payload = btoa(JSON.stringify({
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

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
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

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

    // Hanya kirim push FCM untuk target citizen / all
    if (record.target_role === 'admin') {
      return new Response(JSON.stringify({ ok: true, skipped: 'admin_only' }), {
        status: 200,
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

    const accessToken = await getGoogleAccessToken(clientEmail, privateKey);
    const fcmUrl = `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`;

    const dataPayload: Record<string, string> = {
      notification_id: String(record.id ?? ''),
      type: String(record.type ?? 'info'),
      title: String(record.title ?? 'JageBabel'),
      body: String(record.message ?? ''),
      report_id: String(record.report_id ?? ''),
      campaign_id: String(record.campaign_id ?? ''),
      news_id: String(record.news_id ?? ''),
    };

    const target: Record<string, string> = {};

    if (record.user_id) {
      const supabase = createClient(
        Deno.env.get('SUPABASE_URL')!,
        Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
      );
      const { data: profile } = await supabase
        .from('profiles')
        .select('fcm_token')
        .eq('id', record.user_id)
        .maybeSingle();

      if (!profile?.fcm_token) {
        return new Response(JSON.stringify({ ok: true, skipped: 'no_fcm_token' }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      target.token = profile.fcm_token;
    } else {
      // Broadcast untuk berita baru / program donasi baru
      target.topic = 'jagebabel_citizens';
    }

    const fcmRes = await fetch(fcmUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          ...target,
          notification: {
            title: record.title,
            body: record.message,
          },
          data: dataPayload,
          android: {
            priority: 'HIGH',
            notification: {
              channel_id: 'jagebabel_updates',
              sound: 'default',
            },
          },
          apns: {
            payload: {
              aps: {
                sound: 'default',
                badge: 1,
              },
            },
          },
        },
      }),
    });

    const fcmJson = await fcmRes.json();
    return new Response(JSON.stringify({ ok: fcmRes.ok, result: fcmJson }), {
      status: fcmRes.ok ? 200 : 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
