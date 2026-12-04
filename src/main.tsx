import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './presentation/App';
import { createSupabaseBrowserClient } from './infrastructure/supabase/client';
import { createAuthGateway } from './infrastructure/supabase/auth-gateway';
import './presentation/styles.css';
const root = document.getElementById('root');
if (!root) throw new Error('Elemento raiz da aplicação não encontrado.');
let auth: ReturnType<typeof createAuthGateway> | undefined;
try {
  auth = createAuthGateway(
    createSupabaseBrowserClient(import.meta.env),
    window.location.origin,
  );
} catch {
  /* Configuration errors must not disclose environment values. */
}
void auth?.ready.then(() => {
  if (
    ['/confirmar-email', '/redefinir-senha'].includes(window.location.pathname)
  )
    window.history.replaceState(null, '', window.location.pathname);
});
if (import.meta.hot) import.meta.hot.dispose(() => auth?.dispose());
createRoot(root).render(
  <StrictMode>
    <App auth={auth} />
  </StrictMode>,
);
