import {test,expect,signInAdmin,dialog} from './fixtures.mjs';

test('review multiple pages, exclude and restore, import, reassign and refresh',async({page,api,request})=>{
  const endpoint='/api/crm/pos/directory';
  const post=changes=>api.call('POST',endpoint,{changes});
  const headers={Authorization:await api.token()};
  const rollback=await request.post(endpoint,{headers,data:{changes:[
    {id:'shop-1',action:'import'},{id:'shop-2',action:'link',target:'missing'}]}});
  expect(rollback.ok()).toBeFalsy();
  expect((await api.list('accounts','pos_customer_id="shop-1"')).totalItems).toBe(0);
  await signInAdmin(page);
  await page.locator('[data-route=accounts]').click();
  await page.locator('#posDirectory').click();
  await page.locator("#refreshCustomers").click();
  await expect(page.locator("#refreshCustomers")).toBeEnabled();
  const search=page.locator('#posSearch'),status=page.locator('#posStatus');
  await search.fill('Directory shop');
  await expect(page.locator('#posCount')).toContainText('55 customers');
  await page.locator('#posSort').selectOption('last_visit');
  await expect(page.locator('[data-pos]')).toHaveCount(25);
  await page.locator('#posSort').selectOption('total_visits');
  await page.locator('#posNext').click();
  await page.locator('#posPrev').click();
  await page.locator('#selectPage').check();
  await page.locator('#selectPage').uncheck();
  const apply=async action=>{
    await page.locator('#posAction').selectOption(action);
    await page.locator('#posPreview').click();
    await dialog(page).getByRole('button',{name:'Confirm'}).click();
    await expect(dialog(page)).toHaveCount(0);
  };
  await page.locator('[data-pos="shop-54"]').check();
  await apply('exclude');
  await status.selectOption('Excluded');
  await page.locator('[data-pos="shop-54"]').check();
  await apply('restore');
  await search.fill('Directory shop 5');
  for(const n of [53,54]) await page.locator('[data-pos="shop-'+n+'"]').check();
  await apply('import');
  await post([{id:'shop-53',action:'import'},{id:'shop-54',action:'import'}]);
  expect((await api.list('accounts','pos_customer_id="shop-53"')).totalItems).toBe(1);
  const dest=(await api.account('Keep name',{phone:'123'})).account;
  await page.locator('#backAccounts').click();
  await page.locator('#posDirectory').click();
  await search.fill('esquina');
  await page.locator('[data-pos="LC1"]').check();
  await page.locator('#posAction').selectOption('link');
  await page.locator('#posTarget').selectOption(dest.id);
  await apply('link');
  await page.goto('/#/account/'+dest.id);
  const beforeRefresh=await page.locator('#posRefresh').elementHandle();
  await page.locator('#posRefresh').click();
  await beforeRefresh.waitForElementState('hidden');
  await expect(page.locator('#posRefresh')).toBeEnabled();
  await expect(page.locator('.kv')).toContainText('2 ·');
  const a=(await api.list('accounts','id="'+dest.id+'"')).items[0];
  expect([a.name,a.phone,a.order_total]).toEqual(['Keep name','123',75000]);
  const bad=await request.post('/api/collections/accounts/records',{headers,data:{name:'Duplicate',pos_customer_id:'LC1'}});
  expect(bad.status()).toBe(403);
  await page.goto('/#/settings');
  await page.locator('#posFull').click();
  await expect(page.locator('.panel').filter({hasText:'Loyverse POS'})).toContainText('3 receipts');
  page.once('dialog',d=>d.accept());
  await page.locator('#posAll').click();
  await expect(page.locator('.panel').filter({hasText:'Loyverse POS'})).toContainText('All available history');
});

test('admin cancels the displayed job and sees the recovery action',async({page})=>{
  await signInAdmin(page);
  let state='running';
  await page.route('**/api/crm/status',async route=>{
    const response=await route.fetch(), json=await response.json();
    json.pos.pendingGlobal=true;
    json.pos.job={id:'current',state,expires:Date.now()+60000,pages:1,scanned:250};
    await route.fulfill({response,json});
  });
  await page.route('**/api/crm/sync/pos/cancel',async route=>{
    expect(route.request().postDataJSON()).toEqual({id:'current'});
    state='cancelled';
    await route.fulfill({json:{cancelled:true}});
  });
  await page.goto('/#/settings');
  await expect(page.getByText(/Next scheduled scan/)).toBeVisible();
  await expect(page.getByText(/Incomplete scan/)).toBeVisible();
  await page.getByRole('button',{name:'Cancel sync'}).click();
  await expect(page.getByText(/Earlier pages may be saved/)).toBeVisible();
});

test('provider duplicate evidence requires explicit confirmation in preview',async({page})=>{
  await signInAdmin(page);
  await page.route('**/api/crm/pos/directory',async route=>{
    const response=await route.fetch(),json=await response.json();
    json.rows[0].peers=['Phone (1 other ID)'];
    await route.fulfill({response,json});
  });
  await page.locator('[data-route=accounts]').click();
  await page.locator('#posDirectory').click();
  await page.locator('#posSearch').fill('LC1');
  await expect(page.locator('#posRows')).toContainText('Other Loyverse customers');
  await page.locator('[data-pos="LC1"]').check();
  await page.locator('#posPreview').click();
  const box=dialog(page).getByLabel(/Confirm separate/);
  await expect(box).toHaveAttribute('required','');
  await expect(box).not.toBeChecked();
});
