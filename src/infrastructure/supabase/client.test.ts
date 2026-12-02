import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { createSupabaseBrowserClient } from './client';
import { readSupabaseConfig } from './config';

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({ auth: {} })),
}));
afterEach(() => vi.clearAllMocks());
const env = {
  VITE_SUPABASE_URL: 'https://unit-test.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_synthetic_test_only',
};

describe('configuração Supabase', () => {
  it('cria cliente somente na chamada explícita, com Auth PKCE', () => {
    expect(createClient).not.toHaveBeenCalled();
    createSupabaseBrowserClient(env);
    expect(createClient).toHaveBeenCalledWith(
      env.VITE_SUPABASE_URL,
      env.VITE_SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          flowType: 'pkce',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      },
    );
  });
  it.each([
    'http://localhost:54321',
    'http://127.0.0.1:54321',
    'http://[::1]:54321',
  ])('aceita URL local %s', (url) => {
    expect(readSupabaseConfig({ ...env, VITE_SUPABASE_URL: url }).url).toBe(
      url,
    );
  });
  it.each([
    undefined,
    '',
    'invalid',
    'http://remote.example',
    'ftp://localhost',
    'https://user:password@unit-test.supabase.co',
    'https://unit-test.supabase.co?token=x',
    'https://unit-test.supabase.co#secret',
    'https://unit-test.supabase.co/rest/v1',
    'https://your-project.supabase.co',
  ])('rejeita URL inválida sem expor seu conteúdo: %s', (url) => {
    expect(() =>
      readSupabaseConfig({ ...env, VITE_SUPABASE_URL: url }),
    ).toThrow();
    expect(createClient).not.toHaveBeenCalled();
  });
  it.each([
    undefined,
    '',
    'sb_secret_synthetic',
    'service_role',
    'eyJ.synthetic.jwt',
    'sb_publishable_REPLACE_ME',
  ])('rejeita chave não pública ou placeholder', (key) => {
    expect(() =>
      createSupabaseBrowserClient({
        ...env,
        VITE_SUPABASE_PUBLISHABLE_KEY: key,
      }),
    ).toThrow();
    expect(createClient).not.toHaveBeenCalled();
  });
  it('normaliza espaços e barra final', () => {
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: ' https://unit-test.supabase.co/ ',
        VITE_SUPABASE_PUBLISHABLE_KEY: ' sb_publishable_synthetic ',
      }),
    ).toEqual({
      url: 'https://unit-test.supabase.co',
      publishableKey: 'sb_publishable_synthetic',
    });
  });
});

it('rejeita variáveis Supabase adicionais antes de criar cliente', () => {
  const unsafe = { ...env, VITE_SUPABASE_SERVICE_ROLE_KEY: 'synthetic-only' };
  expect(() => createSupabaseBrowserClient(unsafe)).toThrow();
  expect(createClient).not.toHaveBeenCalled();
});
