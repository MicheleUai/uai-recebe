export function authError(error: unknown): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String(error.code)
      : '';
  const messages: Record<string, string> = {
    invalid_credentials: 'E-mail ou senha incorretos.',
    email_not_confirmed: 'Confirme seu e-mail antes de entrar.',
    weak_password: 'Escolha uma senha mais forte, com pelo menos 8 caracteres.',
    same_password: 'Escolha uma senha diferente da atual.',
    over_request_rate_limit: 'Muitas tentativas. Aguarde alguns minutos.',
    over_email_send_rate_limit: 'Muitos envios. Aguarde alguns minutos.',
    otp_expired: 'Link inválido ou expirado. Solicite um novo e-mail.',
    bad_code_verifier: 'Abra o link no navegador em que solicitou o e-mail.',
    flow_state_not_found: 'Link inválido ou expirado. Solicite um novo e-mail.',
  };
  return new Error(
    messages[code] ??
      'Não foi possível concluir. Confira sua conexão e tente novamente.',
  );
}
