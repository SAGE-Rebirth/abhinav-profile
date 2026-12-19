import { expect, test } from '@playwright/test';

test.skip(!process.env.SITE_URL?.endsWith('/dev/'), 'only for the deployed dev site');

test('dev stays out of search and never links into prod', async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== 'desktop', 'the same on every device');
  await page.goto('');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  const own = await page
    .locator('a[href]')
    .evaluateAll((as) =>
      as
        .map((a) => new URL(a.getAttribute('href') ?? '', location.href).href)
        .filter((href) => href.startsWith(location.origin)),
    );
  expect(own.length).toBeGreaterThan(0);
  expect(own.filter((href) => !href.startsWith(baseURL ?? ''))).toEqual([]);
});
