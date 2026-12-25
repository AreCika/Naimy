import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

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

    for (const [path, notes] of pages.flatMap((path) => [[path, 'off'], [path, 'on']])) {
      test(`${path} is sound with notes ${notes}`, async ({ page }) => {
        await page.addInitScript((value) => localStorage.setItem('notes', value), notes);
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
        // Decoration, and pictures in a button that has its own name, need no text.
        for (const img of await page.locator('img:not([aria-hidden=true], [aria-hidden=true] *, button[aria-label] *)').all()) {
          expect((await img.getAttribute('alt'))?.trim()).toBeTruthy();
        }
        await expect(page.locator('img:not([alt])')).toHaveCount(0);
        const shown = await page.locator('.note:visible').count();
        if (notes === 'on') expect(shown).toBeGreaterThanOrEqual(3);
        else expect(shown).toBe(0);
        await expect(page.locator('a .note')).toHaveCount(0);

        // At the end of the page the notes button sits clear of the footer links.
        await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
        const button = await page.locator('.notes-button.corner').boundingBox();
        expect(!!button).toBe(width > 860);
        for (const link of await page.locator('footer :is(a, button)').all()) {
          const box = (await link.boundingBox())!;
          const apart = !button || box.y + box.height <= button.y || box.x + box.width <= button.x;
          expect(apart, await link.innerText()).toBe(true);
        }
        expect(errors).toEqual([]);
      });
    }

    test('header stays in place on scroll', async ({ page }) => {
      await page.goto('/');
      await page.mouse.move(200, 400);
      await page.mouse.wheel(0, 1200);
      await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(500);
      expect((await page.locator('header').boundingBox())!.y).toBe(0);
      await expect(page.locator('header .brand')).toBeInViewport();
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

  test('shows every link when opened part way down the page', async ({ page }) => {
    await page.goto('/');
    await page.mouse.move(200, 400);
    await page.mouse.wheel(0, 1200);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(500);
    await page.locator('#menu-button').click();
    for (const item of await page.locator('#menu :is(a, button)').all()) await expect(item).toBeInViewport({ ratio: 1 });
  });

  test('closes when Work leads down this page, and on a press outside', async ({ page }) => {
    await page.goto('/');
    const menu = page.locator('#menu');
    await page.locator('#menu-button').click();
    await menu.getByRole('link', { name: 'Work' }).click();
    await expect(menu).toBeHidden();
    await expect(page.locator('#work')).toBeInViewport();
    await page.locator('#menu-button').click();
    await expect(menu).toBeVisible();
    await page.mouse.click(200, 800);
    await expect(menu).toBeHidden();
  });

  test('stays hidden while the page loads', async ({ page }) => {
    await page.addInitScript(() => {
      (window as any).seen = false;
      requestAnimationFrame(function look() {
        const menu = document.querySelector('#menu');
        if (menu && getComputedStyle(menu).visibility === 'visible') (window as any).seen = true;
        requestAnimationFrame(look);
      });
    });
    await page.goto('/about/');
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as any).seen)).toBe(false);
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
    test(`${path} copies the email`, async ({ page, context, browserName }) => {
      test.skip(browserName !== 'chromium', 'Only Chromium can grant clipboard access');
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
  const rows = ['/#buybye', '/#urban', '/#firebender', '/#laptop-box'];
  expect([...links].sort()).toEqual([...pages, ...rows, '/#work', '/naimy-resume.pdf'].sort());
  for (const href of links) expect((await request.get(href)).status(), href).toBe(200);
});

test.describe('case studies', () => {
  test('the slider moves by drag and by arrow keys', async ({ page }) => {
    await page.goto('/work/buybye/');
    const slider = page.getByRole('slider');
    const phone = page.locator('.phone');
    await phone.scrollIntoViewIfNeeded();
    await expect(slider).toHaveValue('50');
    const wireEdge = () => page.locator('.wire').evaluate((el) => getComputedStyle(el).clipPath);
    const before = await wireEdge();

    const box = (await phone.boundingBox())!;
    const y = box.y + 100;
    await page.mouse.move(box.x + box.width / 2, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.8, y, { steps: 5 });
    await page.mouse.up();
    const dragged = Number(await slider.inputValue());
    expect(Math.abs(dragged - 80)).toBeLessThanOrEqual(1);
    expect(await wireEdge()).not.toBe(before);

    await slider.press('ArrowLeft');
    await expect(slider).toHaveValue(String(dragged - 1));
    await expect(slider).toHaveAttribute('aria-valuetext', `${dragged - 1}% wireframe`);
  });

  test('the three buttons change the pictures and the text', async ({ page }) => {
    await page.goto('/work/buybye/');
    const seen = new Set<string>();
    for (const [name, text] of [
      ['Shopping', 'Your last scans'],
      ['Receipt', 'You can check the whole order'],
      ['Sign up', 'Every field'],
    ]) {
      const button = page.getByRole('button', { name, exact: true });
      await button.click();
      await expect(button).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.screens [aria-pressed="true"]')).toHaveCount(1);
      await expect(page.locator('.compare h3')).toHaveText(name);
      await expect(page.locator('.compare .text')).toContainText(text);
      for (const alt of [`${name} wireframe`, `${name} final design`]) {
        const picture = page.getByAltText(alt, { exact: true });
        await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBeGreaterThan(0);
        seen.add((await picture.getAttribute('src'))!);
      }
    }
    expect(seen.size).toBe(6);
  });

  for (const width of [390, 1440]) {
    test(`the gallery buttons move one page at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/work/urban/');
      const strip = page.locator('.strip');
      await strip.scrollIntoViewIfNeeded();
      const atEdge = () =>
        strip.evaluate((el) => [...el.children].findIndex((p) => Math.abs((p as HTMLElement).offsetLeft - el.scrollLeft) < 2));
      const peeking = () => strip.evaluate((el) =>
        [...el.children].some((p) => {
          const { left, right } = p.getBoundingClientRect();
          const edge = el.getBoundingClientRect().right;
          return left < edge - 12 && right > edge;
        }),
      );
      // The pages slide in first.
      await expect.poll(peeking).toBe(true);
      for (const [name, index] of [['Next page', 1], ['Next page', 2], ['Previous page', 1], ['Previous page', 0]] as const) {
        await page.getByRole('button', { name }).click();
        await expect.poll(atEdge).toBe(index);
      }
    });
  }

  test('the next project links go through all four pages and back', async ({ page }) => {
    await page.goto('/work/buybye/');
    for (const slug of ['urban', 'firebender', 'laptop-box', 'buybye']) {
      await page.getByRole('link', { name: 'Next project' }).click();
      await expect(page).toHaveURL(`/work/${slug}/`);
    }
  });

  for (const path of ['/', '/work/firebender/', '/work/laptop-box/']) {
    test(`videos on ${path} play only while on screen`, async ({ page }) => {
      await page.goto(path);
      for (const video of await page.locator(path === '/' ? '.prints article video' : 'video').filter({ visible: true }).all()) {
        await video.scrollIntoViewIfNeeded();
        await expect(video).toHaveJSProperty('paused', false);
        await expect.poll(() => video.evaluate((el: HTMLVideoElement) => el.currentTime)).toBeGreaterThan(0);
        await page.locator('footer').scrollIntoViewIfNeeded();
        await expect(video).toHaveJSProperty('paused', true);
      }
    });

    test(`videos on ${path} stay on the poster with reduced motion`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      for (const video of await page.locator(path === '/' ? '.prints article video' : 'video').filter({ visible: true }).all()) {
        await video.scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await expect(video).toHaveJSProperty('paused', true);
        await expect(video).toHaveJSProperty('currentTime', 0);
        await expect(video).toHaveAttribute('poster', /\.webp$/);
      }
    });
  }
});

for (const [path, name] of [['/about/', 'View resume'], ['/contact/', 'View resume'], ['/', 'Resume']]) {
  test(`${name} on ${path} opens the PDF`, async ({ page, request }) => {
    await page.goto(path);
    const href = await page.getByRole('link', { name, exact: true }).getAttribute('href');
    const response = await request.get(href!);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('application/pdf');
  });
}

for (const width of [390, 1440]) {
  for (const id of ['buybye', 'urban', 'firebender', 'laptop-box']) {
    test(`All work returns to ${id} at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`/work/${id}/`);
      await page.getByRole('link', { name: 'All work' }).click();
      await expect(page).toHaveURL(`/#${id}`);
      await expect(page.locator('.floor[aria-pressed="true"]')).toHaveAttribute('data-id', id);
      await expect(page.locator('.entry:visible a')).toHaveAttribute('href', `/work/${id}/`);
      // Under the header, not behind it.
      await expect.poll(async () => Math.abs((await page.locator('#work').boundingBox())!.y - 64)).toBeLessThan(3);
    });
  }
}

test.describe('playground', () => {
  const insideStage = (page: Page) =>
    page.locator('.stage').evaluate((stage) => {
      const s = stage.getBoundingClientRect();
      return [...stage.children].every((el) => {
        const g = el.getBoundingClientRect();
        return g.left >= s.left - 1 && g.top >= s.top - 1 && g.right <= s.right + 1 && g.bottom <= s.bottom + 1;
      });
    });
  const grab = async (page: Page, glyph: Locator) => {
    await glyph.scrollIntoViewIfNeeded();
    const box = (await glyph.boundingBox())!;
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    return at;
  };
  const left = async (glyph: Locator) => (await glyph.boundingBox())!.x;

  for (const width of [390, 1440]) {
    test(`a character cannot leave the stage at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/playground/');
      expect(await insideStage(page)).toBe(true);
      for (const button of await page.locator('main').getByRole('button').all()) {
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      const eight = page.getByRole('button', { name: 'Chrome 8' });
      for (const [x, y] of [[-3000, -3000], [3000, 3000]]) {
        const start = await left(eight);
        const at = await grab(page, eight);
        await page.mouse.move(at.x + x, at.y + y, { steps: 4 });
        expect(await insideStage(page)).toBe(true);
        expect(await left(eight)).not.toBe(start);
        await page.mouse.up();
        for (let i = 0; i < 10; i++) {
          expect(await insideStage(page)).toBe(true);
          await page.waitForTimeout(50);
        }
      }
    });
  }

  test('a character stays in the stage when the window shrinks', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 844 });
    await page.goto('/playground/');
    const two = page.getByRole('button', { name: 'Chrome 2' });
    await two.focus();
    for (let i = 0; i < 45; i++) await page.keyboard.press('ArrowRight');
    expect(await left(two)).toBeGreaterThan(1000);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => insideStage(page)).toBe(true);
  });

  test('characters keep their places when the stage briefly has no width', async ({ page }) => {
    await page.goto('/playground/');
    await page.getByRole('button', { name: 'Chrome 5' }).press('ArrowRight');
    const places = () => page.locator('.glyph').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().x));
    const before = await places();
    const setWidth = (width: string) =>
      page.locator('.stage').evaluate(async (el: HTMLElement, value) => {
        el.style.width = value;
        // Two frames, so the resize has been handled.
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      }, width);
    await setWidth('0');
    await setWidth('');
    expect(await places()).toEqual(before);
  });

  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`a thrown character ${reducedMotion === 'reduce' ? 'stops' : 'glides'} with ${reducedMotion}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize({ width: 1440, height: 844 });
      await page.goto('/playground/');
      const two = page.getByRole('button', { name: 'Chrome 2' });
      const start = await left(two);
      const at = await grab(page, two);
      await page.mouse.move(at.x + 60, at.y, { steps: 6 });
      await page.mouse.up();
      await page.waitForTimeout(400);
      const moved = (await left(two)) - start;
      if (reducedMotion === 'reduce') expect(moved).toBeCloseTo(60, 0);
      else expect(moved).not.toBeCloseTo(60, 0);
    });
  }

  test('arrow keys move a character and the reset puts it back', async ({ page }) => {
    // Tall enough that focusing the character does not scroll the page.
    await page.setViewportSize({ width: 1440, height: 1200 });
    await page.goto('/playground/');
    const five = page.getByRole('button', { name: 'Chrome 5' });
    const start = (await five.boundingBox())!;
    await five.focus();
    const scroll = await page.evaluate(() => scrollY);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowUp');
    const moved = (await five.boundingBox())!;
    expect(moved.x - start.x).toBeCloseTo(24, 0);
    expect(await page.evaluate(() => scrollY)).toBe(scroll);
    const reset = page.getByRole('button', { name: 'Put them back' });
    await reset.click();
    await expect.poll(() => five.evaluate((el) => el.style.translate)).toBe('0px');

    // With motion off the reset is instant.
    await page.locator('#motion-button').click();
    await five.press('ArrowRight');
    const at = await five.evaluate((el) => {
      document.querySelector<HTMLElement>('#reset')!.click();
      return el.style.translate;
    });
    expect(at).toBe('0px');
  });

  test('touch drags a character without scrolling, and scrolls from outside one', async ({ browser, browserName }) => {
    test.skip(browserName !== 'chromium', 'Real touch input needs the Chromium debugger');
    const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto('http://localhost:4321/playground/');
    const touch = await context.newCDPSession(page);
    const swipeUp = async (x: number, y: number) => {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let i = 1; i <= 10; i++) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 12 }] });
      }
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const eight = page.getByRole('button', { name: 'Chrome 8' });
    const before = (await eight.boundingBox())!;
    await swipeUp(before.x + before.width / 2, before.y + before.height / 2);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect((await eight.boundingBox())!.y).toBeLessThan(before.y - 20);

    const stage = (await page.locator('.stage').boundingBox())!;
    await swipeUp(stage.x + 8, stage.y + stage.height - 12);
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(50);
    await context.close();
  });

  test('tiles and the alphabet open in the dialog, and focus returns', async ({ page }) => {
    const large: string[] = [];
    page.on('request', (r) => /pg-\w+-l\./.test(r.url()) && large.push(r.url()));
    await page.goto('/playground/', { waitUntil: 'networkidle' });
    const dialog = page.getByRole('dialog');
    const titles = ['LapUpgrade', 'LapTukar', 'Cash Voucher', 'Bunting', 'Chrome lettering'];
    for (const [i, title] of titles.entries()) {
      expect(large).toHaveLength(i);
      const opener = page.locator(`[data-title="${title}"]`);
      await opener.click();
      await expect(dialog).toHaveAccessibleName(title);
      const picture = dialog.getByAltText(`${title}, full layout`);
      await expect.poll(() => picture.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(1000);

      expect((await dialog.getByRole('button', { name: 'Close' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      const scroll = await page.evaluate(() => scrollY);
      await page.mouse.move(5, 400);
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(100);
      expect(await page.evaluate(() => scrollY)).toBe(scroll);

      if (i % 2) await dialog.getByRole('button', { name: 'Close' }).click();
      else await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await expect(opener).toBeFocused();
    }
  });
});

test.describe('motion switch', () => {
  const root = (page: Page) => page.locator('html');

  test('is remembered on another page and by the back button', async ({ page }) => {
    await page.goto('/');
    await expect(root(page)).toHaveClass(/\bmotion\b/);
    await page.getByRole('button', { name: 'Motion on' }).click();
    await expect(page.getByRole('button', { name: 'Motion off' })).toBeVisible();
    await page.goto('/about/');
    await expect(root(page)).not.toHaveClass(/\bmotion\b/);
    await expect(page.getByRole('button', { name: 'Motion off' })).toBeVisible();

    await page.evaluate(() => {
      localStorage.setItem('motion', 'on');
      dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });
    await expect(page.getByRole('button', { name: 'Motion on' })).toBeVisible();
  });

  test('starts off with reduced motion, unless the visitor has chosen', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Motion off' }).click();
    await page.goto('/about/');
    await expect(page.getByRole('button', { name: 'Motion on' })).toBeVisible();
  });

  test('pauses and plays the video on screen', async ({ page }) => {
    await page.goto('/work/laptop-box/');
    const video = page.locator('video');
    await video.scrollIntoViewIfNeeded();
    await expect(video).toHaveJSProperty('paused', false);
    const toggle = () => page.locator('#motion-button').evaluate((el: HTMLElement) => el.click());
    await toggle();
    await expect(video).toHaveJSProperty('paused', true);
    await toggle();
    await expect(video).toHaveJSProperty('paused', false);
  });

  test('stops a gliding character at once', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 844 });
    await page.goto('/playground/');
    const two = page.getByRole('button', { name: 'Chrome 2' });
    await two.scrollIntoViewIfNeeded();
    const box = (await two.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 3 });
    await page.mouse.up();
    // Read in the page, so the glide has no time to end by itself.
    const [thrown, stopped, later] = await two.evaluate(async (el) => {
      const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
      const first = el.style.translate;
      await wait(50);
      const gliding = el.style.translate !== first;
      document.querySelector<HTMLElement>('#motion-button')!.click();
      await wait(0);
      const at = el.style.translate;
      await wait(300);
      return [gliding, at, el.style.translate];
    });
    expect(thrown).toBe(true);
    expect(later).toBe(stopped);
  });

  for (const motion of ['on', 'off']) {
    test(`pages change ${motion === 'on' ? 'with' : 'without'} a transition when motion is ${motion}`, async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem('motion', value);
        addEventListener('pagereveal', (e) => ((window as any).transition = !!(e as any).viewTransition));
      }, motion);
      await page.goto('/#urban');
      await page.locator('.entry:visible a').click();
      await expect(page).toHaveURL('/work/urban/');
      await expect.poll(() => page.evaluate(() => (window as any).transition)).toBe(motion === 'on');
    });
  }
});

test('the notes show, stay shown on another page, and hide again', async ({ page }) => {
  await page.goto('/');
  const notes = page.locator('.note');
  await expect(notes.first()).toBeHidden();
  await page.getByRole('button', { name: 'Show HCI notes' }).click();
  for (const note of await notes.all()) await expect(note).toBeVisible();
  await page.goto('/contact/');
  await expect(page.getByText('Error prevention.')).toBeVisible();
  await page.getByRole('button', { name: 'Hide HCI notes' }).click();
  for (const note of await notes.all()) await expect(note).toBeHidden();
  await expect(page.getByRole('button', { name: 'Show HCI notes' })).toBeVisible();
});

test('the notes button is in the phone menu and works there', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/playground/');
  await expect(page.locator('.notes-button').filter({ visible: true })).toHaveCount(0);
  await page.locator('#menu-button').click();
  const button = page.locator('#menu .notes-button');
  await expect(button).toHaveText('Show HCI notes', { useInnerText: true, ignoreCase: true });
  expect((await button.boundingBox())!.y).toBeGreaterThan((await page.locator('#sound-button').boundingBox())!.y);
  await button.click();
  await expect(button).toHaveText('Hide HCI notes', { useInnerText: true, ignoreCase: true });
  await page.keyboard.press('Escape');
  await expect(page.locator('.note').first()).toBeVisible();
  // The same choice shows in the corner on a wide screen.
  await page.setViewportSize({ width: 1440, height: 844 });
  const corner = page.locator('.notes-button.corner');
  await expect(corner).toHaveText('Hide HCI notes', { useInnerText: true });
  await expect(button).toBeHidden();
  await corner.click();
  await expect(page.locator('.note').first()).toBeHidden();
});

test('the notes button stays behind the dialog', async ({ page }) => {
  await page.goto('/playground/');
  const covered = () =>
    page.locator('.notes-button.corner').evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return document.elementFromPoint(x + width / 2, y + height / 2) !== el;
    });
  expect(await covered()).toBe(false);
  await page.locator('.tile').first().click();
  expect(await covered()).toBe(true);
});

test('all text shows without JavaScript, and the switches do not', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of pages) {
    await page.goto(`http://localhost:4321${path}`);
    for (const text of await page.locator('main :is(h1, h2, h3, p, dt, dd, li):not(.note, dialog *, [aria-hidden])').all()) {
      await expect(text).toBeVisible();
      expect(await text.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    }
    await expect(page.locator('#motion-button')).toBeHidden();
    await expect(page.locator('.notes-button').filter({ visible: true })).toHaveCount(0);
    await expect(page.locator('.note:visible')).toHaveCount(0);
  }
  await context.close();
});

test.describe('animations', () => {
  // Everything in the page that is see-through or cut off, apart from parts that are meant to be.
  const hidden = (page: Page, inside = ':is(main, footer)') =>
    page.evaluate((inside) =>
      [...document.querySelectorAll(`${inside} *`)]
        .filter((el) => el.getClientRects().length && !el.matches('input, .wire, .peek, .word, .sr-only, .thumbs *, .finger, .static, .flash, [role=status], [role=status] *'))
        .filter((el) => {
          const { opacity, clipPath } = getComputedStyle(el);
          return Number(opacity) < 1 || /[1-9]/.test(clipPath);
        })
        .map((el) => `${el.tagName}.${el.className}`),
      inside,
    );
  const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const boxes = (page: Page, selector: string) =>
    page.locator(selector).evaluateAll((all) => all.map((el) => JSON.stringify([el.tagName, el.getBoundingClientRect(), getComputedStyle(el).opacity])));

  const still = 'body *';

  for (const width of [320, 360, 390, 768, 861, 1024, 1440]) {
    for (const path of pages) {
      test(`${path} ends fully visible at ${width}px and never scrolls sideways`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(path);
        // The header is fixed, so it cannot make the page scroll, but it could still be cut off or overlap.
        const parts = await page.locator('header > :not(#menu), #menu :is(a, button)').filter({ visible: true }).all();
        let right = 0;
        for (const part of parts) {
          const box = (await part.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(right);
          right = box.x + box.width;
        }
        expect(right).toBeLessThanOrEqual(width);
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y <= height; y += 600) {
          await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
          await page.waitForTimeout(120);
          expect(await sideways(page)).toBeLessThanOrEqual(0);
        }
        await expect.poll(() => hidden(page), { timeout: 8000 }).toEqual([]);
        for (const letter of await page.locator('h1 .letter').all()) await expect(letter).toHaveCSS('transform', /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
      });
    }
  }

  for (const path of pages) {
    test(`nothing moves on ${path} with motion off`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y <= height; y += 700) {
        // The clock and the battery follow the scroll one frame later.
        await page.evaluate((top) => new Promise((done) => { scrollTo({ top, behavior: 'instant' }); requestAnimationFrame(() => requestAnimationFrame(done)); }), y);
        await page.waitForTimeout(100);
        const before = await boxes(page, still);
        await page.waitForTimeout(250);
        expect(await boxes(page, still)).toEqual(before);
      }
      expect(await hidden(page)).toEqual([]);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    });
  }

  test('switching motion off half way shows everything and stops it', async ({ page }) => {
    for (const path of pages) {
      await page.goto(path);
      await page.locator('html:not(.waiting)').waitFor();
      await page.locator('#motion-button').evaluate((button: HTMLElement) => button.click());
      await expect.poll(() => hidden(page), { timeout: 1000 }).toEqual([]);
      const before = await boxes(page, still);
      await page.waitForTimeout(300);
      expect(await boxes(page, still)).toEqual(before);
      await page.evaluate(() => localStorage.setItem('motion', 'on'));
    }
  });

  test('all text shows when the scripts fail to load', async ({ page }) => {
    await page.route('**/*.js', (route) => route.abort());
    await page.goto('/');
    await expect.poll(() => hidden(page)).toEqual([]);
  });

  test('no circle follows the mouse over the prints', async ({ page }) => {
    await page.goto('/');
    const picture = page.locator('#prints-heading');
    await picture.scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500);
    const box = (await picture.boundingBox())!;
    const loose = 'body *:not(.time *, .skills *, .player *, .televisions *)';
    await page.mouse.move(box.x + 40, box.y + 20);
    await page.waitForTimeout(400);
    const before = await boxes(page, loose);
    await page.mouse.move(box.x + 240, box.y + 40, { steps: 5 });
    await page.waitForTimeout(400);
    expect(await boxes(page, loose)).toEqual(before);
    await expect(page.locator('main').getByText(/^(view|open)$/i)).toHaveCount(0);
  });

  test('the CGPA numbers end on the right values', async ({ page }) => {
    await page.goto('/about/');
    await page.getByText('CGPA').first().scrollIntoViewIfNeeded();
    await expect(page.getByText('CGPA 3.62')).toBeVisible();
    await expect(page.getByText('CGPA 3.80')).toBeVisible();
  });

  test('the skills line slides, pauses on hover, and pauses off screen', async ({ page }) => {
    await page.goto('/');
    const list = page.locator('.skills ul');
    const place = () => list.evaluate((el) => getComputedStyle(el).transform);
    const still = async () => {
      const at = await place();
      await page.waitForTimeout(250);
      return (await place()) === at;
    };
    await page.waitForTimeout(300);
    expect(await still()).toBe(true);
    await page.locator('.skills').scrollIntoViewIfNeeded();
    await expect.poll(still).toBe(false);
    // Back to its normal speed once the scrolling ends.
    await page.waitForTimeout(1200);
    const x = () => list.evaluate((el) => [performance.now(), el.getBoundingClientRect().x]);
    const [t0, x0] = await x();
    await page.waitForTimeout(1000);
    const [t1, x1] = await x();
    expect(((x0 - x1) / (t1 - t0)) * 1000).toBeCloseTo(54, -1);
    await page.locator('.skills').hover();
    await expect.poll(still).toBe(true);
    await page.mouse.move(5, 5);
    await expect.poll(still).toBe(false);
  });

  test('the slider moves once by itself and stops for the visitor', async ({ page }) => {
    await page.goto('/work/buybye/');
    const slider = page.locator('input[type=range]');
    await page.locator('.phone').scrollIntoViewIfNeeded();
    await expect.poll(() => slider.inputValue().then(Number)).toBeGreaterThan(65);
    await slider.press('ArrowLeft');
    const value = await slider.inputValue();
    await page.waitForTimeout(500);
    expect(await slider.inputValue()).toBe(value);
  });

  test('a dragged character stops floating, and the reset slides it back', async ({ page }) => {
    await page.goto('/playground/');
    const glyph = page.locator('.glyph').nth(2);
    const picture = glyph.locator('img');
    const place = () => picture.evaluate((el) => getComputedStyle(el).transform);
    await glyph.scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500);
    const floating = await place();
    await page.waitForTimeout(400);
    expect(await place()).not.toBe(floating);

    const box = (await glyph.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 + 40, { steps: 6 });
    await page.waitForTimeout(400);
    expect(await place()).toMatch(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/);
    await page.mouse.up();

    const moved = await glyph.evaluate((el) => parseFloat(el.style.translate));
    expect(moved).toBeGreaterThan(100);
    await page.locator('#reset').click();
    const partWay = await glyph.evaluate((el) => parseFloat(el.style.translate));
    expect(partWay).toBeGreaterThan(0);
    await expect.poll(() => glyph.evaluate((el) => parseFloat(el.style.translate))).toBe(0);
  });

  test('the magazine strip starts at its first page', async ({ page }) => {
    await page.goto('/work/urban/');
    const strip = page.locator('.strip');
    await strip.scrollIntoViewIfNeeded();
    await expect.poll(() => hidden(page, '.strip')).toEqual([]);
    await expect(strip).not.toHaveCSS('scroll-snap-type', 'none');
    expect(await strip.evaluate((el) => el.scrollLeft)).toBe(0);
  });

  test('the phone menu links end in place', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('#menu-button').click();
    await expect.poll(() => hidden(page, '#menu')).toEqual([]);
  });

  test('the next project link shows a small picture on hover', async ({ page }) => {
    await page.goto('/work/buybye/');
    await expect(page.locator('.peek')).toHaveCSS('clip-path', 'inset(0px 100% 0px 0px)');
    await page.locator('.next').hover();
    await expect(page.locator('.peek')).toHaveCSS('clip-path', 'inset(0px)');
  });
});

test.describe('player', () => {
  const titles = ['BuyBye', 'Urban Modest Chic', 'The Firebender', 'ITG Laptop Box'];
  const slugs = ['buybye', 'urban', 'firebender', 'laptop-box'];
  const parts = (page: Page) => {
    const player = page.getByRole('group', { name: 'Project player' });
    return {
      player,
      title: player.locator('.names strong'),
      state: player.locator('.state'),
      key: (name: string | RegExp) => player.locator('.key').and(page.getByLabel(name)),
      // How far the line under the picture has come, in ms.
      line: () => player.locator('.track i').evaluate((el) => Number(el.getAnimations()[0]?.currentTime ?? 0)),
    };
  };
  const stopped = async (line: () => Promise<number>) => {
    // A pause takes a frame to settle.
    await expect.poll(async () => { const at = await line(); return (await line()) === at; }).toBe(true);
    const at = await line();
    await expect.poll(line, { timeout: 600, intervals: [500] }).toBe(at);
  };

  for (const how of ['mouse', 'keyboard']) {
    test(`every button works by ${how}`, async ({ page }) => {
      await page.goto('/');
      const { title, state, key, player } = parts(page);
      const use = async (name: string | RegExp) => {
        if (how === 'mouse') return key(name).click();
        await key(name).focus();
        await page.keyboard.press('Enter');
      };
      for (const i of [1, 2, 3, 0]) {
        await use('Next project');
        await expect(title).toHaveText(titles[i]);
        await expect(player.locator('.count')).toHaveText(`${i + 1} of 4`);
        await expect(player.locator('.slide:visible')).toHaveCount(1);
      }
      await use('Previous project');
      await expect(title).toHaveText(titles[3]);
      await use('Pause the slideshow');
      await expect(state).toHaveText('Pause');
      await use('Play the slideshow');
      await expect(state).toHaveText('Play');
      await use('Go to all work');
      await expect(page).toHaveURL('/#work');
      await expect(page.locator('#work')).toBeInViewport();
      for (const [i, slug] of slugs.entries()) {
        await page.goto('/');
        for (let n = 0; n < i; n++) await use('Next project');
        await use(`Open ${titles[i]}`);
        await expect(page).toHaveURL(`/#${slug}`);
        await expect(page.locator('.floor[aria-pressed="true"]')).toHaveAttribute('data-id', slug);
        await expect(page.locator('#work')).toBeInViewport();
      }
    });
  }

  test('moves on after 6 seconds', async ({ page }) => {
    await page.goto('/');
    const { title, player } = parts(page);
    expect(await player.locator('.track i').evaluate((el) => el.getAnimations()[0].effect!.getComputedTiming().duration)).toBe(6000);
    await expect(title).toHaveText(titles[1], { timeout: 9000 });
    await expect(title).toHaveText(titles[2], { timeout: 9000 });
  });

  test('stops when paused, off screen, and when motion is off', async ({ page }) => {
    await page.goto('/');
    const { title, state, key, player, line } = parts(page);
    const moving = () => expect.poll(async () => { const at = await line(); await page.waitForTimeout(100); return (await line()) > at; }).toBe(true);
    await moving();

    await key('Pause the slideshow').click();
    await stopped(line);
    await key('Play the slideshow').click();
    await moving();

    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await expect(player).not.toBeInViewport();
    await page.waitForTimeout(100);
    await stopped(line);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await moving();

    await page.locator('#motion-button').evaluate((el: HTMLElement) => el.click());
    await expect(state).toHaveText('Pause');
    await expect(key('Play the slideshow')).toBeDisabled();
    await stopped(line);
    // The visitor can still change it.
    await key('Next project').click();
    await expect(title).toHaveText(titles[1]);
    await stopped(line);
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  test('its video plays, and stops when the player is paused or motion is off', async ({ page }) => {
    await page.goto('/');
    const { key, player } = parts(page);
    await key('Next project').click();
    await key('Next project').click();
    const video = player.locator('video:visible');
    await expect(video).toHaveJSProperty('paused', false);
    await key('Pause the slideshow').click();
    await expect(video).toHaveJSProperty('paused', true);
    await key('Play the slideshow').click();
    await expect(video).toHaveJSProperty('paused', false);
    await page.locator('#motion-button').evaluate((el: HTMLElement) => el.click());
    await expect(video).toHaveJSProperty('paused', true);

    // Never started with motion off, so it shows its first picture.
    await page.reload();
    await key('Previous project').click();
    await page.waitForTimeout(300);
    await expect(video).toHaveJSProperty('paused', true);
    await expect(video).toHaveJSProperty('currentTime', 0);
  });
});

test.describe('lift', () => {
  const ids = ['buybye', 'urban', 'firebender', 'laptop-box', 'lapupgrade', 'laptukar', 'cash-voucher', 'bunting'];
  const names = ['BuyBye', 'Urban Modest Chic', 'The Firebender', 'ITG Laptop Box', 'LapUpgrade', 'LapTukar', 'Cash Voucher', 'Bunting'];
  const counts = [6, 6, 3, 4, 2, 2, 2, 2];
  const lift = (page: Page) => ({
    floor: (n: number) => page.locator('.floor').nth(n - 1),
    lit: page.locator('.floor[aria-pressed="true"]'),
    name: page.locator('.entry:visible h3'),
    link: page.locator('.entry:visible a'),
    output: page.locator('.viewer output'),
    doors: page.locator('.doors'),
    slide: page.locator('.reel .slide:visible'),
    play: page.locator('.controls .play'),
    thumbs: page.locator('.entry:visible .thumbs button'),
    clock: () => page.locator('.reel .track i').evaluate((el) => Number(el.getAnimations()[0]?.currentTime ?? 0)),
    nearlyFull: () => page.locator('.reel .track i').evaluate((el) => (el.getAnimations()[0].currentTime = 5950)),
  });
  const arrive = async (page: Page) => {
    await page.goto('/#work');
    await expect(page.locator('.doors')).not.toHaveClass(/shut/);
  };

  for (const how of ['mouse', 'keyboard']) {
    test(`all eight floors open by ${how}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await arrive(page);
      const { floor, lit, name, link, output, doors, slide } = lift(page);
      for (const n of [2, 3, 4, 5, 6, 7, 8, 1]) {
        if (how === 'mouse') await floor(n).click();
        else await floor(n).press('Enter');
        // Only the mouse gets the flying arrow. The one before may still be on its way out.
        expect(await page.locator('.finger').evaluate((el) => el.getAnimations().filter((a) => Number(a.currentTime) < 1000).length)).toBe(how === 'mouse' ? 1 : 0);
        await expect(lit).toHaveText(new RegExp(`${n}$`));
        await expect(doors).toHaveClass(/shut/);
        await expect(name).toHaveText(names[n - 1]);
        await expect(doors).not.toHaveClass(/shut/);
        await expect(output).toHaveText(`Floor ${n}, 1 of ${counts[n - 1]}`);
        await expect(slide).toHaveCount(1);
        await expect(link).toHaveAttribute('href', n < 5 ? `/work/${ids[n - 1]}/` : '/playground/');
      }
    });
  }

  test('quick presses end on the last floor pressed', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await arrive(page);
    const { floor, lit, name, output, doors } = lift(page);
    const press = async (n: number) => {
      const box = (await floor(n).boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    };
    // Mouse presses wait for the flying arrow and keyboard presses do not, so both orders are tried.
    await press(2);
    await press(5);
    await floor(7).press('Enter');
    await page.waitForTimeout(1500);
    await expect(name).toHaveText('Cash Voucher');
    await floor(3).press('Enter');
    await press(8);
    await press(6);
    await page.waitForTimeout(1500);
    await expect(lit).toHaveCount(1);
    await expect(lit).toHaveAttribute('data-id', 'laptukar');
    await expect(name).toHaveText('LapTukar');
    await expect(output).toHaveText('Floor 6, 1 of 2');
    await expect(doors).not.toHaveClass(/shut/);
  });

  test('the arrows and arrow keys go through the pictures and on to the next floor', async ({ page }) => {
    await arrive(page);
    const { floor, name, output } = lift(page);
    const next = page.getByRole('button', { name: 'Next picture' });
    await page.getByRole('button', { name: 'Previous picture' }).click();
    await expect(output).toHaveText('Floor 8, 2 of 2');
    await expect(name).toHaveText('Bunting');
    await next.click();
    await expect(output).toHaveText('Floor 1, 1 of 6');
    await next.click();
    await expect(output).toHaveText('Floor 1, 2 of 6');
    await next.press('ArrowRight');
    await expect(output).toHaveText('Floor 1, 3 of 6');
    await page.keyboard.press('ArrowLeft');
    await expect(output).toHaveText('Floor 1, 2 of 6');
    await floor(3).press('Enter');
    await expect(output).toHaveText('Floor 3, 1 of 3');
  });

  test('the small pictures choose the picture', async ({ page }) => {
    await arrive(page);
    const { floor, thumbs, output, slide } = lift(page);
    await floor(4).press('Enter');
    await expect(thumbs).toHaveCount(4);
    for (const i of [2, 1, 3, 0]) {
      await thumbs.nth(i).click();
      await expect(output).toHaveText(`Floor 4, ${i + 1} of 4`);
      await expect(thumbs.nth(i)).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.thumbs [aria-pressed="true"]')).toHaveCount(1);
      await expect(slide.locator('img, video')).toHaveAttribute(i ? 'alt' : 'aria-label', `ITG Laptop Box, picture ${i + 1} of 4`);
    }
  });

  test('moves on after 6 seconds, and stops when paused or off screen', async ({ page }) => {
    await arrive(page);
    const { output, play, clock, nearlyFull } = lift(page);
    expect(await page.locator('.reel .track i').evaluate((el) => el.getAnimations()[0].effect!.getComputedTiming().duration)).toBe(6000);
    const moves = async () => {
      const at = await clock();
      await page.waitForTimeout(300);
      return (await clock()) !== at;
    };
    await nearlyFull();
    await expect(output).toHaveText('Floor 1, 2 of 6');
    expect(await moves()).toBe(true);
    await play.click();
    await expect(play).toHaveText('Play');
    expect(await moves()).toBe(false);
    await play.click();
    await expect(play).toHaveText('Pause');
    expect(await moves()).toBe(true);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect(page.locator('.reel')).not.toBeInViewport();
    await page.waitForTimeout(100);
    expect(await moves()).toBe(false);
  });

  test('full screen opens and closes', async ({ page }) => {
    await arrive(page);
    const full = page.locator('.controls .full');
    // iPhones cannot show a page element full screen, so the button goes away there.
    if (!(await page.evaluate(() => 'requestFullscreen' in Element.prototype))) return expect(full).toBeHidden();
    await page.evaluate(() => {
      (window as any).asked = '';
      const real = Element.prototype.requestFullscreen;
      Element.prototype.requestFullscreen = function () {
        (window as any).asked = this.className;
        return real.call(this);
      };
    });
    await full.click();
    expect(await page.evaluate(() => (window as any).asked)).toBe('reel');
    const isFull = () => page.evaluate(() => document.fullscreenElement?.className);
    await expect.poll(isFull).toBe('reel');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.viewer output')).toHaveText('Floor 1, 2 of 6');
    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(isFull).toBeUndefined();
  });

  test('pressing a floor on a phone brings the picture into view, without the flying arrow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const { floor, name } = lift(page);
    await floor(8).scrollIntoViewIfNeeded();
    await floor(8).click();
    await expect(name).toHaveText('Bunting');
    await expect(page.locator('.reel')).toBeInViewport({ ratio: 0.9 });
    expect(await page.locator('.finger').evaluate((el) => el.getAnimations().length)).toBe(0);
  });

  for (const [i, id] of ids.slice(0, 4).entries()) {
    test(`the back button returns from ${id} to its floor`, async ({ page }) => {
      await page.goto('/');
      const { floor, lit, name, link } = lift(page);
      // Leaves from another floor first, so the address has to follow.
      await page.getByRole('link', { name: 'Go to all work' }).click();
      await floor(6).press('Enter');
      await floor(i + 1).press('Enter');
      await expect(name).toHaveText(names[i]);
      await link.click();
      await expect(page).toHaveURL(`/work/${id}/`);
      await page.goBack();
      await expect(lit).toHaveAttribute('data-id', id);
      await expect(name).toHaveText(names[i]);
      await expect(page.locator('#work')).toBeInViewport();
    });
  }

  test('works with motion off, without doors, arrow or change by itself', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#work');
    const { floor, name, output, doors, play, thumbs } = lift(page);
    await expect(doors).toBeHidden();
    await expect(play).toHaveText('Play');
    await expect(play).toHaveAttribute('aria-disabled', 'true');
    for (const n of [3, 8, 2]) {
      await floor(n).click();
      // At once, with nothing to wait for.
      expect(await name.innerText()).toMatch(new RegExp(names[n - 1], 'i'));
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    }
    await thumbs.nth(3).click();
    await expect(output).toHaveText('Floor 2, 4 of 6');
    await page.getByRole('button', { name: 'Next picture' }).click();
    await expect(output).toHaveText('Floor 2, 5 of 6');
    await floor(3).click();
    const video = page.locator('.reel video:visible');
    await page.waitForTimeout(300);
    await expect(video).toHaveJSProperty('paused', true);
    await expect(video).toHaveJSProperty('currentTime', 0);
  });

  test('is a plain list of eight projects without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('http://localhost:4321/');
    const entries = page.locator('#work li');
    await expect(entries).toHaveCount(8);
    for (const [i, name] of names.entries()) {
      await expect(entries.nth(i).getByRole('heading', { name })).toBeVisible();
      const link = entries.nth(i).getByRole('link');
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('href', i < 4 ? `/work/${ids[i]}/` : '/playground/');
    }
    await expect(page.locator('#work button').filter({ visible: true })).toHaveCount(0);
    await context.close();
  });
});

test.describe('prints and televisions', () => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`each print shows its next picture with ${reducedMotion}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.goto('/');
      for (const [label, count] of [['app screen', 3], ['motion clip', 3], ['magazine page', 4]] as const) {
        const print = page.getByRole('button', { name: `Show the next ${label}` });
        const picture = () => print.locator('.slide:visible > :is(img, video)').evaluate((el: any) => el.poster || el.src);
        const seen = [await picture()];
        for (let i = 0; i < count; i++) {
          if (i % 2) await print.press('Enter');
          else await print.click();
          seen.push(await picture());
        }
        expect(new Set(seen).size).toBe(count);
        expect(seen.at(-1)).toBe(seen[0]);
      }
    });
  }

  const onAir = (page: Page) => page.locator('.tube .slide > :is(img, video)').evaluateAll((all) => all.map((el: any) => el.poster || el.src));

  test('the sets change one at a time, only while on screen and with motion on', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const sets = page.locator('.televisions');
    await expect(sets).toHaveAttribute('aria-hidden', 'true');
    const start = await onAir(page);
    await page.waitForTimeout(3600);
    expect(await onAir(page)).toEqual(start);

    await sets.scrollIntoViewIfNeeded();
    await expect(page.locator('.static:visible')).toHaveCount(1, { timeout: 5000 });
    const first = await onAir(page);
    expect(first.filter((src, i) => src !== start[i])).toHaveLength(1);
    await expect(page.locator('.static:visible')).toHaveCount(0);
    await expect.poll(() => onAir(page), { timeout: 5000 }).not.toEqual(first);
    const second = await onAir(page);
    expect(second.filter((src, i) => src !== first[i])).toHaveLength(1);
    expect(new Set(second).size).toBe(3);

    await page.locator('#motion-button').evaluate((el: HTMLElement) => el.click());
    const off = await onAir(page);
    await page.waitForTimeout(3600);
    expect(await onAir(page)).toEqual(off);
    await expect(page.locator('.static:visible')).toHaveCount(0);
  });
});

test.describe('cameras', () => {
  const place = (page: Page) => page.locator('.row').evaluate((el) => Math.round(el.scrollLeft));
  const settled = async (page: Page) => {
    let last = -1;
    await expect.poll(async () => { const same = (await place(page)) === last; last = await place(page); return same; }).toBe(true);
    return last;
  };
  const shot = (camera: Locator) => camera.locator('.shot').getAttribute('src');

  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test(`a press shows the next picture with ${reducedMotion}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/');
      const cameras = page.locator('.camera');
      await expect(cameras).toHaveCount(13);
      for (const i of [0, 1]) {
        const camera = cameras.nth(i);
        const start = await shot(camera);
        await camera.click();
        const second = await shot(camera);
        expect(second).not.toBe(start);
        await expect(camera.locator('.flash')).toHaveCSS('opacity', '0');
        await camera.press('Enter');
        // Whether it flashes, read at the moment of the press.
        const flashes = await camera.evaluate((el: HTMLElement) => {
          el.click();
          return getComputedStyle(el.querySelector('.flash')!).opacity === '1';
        });
        expect(flashes).toBe(reducedMotion !== 'reduce');
        expect(await shot(camera)).not.toBe(second);
      }
    });

    test(`the arrow buttons and keys move the row with ${reducedMotion}`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion });
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/');
      const [previous, next] = ['Previous cameras', 'More cameras'].map((name) => page.getByRole('button', { name }));
      await expect(previous).toBeHidden();
      await next.click();
      await expect(previous).toBeVisible();
      const once = await settled(page);
      expect(once).toBeGreaterThan(500);
      await previous.click();
      await expect.poll(() => place(page)).toBeLessThan(once - 300);
      await settled(page);
      const row = page.getByRole('group', { name: 'Cameras, scrolls sideways' });
      const before = await place(page);
      await row.press('ArrowRight');
      await expect.poll(() => place(page)).toBeGreaterThan(before + 300);
      const after = await settled(page);
      await row.press('ArrowLeft');
      await expect.poll(() => place(page)).toBeLessThan(after - 300);
      for (let i = 0; i < 12 && (await next.isVisible()); i++) {
        await row.press('ArrowRight');
        await settled(page);
      }
      await expect(next).toBeHidden();
    });
  }

  test('a drag moves the row and is not a press', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const camera = page.locator('.camera').nth(1);
    await camera.scrollIntoViewIfNeeded();
    const start = await shot(camera);
    const box = (await camera.boundingBox())!;
    const [x, y] = [box.x + box.width - 40, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 250, y, { steps: 8 });
    expect(await place(page)).toBeGreaterThan(200);
    await page.mouse.up();
    expect(await shot(camera)).toBe(start);
    // The next real press still counts.
    await settled(page);
    await camera.click();
    expect(await shot(camera)).not.toBe(start);
  });
});

test('the full name of the university comes first, and there are no em dashes', async ({ page }) => {
  const full = 'Universiti Teknikal Malaysia Melaka (UTeM)';
  for (const path of [...pages, '/no-such-page']) {
    await page.goto(path);
    const head = await page.locator('head :is(title, meta)').evaluateAll((all) => all.map((el) => el.getAttribute('content') ?? el.textContent).join('\n'));
    for (const text of [head, (await page.locator('body').textContent())!]) {
      if (text.includes('UTeM')) expect(text.indexOf('UTeM'), path).toBe(text.indexOf(full) + full.indexOf('UTeM'));
    }
    expect(await page.content(), path).not.toMatch(/\u2014|&mdash;/);
  }
  await page.goto('/');
  await expect(page.locator('.intro')).toContainText(full);
});

test.describe('header', () => {
  test('the timer runs and the battery drains with the page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 844 });
    for (const path of pages) {
      await page.goto(path);
      const time = page.locator('.time span');
      const charge = () => page.locator('.battery b').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
      await expect(time).toHaveText('00:00:00');
      expect(await charge()).toBe(1);
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await expect(time).toHaveText('00:03:00');
      expect(await charge()).toBeCloseTo(0.15, 2);
    }
  });

  test('marks Work on the home page and on case studies', async ({ page }) => {
    for (const [path, value] of [['/', 'page'], ['/work/urban/', 'true']]) {
      await page.goto(path);
      const current = page.locator('#menu [aria-current]');
      await expect(current).toHaveText('Work');
      await expect(current).toHaveAttribute('aria-current', value);
    }
  });

  for (const width of [390, 1440]) {
    test(`sound starts off and clicks on buttons once on at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(() => {
        (window as any).clicks = 0;
        // Playwright's WebKit for Windows has no Web Audio, so it gets a silent stand-in.
        if (!('AudioContext' in window)) {
          const level = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
          (window as any).AudioContext = class {
            currentTime = 0;
            resume() {}
            createGain = () => ({ gain: level, connect() {} });
            createOscillator = () => ({ frequency: {}, connect: (to: unknown) => to, start: () => (window as any).clicks++, stop() {} });
          };
          return;
        }
        const start = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function (when) {
          (window as any).clicks++;
          start.call(this, when);
        };
      });
      await page.goto('/');
      const clicks = () => page.evaluate(() => (window as any).clicks);
      const next = page.getByRole('button', { name: 'Next project' });
      const sound = page.locator('#sound-button');
      const press = async () => {
        if (width === 390) await page.locator('#menu-button').click();
        await sound.click();
        if (width === 390) await page.keyboard.press('Escape');
      };
      await expect(sound).toHaveText('Sound off');
      await next.click();
      expect(await clicks()).toBe(0);
      await press();
      await expect(sound).toHaveText('Sound on');
      expect(await clicks()).toBe(1);
      await next.click();
      expect(await clicks()).toBe(2);
      await press();
      await expect(sound).toHaveText('Sound off');
      const before = await clicks();
      await next.click();
      expect(await clicks()).toBe(before);

      // A floor rings the bell, which is two tones, only when sound is on.
      await page.locator('.floor').nth(1).press('Enter');
      expect(await clicks()).toBe(before);
      await press();
      const on = await clicks();
      await page.locator('.floor').nth(2).press('Enter');
      expect(await clicks()).toBe(on + 2);
    });
  }

  test('the sound choice is kept on the next page, and starts off on a new visit', async ({ page, browser }) => {
    await page.goto('/');
    const sound = page.locator('#sound-button');
    await sound.click();
    await page.goto('/about/');
    await expect(sound).toHaveText('Sound on');
    await sound.click();
    await page.goto('/contact/');
    await expect(sound).toHaveText('Sound off');
    await sound.click();
    const visit = await browser.newContext();
    const fresh = await visit.newPage();
    await fresh.goto('http://localhost:4321/');
    await expect(fresh.locator('#sound-button')).toHaveText('Sound off');
    await visit.close();
  });
});

test.describe('accessibility', () => {
  // Motion off, so nothing is caught half way through fading in.
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));
  const problems = async (page: Page) =>
    (await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)]);

  for (const width of [390, 1440]) {
    for (const [path, notes] of pages.flatMap((path) => [[path, 'off'], [path, 'on']])) {
      test(`axe finds nothing on ${path} at ${width}px with notes ${notes}`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.addInitScript((value) => localStorage.setItem('notes', value), notes);
        await page.goto(path);
        expect(await problems(page)).toEqual([]);
      });
    }
  }

  test('axe finds nothing with the phone menu open', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('#menu-button').click();
    expect(await problems(page)).toEqual([]);
  });

  for (const width of [390, 1440]) {
    for (const path of pages) {
      test(`the keyboard reaches everything in order on ${path} at ${width}px`, async ({ page, browserName }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(path);
        // Safari's Tab key passes over links unless its settings say otherwise.
        const links = browserName === 'webkit' ? '' : 'a[href], ';
        const controls = page.locator(`${links}button, input, [tabindex="0"]`).filter({ visible: true });
        const wanted = await controls.count();
        for (let i = 0; i < wanted; i++) {
          await page.keyboard.press('Tab');
          const here = () => controls.evaluateAll((all) => {
            const el = document.activeElement!;
            const { top, bottom } = el.getBoundingClientRect();
            const ring = [el, ...el.querySelectorAll('*'), el.parentElement!].some((part) =>
              [undefined, '::before', '::after'].some((pseudo) => {
                const { outlineStyle, outlineWidth } = getComputedStyle(part, pseudo);
                return outlineStyle === 'solid' && outlineWidth === '3px';
              }),
            );
            return { at: all.indexOf(el as HTMLElement), seen: bottom > 0 && top < innerHeight, ring };
          });
          await expect.poll(here).toEqual({ at: i, seen: true, ring: true });
        }
      });
    }
  }
});

test('an unknown address shows the 404 page with a link home', async ({ page }) => {
  expect((await page.goto('/no-such-page'))!.status()).toBe(404);
  await expect(page.locator('h1')).toHaveAccessibleName('Page not found');
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page).toHaveURL('/');
});

test('the favicon, share picture and robots.txt are there', async ({ page, request }) => {
  await page.goto('/about/');
  const share = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(share).toBe('https://naimy.netlify.app/share.jpg');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://naimy.netlify.app/about/');
  for (const path of ['/favicon.png', '/share.jpg', '/robots.txt']) expect((await request.get(path)).status()).toBe(200);
});

for (const path of pages) {
  test(`${path} loads under 2 MB before scrolling, with one picture right away`, async ({ page }) => {
    const bodies: Promise<number>[] = [];
    page.on('response', (response) => bodies.push(response.body().then((body) => body.length, () => 0)));
    await page.goto(path, { waitUntil: 'networkidle' });
    const bytes = (await Promise.all(bodies)).reduce((sum, size) => sum + size, 0);
    expect(bytes).toBeGreaterThan(100_000);
    expect(bytes).toBeLessThan(2_000_000);
    const media = page.locator('img, video');
    expect(await media.evaluateAll((all) => all.filter((el) => el.getAttribute('loading') !== 'lazy').length)).toBeLessThanOrEqual(1);
    for (const el of await media.all()) {
      await expect(el).toHaveAttribute('width', /^\d+$/);
      await expect(el).toHaveAttribute('height', /^\d+$/);
    }
  });
}
