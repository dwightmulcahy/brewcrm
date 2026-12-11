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

test('Spanish settings, product, account and activity forms use translated controls', async ({page})=>{
  await page.goto('/');
  await page.locator('#language').selectOption('es');
  await page.getByLabel('Correo electrónico').fill(E2E.admin.email);
  await page.getByLabel('Contraseña',{exact:true}).fill(E2E.admin.password);
  await page.getByText('Iniciar sesión',{exact:true}).click();
  await page.locator('[data-route=settings]').click();
  await expect(page.locator('#app')).toContainText('Usuarios y copias de seguridad');
  await page.locator('[data-route=products]').click();
  await page.getByText('Agregar producto').click();
  await expect(page.locator('dialog')).toContainText('Presentación');
  await page.locator('dialog').getByText('Cancelar').click();
  await page.locator('[data-route=accounts]').click();
  await page.getByText('Nueva cuenta').click();
  await page.locator('dialog [name=name]').fill('Demo español');
  await page.locator('dialog [name=type]').selectOption('restaurant');
  await page.getByText('Crear cuenta').click();
  await expect(page.locator('h1')).toHaveText('Demo español');
  await page.locator('#logHere').click();
  await expect(page.locator('dialog')).toContainText('Guardar actividad');
});
