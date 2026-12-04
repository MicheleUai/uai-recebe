import { test, expect } from './auth-fixture';
test('protege acesso direto, informa erro e permite login, recarga e logout', async ({
  page,
}) => {
  await page.goto('/app/clientes');
  await expect(page).toHaveURL(/\/entrar$/);
  await expect(page.getByLabel('Área privada')).toHaveCount(0);
  await page.getByLabel('E-mail', { exact: true }).fill('ana@example.test');
  await page.getByLabel('Senha', { exact: true }).fill('senha-errada');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(
    'E-mail ou senha incorretos.',
  );
  await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page.getByLabel('Área privada')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Área privada')).toBeVisible();
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page.getByLabel('Área privada')).toHaveCount(0);
  await page.goto('/app');
  await expect(page).toHaveURL(/\/entrar$/);
});
test('cadastro valida confirmação e orienta verificação de e-mail', async ({
  page,
}) => {
  await page.goto('/cadastro');
  await page.getByLabel('E-mail', { exact: true }).fill('ana@example.test');
  await page.getByLabel('Senha', { exact: true }).fill('senha-ficticia');
  await page.getByLabel('Confirmar senha').fill('outra-senha');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('alert')).toHaveText('As senhas não coincidem.');
  await page.getByLabel('Confirmar senha').fill('senha-ficticia');
  await page.getByRole('button', { name: 'Criar conta' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Se o endereço estiver elegível',
  );
  await expect(page.getByLabel('Área privada')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
test('recuperação e reenvio usam respostas neutras', async ({ page }) => {
  for (const [path, title] of [
    ['/recuperar-senha', 'Recuperar senha'],
    ['/reenviar-confirmacao', 'Reenviar confirmação'],
  ]) {
    await page.goto(path);
    await page
      .getByLabel('E-mail', { exact: true })
      .fill('ausente@example.test');
    await page.getByRole('button', { name: title, exact: true }).click();
    await expect(page.getByRole('status')).toContainText(
      'Se o endereço estiver elegível',
    );
  }
});
test('link de recuperação ausente nunca permite redefinição', async ({
  page,
}) => {
  await page.goto('/redefinir-senha');
  await expect(
    page.getByRole('heading', { name: 'Link inválido ou expirado' }),
  ).toBeVisible();
  await expect(page.getByLabel('Nova senha')).toHaveCount(0);
});
