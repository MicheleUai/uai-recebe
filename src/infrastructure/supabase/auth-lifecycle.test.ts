// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { createAuthGateway } from './auth-gateway';
afterEach(() => vi.useRealTimers());
it('renova prazo, notifica assinantes e bloqueia ao expirar sem refresh', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
  let lifetime = 10;
  const client = createClient(
    'https://lifecycle.example.test',
    'sb_publishable_synthetic',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        fetch: async () =>
          new Response(
            JSON.stringify({
              access_token: 'synthetic-access',
              refresh_token: 'synthetic-refresh',
              token_type: 'bearer',
              expires_in: lifetime,
              user: {
                id: 'a',
                email: 'a@example.test',
                email_confirmed_at: '2026-01-01',
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      },
    },
  );
  const gateway = createAuthGateway(client, 'https://app.example.test');
  const listener = vi.fn();
  const unsubscribe = gateway.subscribe(listener);
  try {
    await gateway.ready;
    await gateway.submit('login', 'a@example.test', 'senha-ficticia');
    lifetime = 3600;
    await client.auth.refreshSession();
    await vi.advanceTimersByTimeAsync(11000);
    expect(gateway.getSnapshot().user?.id).toBe('a');
    await vi.advanceTimersByTimeAsync(3600000);
    expect(gateway.getSnapshot().user).toBeNull();
    expect(listener).toHaveBeenCalled();
    unsubscribe();
    listener.mockClear();
    await gateway.submit('login', 'a@example.test', 'senha-ficticia');
    expect(listener).not.toHaveBeenCalled();
  } finally {
    gateway.dispose();
    await client.auth.stopAutoRefresh();
  }
});
