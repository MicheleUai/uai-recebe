import { test, expect, session } from './auth-fixture';
test('confirma e-mail via troca PKCE e limpa o código da URL', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'sb-auth-auth-token-code-verifier',
      JSON.stringify('synthetic-verifier'),
    ),
  );
  await page.goto('/confirmar-email?code=synthetic-code');
  await expect(page.getByLabel('Área privada')).toBeVisible();
  await expect(page).toHaveURL(/\/app$/);
});
test('recuperação PKCE mantém formulário após recarga e altera senha', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'sb-auth-auth-token-code-verifier',
      JSON.stringify('synthetic-verifier/recovery'),
    ),
  );
  await page.goto('/redefinir-senha?code=synthetic-code');
  await expect(page.getByLabel('Nova senha')).toBeVisible();
  await expect(page.getByLabel('Área privada')).toHaveCount(0);
  await page.reload();
  await page
    .getByLabel('Nova senha', { exact: true })
    .fill('nova-senha-ficticia');
  await page.getByLabel('Confirmar senha').fill('nova-senha-ficticia');
  await page.getByRole('button', { name: 'Redefinir senha' }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByLabel('Área privada')).toBeVisible();
});
test('link expirado apresenta erro sem expor detalhe remoto', async ({
  page,
}) => {
  await page.route('**/auth/v1/token*', (route) =>
    route.fulfill({
      status: 400,
      headers: {
        'Content-Type': 'application/json',
        'X-Supabase-Api-Version': '2024-01-01',
        'Access-Control-Expose-Headers': 'X-Supabase-Api-Version',
      },
      body: JSON.stringify({
        code: 'flow_state_expired',
        msg: 'sensitive-debug-detail',
      }),
    }),
  );
  await page.addInitScript(() =>
    localStorage.setItem(
      'sb-auth-auth-token-code-verifier',
      JSON.stringify('synthetic-verifier'),
    ),
  );
  await page.goto('/confirmar-email?code=expired');
  await expect(page.getByRole('alert')).toContainText(
    'Não foi possível validar',
  );
  await expect(page.getByLabel('Área privada')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(
    'sensitive-debug-detail',
  );
});
test('refresh revogado bloqueia sessão persistida', async ({ page }) => {
  await page.route('**/auth/v1/token*', (route) =>
    route.fulfill({
      status: 400,
      headers: {
        'Content-Type': 'application/json',
        'X-Supabase-Api-Version': '2024-01-01',
        'Access-Control-Expose-Headers': 'X-Supabase-Api-Version',
      },
      body: JSON.stringify({ code: 'refresh_token_not_found', msg: 'revoked' }),
    }),
  );
  await page.addInitScript(
    (value) =>
      localStorage.setItem('sb-auth-auth-token', JSON.stringify(value)),
    { ...session, expires_at: Math.floor(Date.now() / 1000) - 120 },
  );
  await page.goto('/app');
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByLabel('Área privada')).toHaveCount(0);
});
