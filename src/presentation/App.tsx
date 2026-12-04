import type { AuthGateway } from '../application/auth';
import { AuthShell } from './auth/AuthShell';
export function App({ auth }: { auth?: AuthGateway }) {
  return (
    <main>
      <header>
        <h1>Uai Recebe</h1>
        <p>Suas vendas, organizadas.</p>
      </header>
      {auth ? (
        <AuthShell gateway={auth} />
      ) : (
        <p role="alert">Acesso indisponível. Tente novamente mais tarde.</p>
      )}
    </main>
  );
}
