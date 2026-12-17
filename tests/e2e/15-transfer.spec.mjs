import {test,expect,signInAdmin,dialog} from './fixtures.mjs';

test('CSV preview, retry, paging beyond 200, filtered export and merge',async ({page,api})=>{
  await signInAdmin(page);
  await page.locator('[data-route=accounts]').click();
  const dlg=dialog(page);
  const csv=['name,contact,email',...Array.from({length:205},(_,i)=>'CSV '+String(i).padStart(3,'0')+',Owner,user'+i+'@example.org')].join('\n');
  for(const action of ['+','=']){
    await page.locator('#importCsv').click();
    await dlg.locator('input[type=file]').setInputFiles({name:'accounts.csv',mimeType:'text/csv',buffer:Buffer.from(csv)});
    await dlg.locator('#preview').click();
    await expect(dlg.locator('#sample')).toContainText(action+' CSV 000');
    await dlg.locator('button[type=submit]').click();
    await expect(dlg).toHaveCount(0);
  }
  await page.locator('#ownerFilter').selectOption('mine');
  await page.locator('#aq').fill('CSV ');
  await expect(page.locator('#pages')).toContainText('1 / 5 · 205');
  for(let i=2;i<=5;i++){
    await page.locator('#nextPage').click();
    await expect(page.locator('#pages')).toContainText(i+' / 5');
  }
  await expect(page.locator('#alist')).toContainText('CSV 204');
  await page.locator('#prevPage').click();
  await expect(page.locator('#pages')).toContainText('4 / 5');
  const download = page.waitForEvent('download');
  await page.locator('#exportCsv').click();
  expect((await download).suggestedFilename()).toBe('accounts.csv');
  const a = await api.account('Duplicate fixture');
  await api.call('POST','/api/crm/pos/directory',{changes:[{id:'LC2',action:'link',target:a.account.id}]});
  const b = await api.account('Duplicate fixture');
  const touch = await api.create('touches',{account:a.account.id,type:'visit',summary:'preserve',occurred_at:new Date().toISOString()});
  await page.locator('#duplicates').click();
  await dlg.locator('[name=into]').selectOption(b.account.id);
  await dlg.locator('[name=from]').selectOption(a.account.id);
  page.once('dialog',d=>d.accept());
  await dlg.locator('button[type=submit]').click();
  await expect(dlg).toHaveCount(0);
  for(const [table,id] of [['deals',a.deal.id],['touches',touch.id]]) expect((await api.list(table,'id="'+id+'"')).items[0].account).toBe(b.account.id);
  expect((await api.list('accounts','id="'+b.account.id+'"')).items[0].pos_customer_id).toBe('LC2');
});

test('invalid trailing CSV row rolls back earlier inserts',async({api,request})=>{
  const response=await request.post('/api/crm/accounts/transfer',{headers:{Authorization:await api.token()},data:{action:'import',csv:'name,email\nRollback fixture,\nInvalid,bad'}});
  expect(response.status()).toBe(400);
  expect((await api.list('accounts','name="Rollback fixture"')).totalItems).toBe(0);
});
