import { expect, test } from '@playwright/test';

const pages = [
  '/',
  '/about/',
  '/playground/',
  '/contact/',
  '/work/buybye/',
  '/work/urban/',
  '/work/firebender/',
  '/work/laptop-box/',
];

for (const width of [390, 768, 1440]) {
  test.describe(`${width}px`, () => {
    test.use({ viewport: { width, height: 844 } });

    for (const path of pages) {
      test(`${path} is sound`, async ({ page }) => {
        const errors: string[] = [];
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        page.on('pageerror', (e) => errors.push(e.message));
        await page.goto(path, { waitUntil: 'networkidle' });

        const { scroll, client } = await page.evaluate(() => ({
          scroll: document.documentElement.scrollWidth,
          client: document.documentElement.clientWidth,
        }));
        expect(scroll).toBeLessThanOrEqual(client);
        await expect(page.locator('h1')).toHaveCount(1);
        const text = await page.locator('body').innerText();
        expect(text).not.toMatch(/(\+?60|\b0)[\s-]?1\d[\s-]?\d{3,4}[\s-]?\d{3,4}/);
        await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
        for (const img of await page.locator('img').all()) {
          expect((await img.getAttribute('alt'))?.trim()).toBeTruthy();
        }
        expect(errors).toEqual([]);
      });
    }

    for (const path of pages.slice(4)) {
      test(`picture opens ${path}`, async ({ page }) => {
        await page.goto('/');
        await page.locator(`a[href="${path}"] img`).click();
        await expect(page).toHaveURL(path);
      });
    }

    test('header hides on scroll down and returns on scroll up', async ({ page }) => {
      await page.goto('/');
      const logo = page.locator('header .logo');
      await page.mouse.move(200, 400);
      await page.mouse.wheel(0, 1200);
      await expect(logo).not.toBeInViewport();
      await page.mouse.wheel(0, -200);
      await expect(logo).toBeInViewport();
    });
  });
}

test.describe('phone menu', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens, holds the page still, and closes with Escape', async ({ page }) => {
    await page.goto('/');
    const button = page.locator('#menu-button');
    const about = page.locator('#menu').getByRole('link', { name: 'About' });
    await expect(button).toHaveAccessibleName('Open menu');
    await expect(about).toBeHidden();
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);

    await button.click();
    await expect(button).toHaveAccessibleName('Close menu');
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(about).toBeInViewport();

    await page.mouse.move(200, 700);
    await page.mouse.wheel(0, 600);
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => !!document.activeElement?.closest('main, footer, .skip'))).toBe(false);
    }
    expect(await page.evaluate(() => scrollY)).toBe(0);

    await page.keyboard.press('Escape');
    await expect(about).toBeHidden();
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test('fills the screen when opened part way down the page', async ({ page }) => {
    await page.goto('/');
    await page.mouse.move(200, 400);
    await page.mouse.wheel(0, 1200);
    await expect(page.locator('header .logo')).not.toBeInViewport();
    await page.mouse.wheel(0, -200);
    await page.locator('#menu-button').click();
    const box = (await page.locator('#menu').boundingBox())!;
    expect(box.y).toBe(0);
    expect(box.height).toBe(844);
  });

  test('follows a link', async ({ page }) => {
    await page.goto('/');
    await page.locator('#menu-button').click();
    await page.locator('#menu').getByRole('link', { name: 'About' }).click();
    await expect(page).toHaveURL('/about/');
    await expect(page.locator('#menu')).toBeHidden();
  });

  test('shows the links without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto('http://localhost:4321/');
    await expect(page.locator('#menu a')).toHaveCount(4);
    for (const link of await page.locator('#menu a').all()) await expect(link).toBeInViewport();
    await expect(page.locator('#menu-button')).toBeHidden();
    await context.close();
  });
});

test.describe('contact details', () => {
  const email = 'naimyfaqihah30@gmail.com';

  for (const path of ['/about/', '/contact/']) {
    test(`${path} copies the email`, async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.goto(path);
      await page.getByRole('button', { name: 'Copy email' }).click();
      await expect(page.getByRole('status')).toHaveText('Email copied');
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(email);
    });

    test(`${path} shows the email when copying fails`, async ({ page }) => {
      await page.addInitScript(() => {
        navigator.clipboard.writeText = () => Promise.reject(new Error('blocked'));
      });
      await page.goto(path);
      await page.getByRole('button', { name: 'Copy email' }).click();
      await expect(page.getByRole('status')).toHaveText(email);
    });

    test(`${path} is marked as the current page`, async ({ page }) => {
      await page.goto(path);
      const current = page.locator('#menu [aria-current="page"]');
      await expect(current).toHaveCount(1);
      await expect(current).toHaveAttribute('href', path);
    });
  }

  test('the headline on Contact is a mailto link', async ({ page }) => {
    await page.goto('/contact/');
    await expect(page.locator('h1 a')).toHaveAttribute('href', `mailto:${email}`);
  });
});

test('every internal link returns 200', async ({ page, request }) => {
  const links = new Set<string>();
  for (const path of pages) {
    await page.goto(path);
    for (const href of await page.locator('a[href^="/"]').evaluateAll((els) => els.map((el) => el.getAttribute('href')!))) {
      links.add(href);
    }
  }
  expect([...links].sort()).toEqual([...pages].sort());
  for (const href of links) expect((await request.get(href)).status(), href).toBe(200);
});
