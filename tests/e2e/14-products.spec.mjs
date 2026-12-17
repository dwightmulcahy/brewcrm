import {test,expect,signInAdmin,dialog,toast} from './fixtures.mjs';

test('catalog, account quote snapshots and signed product history',async ({page,api})=>{
  const {account} = await api.account('Catalog account');
  await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Refund',occurred_at:new Date().toISOString(),pos_lines:JSON.stringify([{variant:'v1',name:'IPA',quantity:-2,unit:10,currency:'USD'}])},'super');
  await signInAdmin(page);
  await page.locator('[data-route=products]').click();
  await page.getByText('Add product').click();
  const dlg = dialog(page);
  await dlg.getByLabel('Name').fill('Keg IPA');
  await dlg.getByLabel('Package').selectOption('sixtel');
  await dlg.getByLabel('Loyverse variant ID').fill('v1');
  await dlg.getByLabel('CRC').fill('50000');
  await dlg.getByLabel('USD').fill('120.25');
  await dlg.getByText('Save').click();
  await expect(page.locator('#app')).toContainText('120.25');
  await page.locator('[data-product]').first().click();
  await dlg.getByText('Save').click();
  await expect(dlg).toHaveCount(0);
  await page.goto('/#/account/'+account.id);
  await page.getByRole('button',{name:'Product history'}).click();
  await expect(dlg).toContainText('-2 × IPA');
  await dlg.getByLabel('Quantity').fill('2');
  await dlg.getByLabel('Currency').selectOption('USD');
  await dlg.getByText('Save').click();
  await expect(toast(page)).toHaveText('USD 240.50');
  await page.getByRole('button',{name:'Product history'}).click();
  await expect(dlg).toContainText('quote · 2 × Keg IPA (sixtel) · USD 240.50');
});

test('observed intervals distinguish overdue from upcoming purchases',async({page,api})=>{
  const {account}=await api.account('Cadence');
  const add=days=>api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Sale',amount:20,occurred_at:new Date(Date.now()-days*86400000).toISOString()},'super');
  for(const days of [61,47,33,19]) await add(days);
  await signInAdmin(page);
  await page.goto('/#/account/'+account.id);
  const open=page.getByRole('button',{name:'Product history'});
  await open.click();
  await expect(dialog(page)).toContainText('5 days overdue');
  await page.keyboard.press('Escape');
  await add(5);
  await open.click();
  await expect(dialog(page)).toContainText('Typical interval 14 days');
  await expect(dialog(page)).not.toContainText('overdue');
});
