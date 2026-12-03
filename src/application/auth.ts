export type AuthMode = 'login' | 'signup' | 'recover' | 'reset' | 'resend';
export type AuthUser = { id: string; email: string };
export type AuthState = {
  loading: boolean;
  user: AuthUser | null;
  recovery: boolean;
  error: string;
};
export interface AuthGateway {
  getSnapshot(): AuthState;
  subscribe(listener: () => void): () => void;
  submit(mode: AuthMode, email: string, password: string): Promise<void>;
  logout(): Promise<void>;
}
export const emailNotice =
  'Se o endereço estiver elegível, você receberá um e-mail. Confira também o spam e abra o link neste navegador.';
