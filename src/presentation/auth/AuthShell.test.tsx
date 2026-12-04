import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { AuthGateway, AuthState } from '../../application/auth';
import { AuthShell } from './AuthShell';
function setup(initial: Partial<AuthState> = {}) {
  let state: AuthState = {
    loading: false,
    user: null,
    recovery: false,
    error: '',
    ...initial,
  };
  const listeners = new Set<() => void>();
  const gateway: AuthGateway = {
    getSnapshot: () => state,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    submit: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(undefined),
  };
  const update = (next: Partial<AuthState>) =>
    act(() => {
      state = { ...state, ...next };
      listeners.forEach((fn) => fn());
    });
  render(<AuthShell gateway={gateway} />);
  return { gateway, update };
}
beforeEach(() => window.history.replaceState(null, '', '/entrar'));
it('protege URL privada e aguarda inicialização sem mostrar conteúdo privado', () => {
  window.history.replaceState(null, '', '/app/clientes');
  const { update } = setup({ loading: true });
  expect(screen.getByRole('status')).toHaveTextContent('Verificando sessão');
  expect(screen.queryByLabelText('Área privada')).toBeNull();
  update({ loading: false });
  expect(window.location.pathname).toBe('/entrar');
});
it('bloqueia envio inválido e exibe erro em português', async () => {
  const { gateway } = setup();
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(screen.getByRole('alert')).toHaveTextContent('e-mail válido');
  expect(gateway.submit).not.toHaveBeenCalled();
});
it('previne envio duplicado e não perde a mensagem de erro', async () => {
  const { gateway } = setup();
  let reject!: (error: Error) => void;
  vi.mocked(gateway.submit).mockImplementation(
    () =>
      new Promise((_, no) => {
        reject = no;
      }),
  );
  fireEvent.change(screen.getByLabelText('E-mail'), {
    target: { value: 'a@example.test' },
  });
  fireEvent.change(screen.getByLabelText('Senha'), {
    target: { value: 'senha' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  expect(screen.getByRole('button', { name: 'Aguarde…' })).toBeDisabled();
  fireEvent.submit(screen.getByLabelText('E-mail').closest('form')!);
  await act(async () => reject(new Error('E-mail ou senha incorretos.')));
  expect(gateway.submit).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('alert')).toHaveTextContent('incorretos');
});
it('remove área privada quando sessão termina e trata recuperação', () => {
  const user = { id: 'a', email: 'a@example.test' };
  const { update } = setup({ user });
  expect(screen.getByLabelText('Área privada')).toBeVisible();
  update({ recovery: true });
  expect(
    screen.getByRole('heading', { name: 'Redefinir senha' }),
  ).toBeVisible();
  expect(screen.queryByLabelText('Área privada')).toBeNull();
  update({ user: null, recovery: false });
  expect(
    screen.getByRole('heading', { name: 'Link inválido ou expirado' }),
  ).toBeVisible();
});
it('recuperação apresenta mensagem neutra e limpa o formulário', async () => {
  window.history.replaceState(null, '', '/recuperar-senha');
  setup();
  fireEvent.change(screen.getByLabelText('E-mail'), {
    target: { value: 'a@example.test' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Recuperar senha' }));
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent(
      'Se o endereço estiver elegível',
    ),
  );
  expect(screen.getByLabelText('E-mail')).toHaveValue('');
});
it('logout bloqueia cliques repetidos e redireciona após encerrar sessão', async () => {
  const { gateway, update } = setup({
    user: { id: 'a', email: 'a@example.test' },
  });
  let finish!: () => void;
  vi.mocked(gateway.logout).mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
  expect(screen.getByRole('button', { name: 'Saindo…' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Saindo…' }));
  expect(gateway.logout).toHaveBeenCalledTimes(1);
  update({ user: null });
  await act(async () => finish());
  expect(screen.queryByLabelText('Área privada')).toBeNull();
  expect(window.location.pathname).toBe('/entrar');
});
it('navegação pelo histórico troca o formulário público', () => {
  setup();
  fireEvent.click(screen.getByRole('link', { name: 'Criar conta' }));
  expect(screen.getByLabelText('Confirmar senha')).toBeVisible();
  act(() => {
    window.history.replaceState(null, '', '/entrar');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(screen.queryByLabelText('Confirmar senha')).toBeNull();
  expect(screen.getByRole('heading', { name: 'Entrar' })).toBeVisible();
});
