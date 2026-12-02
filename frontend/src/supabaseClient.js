import { createClient } from '@supabase/supabase-js';

// Read credentials from Vite env or fallback to project defaults
const defaultUrl = 'https://bfmkwqdaysabcpiwmpjc.supabase.co';
const defaultKey = 'sb_publishable_KojimCurIgyP1gOONnLUpQ_sjeUrjcu';

const envUrl = import.meta.env.VITE_SUPABASE_URL || '';
const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const SUPABASE_URL = envUrl && !envUrl.includes('your-project') ? envUrl : defaultUrl;
export const SUPABASE_ANON_KEY = envKey && !envKey.includes('your-anon-key') ? envKey : defaultKey;

export const isSupabaseConfigured = import.meta.env.VITE_AUTH_MODE !== 'local' && Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
