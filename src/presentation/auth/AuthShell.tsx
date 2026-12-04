import { useEffect, useState, useSyncExternalStore } from 'react';
import type { AuthGateway, AuthMode } from '../../application/auth';
import { AuthForm } from './AuthForm';
import { navigate, usePath } from './navigation';
const routes: Record<string, AuthMode> = {
  '/entrar': 'login',
  '/cadastro': 'signup',
  '/recuperar-senha': 'recover',
  '/reenviar-confirmacao': 'resend',
};
export function AuthShell({ gateway }: { gateway: AuthGateway }) {
  const state = useSyncExternalStore(gateway.subscribe, gateway.getSnapshot);
  const path = usePath();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reset = state.recovery || path === '/redefinir-senha';
  useEffect(() => {
    if (state.loading) return;
    if (state.recovery && path !== '/redefinir-senha')
      navigate('/redefinir-senha');
    else if (path === '/confirmar-email' && state.user) navigate('/app');
    else if (
      !state.user &&
      !routes[path] &&
      !['/redefinir-senha', '/confirmar-email'].includes(path)
    )
      navigate('/entrar');
  }, [state.loading, state.user, state.recovery, path]);
  if (state.loading) return <p role="status">Verificando sessão…</p>;
  if (reset)
    return state.user ? (
      <AuthForm key="reset" gateway={gateway} mode="reset" />
    ) : (
      <section className="auth-card">
        <h2>Link inválido ou expirado</h2>
        <p>Solicite outro e-mail e abra o link neste navegador.</p>
        <a href="/recuperar-senha">Recuperar senha</a>
      </section>
    );
  if (state.user)
    return (
      <section className="auth-card" aria-label="Área privada">
        <h2>Sua conta</h2>
        <p>Você está conectado como {state.user.email}.</p>
        <p>Seu espaço para acompanhar vendas e recebimentos.</p>
        {error && <p role="alert">{error}</p>}
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await gateway.logout();
              navigate('/entrar');
            } catch (failure) {
              setError(
                failure instanceof Error
                  ? failure.message
                  : 'Não foi possível sair. Tente novamente.',
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? 'Saindo…' : 'Sair'}
        </button>
      </section>
    );
  return (
    <>
      {state.error && <p role="alert">{state.error}</p>}
      {path === '/confirmar-email' && (
        <p role="status">
          Confirme seu e-mail pelo link recebido. Se expirou, solicite outro.
        </p>
      )}
      <AuthForm key={path} gateway={gateway} mode={routes[path] ?? 'login'} />
    </>
  );
}
