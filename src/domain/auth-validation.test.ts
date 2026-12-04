import { describe, expect, it } from 'vitest';
import { validateAuth } from './auth-validation';
describe('validação de autenticação', () => {
  it.each(['', 'sem-arroba', 'a@', 'a@b', ' a b@x.com'])(
    'rejeita e-mail inválido %s',
    (email) => {
      expect(validateAuth('login', email, 'senha', '')).toBe(
        'Informe um e-mail válido.',
      );
    },
  );
  it('normaliza espaços externos e aceita senha antiga curta no login', () => {
    expect(validateAuth('login', ' a@b.com ', 'curta', '')).toBe('');
  });
  it('limita tamanho e exige campos', () => {
    expect(
      validateAuth('login', 'a'.repeat(250) + '@b.com', 'x', ''),
    ).toContain('254');
    expect(validateAuth('login', 'a@b.com', '', '')).toContain(
      'Informe sua senha',
    );
    expect(validateAuth('signup', 'a@b.com', 'a'.repeat(129), '')).toContain(
      '128',
    );
    expect(validateAuth('signup', 'a@b.com', '1234567', '')).toContain(
      '8 caracteres',
    );
    expect(
      validateAuth('signup', 'a@b.com', '12345678', 'diferente'),
    ).toContain('coincidem');
  });
  it.each(['signup', 'reset'] as const)('aceita limites em %s', (mode) => {
    for (const length of [8, 128]) {
      const password = 'a'.repeat(length);
      expect(validateAuth(mode, 'a@b.com', password, password)).toBe('');
    }
  });
  it.each(['recover', 'resend'] as const)('%s não exige senha', (mode) => {
    expect(validateAuth(mode, 'a@b.com', '', '')).toBe('');
  });
});
