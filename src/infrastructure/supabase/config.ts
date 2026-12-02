export interface SupabaseEnvironment {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
}

/** Accept only public publishable keys. Legacy JWT keys are intentionally unsupported. */
export function readSupabaseConfig(env: SupabaseEnvironment) {
  const allowed = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'];
  if (
    Object.keys(env).some(
      (key) => key.startsWith('VITE_SUPABASE_') && !allowed.includes(key),
    )
  ) {
    throw new Error(
      'Somente URL e chave pública Supabase podem ser configuradas no frontend.',
    );
  }
  const url = env.VITE_SUPABASE_URL?.trim();
  const publishableKey = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !publishableKey || publishableKey.includes('REPLACE_ME')) {
    throw new Error('Configure a URL e a chave pública do Supabase.');
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('A URL do Supabase é inválida.');
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(
    parsed.hostname,
  );
  if (
    (parsed.protocol !== 'https:' &&
      !(loopback && parsed.protocol === 'http:')) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== '/' ||
    parsed.hostname === 'your-project.supabase.co'
  ) {
    throw new Error(
      'Use HTTPS para o Supabase ou HTTP apenas no ambiente local.',
    );
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
    throw new Error(
      'Use somente uma chave pública sb_publishable_ no frontend.',
    );
  }
  return { url: parsed.origin, publishableKey };
}
