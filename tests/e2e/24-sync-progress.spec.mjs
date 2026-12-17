import {test,expect,signInAdmin} from './fixtures.mjs';
test('settings explains a rolled back receipt page without customer details',async({page})=>{
  await signInAdmin(page);
  await page.route('**/api/crm/status',async route=>{
    const response=await route.fetch(),json=await response.json();
    json.pos.job={state:'failed',failedRecords:1,recordPosition:253,pages:1,scanned:250,customers:3};
    await route.fulfill({response,json});
  });
  await page.goto('/#/settings');
  await expect(page.getByText(/Stopped at receipt 253/)).toBeVisible();
  await expect(page.getByText(/3 customers in scope/)).toContainText('0 totals refreshed');
});
