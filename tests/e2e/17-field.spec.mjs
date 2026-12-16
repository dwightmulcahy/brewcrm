import {test,expect,signInAdmin} from './fixtures.mjs';

test('field map filters areas and plans an explicit visit route on mobile', async ({page,api})=>{
  await api.account('Field Alpha',{area:'Field North',lat:10.5,lng:-85.6});
  await api.account('Field Beta',{area:'Field North',lat:10.6,lng:-85.5});
  await api.account('Field Unmapped',{area:'Field South'});
  await api.create('leads',{name:'Field prospect',area:'Field North',lat:10.7,lng:-85.4,status:'new',place_id:'field-fixture'});
  await page.setViewportSize({width:390,height:844});
  await signInAdmin(page);
  await page.goto('/#/field');
  await expect(page.getByRole('heading',{name:'Field visits'})).toBeVisible();
  await page.getByLabel('Area filter').selectOption('Field North');
  await expect(page.locator('#fieldStatus')).toHaveText('3 / 3 stops with coordinates');
  await expect(page.locator('#fieldMap circle')).toHaveCount(3);
  await page.getByLabel('Field Alpha (Account)').check();
  await page.getByLabel('Field prospect (Lead)').check();
  const link=page.getByRole('link',{name:'Open driving directions'});
  await expect(link).toHaveAttribute('href',/waypoints=/);
  await expect(page.locator('#fieldRoute li')).toHaveCount(2);
  await page.getByLabel('Field Alpha (Account)').uncheck();
  await expect(page.locator('#fieldRoute li')).toHaveCount(1);
  await page.getByRole('button',{name:'Remove',exact:true}).click();
  await expect(link).toBeHidden();
  await page.getByLabel('Area filter').selectOption('Field South');
  await expect(page.getByText('No mapped stops')).toBeVisible();
  await expect(page.getByLabel('Field Unmapped (Account)')).toBeDisabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test('keyboard dialog names, Escape focus and revoking pending location consent',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>Object.defineProperty(navigator,'geolocation',{value:{getCurrentPosition(ok){window.resolveLocation=ok;}}}));
  await signInAdmin(page);
  await page.goto('/#/accounts');
  const opener=page.locator('#newAcc');
  await opener.press('Enter');
  const dialog=page.getByRole('dialog',{name:'New account'});
  await expect(dialog.getByLabel('Name',{exact:true})).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await page.goto('/#/leads');
  await expect(page.locator('#lsLocate')).toHaveAccessibleDescription(/Google Places/);
  await page.locator('#lsLocate').press('Enter');
  await page.locator('#lsClearLocation').press('Enter');
  await page.evaluate(()=>window.resolveLocation({coords:{latitude:10,longitude:-85}}));
  await expect(page.locator('#lsLocationStatus')).toHaveText('');
  await expect(page.locator('#lsClearLocation')).toBeHidden();
});
