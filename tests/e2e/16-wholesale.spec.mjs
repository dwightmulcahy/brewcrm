import {test,expect,signInAdmin,dialog} from './fixtures.mjs';

test('wholesale projection refresh and cancellation across the PocketBase boundary',async ({page,api})=>{
  const {account} = await api.account('Private account');
  const product = await api.call('POST','/api/crm/products',{name:'Wholesale fixture',pack:'sixtel',active:true,origin_kind:'brewed',variant_key:'wh-test',crc:50000,usd:110});
  await api.call('POST','/api/crm/product-events',{account:account.id,product:product.id,kind:'quote',quantity:2,currency:'CRC'});
  await signInAdmin(page);
  await page.goto('/#/account/'+account.id);
  await page.getByRole('button',{name:'Product history'}).click();
  const dlg = dialog(page);
  await dlg.locator('#wholesale > summary').click();
  await dlg.locator('#whState').selectOption('committed');
  await dlg.locator('#whSave').click();
  const status = dlg.locator('#whStatus');
  await expect(status).toContainText('committed · 39120 ml');
  await expect(status).toContainText('Capacity');
  await expect(status).toContainText('Shortfall 38120 ml');
  await dlg.locator('#whRefresh').click();
  await expect(status).toContainText('39120 ml');
  await dlg.locator('#whState').selectOption('cancelled');
  await dlg.locator('#whSave').click();
  await expect(status).toContainText('cancelled · 0 ml');
  await expect(status).toContainText('Available 1000 ml');
});
