import { test as base, expect } from '@playwright/test';
export const user = {
  id: '11111111-1111-4111-8111-111111111111',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'ana@example.test',
  email_confirmed_at: '2026-01-01',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01',
};
export const session = {
  access_token: 'synthetic-access',
  refresh_token: 'synthetic-refresh',
  token_type: 'bearer',
  expires_in: 3600,
  user,
};
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === 'http://127.0.0.1:4173') return route.continue();
      if (url.origin !== 'https://auth.example.test') return route.abort();
      const headers = {
        'Content-Type': 'application/json',
        'X-Supabase-Api-Version': '2024-01-01',
        'Access-Control-Expose-Headers': 'X-Supabase-Api-Version',
      };
      if (url.pathname.endsWith('/token')) {
        const data = route.request().postDataJSON();
        if (data.password === 'senha-errada')
          return route.fulfill({
            status: 400,
            headers,
            body: JSON.stringify({
              code: 'invalid_credentials',
              msg: 'Invalid credentials',
            }),
          });
        return route.fulfill({
          status: 200,
          headers,
          body: JSON.stringify(session),
        });
      }
      if (url.pathname.endsWith('/logout'))
        return route.fulfill({ status: 204 });
      if (url.pathname.endsWith('/user'))
        return route.fulfill({
          status: 200,
          headers,
          body: JSON.stringify({ user }),
        });
      return route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify({ user, session: null }),
      });
    });
    await use(page);
  },
});
export { expect };
