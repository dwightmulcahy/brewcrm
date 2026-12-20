import {test,expect,signInAdmin} from './fixtures.mjs';
test('wholesale ledger cannot be written through REST',async({api,request})=>{
  const {account}=await api.account('Wholesale ledger disabled');
  const product=await api.call('POST','/api/crm/products',{name:'Ledger test',pack:'sixtel',active:true,origin_kind:'brewed',variant_key:'ledger-fixture',crc:50000,usd:110});
  const q=await api.call('POST','/api/crm/product-events',{account:account.id,product:product.id,kind:'quote',quantity:2,currency:'CRC'});
  expect((await api.call('POST','/api/crm/v1/orders',{quote:q.id,kind:'status'})).status).toBe('ok');
  const token=await api.token();
  const response=await request.post('/api/collections/wholesale_ledger/records',{headers:{Authorization:token},data:{event_key:'forged',quote:q.id,payload:'{}',actor:'forged',sequence:1}});
  expect(response.ok()).toBeFalsy();
  await api.call('POST','/api/crm/v1/orders',{quote:q.id,kind:'commit',key:'history-protection-01',quantity:2});
  const deletion=await request.delete('/api/collections/accounts/records/'+account.id,{headers:{Authorization:token}});
  expect(deletion.status()).toBe(403);
  expect((await api.call('POST','/api/crm/v1/orders',{quote:q.id,kind:'status'})).committed).toBe(2);
});

test('manager wholesale UI records commitment, verified delivery, refund, return and cancellation',async({page,api})=>{
  const {account}=await api.account('Order UI fixture');
  const product=await api.call('POST','/api/crm/products',{name:'Order UI keg',pack:'sixtel',active:true,origin_kind:'brewed',variant_key:'order-ui-variant',crc:50000,usd:110});
  const q=await api.call('POST','/api/crm/product-events',{account:account.id,product:product.id,kind:'quote',quantity:2,currency:'CRC'});
  const users=await api.call('GET','/api/collections/users/records',undefined,'super');
  const user=users.items.find(u=>u.role==='administrator');
  for(const [receipt,quantity,amount] of [['order-ui-sale',1,50000],['order-ui-refund',-1,-50000]]){
    await api.call('POST','/api/collections/touches/records',{account:account.id,user:user.id,type:'order',source:'loyverse',external_id:'loyverse:'+receipt,occurred_at:new Date().toISOString(),amount,pos_lines:JSON.stringify([{variant:'order-ui-variant',quantity,currency:'CRC',unit:50000}])},'super');
  }
  await signInAdmin(page);await page.goto('/#/account/'+account.id);
  await page.getByRole('link',{name:'Wholesale orders'}).click();
  await expect(page.getByRole('heading',{name:'Wholesale orders'})).toBeVisible();
  await page.getByLabel('Order quote').selectOption(q.id);
  const action=page.getByLabel('Order action'),save=page.locator('#orderEvent button[type=submit]');
  await page.getByLabel('Requested delivery date').fill('2027-01-10');
  await save.click();await expect(page.locator('#orderView')).toContainText('Outstanding units: 2');
  await expect(page.locator('#orderView')).toContainText('Requested delivery date: 2027-01-10');
  await action.selectOption('delivery_date');
  await page.getByLabel('Requested delivery date').fill('2027-01-12');
  await save.click();
  await expect(page.locator('#orderView')).toContainText('Requested delivery date: 2027-01-12');
  await action.selectOption('deliver');
  await page.locator('[name=receipt]').fill('order-ui-sale');
  await page.locator('[name=asset]').fill('UI-KEG-1');
  await page.locator('[name=due]').fill('2020-01-01');
  await page.locator('[name=deposit]').fill('10000');
  await save.click();
  await expect(page.locator('#orderView')).toContainText('Outstanding units: 1');
  await expect(page.locator('#orderView')).toContainText('Overdue kegs: UI-KEG-1');
  async function settle(kind,ref,amount,expected){
    await action.selectOption(kind);
    await page.locator('[name=reference]').fill(ref);
    await page.locator('[name=settlement]').fill(amount);
    await page.locator('[name=asset]').fill('UI-KEG-1');
    await save.click();
    await expect(page.locator('#orderView')).toContainText(expected);
  }
  await settle('payment','p1','50000','Pagado: CRC 50000.00');
  await settle('collect','c1','8000','En garantía: CRC 8000.00');
  await action.selectOption('refund');
  await page.locator('[name=receipt]').fill('order-ui-refund');
  await page.locator('[name=refund]').fill('1000');
  await save.click();await expect(page.locator('#orderView')).toContainText('Refunds: CRC 1000.00');
  await action.selectOption('return');await page.locator('[name=asset]').fill('UI-KEG-1');await save.click();
  await expect(page.locator('#orderView')).toContainText('Deposit balance: CRC 0.00');
  await settle('release','r1','8000','En garantía: CRC 0.00');
  // Lost response is retryable with the exact same event key.
  let key;await page.route('**/api/crm/v1/orders',async route=>{
    const body=route.request().postDataJSON();
    if(body.kind==='cancel'&&!key){key=body.key;await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({message:'Unavailable'})});}
    else {if(body.kind==='cancel')expect(body.key).toBe(key);await route.continue();}
  });
  await action.selectOption('cancel');await save.click();
  await expect(page.locator('#orderPending')).toContainText('Order event pending');
  await page.getByRole('button',{name:'Retry pending order event'}).click();
  await expect(page.locator('#orderView')).toContainText('Outstanding units: 0');
  await page.unroute('**/api/crm/v1/orders');
});

test('wholesale page displays empty and disabled states and supports case delivery',async({page,api})=>{
  const {account}=await api.account('Empty wholesale fixture');
  await signInAdmin(page);await page.goto('/#/orders/'+account.id);
  await expect(page.getByText('No quotes for this account.')).toBeVisible();
  const product=await api.call('POST','/api/crm/products',{name:'Case fixture',pack:'can',active:true,origin_kind:'brewed',variant_key:'case-fixture-variant',crc:1000,usd:2});
  await api.call('POST','/api/crm/product-events',{account:account.id,product:product.id,kind:'quote',quantity:2,currency:'CRC'});
  await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',external_id:'loyverse:case-fixture-receipt',occurred_at:new Date().toISOString(),amount:2000,pos_lines:JSON.stringify([{variant:'case-fixture-variant',quantity:2,currency:'CRC',unit:1000}])},'super');
  await page.goto('/#/account/'+account.id);
  await page.getByRole('link',{name:'Wholesale orders'}).click();
  await expect(page.locator('#orderEvent')).toBeVisible();
  await page.locator('#orderEvent button[type=submit]').click();
  await expect(page.locator('#orderView')).toContainText('Outstanding units: 2');
  await page.getByLabel('Order action').selectOption('deliver');
  await page.locator('[name=quantity]').fill('2');
  await page.locator('[name=receipt]').fill('case-fixture-receipt');
  await page.locator('#orderEvent button[type=submit]').click();
  await expect(page.locator('#orderView')).toContainText('Outstanding units: 0');
  const original=(await api.list('touches','account = "'+account.id+'"')).items.find(row=>row.external_id==='loyverse:case-fixture-receipt');
  await api.call('DELETE','/api/collections/touches/records/'+original.id,undefined,'super');
  await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',external_id:'loyverse:reissued',occurred_at:new Date().toISOString(),amount:2000,pos_lines:JSON.stringify([{variant:'case-fixture-variant',quantity:2,currency:'CRC',unit:1000}])},'super');
  await page.goto('/#/account/'+account.id);
  await page.getByRole('link',{name:'Wholesale orders'}).click();
  await page.getByLabel('Order action').selectOption('replace:case-fixture-receipt');
  await page.locator('[name=receipt]').fill('reissued');
  await page.locator('#orderEvent button[type=submit]').click();
  await expect(page.locator('#orderView ol')).toContainText('case-fixture-receipt reissued');
  await page.route('**/api/crm/v1/orders',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({status:'disabled'})}));
  await page.goto('/#/account/'+account.id);
  await page.getByRole('link',{name:'Wholesale orders'}).click();
  await expect(page.getByText('Wholesale orders are disabled.')).toBeVisible();
});

test('sales links remaining commitments to the wholesale ledger',async({api,page})=>{
  const {account}=await api.account('Outstanding delivery');
  const post=(path,body)=>api.call('POST','/api/crm/'+path,body);
  const product=await post('products',{name:'Attention IPA',pack:'sixtel',active:true,origin_kind:'brewed',variant_key:'attention-test',crc:50000,usd:110});
  const q=await post('product-events',{account:account.id,product:product.id,kind:'quote',quantity:2,currency:'CRC'});
  await post('v1/orders',{quote:q.id,kind:'commit',key:'attention-commit-001',quantity:2});
  const scoped=await post('v1/orders',{kind:'attention',account:account.id});
  expect(scoped.items.map(i=>i.quote)).toEqual([q.id]);
  await signInAdmin(page);
  await page.locator('[data-route=sales]').click();
  const row=page.locator('#wholesaleAttention p').filter({hasText:'Outstanding delivery'});
  await expect(row).toContainText('2 sixtel outstanding');
  const download=page.waitForEvent('download');
  if (!await page.locator('#salesReports').evaluate(el=>el.open)) await page.locator('#salesReports > summary').click();
  await page.locator('#balancesCsv').click();
  const file=await download;
  const csv=await (await import('node:fs/promises')).readFile(await file.path(),'utf8');
  expect(csv).toContain(q.id);
  expect(csv).toContain('"Attention IPA","sixtel","CRC",2,0.00');
  const check=page.getByRole('button',{name:'Check delivery stock'});
  await check.click();
  const result=page.locator('#wholesaleAttention [role=status]');
  await expect(result).toContainText('Shared pool short by');
  await expect(result).toContainText('ask about substituting Amber');
  await expect(result).toContainText('planned 2099-12-20 (unconfirmed)');
  await page.route('**/api/crm/v1/wholesale',r=>r.abort());
  await check.click();
  await expect(result).toContainText('Supply unverified');
  await expect(result).not.toContainText('Amber');
  await row.getByRole('link').click();
  await expect(page.getByRole('heading',{name:'Wholesale orders'})).toBeVisible();
});
