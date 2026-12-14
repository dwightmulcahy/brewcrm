import {test,expect,signInAdmin} from './fixtures.mjs';
test('installable PWA uses a public offline fallback without caching CRM data',async({page,context})=>{
  await signInAdmin(page);
  await expect(page.locator('link[rel=manifest]')).toHaveAttribute('href','/manifest.webmanifest');
  await page.evaluate(()=>navigator.serviceWorker.ready);
  const cache=await page.evaluate(async()=>{const c=await caches.open('brewcrm-offline-v1');return (await c.keys()).map(r=>new URL(r.url).pathname);});
  expect(cache).toEqual(['/offline.html']);
  await page.reload();await expect(page.getByRole('heading',{name:'Pipeline'})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.goto('/index.html?offline-navigation=1');
  await expect(page.getByRole('heading',{name:'BrewCRM is offline / Sin conexión'})).toBeVisible();
  await context.setOffline(false);
});
