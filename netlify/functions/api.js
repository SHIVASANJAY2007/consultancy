const DEFAULT_SUPABASE_URL = 'https://fjpvdllmsahnccmdlqch.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ELhKJ6WRgo6ocG9_hwyn_w_Soquul80';

function getSupabaseBaseUrl() {
  const raw =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL;
  return raw.replace(/\/rest\/v1\/?.*$/i, '').replace(/\/$/, '');
}

function getApiKey(eventHeaders = {}) {
  return (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    eventHeaders.apikey ||
    eventHeaders.Apikey ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY
  );
}

function normalizePath(rawPath = '/') {
  if (rawPath.startsWith('/.netlify/functions/api')) {
    const rest = rawPath.slice('/.netlify/functions/api'.length);
    return rest.startsWith('/') || rest === '' ? rest || '/' : `/${rest}`;
  }
  if (rawPath.startsWith('/api')) {
    const rest = rawPath.slice('/api'.length);
    return rest.startsWith('/') || rest === '' ? rest || '/' : `/${rest}`;
  }
  return rawPath || '/';
}

function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-smartmart-token',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    },
    body: JSON.stringify(payload),
  };
}

exports.handler = async (event) => {
  const method = (event.httpMethod || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return jsonResponse(200, { ok: true });
  }

  const routePath = normalizePath(event.path || event.rawPath || '/');
  const supabaseUrl = getSupabaseBaseUrl();

  if (method === 'GET' && routePath === '/health') {
    return jsonResponse(200, {
      success: true,
      backend: 'netlify-supabase-proxy',
      supabaseRestUrl: `${supabaseUrl}/rest/v1/`,
      timestamp: new Date().toISOString(),
    });
  }

  const headers = event.headers || {};
  const apikey = getApiKey(headers);
  if (!apikey) {
    return jsonResponse(500, {
      success: false,
      message: 'SUPABASE_PUBLISHABLE_KEY or VITE_SUPABASE_PUBLISHABLE_KEY is not configured.',
    });
  }

  const query = event.rawQuery
    ? `?${event.rawQuery}`
    : event.queryStringParameters && Object.keys(event.queryStringParameters).length
    ? `?${new URLSearchParams(event.queryStringParameters).toString()}`
    : '';

  const targetUrl = `${supabaseUrl}/functions/v1/smartmart-api${routePath}${query}`;
  const forwardHeaders = {
    'Content-Type': headers['content-type'] || headers['Content-Type'] || 'application/json',
    apikey,
  };
  const authHeader = headers.authorization || headers.Authorization;
  if (authHeader) forwardHeaders.Authorization = authHeader;
  const smartmartToken = headers['x-smartmart-token'] || headers['X-Smartmart-Token'];
  if (smartmartToken) forwardHeaders['x-smartmart-token'] = smartmartToken;

  const hasBody = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && event.body;
  const body = hasBody
    ? event.isBase64Encoded
      ? Buffer.from(event.body, 'base64').toString('utf8')
      : event.body
    : undefined;

  const res = await fetch(targetUrl, { method, headers: forwardHeaders, body });
  const text = await res.text();
  return {
    statusCode: res.status,
    headers: {
      'Content-Type': res.headers.get('content-type') || 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
    body: text,
  };
};
