export function validateAuth(
  mode: 'login' | 'signup' | 'recover' | 'reset' | 'resend',
  email: string,
  password: string,
  confirmation: string,
): string {
  if (mode !== 'reset' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    return 'Informe um e-mail válido.';
  if (email.trim().length > 254) return 'O e-mail deve ter até 254 caracteres.';
  if (mode === 'recover' || mode === 'resend') return '';
  if (!password) return 'Informe sua senha.';
  if (password.length > 128) return 'A senha deve ter até 128 caracteres.';
  if (mode !== 'login' && password.length < 8)
    return 'Use uma senha com pelo menos 8 caracteres.';
  if (mode !== 'login' && password !== confirmation)
    return 'As senhas não coincidem.';
  return '';
}
