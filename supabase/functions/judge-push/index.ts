interface WebhookPayload {
  type?: string;
  table?: string;
  record?: {
    id?: string | number;
    status?: string;
    player_name?: string;
  };
}

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function mintGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const unsignedJwt = `${header}.${claimSet}`;

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsignedJwt),
  );
  const jwt = `${unsignedJwt}.${base64UrlEncode(new Uint8Array(signature))}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!res.ok) {
    throw new Error(`OAuth token request failed with status ${res.status}`);
  }
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const webhookSecret = Deno.env.get('WEBHOOK_SECRET');
  const providedSecret = req.headers.get('x-webhook-secret');
  if (!webhookSecret || providedSecret !== webhookSecret) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  let payload: WebhookPayload;
  try {
    payload = (await req.json()) as WebhookPayload;
  } catch {
    return jsonResponse({ error: 'Invalid JSON' }, 400);
  }

  if (
    payload.type !== 'INSERT' ||
    payload.table !== 'judge_calls' ||
    payload.record?.status !== 'waiting'
  ) {
    return jsonResponse({ skipped: true });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const saJson = Deno.env.get('FCM_SERVICE_ACCOUNT_JSON');
  if (!supabaseUrl || !serviceRoleKey || !saJson) {
    return jsonResponse({ error: 'Missing server configuration' }, 500);
  }

  const restHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  };

  const tokensRes = await fetch(
    `${supabaseUrl}/rest/v1/admin_push_tokens?select=token`,
    { headers: restHeaders },
  );
  if (!tokensRes.ok) {
    return jsonResponse({ error: 'Failed to load tokens' }, 500);
  }
  const rows = (await tokensRes.json()) as Array<{ token: string }>;
  if (rows.length === 0) {
    return jsonResponse({ sent: 0, deleted: 0, failed: 0 });
  }

  const sa = JSON.parse(saJson) as ServiceAccount;
  const accessToken = await mintGoogleAccessToken(sa);
  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

  const playerName = payload.record?.player_name || 'A player';
  const callId = payload.record?.id != null ? String(payload.record.id) : '';

  let sent = 0;
  let deleted = 0;
  let failed = 0;

  for (const row of rows) {
    const fcmRes = await fetch(fcmUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          token: row.token,
          notification: {
            title: 'Judge call',
            body: `${playerName} needs a judge`,
          },
          android: {
            priority: 'HIGH',
            notification: {
              channel_id: 'judge_calls',
              sound: 'default',
            },
          },
          data: {
            type: 'judge_call',
            callId,
          },
        },
      }),
    });

    if (fcmRes.ok) {
      sent++;
      continue;
    }

    const errText = await fcmRes.text();
    if (errText.includes('UNREGISTERED') || errText.includes('NOT_FOUND')) {
      await fetch(
        `${supabaseUrl}/rest/v1/admin_push_tokens?token=eq.${encodeURIComponent(row.token)}`,
        { method: 'DELETE', headers: restHeaders },
      );
      deleted++;
    } else {
      failed++;
    }
  }

  return jsonResponse({ sent, deleted, failed });
});
