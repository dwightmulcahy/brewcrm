import {test,expect,signInAdmin,dialog,toast} from './fixtures.mjs';
test('deal calculates package quantities and negotiated prices, persists and protects totals',async({page,api,request})=>{
  const {account,deal}=await api.account('Package deal fixture',{}, {title:'Existing deal',currency:'USD',value:150,est_liters_month:30});
  await signInAdmin(page);await page.goto('/#/account/'+account.id);
  await page.locator('[data-edit-deal="'+deal.id+'"]').click();
  const dlg=dialog(page);
  await expect(dlg.getByLabel('Value per month')).toHaveValue('150');
  await expect(dlg.getByLabel('Est. liters per month')).toHaveValue('30');
  const equivalents=dlg.locator('#dealVolumeEquivalents');
  await expect(equivalents).toHaveText('Volume equivalents (approx.): 85 12 oz cans · 63 16 oz cans · 1.53 Sixtel (1/6 bbl)');
  await dlg.getByLabel('Est. liters per month').fill('60');
  await expect(equivalents).toHaveText('Volume equivalents (approx.): 169 12 oz cans · 127 16 oz cans · 3.07 Sixtel (1/6 bbl)');
  const toggle=dlg.getByLabel('Calculate from package quantities');
  await toggle.check();await expect(dlg.getByLabel('Est. liters per month')).toHaveValue('0.00');
  await expect(equivalents).toHaveText('Volume equivalents (approx.): 0 12 oz cans · 0 16 oz cans · 0.00 Sixtel (1/6 bbl)');
  await toggle.uncheck();await expect(dlg.getByLabel('Value per month')).toHaveValue('150');
  await expect(equivalents).toHaveText('Volume equivalents (approx.): 85 12 oz cans · 63 16 oz cans · 1.53 Sixtel (1/6 bbl)');
  await toggle.check();
  for(const [key,qty,price] of [['can12',24,1.5],['can16',12,2],['sixtel',2,120],['half_bbl',1,260]]){
    await dlg.locator('#qty_'+key).fill(String(qty));await dlg.locator('#price_'+key).fill(String(price));
  }
  await expect(dlg.getByLabel('Est. liters per month')).toHaveValue('111.99');
  await expect(dlg.getByLabel('Value per month')).toHaveValue('560.00');
  await expect(equivalents).toHaveText('Volume equivalents (approx.): 316 12 oz cans · 237 16 oz cans · 5.73 Sixtel (1/6 bbl)');
  await dlg.getByRole('button',{name:'Save deal'}).click();await expect(toast(page)).toHaveText('Deal saved');
  const saved=await api.call('GET','/api/collections/deals/records/'+deal.id);
  expect(saved.est_liters_month).toBe(111.99);expect(saved.value).toBe(560);
  expect(JSON.parse(saved.package_estimate).sixtel).toEqual({quantity:2,unit_minor:12000});
  const patched=await api.update('deals',deal.id,{value:1,est_liters_month:1});
  expect(patched.value).toBe(560);expect(patched.est_liters_month).toBe(111.99);
  await page.setViewportSize({width:390,height:844});
  await page.locator('[data-edit-deal="'+deal.id+'"]').click();
  await expect(dlg.locator('#qty_can12')).toHaveValue('24');
  await expect(dlg.locator('#price_sixtel')).toHaveValue('120');
  await expect(equivalents).toHaveText('Volume equivalents (approx.): 316 12 oz cans · 237 16 oz cans · 5.73 Sixtel (1/6 bbl)');
  expect(await dlg.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBeTruthy();
  await dlg.locator('#qty_half_bbl').fill('0');
  await expect(dlg.getByLabel('Value per month')).toHaveValue('300.00');
  await dlg.getByRole('button',{name:'Save deal'}).click();
  await expect(toast(page)).toHaveText('Deal saved');
  await page.locator('#addDeal').click();
  await expect(dlg.getByLabel('Est. liters per month')).toHaveValue('0.00');
  await dlg.locator('#qty_can16').fill('100');
  await dlg.locator('#price_can16').fill('2.50');
  await expect(dlg.getByLabel('Est. liters per month')).toHaveValue('47.32');
  await expect(dlg.getByLabel('Value per month')).toHaveValue('250.00');
  await expect(equivalents).toHaveText('Volume equivalents (approx.): 133 12 oz cans · 100 16 oz cans · 2.42 Sixtel (1/6 bbl)');
  await dlg.getByRole('button',{name:'Save deal'}).click();await expect(toast(page)).toHaveText('Deal saved');
  const invalid=await request.patch('/api/collections/deals/records/'+deal.id,{headers:{Authorization:await api.token()},data:{package_estimate:'{}'}});
  expect(invalid.status()).toBe(400);
});

test('server controls deal history and displays prior month variance',async({page,api})=>{
  const {deal,account}=await api.account('History fixture',{}, {value:100,currency:'CRC',est_liters_month:20});
  const edited=await api.update('deals',deal.id,{estimate_history:'[]',value:200});
  expect(JSON.parse(edited.estimate_history).at(-1).value).toBe(200);
  await signInAdmin(page);
  await page.goto('/#/account/'+account.id);
  await page.route('**/collections/deals/records?*',async route=>{
    const response=await route.fetch(),json=await response.json();
    for(const d of json.items) d.estimate_history=JSON.stringify([{day:'2024-12-31',account:account.id,value:100,currency:'CRC',est_liters_month:20}]);
    await route.fulfill({response,json});
  });
  await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Purchase',amount:75,occurred_at:'2025-01-15T12:00:00Z'},'super');
  await page.getByRole('button',{name:'Product history'}).click();
  await page.locator('#monthPace summary').click();
  await expect(page.locator('#monthPace')).toContainText('Revenue -25%');
});
