import { createClient } from '@supabase/supabase-js';
import { readSupabaseConfig, type SupabaseEnvironment } from './config';

/** Lazy factory: importing infrastructure does not connect or require credentials.
 * Keep one instance per application when wiring the future authentication UI.
 */
export function createSupabaseBrowserClient(env: SupabaseEnvironment) {
  const { url, publishableKey } = readSupabaseConfig(env);
  return createClient(url, publishableKey, {
    auth: {
      flowType: 'pkce',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}
