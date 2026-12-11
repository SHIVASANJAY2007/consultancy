import { createClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL || '';
export const SUPABASE_URL = rawUrl
  .replace(/\/rest\/v1\/?.*$/i, '')
  .replace(/\/$/, '');
export const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';
export const SUPABASE_FUNCTION_URL = SUPABASE_URL
  ? `${SUPABASE_URL}/functions/v1/smartmart-api`
  : '';

export const IS_SUPABASE_ENABLED =
  import.meta.env.VITE_BACKEND_MODE === 'supabase' &&
  Boolean(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);

export const supabase =
  SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: false },
      })
    : null;
