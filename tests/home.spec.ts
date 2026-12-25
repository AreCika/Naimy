import { expect, test } from '@playwright/test';

test('home page loads with Tailwind styles', async ({ page }) => {
  await page.goto('/');
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText('Naimy');
  await expect(heading).toHaveCSS('font-size', '30px');
});
