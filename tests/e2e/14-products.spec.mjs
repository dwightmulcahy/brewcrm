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
  await page.getByLabel('Reorder window').selectOption('30');
  await expect(page.locator('#reorderEvidence')).toContainText('Too few comparable intervals');
  await page.locator('#customerHealth summary').click();
  await expect(page.locator('#customerHealth')).toContainText('Recency');
  await page.keyboard.press('Escape');
  await add(5);
  await open.click();
  await expect(dialog(page)).toContainText('Typical interval 14 days');
  await expect(dialog(page)).not.toContainText('overdue');
});

test('effective mappings preserve signed volume and stop flagging exclusions',async({page,api})=>{
  const {account}=await api.account('Package history');
  const product=await api.call('POST','/api/collections/products/records',{name:'Pale Ale',origin_kind:'brewed',pack:'can',active:true},'super');
  for(const [date,quantity] of [['2026-06-01',-2],['2026-09-01',3]]) await api.call('POST','/api/collections/touches/records',{
    account:account.id,type:'order',source:'loyverse',summary:'Sale',external_id:'loyverse:history'+date,occurred_at:date+'T12:00:00Z',
    pos_lines:JSON.stringify([{variant:'seasonal-can',quantity,name:'Pale'},{variant:'snack',quantity:1,name:'Snack'}])
  },'super');
  await signInAdmin(page);
  await page.locator('[data-route=products]').click();
  await page.getByText('POS mappings').click();
  const row=id=>page.locator('.panel').filter({hasText:id});
  const dlg=dialog(page);
  const save=async pack=>{
    await dlg.getByLabel('Sales format').selectOption(pack);
    await dlg.getByText('Save mapping').click();
    await expect(dlg).toHaveCount(0);
  };
  await row('snack').getByText('Map',{exact:true}).click();
  await save('excluded');
  await expect(row('snack')).toHaveCount(1);
  await row('seasonal-can').getByText('Map',{exact:true}).click();
  await dlg.getByLabel('Catalog product').selectOption(product.id);
  await save('can16');
  await page.getByText('Add effective date').click();
  await dlg.getByLabel('Variant ID').fill('seasonal-can');
  await dlg.getByLabel('Effective from').fill('2026-07-01');
  await dlg.getByLabel('Catalog product').selectOption(product.id);
  await save('can12');
  await row('snack').getByText('Correct').click();
  await save('nonbeer');
  await expect(row('snack')).toContainText('Non-beer');
  await page.locator('#backCatalog').click();
  await page.goto('/#/account/'+account.id);
  await page.getByRole('button',{name:'Product history'}).click();
  await expect(dlg).toContainText('16 oz can · -0.946 L');
  await expect(dlg).toContainText('12 oz can · 1.065 L');
  await page.keyboard.press('Escape');
  await page.locator('[data-route=sales]').click();
  if (!await page.locator('#salesReports').evaluate(el=>el.open)) await page.locator('#salesReports > summary').click();
  await page.getByText('Product volume CSV').click();
  await page.getByLabel('Mapped beer').selectOption(product.id);
  await page.getByLabel('Package filter').selectOption('can12');
  await page.getByLabel('Receipt channel').selectOption('unclassified');
  const pending=page.waitForEvent('download');
  await page.getByText('Export volume').click();
  const file=await pending;
  const csv=await (await import('node:fs/promises')).readFile(await file.path(),'utf8');
  expect(csv).toContain('Pale Ale');
  expect(csv).toContain(',3,1.065,0');
  expect(csv).not.toContain('can16');
});

test('mobile account net revenue drills down to signed POS receipts',async({page,api})=>{
  const {account}=await api.account('Rolling sales');
  for(const amount of [30,-5]) await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Purchase',amount,external_id:'loyverse:rolling'+amount,occurred_at:new Date(Date.now()-86400000).toISOString()},'super');
  await signInAdmin(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/#/account/'+account.id);
  await page.getByRole('button',{name:'Product history'}).click();
  const report=page.locator('#purchaseReport');
  await report.locator('summary').first().click();
  await expect(report).toContainText(/30 days · \w+ 25.00 net · 0.00 L \(partial\) · 1 order/);
  await report.locator('details summary').first().click();
  await expect(report.getByText(/loyverse:rolling-5/)).toBeVisible();
});

test('monthly pace compares active estimates with net receipts and flags incomplete liters',async({page,api})=>{
  const {account}=await api.account('Pace',{}, {stage:'recurring',value:200,est_liters_month:50});
  await signInAdmin(page);
  await page.goto('/#/account/'+account.id);
  const open=page.getByRole('button',{name:'Product history'});
  await open.click();
  const pace=page.locator('#monthPace');
  await pace.locator('summary').click();
  await expect(pace).toContainText('0.00 L of 50.00 L');
  await page.keyboard.press('Escape');
  await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Purchase',amount:100,occurred_at:new Date().toISOString()},'super');
  await open.click();
  await pace.locator('summary').click();
  await expect(pace).toContainText('50%');
  await expect(pace).toContainText('Volume comparison unavailable');
});

test('seasonality compares only observed repeated months and preserves partial coverage',async({page,api})=>{
  const {account}=await api.account('Seasonal');
  for(const [date,amount] of [['2021-05',25],['2022-05',45],['2022-04',70]]) {
    await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Sale',amount,external_id:'loyverse:season'+date,occurred_at:date+'-12T12:00:00Z'},'super');
  }
  await signInAdmin(page);
  await page.goto('/#/account/'+account.id);
  await page.getByRole('button',{name:'Product history'}).click();
  await page.locator('#purchaseReport > summary').click();
  await page.locator('#seasonalSales summary').click();
  await expect(page.locator('#seasonalSales')).toContainText(/May · 2 years · \w+ 35.00 net · 0.00 L \(partial\)/);
  await expect(page.locator('#seasonalSales')).not.toContainText('April');
  await expect(page.locator('#purchaseReport')).toContainText('Average volume per sale before refunds · Unavailable');
});

test('mobile visit preparation falls back safely when commitments cannot be verified',async({page,api})=>{
  const {account}=await api.account('Visit preparation');
  await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Sale',amount:99,occurred_at:'2024-03-10T12:00:00Z'},'super');
  await signInAdmin(page);
  await page.setViewportSize({width:390,height:844});
  await page.route('**/api/crm/v1/orders',r=>r.abort());
  await page.goto('/#/account/'+account.id);
  await page.getByRole('button',{name:'Product history'}).click();
  const brief=page.locator('#visitBrief');
  await brief.locator('summary').click();
  await expect(brief).toContainText('Confirm outstanding deliveries');
  await expect(brief).toContainText('2024-03-10');
  await expect(brief).not.toContainText('Confirm the next order around');
});
