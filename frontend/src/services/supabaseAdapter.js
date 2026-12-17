import { SUPABASE_FUNCTION_URL, SUPABASE_PUBLISHABLE_KEY } from './supabaseClient.js';
import {
  buildPickingSessionResponse,
  configureExternalDb,
  dispatchRequest,
  getDbCache,
  HttpError,
  normalizePath,
  parseBody,
  setDbCache,
} from './mockBackend.js';

let initialized = false;
let lastSnapshotAt = 0;
let inflightSnapshot = null;
let pendingSave = null;
let queueTail = Promise.resolve();

function initSupabaseBridge() {
  if (initialized) return;
  initialized = true;
  configureExternalDb({
    disableStorage: true,
    hook: (db, meta) => {
      pendingSave = { db, forceReplaceAll: Boolean(meta?.forceReplaceAll) };
    },
  });
}

function enqueue(task) {
  const next = queueTail.then(task, task);
  queueTail = next.catch(() => {});
  return next;
}

function getBearerToken(config) {
  const headers = config?.headers || {};
  const raw =
    (typeof headers.get === 'function' ? headers.get('Authorization') || headers.get('authorization') : null) ||
    headers.Authorization ||
    headers.authorization ||
    '';
  if (typeof raw === 'string' && raw.startsWith('Bearer ')) {
    return raw.slice(7).trim();
  }
  return '';
}

function buildAxiosError(status, message, config, errors = null) {
  const err = new Error(message || 'Supabase API error');
  err.config = config;
  err.isAxiosError = true;
  err.response = {
    status: status || 500,
    statusText: message || 'Error',
    headers: {},
    config,
    data: {
      success: false,
      message: message || 'Error',
      ...(errors ? { errors } : {}),
    },
  };
  return err;
}

async function callEdge(method, pathAndQuery, body, token, config) {
  const headers = {
    'Content-Type': 'application/json',
    apikey: SUPABASE_PUBLISHABLE_KEY,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    headers['x-grozify-token'] = token;
  }

  let res;
  try {
    res = await fetch(`${SUPABASE_FUNCTION_URL}${pathAndQuery}`, {
      method,
      headers,
      body: ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (netErr) {
    throw buildAxiosError(503, `Unable to reach Supabase backend: ${netErr?.message || 'Network error'}`, config);
  }

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { success: false, message: text || `HTTP ${res.status}` };
  }

  if (!res.ok || json?.success === false) {
    throw buildAxiosError(res.status, json?.message || `HTTP ${res.status}`, config, json?.errors);
  }
  return json;
}

async function refreshSnapshot(token, config, force = false) {
  if (!token) {
    throw buildAxiosError(401, 'Authentication required. Please sign in.', config);
  }
  const now = Date.now();
  if (!force && getDbCache() && now - lastSnapshotAt < 2500) {
    return getDbCache();
  }
  if (!inflightSnapshot) {
    inflightSnapshot = callEdge('GET', '/snapshot', undefined, token, config)
      .then((res) => {
        setDbCache(res.data);
        lastSnapshotAt = Date.now();
        return getDbCache();
      })
      .finally(() => {
        inflightSnapshot = null;
      });
  }
  return inflightSnapshot;
}

function wrapSuccess(data, config) {
  return {
    data,
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  };
}

export async function supabaseApiAdapter(config) {
  initSupabaseBridge();

  const method = (config.method || 'GET').toUpperCase();
  const { path } = normalizePath(config);
  const body = parseBody(config);
  const token = getBearerToken(config);

  // Direct Edge Function Endpoints (Auth, Storefront, Staff Creation)
  if (method === 'POST' && path === '/auth/login') {
    const res = await callEdge('POST', '/auth/login', body, '', config);
    const jwt = res?.data?.token;
    if (jwt) {
      await refreshSnapshot(jwt, config, true).catch(() => {});
    }
    return wrapSuccess(res, config);
  }

  if (method === 'GET' && path === '/auth/me') {
    const res = await callEdge('GET', '/auth/me', undefined, token, config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/auth/logout') {
    setDbCache(null);
    lastSnapshotAt = 0;
    return wrapSuccess({ success: true, message: 'Signed out' }, config);
  }

  if (method === 'POST' && path === '/auth/change-password') {
    const res = await callEdge('POST', '/auth/change-password', body, token, config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/employees') {
    const res = await callEdge('POST', '/employees', body, token, config);
    lastSnapshotAt = 0;
    await refreshSnapshot(token, config, true).catch(() => {});
    return wrapSuccess(res, config);
  }

  if (method === 'GET' && path === '/storefront/catalog') {
    const res = await callEdge('GET', '/storefront/catalog', undefined, '', config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/storefront/login') {
    const res = await callEdge('POST', '/storefront/login', body, '', config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/storefront/register') {
    const res = await callEdge('POST', '/storefront/register', body, '', config);
    return wrapSuccess(res, config);
  }

  if (method === 'GET' && path === '/storefront/me') {
    const res = await callEdge('GET', '/storefront/me', undefined, token, config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/storefront/addresses') {
    const res = await callEdge('POST', '/storefront/addresses', body, token, config);
    lastSnapshotAt = 0;
    return wrapSuccess(res, config);
  }

  if (method === 'GET' && path === '/storefront/orders') {
    const res = await callEdge('GET', '/storefront/orders', undefined, token, config);
    return wrapSuccess(res, config);
  }

  if (method === 'POST' && path === '/storefront/orders') {
    const res = await callEdge('POST', '/storefront/orders', body, token, config);
    lastSnapshotAt = 0;
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('grozify_sync_pulse', String(Date.now()));
      } catch {
        // ignore storage quota
      }
    }
    return wrapSuccess(res, config);
  }

  // Fast direct Edge Function routes for SMS Voice Picking updates
  if (method === 'PATCH' && /^\/picking\/sessions\/\d+(?:\/items\/\d+)?$/.test(path)) {
    const res = await callEdge('PATCH', path, body, token, config);
    const db = getDbCache();
    if (db && res?.data?.id) {
      db.pickingSessions = db.pickingSessions || [];
      const idx = db.pickingSessions.findIndex((ps) => Number(ps.id) === Number(res.data.id));
      if (idx >= 0) {
        db.pickingSessions[idx] = res.data;
      } else {
        db.pickingSessions.unshift(res.data);
      }
      return wrapSuccess({ success: true, data: buildPickingSessionResponse(db, res.data) }, config);
    }
    return wrapSuccess(res, config);
  }

  // Serialized ERP Snapshot -> Business Logic -> Relational Postgres Sync
  return enqueue(async () => {
    const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
    await refreshSnapshot(token, config, isMutating);

    pendingSave = null;
    let result;
    try {
      result = dispatchRequest(config);
    } catch (err) {
      if (!pendingSave) {
        lastSnapshotAt = 0;
      }
      if (err instanceof HttpError) {
        throw buildAxiosError(err.status, err.message, config, err.errors);
      }
      throw buildAxiosError(500, err?.message || 'Client adapter error', config);
    }

    if (pendingSave) {
      const savePayload = pendingSave;
      pendingSave = null;
      const syncRes = await callEdge(
        'POST',
        '/sync',
        {
          data: savePayload.db,
          forceReplaceAll: savePayload.forceReplaceAll,
        },
        token,
        config
      );
      if (syncRes?.data) {
        setDbCache(syncRes.data);
        lastSnapshotAt = Date.now();
        if (typeof window !== 'undefined') {
          try {
            localStorage.setItem('grozify_sync_pulse', String(Date.now()));
          } catch {
            // ignore storage quota
          }
        }
      }
    }

    return wrapSuccess(result, config);
  });
}
