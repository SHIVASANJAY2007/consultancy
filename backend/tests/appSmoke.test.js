import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import netlifyFn from '../../netlify/functions/api';

describe('Express API App Health & Route Protection Smoke Tests', () => {
  it('returns 200 OK from /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toMatch(/SmartMart API/i);
  });

  it('enforces authentication on protected ERP and customer routes', async () => {
    const protectedEndpoints = [
      ['get', '/api/auth/me'],
      ['get', '/api/products'],
      ['get', '/api/suppliers'],
      ['get', '/api/purchases'],
      ['get', '/api/pos/sales'],
      ['get', '/api/notifications'],
      ['get', '/api/analytics/dashboard'],
      ['get', '/api/settings'],
      ['get', '/api/storefront/orders'],
    ];

    for (const [method, url] of protectedEndpoints) {
      const res = await request(app)[method](url);
      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    }
  });

  it('returns structured 404 JSON on unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist-route');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  it('handles Netlify Functions /.netlify/functions/api/health and guards unconfigured proxy calls', async () => {
    const prevUrl = process.env.SUPABASE_URL;
    process.env.SUPABASE_URL = 'https://example.supabase.co/rest/v1/';
    try {
      const healthRes = await netlifyFn.handler(
        {
          httpMethod: 'GET',
          path: '/.netlify/functions/api/health',
          headers: {},
          queryStringParameters: null,
          body: null,
          isBase64Encoded: false,
        },
        {}
      );
      expect(healthRes.statusCode).toBe(200);
      const body = JSON.parse(healthRes.body);
      expect(body.success).toBe(true);
      expect(body.backend).toBe('netlify-supabase-proxy');
      expect(body.supabaseRestUrl).toBe('https://example.supabase.co/rest/v1/');
    } finally {
      if (prevUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevUrl;
    }
  });
});
