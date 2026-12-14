import { test, expect, signInAdmin } from './fixtures.mjs';

test('mobile sales reconcile signed receipts and separate current pipeline', async ({ page, api }) => {
  const date = '2025-01-12T12:00:00.000Z';
  const { account } = await api.account('Dashboard fixture', { last_order_at: date }, { stage: 'recurring', value: 500, stage_changed_at: date, next_followup_at: date });
  for (const amount of [100, -25]) await api.call('POST','/api/collections/touches/records', { account: account.id, type: 'order', source:'loyverse', external_id: 'loyverse:test' + amount, occurred_at: date, summary: 'Fixture', amount },'super');
  await signInAdmin(page);
  await page.locator('[data-route=sales]').click();
  await page.setViewportSize({width: 390, height: 844});
  await page.getByLabel('Account filter').selectOption(account.id);
  const metrics = page.locator('#metrics');
  await expect(metrics).toContainText('2025-01 · 1 order · 75.00');
  await expect(metrics).toContainText('Conversion 100%');
  await expect(metrics).toContainText('500.00');
  await expect(metrics.locator('a').first()).toHaveAttribute('href', '#/account/' + account.id);
  expect(await metrics.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.getByLabel('POS from').fill('2025-02-01');
  await expect(metrics).toContainText('No POS sales');
  await page.getByLabel('POS through').fill('2025-01-01');
  await expect(metrics).toContainText('Choose a start date');
});

test('sales load failure is visible and offers navigation', async ({ page }) => {
  await signInAdmin(page);
  await page.route('**/api/collections/touches/records?*', route => route.fulfill({ status: 500, json: { message: 'Unavailable' } }));
  await page.locator('[data-route=sales]').click();
  await expect(page.getByRole('heading', {name: 'Could not load this page'})).toBeVisible();
});

test('stage history ignores forged edits and preserves completed visits', async ({ api, page }) => {
  const { deal, account } = await api.account('Stage history test');
  const moved = await api.update('deals', deal.id, { stage: 'proposal', stage_history: '[{}]' });
  const edited = await api.update('deals', deal.id, { title: 'Revised', stage_history: '[]' });
  expect(JSON.parse(edited.stage_history)).toEqual([{ stage: 'prospect', entered: deal.stage_changed_at, exited: expect.any(String) }]);
  expect(edited.stage_changed_at).toEqual(moved.stage_changed_at);
  await signInAdmin(page);
  await page.locator('[data-route=sales]').click();
  await page.getByLabel('Account filter').selectOption(account.id);
  await expect(page.locator('#metrics')).toContainText('completed visits: 0.0 days');
});
