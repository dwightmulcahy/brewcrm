import {test,expect,signInAdmin} from './fixtures.mjs';
test('encrypted offline drafts survive reload and are unlocked only with the correct passphrase',async({page,context,api})=>{
  const {account}=await api.account('Encrypted fixture');
  await signInAdmin(page);await page.goto('/#/offline-visits');
  const pass='private-device-test-passphrase';
  const password=page.getByLabel('Offline passphrase',{exact:true});
  const unlock=page.getByRole('button',{name:'Enable or unlock encrypted drafts'});
  await password.fill(pass);await unlock.click();
  await expect(page.locator('#vaultStatus')).toHaveText('Encrypted storage unlocked');
  await page.getByLabel('Account',{exact:true}).selectOption(account.id);
  await context.setOffline(true);
  await page.getByLabel('What happened').fill('Sensitive test draft');
  await page.getByRole('button',{name:'Queue visit'}).click();
  await expect(page.locator('#visitSyncStatus')).toContainText('1 pending visits');
  const stored=await page.evaluate(()=>Object.entries(localStorage).filter(([k])=>k.startsWith('brewcrm.offline-vault.')));
  expect(stored).toHaveLength(1);
  expect(stored[0][1]).not.toContain('Sensitive test draft');
  expect(JSON.parse(stored[0][1])).toHaveProperty('payload');
  // Reconnect without letting the original tab auto-flush; a new page uses the same browser storage.
  await page.evaluate(()=>{window.ononline=null;});
  await context.setOffline(false);
  await page.reload();
  const fresh=page;
  await expect(fresh.locator('#vaultStatus')).toHaveText('Encrypted storage locked');
  await fresh.getByLabel('Offline passphrase',{exact:true}).fill('wrong-passphrase-12345');
  await fresh.getByRole('button',{name:'Enable or unlock encrypted drafts'}).click();
  await expect(fresh.locator('#toast')).toContainText('Could not unlock or save encrypted drafts');
  await fresh.getByLabel('Offline passphrase',{exact:true}).fill(pass);
  await fresh.getByRole('button',{name:'Enable or unlock encrypted drafts'}).click();
  await expect(fresh.locator('#vaultStatus')).toHaveText('Encrypted storage unlocked');
  await expect(fresh.locator('#visitSyncStatus')).toContainText('0 pending visits');
  const visits=await api.list('touches','account = "'+account.id+'"');
  expect(visits.items.filter(v=>v.summary==='Sensitive test draft')).toHaveLength(1);
  fresh.once('dialog',d=>d.accept());
  await fresh.getByRole('button',{name:'Remove encrypted drafts'}).click();
  await expect(fresh.locator('#vaultStatus')).toHaveText('Memory only');
});

test('a stale tab cannot replace or delete a newer vault and logout clears both forms',async({page,context,api})=>{
  const {account}=await api.account('Private field account');
  await signInAdmin(page);
  const other=await context.newPage();
  for (const tab of [page,other]) {
    await tab.goto('/#/offline-visits');
    await tab.locator('#visitVault input').fill('test-only-secret-phrase');
    await tab.locator('#visitVault button[type=submit]').click();
    await expect(tab.locator('#vaultStatus')).toHaveText('Encrypted storage unlocked');
  }
  const read=()=>other.evaluate(()=>Object.entries(localStorage).find(([k])=>k.startsWith('brewcrm.offline-vault.'))[1]);
  const latest=await read();
  await other.goto("/#/settings");
  await expect(other.locator("#logout")).toBeVisible();
  await context.setOffline(true);
  await page.locator('#offlineVisit select').selectOption(account.id);
  await page.locator('#offlineVisit textarea').fill('Private stale note');
  await page.locator('#offlineVisit button').click();
  await expect(page.locator('#toast')).toContainText('Could not unlock');
  await expect(page.locator('#offlineVisit textarea')).toHaveValue('Private stale note');
  page.once('dialog',d=>d.accept());
  await page.locator('#removeVault').click();
  await page.evaluate(()=>navigator.locks.request(Object.keys(localStorage).find(k=>k.startsWith('brewcrm.offline-vault.')),()=>{}));
  expect(await read()).toBe(latest);
  await other.locator('#logout').click();
  for (const tab of [page,other]) await expect(tab.locator('#offlineVisit')).toHaveCount(0);
});
