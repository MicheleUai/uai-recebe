// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { createSupabaseBrowserClient } from './client';

afterEach(() => vi.unstubAllGlobals());

it('SDK real prepara Auth e envia somente a chave pública em consultas REST', async () => {
  const fetchMock = vi.fn(
    async () =>
      new Response('[]', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
  );
  vi.stubGlobal('fetch', fetchMock);
  const client = createSupabaseBrowserClient({
    VITE_SUPABASE_URL: 'https://sdk-test.supabase.co',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic_only',
  });
  try {
    const session = await client.auth.getSession();
    expect(session.data.session).toBeNull();
    const result = await client.from('customers').select('id');
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
    const [url, options] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(String(url)).toBe(
      'https://sdk-test.supabase.co/rest/v1/customers?select=id',
    );
    expect(new Headers(options.headers).get('apikey')).toBe(
      'sb_publishable_synthetic_only',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    await client.auth.stopAutoRefresh();
  }
});
