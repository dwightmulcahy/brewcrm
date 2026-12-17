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
  await expect(page.locator('#todaySummary')).toContainText('1 account to review');
  await expect(page.locator('#todaySummary a')).toHaveAttribute('href','#/account/'+account.id);
  await expect(metrics).toContainText('2025-01 · 1 order · 75.00');
  await expect(metrics).toContainText('Conversion 100%');
  await expect(metrics).toContainText('500.00');
  await expect(metrics.locator('a').first()).toHaveAttribute('href', '#/account/' + account.id);
  expect(await metrics.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
  const download=page.waitForEvent('download');
  if (!await page.locator('#salesReports').evaluate(el=>el.open)) await page.locator('#salesReports > summary').click();
  await page.locator('#salesCsv').click();
  const file=await download;
  expect(file.suggestedFilename()).toBe('monthly-sales.csv');
  const csv=await (await import('node:fs/promises')).readFile(await file.path(),'utf8');
  expect(csv).toContain('Dashboard fixture');
  expect(csv).toContain(',1,100.00,25.00,75.00,first-observed,100.00');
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

test('sales flags incomplete, unavailable or changing sync snapshots',async({page})=>{
  await signInAdmin(page);
  let version=1, mode='complete';
  await page.route('**/api/crm/status',async route=>{
    if(mode==='offline') return route.abort();
    const response=await route.fetch(),json=await response.json();
    json.pos={pendingGlobal:mode==='pending',last_sync:100,job:{id:String(version),state:mode==='failed'?'failed':'complete'}};
    if(mode==='changing') version++;
    await route.fulfill({response,json});
  });
  for(mode of ['complete','pending','failed','changing','offline']){
    await page.locator('[data-route=sales]').click();
    await expect(page.locator('#customer')).toBeVisible();
    await expect(page.getByText(/POS totals may be incomplete/)).toHaveCount(mode==='complete'?0:1);
    await page.locator('[data-route=accounts]').click();
    await expect(page.locator('#customer')).toHaveCount(0);
  }
});

test('overdue contact retains accepted and resolved state across dashboard visits',async({page,api})=>{
  const {account}=await api.account('Overdue cafe',{}, {stage:'recurring',est_liters_month:100,value:200});
  const product=await api.call('POST','/api/crm/products',{name:'Recurring IPA',pack:'draft',active:true,origin_kind:'brewed',crc:20,usd:1});
  await api.call('POST','/api/crm/variant-history',{variant:'repeat-ipa',pack:'draft',milliliters:500,product:product.id,effective:'2020-01-01'});
  for(const days of [173,159,145,131,117,103,61,47,33,19]) await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Sale',external_id:'loyverse:queue'+days,pos_lines:JSON.stringify([{variant:'repeat-ipa',quantity:4}]),amount:20,occurred_at:new Date(Date.now()-days*86400000).toISOString()},'super');
  await signInAdmin(page);
  await page.route('**/api/crm/status',async route=>{
    const response=await route.fetch(),json=await response.json();
    json.pos={last_sync:100,job:{id:'test',state:'complete'}};
    await route.fulfill({response,json});
  });
  await page.locator('[data-route=sales]').click();
  const panel=page.locator('#dailyContacts');
  const item=panel.locator('article').filter({hasText:'Overdue cafe'});
  await expect(item).toContainText('5 days overdue');
  const paceFile=page.waitForEvent('download');
  if (!await page.locator('#salesReports').evaluate(el=>el.open)) await page.locator('#salesReports > summary').click();
  await page.locator('#paceCsv').click();
  const current=await (await import('node:fs/promises')).readFile(await (await paceFile).path(),'utf8');
  expect(current).toContain(account.id+',');
  expect(current).toContain(',100.00,');
  const accuracy=page.waitForEvent('download');
  if (!await page.locator('#salesReports').evaluate(el=>el.open)) await page.locator('#salesReports > summary').click();
  await page.locator('#accuracyCsv').click();
  const reportFile=await accuracy;
  const scores=await (await import('node:fs/promises')).readFile(await reportFile.path(),'utf8');
  expect(scores).toContain(account.id+',');
  expect(scores).toContain(',6,4.67,9.33,');
  await expect(item).toContainText('Typical purchase');
  await expect(item).toContainText('Follow up today');
  await expect(item).toContainText('Frequency fell from 6 to 4');
  await expect(item).toContainText('Mapped volume fell from 12.0 to 8.0 L');
  await expect(item).toContainText('2.0 L');
  await item.getByRole('link').click();
  await page.getByRole('button',{name:'Product history'}).click();
  await expect(page.locator('#reorderEvidence')).toContainText('Recurring IPA · 4 × Draft');
  await page.keyboard.press('Escape');
  await page.locator('[data-route=sales]').click();
  await page.locator('#salesOverview summary').click();
  await expect(page.locator('#salesOverview')).toContainText('30 days ·');
  const compare=page.locator('[data-reorder-stock]');
  await compare.click();
  await expect(page.locator('#salesOverview')).toContainText('Projected shortage 1000 ml');
  await expect(page.locator('#salesOverview')).toContainText('Discuss Amber');
  await expect(page.locator('#salesOverview')).toContainText('Planned 2099-12-20');
  await page.route('**/api/crm/v1/wholesale',async route=>{
    const response=await route.fetch(),json=await response.json();
    Object.assign(json.data.allocation[0],{available_ml:5000,restored_at:new Date().toISOString()});
    await route.fulfill({response,json});
  },{times:1});
  await compare.click();
  await expect(page.locator('#salesOverview')).toContainText('Available again');
  await page.route('**/api/crm/v1/wholesale',r=>r.abort());
  await compare.click();
  await expect(page.locator('#salesOverview')).toContainText('Supply unverified');
  await item.getByText('Accept').click();
  await expect(item.getByText('Accept')).toBeDisabled();
  await item.getByText('Resolve').click();
  await expect(item).toHaveCount(0);
  await panel.locator('summary').click();
  await expect(panel.locator('details')).toContainText('resolve');
  const download=page.waitForEvent('download');
  if (!await page.locator('#salesReports').evaluate(el=>el.open)) await page.locator('#salesReports > summary').click();
  await page.locator('#outcomeCsv').click();
  const file=await download;
  const csv=await (await import('node:fs/promises')).readFile(await file.path(),'utf8');
  expect(csv).toMatch(/Overdue cafe.*resolve.*pending/);
  await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Follow-up sale',external_id:'loyverse:converted',amount:15,occurred_at:new Date().toISOString()},'super');
  const report=await api.call('POST','/api/crm/accounts/transfer',{action:'sales-export',report:'outcomes',account:account.id});
  expect(report.csv).toMatch(/Overdue cafe.*resolve.*observed/);
});

test('reactivation prompts are snoozed for an inactive purchase cycle',async({page,api})=>{
  const {account}=await api.account('Quiet shop');
  for(const days of [152,138,124,110]) await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Sale',external_id:'loyverse:quiet'+days,amount:40,occurred_at:new Date(Date.now()-days*86400000).toISOString()},'super');
  await signInAdmin(page);
  await page.route('**/api/crm/status',async route=>{
    const response=await route.fetch(),json=await response.json();
    json.pos={last_sync:100,job:{id:'complete',state:'complete'}};
    await route.fulfill({response,json});
  });
  await page.locator('[data-route=sales]').click();
  const item=page.locator('#dailyContacts article').filter({hasText:'Quiet shop'});
  await expect(item).toContainText('Reactivation');
  await page.locator('#customer').selectOption(account.id);
  await page.locator('#salesOverview summary').click();
  await page.locator('[data-reorder-stock]').click();
  await expect(page.locator('#salesOverview')).toContainText('currently mapped house beer');
  await expect(page.locator('#todaySummary')).toContainText('Quiet shop (Dormant)');
  await item.getByText('Snooze 7 days').click();
  await expect(item).toHaveCount(0);
});

test('overdue top-fifth values are flagged once and remain account scoped',async({page,api})=>{
  for (let n=1;n<=5;n++) {
    const {account}=await api.account('Priority fixture '+n);
    for (const age of [41,31,21,11]) await api.call('POST','/api/collections/touches/records',{account:account.id,type:'order',source:'loyverse',summary:'Sale',external_id:'loyverse:priority'+n+'-'+age,amount:n===5?5000:n,occurred_at:new Date(Date.now()-age*86400000).toISOString()},'super');
  }
  await signInAdmin(page);
  await page.route('**/api/crm/status',async route=>{
    const response=await route.fetch(),json=await response.json();
    json.pos={last_sync:100,job:{id:'complete',state:'complete'}};
    await route.fulfill({response,json});
  });
  await page.locator('[data-route=sales]').click();
  const rows=page.locator('#dailyContacts article');
  await expect(rows.filter({hasText:'Priority fixture 5'})).toContainText('High-value reorder');
  await expect(rows.filter({hasText:'Priority fixture 1'})).not.toContainText('High-value reorder');
});
