import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { AuthGateway, AuthMode, AuthState } from '../../application/auth';
import { authError } from './auth-errors';

export function createAuthGateway(client: SupabaseClient, origin: string) {
  let state: AuthState = {
    loading: true,
    user: null,
    recovery: false,
    error: '',
  };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  let revision = 0;
  const publish = (next: AuthState) => {
    if (disposed) return;
    state = next;
    listeners.forEach((listener) => listener());
  };
  const accept = (session: Session | null, recovery = false) => {
    clearTimeout(timer);
    const valid =
      session?.user.email_confirmed_at &&
      (session.expires_at ?? 0) * 1000 > Date.now();
    publish({
      loading: false,
      recovery: Boolean(valid && recovery),
      error: valid ? '' : state.error,
      user: valid
        ? { id: session.user.id, email: session.user.email ?? '' }
        : null,
    });
    if (valid)
      timer = setTimeout(
        () => accept(null),
        Math.min(session.expires_at! * 1000 - Date.now(), 2147483647),
      );
  };
  const {
    data: { subscription },
  } = client.auth.onAuthStateChange((event, session) => {
    revision++;
    accept(
      session,
      event === 'PASSWORD_RECOVERY' ||
        (state.recovery && event !== 'SIGNED_OUT'),
    );
  });
  const ready = (async () => {
    try {
      const { error } = await client.auth.initialize();
      if (error) throw error;
      const current = revision;
      const result = await client.auth.getSession();
      if (result.error) throw result.error;
      if (current === revision) accept(result.data.session, state.recovery);
    } catch {
      publish({
        loading: false,
        user: null,
        recovery: false,
        error:
          'Não foi possível validar a sessão ou o link. Entre novamente ou solicite outro e-mail.',
      });
    }
  })();
  const gateway: AuthGateway = {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async submit(mode: AuthMode, email: string, password: string) {
      try {
        let error;
        const emailRedirectTo = new URL('/confirmar-email', origin).href;
        if (mode === 'login')
          ({ error } = await client.auth.signInWithPassword({
            email,
            password,
          }));
        if (mode === 'signup')
          ({ error } = await client.auth.signUp({
            email,
            password,
            options: { emailRedirectTo },
          }));
        if (mode === 'resend')
          ({ error } = await client.auth.resend({
            type: 'signup',
            email,
            options: { emailRedirectTo },
          }));
        if (mode === 'recover')
          ({ error } = await client.auth.resetPasswordForEmail(email, {
            redirectTo: new URL('/redefinir-senha', origin).href,
          }));
        if (mode === 'reset') {
          if (!state.user) throw new Error();
          ({ error } = await client.auth.updateUser({ password }));
          if (!error) publish({ ...state, recovery: false });
        }
        // Do not reveal whether an address is registered.
        if (
          error &&
          ['signup', 'resend', 'recover'].includes(mode) &&
          ['user_already_exists', 'email_exists', 'user_not_found'].includes(
            error.code ?? '',
          )
        )
          return;
        if (error) throw error;
      } catch (error) {
        throw authError(error);
      }
    },
    async logout() {
      try {
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) throw error;
        accept(null);
      } catch (error) {
        if (!state.user)
          publish({
            ...state,
            error:
              'Você saiu deste aparelho, mas não foi possível confirmar a revogação no servidor.',
          });
        throw authError(error);
      }
    },
  };
  return Object.assign(gateway, {
    ready,
    dispose() {
      disposed = true;
      clearTimeout(timer);
      subscription.unsubscribe();
      listeners.clear();
    },
  });
}
