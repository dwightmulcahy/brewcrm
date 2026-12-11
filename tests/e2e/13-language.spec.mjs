import { test, expect, E2E } from './fixtures.mjs';

test('language persists and never translates account data', async ({ page, api }) => {
  await api.account('Settings', {}, {value: 1500});
  await page.goto('/');
  await page.locator('#language').selectOption('es');
  await expect(page.locator('html')).toHaveAttribute('lang','es-CR');
  await page.reload();
  await page.getByLabel('Correo electrónico').fill(E2E.admin.email);
  await page.getByLabel('Contraseña', {exact:true}).fill(E2E.admin.password);
  await page.getByRole('button', {name:'Iniciar sesión'}).click();
  await expect(page.getByRole('heading',{name:'Oportunidades'})).toBeVisible();
  await expect(page.locator('.deal .name', {hasText:'Settings'}).first()).toHaveText('Settings');
  await expect(page.locator('#board')).toContainText('CRC');
  await page.locator('[data-route=sales]').click();
  await expect(page.locator('h1')).toHaveText('Panel de ventas');
  await page.locator('#language').selectOption('en');
  await expect(page.locator('h1')).toHaveText('Sales dashboard');
});
