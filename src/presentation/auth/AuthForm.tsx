import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  emailNotice,
  type AuthGateway,
  type AuthMode,
} from '../../application/auth';
import { validateAuth } from '../../domain/auth-validation';
import { navigate } from './navigation';
const titles = {
  login: 'Entrar',
  signup: 'Criar conta',
  recover: 'Recuperar senha',
  reset: 'Redefinir senha',
  resend: 'Reenviar confirmação',
};
export function AuthForm({
  gateway,
  mode,
}: {
  gateway: AuthGateway;
  mode: AuthMode;
}) {
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const needsPassword = ['login', 'signup', 'reset'].includes(mode);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get('email') ?? '').trim();
    const password = String(data.get('password') ?? '');
    const invalid = validateAuth(
      mode,
      email,
      password,
      String(data.get('confirmation') ?? ''),
    );
    setNotice('');
    setError(invalid);
    if (invalid) return;
    locked.current = true;
    setBusy(true);
    try {
      await gateway.submit(mode, email, password);
      form.reset();
      if (mode === 'login' || mode === 'reset') navigate('/app');
      else setNotice(emailNotice);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'Não foi possível concluir. Tente novamente.',
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="auth-card" aria-labelledby="auth-title">
      <h2 id="auth-title">{titles[mode]}</h2>
      {mode === 'signup' && <p>Confirme seu e-mail para acessar sua conta.</p>}
      <form onSubmit={submit} noValidate aria-busy={busy}>
        <fieldset disabled={busy}>
          {mode !== 'reset' && (
            <label>
              E-mail
              <input
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                required
                aria-describedby={error ? 'form-error' : undefined}
              />
            </label>
          )}
          {needsPassword && (
            <label>
              {mode === 'reset' ? 'Nova senha' : 'Senha'}
              <input
                name="password"
                type="password"
                autoComplete={
                  mode === 'login' ? 'current-password' : 'new-password'
                }
                maxLength={128}
                required
                aria-describedby={
                  mode === 'login' ? undefined : 'password-help'
                }
              />
            </label>
          )}
          {needsPassword && mode !== 'login' && (
            <>
              <p id="password-help">
                Use pelo menos 8 caracteres. Prefira uma senha longa e
                exclusiva.
              </p>
              <label>
                Confirmar senha
                <input
                  name="confirmation"
                  type="password"
                  autoComplete="new-password"
                  maxLength={128}
                  required
                />
              </label>
            </>
          )}
          {error && (
            <p id="form-error" role="alert">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          <button type="submit">{busy ? 'Aguarde…' : titles[mode]}</button>
        </fieldset>
      </form>
      <nav aria-label="Acesso à conta">
        {Object.entries({
          '/entrar': 'Entrar',
          '/cadastro': 'Criar conta',
          '/recuperar-senha': 'Esqueci minha senha',
          '/reenviar-confirmacao': 'Reenviar confirmação',
        }).map(([path, label]) => (
          <a
            key={path}
            href={path}
            onClick={(event) => {
              event.preventDefault();
              if (!busy) {
                navigate(path);
              }
            }}
          >
            {label}
          </a>
        ))}
      </nav>
    </section>
  );
}
