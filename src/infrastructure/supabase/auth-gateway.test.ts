// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { createAuthGateway } from './auth-gateway';
import { authError } from './auth-errors';
const user = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'a@example.test',
  email_confirmed_at: '2026-01-01',
  aud: 'authenticated',
  role: 'authenticated',
};
const session = {
  access_token: 'synthetic-access',
  refresh_token: 'synthetic-refresh',
  token_type: 'bearer',
  expires_in: 3600,
  user,
};
const cleanup: (() => void)[] = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.restoreAllMocks();
});
function setup(handler: (url: string, options?: RequestInit) => Response) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, options?: RequestInit) =>
      handler(String(input), options),
  );
  const client = createClient(
    'https://auth.example.test',
    'sb_publishable_synthetic',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
      global: { fetch: fetchMock },
    },
  );
  const gateway = createAuthGateway(client, 'https://app.example.test');
  cleanup.push(() => {
    gateway.dispose();
    void client.auth.stopAutoRefresh();
  });
  return { gateway, client, fetchMock };
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'X-Supabase-Api-Version': '2024-01-01',
    },
  });
it('SDK real autentica, atualiza sessão e encerra acesso local', async () => {
  const { gateway, fetchMock } = setup((url) =>
    url.includes('/logout')
      ? new Response(null, { status: 204 })
      : json(session),
  );
  await gateway.ready;
  expect(gateway.getSnapshot().user).toBeNull();
  await gateway.submit('login', user.email, 'senha-sintetica');
  expect(gateway.getSnapshot().user?.id).toBe(user.id);
  expect(fetchMock.mock.calls[0][0]).toContain('grant_type=password');
  await gateway.logout();
  expect(gateway.getSnapshot().user).toBeNull();
});
it('cadastro, reenvio e recuperação usam redirects fixos no mesmo domínio', async () => {
  const { gateway, fetchMock } = setup(() => json({ user, session: null }));
  await gateway.ready;
  for (const mode of ['signup', 'resend', 'recover'] as const)
    await gateway.submit(mode, user.email, 'senha-sintetica');
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    expect.stringContaining(
      '/signup?redirect_to=https%3A%2F%2Fapp.example.test%2Fconfirmar-email',
    ),
    expect.stringContaining(
      '/resend?redirect_to=https%3A%2F%2Fapp.example.test%2Fconfirmar-email',
    ),
    expect.stringContaining(
      '/recover?redirect_to=https%3A%2F%2Fapp.example.test%2Fredefinir-senha',
    ),
  ]);
  expect(gateway.getSnapshot().user).toBeNull();
});
it('redefine senha apenas com sessão e não devolve tokens à apresentação', async () => {
  const { gateway } = setup((url) =>
    json(url.includes('/user') ? { user } : session),
  );
  await gateway.ready;
  await expect(gateway.submit('reset', '', 'nova-senha')).rejects.toThrow();
  await gateway.submit('login', user.email, 'senha-sintetica');
  await gateway.submit('reset', '', 'nova-senha');
  expect(JSON.stringify(gateway.getSnapshot())).not.toContain(
    'synthetic-access',
  );
});
it('não libera área privada para conta sem confirmação', async () => {
  const { gateway } = setup(() =>
    json({ ...session, user: { ...user, email_confirmed_at: null } }),
  );
  await gateway.ready;
  await gateway.submit('login', user.email, 'senha-sintetica');
  expect(gateway.getSnapshot().user).toBeNull();
});
it('sanitiza falha da API e bloqueia acesso mesmo se revogação remota falhar', async () => {
  const { gateway } = setup((url) =>
    url.includes('/logout')
      ? json({ code: 'unexpected', msg: 'secret-detail' }, 400)
      : json(session),
  );
  await gateway.ready;
  await gateway.submit('login', user.email, 'senha-sintetica');
  await expect(gateway.logout()).rejects.toThrow('Não foi possível');
  expect(gateway.getSnapshot().user).toBeNull();
  expect(
    authError({ code: 'invalid_credentials', message: 'token' }).message,
  ).toBe('E-mail ou senha incorretos.');
  expect(authError(new Error('token')).message).not.toContain('token');
});
it('recuperação não revela inexistência da conta', async () => {
  const { gateway } = setup(() =>
    json({ code: 'user_not_found', msg: 'absent' }, 400),
  );
  await gateway.ready;
  await expect(
    gateway.submit('recover', user.email, ''),
  ).resolves.toBeUndefined();
});
