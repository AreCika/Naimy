import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

const pages = [
  '/',
  '/playground/',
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
        // Decoration, and pictures in a button that has its own name, need no text.
        for (const img of await page.locator('img:not([aria-hidden=true], [aria-hidden=true] *, button[aria-label] *)').all()) {
          expect((await img.getAttribute('alt'))?.trim()).toBeTruthy();
        }
        await expect(page.locator('img:not([alt])')).toHaveCount(0);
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
    await page.goto('/playground/');
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => (window as any).seen)).toBe(false);
  });

  test('follows a link', async ({ page }) => {
    await page.goto('/');
    await page.locator('#menu-button').click();
    await page.locator('#menu').getByRole('link', { name: 'About' }).click();
    await expect(page).toHaveURL('/#about');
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

test.describe('contact', () => {
  const email = 'naimyfaqihah30@gmail.com';

  test('the button copies the email and says so for 2 seconds', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Only Chromium can grant clipboard access');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/#contact');
    const copy = page.locator('#copy');
    await expect(copy).toHaveText(`Copy ${email}`);
    await copy.click();
    await expect(copy).toHaveText('Copied');
    await expect(page.locator('#contact').getByRole('status')).toHaveText('Copied');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(email);
    await page.waitForTimeout(1500);
    await expect(copy).toHaveText('Copied');
    await expect(copy).toHaveText(`Copy ${email}`);
    await expect(page.locator('#contact').getByRole('status')).toBeEmpty();
  });

  test('the button shows the email when copying fails', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error('blocked'));
    });
    await page.goto('/#contact');
    const copy = page.locator('#copy');
    await copy.click();
    await expect(copy).toHaveText(email);
    await expect(page.locator('#contact').getByRole('status')).toHaveText(email);
    await expect(copy).toHaveText(`Copy ${email}`);
  });

  test('"Email me" is a mailto link', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Email me' })).toHaveAttribute('href', `mailto:${email}`);
  });
});

for (const [from, to] of [['/about/', '/#about'], ['/about', '/#about'], ['/contact/', '/#contact'], ['/contact', '/#contact']]) {
  test(`${from} leads to ${to}`, async ({ page }) => {
    await page.goto(from);
    await expect(page).toHaveURL(to);
    await expect(page.locator(`${to.slice(1)} h2`)).toBeInViewport();
  });
}

test('every internal link returns 200', async ({ page, request }) => {
  const links = new Set<string>();
  for (const path of pages) {
    await page.goto(path);
    for (const href of await page.locator('a[href^="/"]').evaluateAll((els) => els.map((el) => el.getAttribute('href')!))) {
      links.add(href);
    }
  }
  const rows = ['/#buybye', '/#urban', '/#firebender', '/#laptop-box'];
  expect([...links].sort()).toEqual([...pages, ...rows, '/#work', '/#about', '/#skills', '/#contact', '/naimy-resume.pdf'].sort());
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

  for (const width of [320, 390, 861, 1024, 1440]) {
    test(`the next magazine page shows at the edge at ${width}px`, async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/work/urban/');
      const strip = page.locator('.strip');
      await strip.scrollIntoViewIfNeeded();
      // How much of the page that runs past the edge can be seen.
      const showing = () =>
        strip.evaluate((el) => {
          const edge = el.getBoundingClientRect().right;
          const next = [...el.children].map((p) => p.getBoundingClientRect()).find(({ right }) => right > edge + 1)!;
          return edge - next.left;
        });
      await expect.poll(showing).toBeGreaterThan(12);
    });
  }

  for (const width of [320, 861, 1440]) {
    for (const path of pages.filter((path) => path.startsWith('/work/'))) {
      test(`the title and cover of ${path} do not overlap at ${width}px`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize({ width, height: 844 });
        await page.goto(path);
        // The letters, which can be wider than the heading's own box.
        const title = await page.locator('h1').evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect().toJSON();
        });
        const cover = (await page.locator('.case .sheet').boundingBox())!;
        expect(title.left).toBeGreaterThanOrEqual(0);
        expect(title.right).toBeLessThanOrEqual(width);
        expect(title.right <= cover.x || title.bottom <= cover.y).toBe(true);
      });
    }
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

for (const [path, name] of [['/', 'Open my resume'], ['/', 'Resume']]) {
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
    await page.goto('/playground/');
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
    await page.goto('/playground/');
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

  for (const width of [390, 1440]) {
    test(`the picture grows into the case study and back into the open lift at ${width}px`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'Other browsers may open the page without a transition');
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(() => {
        localStorage.setItem('motion', 'on');
        addEventListener('pagereveal', async (e) => {
          const { viewTransition } = e as any;
          await viewTransition?.ready;
          const parts = document.getAnimations().map((animation) => (animation.effect as KeyframeEffect).pseudoElement);
          (window as any).joined = [parts.includes('::view-transition-group(project)'), getComputedStyle(document.querySelector('.case .sheet, #work .reel')!).opacity];
        });
      });
      await page.goto('/#urban');
      const doors = page.locator('.doors');
      await expect(doors).not.toHaveClass(/shut/);
      const joined = () => page.evaluate(() => (window as any).joined);
      await page.locator('.entry:visible a').click();
      await expect(page).toHaveURL('/work/urban/');
      await expect.poll(joined).toEqual([true, '1']);
      await page.getByRole('link', { name: 'All work' }).click();
      await expect(page).toHaveURL('/#urban');
      await expect.poll(joined).toEqual([true, '1']);
      await expect(page.locator('.reel')).toBeInViewport({ ratio: 0.5 });
      await expect(doors).not.toHaveClass(/shut/);
      await expect(page.locator('html')).not.toHaveClass(/joined/);
    });
  }
});

test('every page has the same footer', async ({ page }) => {
  for (const path of [...pages, '/no-such-page']) {
    await page.goto(path);
    await expect(page.locator('footer .links > *'), path).toHaveText(['Playground', 'Email', 'Resume', /Motion/]);
  }
});

test('all text shows without JavaScript, and the switches do not', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of pages) {
    await page.goto(`http://localhost:4321${path}`);
    for (const text of await page.locator('main :is(h1, h2, h3, p, dt, dd, li, summary):not(dialog *, [aria-hidden], details:not([open]) div *)').all()) {
      await expect(text).toBeVisible();
      expect(await text.evaluate((el) => getComputedStyle(el).opacity)).toBe('1');
    }
    await expect(page.locator('#motion-button')).toBeHidden();
  }
  await page.goto('http://localhost:4321/');
  for (const name of ['#copy', '#play-music', '.music']) await expect(page.locator(name)).toBeHidden();
  // The browser opens the place cards and the groups by itself.
  await page.locator('.pin').nth(1).click();
  const card = page.getByRole('dialog', { name: 'Melaka' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toBeHidden();
  await page.getByText('Motion and video').click();
  await expect(page.getByText('I make motion graphics')).toBeVisible();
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
    // A pause takes a frame to settle.
    await page.waitForTimeout(100);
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
    await expect(page.locator('.reel')).toBeFocused();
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
    await expect(play).toBeHidden();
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

  for (const [width, ...heights] of [[390, 667, 844], [861, 768, 900], [1024, 768, 900], [1366, 650, 768, 900], [1440, 700, 844, 900]]) {
    test(`at least 40px of the next camera shows at ${width}px`, async ({ page }) => {
      for (const height of heights) {
        await page.setViewportSize({ width, height });
        await page.goto('/');
        const shows = await page.locator('.camera').evaluateAll((all) => {
          const boxes = all.map((el) => el.getBoundingClientRect());
          // With a scrollbar beside the page, and with one that takes no room.
          return [all[0].parentElement!.getBoundingClientRect().right, innerWidth].map((edge) => edge - boxes.find((box) => box.right > edge)!.left);
        });
        expect(Math.min(...shows), `${width} x ${height}`).toBeGreaterThanOrEqual(40);
      }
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

// Counts every sound the page starts.
const listen = (page: Page) =>
  page.addInitScript(() => {
    (window as any).clicks = 0;
    // Playwright's WebKit for Windows has no Web Audio, so it gets a silent stand-in.
    if (!('AudioContext' in window)) {
      const level = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
      const part = () => ({ gain: level, frequency: {}, connect: (to: unknown) => to, start: () => (window as any).clicks++, stop() {} });
      (window as any).AudioContext = class {
        born = performance.now();
        get currentTime() {
          return (performance.now() - this.born) / 1000;
        }
        resume() {}
        createGain = part;
        createOscillator = part;
      };
      return;
    }
    const { start } = OscillatorNode.prototype;
    OscillatorNode.prototype.start = function (when?: number) {
      (window as any).clicks++;
      start.call(this, when);
    };
  });

test.describe('header', () => {
  test('the timer runs and the battery drains with the page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 844 });
    for (const path of pages) {
      await page.goto(path);
      const time = page.locator('#header .time span');
      const charge = () => page.locator('.battery b').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
      await expect(time).toHaveText('00:00:00');
      expect(await charge()).toBe(1);
      await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
      await expect(time).toHaveText('00:03:00');
      expect(await charge()).toBeCloseTo(0.15, 2);
    }
  });

  test('marks Work on case studies and Playground', async ({ page }) => {
    for (const path of pages.slice(1)) {
      await page.goto(path);
      await expect(page.locator('#menu [aria-current]')).toHaveText('Work');
    }
  });

  test('marks the section on screen on the home page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const marked = page.locator('#menu [aria-current]');
    await expect(marked).toHaveCount(0);
    for (const [selector, name] of [['#work', 'Work'], ['.places', 'Work'], ['#about', 'About'], ['#skills', 'What I do'], ['#contact', 'Contact'], ['#about', 'About']]) {
      await page.locator(selector).evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
      await expect(marked).toHaveText([name]);
    }
    // On a tall screen Contact stays low, but the end of the page is still Contact.
    await page.setViewportSize({ width: 1440, height: 2000 });
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await expect(marked).toHaveText(['Contact']);
  });

  for (const width of [390, 1440]) {
    for (const from of ['/', '/work/urban/']) {
      test(`all four links lead to their sections from ${from} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        for (const [name, id] of [['Work', 'work'], ['About', 'about'], ['What I do', 'skills'], ['Contact', 'contact']]) {
          await page.goto(from);
          if (width === 390) await page.locator('#menu-button').click();
          await page.locator('#menu').getByRole('link', { name, exact: true }).click();
          await expect(page).toHaveURL(`/#${id}`);
          await expect(page.locator('#menu [aria-current]')).toHaveText([name]);
          // The section starts below the header, or the page has ended.
          const place = () => page.locator(`#${id}`).evaluate((el) => {
            const { top } = el.getBoundingClientRect();
            const ended = Math.ceil(scrollY + innerHeight) >= document.documentElement.scrollHeight - 1;
            return Math.abs(top - 64) < 3 || (ended && top > 64);
          });
          await expect.poll(place).toBe(true);
          const heading = page.locator(`#${id} h2`);
          if (width === 1440) await expect(heading).toBeInViewport({ ratio: 1 });
          expect((await heading.boundingBox())!.y).toBeGreaterThan(60);
        }
      });
    }
  }

  for (const width of [390, 1440]) {
    test(`sound starts off and clicks on buttons once on at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await listen(page);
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
    await page.goto('/playground/');
    await expect(sound).toHaveText('Sound on');
    await sound.click();
    await page.goto('/work/urban/');
    await expect(sound).toHaveText('Sound off');
    await sound.click();
    const visit = await browser.newContext();
    const fresh = await visit.newPage();
    await fresh.goto('http://localhost:4321/');
    await expect(fresh.locator('#sound-button')).toHaveText('Sound off');
    await visit.close();
  });
});

test.describe('results, places and skills', () => {
  test('the sleeve holds the three results', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.results dt')).toHaveText(["Bachelor's degree", 'Diploma in IT', 'AniFood Industry']);
    await expect(page.locator('.results dd')).toHaveText([/^3.62 CGPA/, /^3.80 CGPA/, /^Best Video/]);
  });

  for (const [what, selector, width] of [['pin', '.pin', 1440], ['pin', '.pin', 390], ['place button', '.cities button', 390]] as const) {
    test(`each ${what} opens its card at ${width}px, and it closes three ways`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      for (const [i, name] of ['Kuala Lumpur', 'Melaka', 'Johor Bahru'].entries()) {
        const opener = page.locator(selector).nth(i);
        const card = page.getByRole('dialog', { name });
        // The pins stand close together on a phone, so some are reached with the keyboard there.
        const closings = [
          () => page.keyboard.press('Escape'),
          () => card.getByRole('button', { name: 'Close' }).click(),
          () => page.mouse.click(6, 420),
        ];
        for (const close of closings) {
          if (what === 'pin' && width === 390) await opener.press('Enter');
          else await opener.click();
          await expect(card).toBeVisible();
          expect(await card.evaluate((el) => el.matches(':modal'))).toBe(true);
          expect(await card.locator('li').count()).toBe([1, 4, 3][i]);
          await close();
          await expect(card).toBeHidden();
          await expect(opener).toBeFocused();
        }
      }
    });
  }

  for (const width of [390, 1440]) {
    test(`a place without a photo leaves no gap at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      expect(await page.content()).not.toMatch(/add a photo/i);
      for (const card of await page.locator('.places dialog').all()) {
        await card.evaluate((el: HTMLDialogElement) => el.showModal());
        await expect(card.locator('.photo')).toHaveCount(0);
        const gap = await card.evaluate((el) => {
          const paper = el.querySelector('.paper')!;
          const { paddingLeft, paddingRight } = getComputedStyle(paper);
          return paper.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight) - el.querySelector('ul')!.clientWidth;
        });
        expect(Math.abs(gap)).toBeLessThan(1);
        await card.evaluate((el: HTMLDialogElement) => el.close());
      }
    });
  }

  for (const width of [390, 1440]) {
    test(`a place with a photo shows it ${width === 390 ? 'above' : 'beside'} the text at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      const card = page.locator('#melaka');
      // No place has a photo yet, so this adds one the way Places.astro does.
      await card.evaluate((el: HTMLDialogElement, src) => {
        const paper = el.querySelector('.paper')!;
        const photo = paper.querySelector('img')!.cloneNode() as HTMLImageElement;
        photo.className = 'photo';
        photo.loading = 'eager';
        photo.src = src;
        paper.classList.add('photo');
        paper.querySelector('.tack')!.after(photo);
        el.showModal();
      }, await page.locator('.prints article img').last().getAttribute('src'));
      const photo = card.locator('img.photo');
      await expect.poll(() => photo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBeGreaterThan(0);
      await card.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
      await expect(photo).toHaveCSS('padding', '0px');
      const [paper, picture, text] = await Promise.all(['.paper', 'img.photo', '.paper > div'].map(async (s) => (await card.locator(s).boundingBox())!));
      expect(picture.x).toBeGreaterThan(paper.x);
      expect(picture.y + picture.height).toBeLessThan(paper.y + paper.height);
      if (width === 390) {
        expect(picture.width / picture.height).toBeCloseTo(16 / 9, 1);
        expect(text.y).toBeGreaterThanOrEqual(picture.y + picture.height);
      } else {
        expect(picture.width / picture.height).toBeCloseTo(4 / 5, 1);
        expect(text.x).toBeGreaterThanOrEqual(picture.x + picture.width);
      }
      expect(await card.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
      await card.getByRole('button', { name: 'Close' }).click();
      await expect(card).toBeHidden();
    });
  }

  test('a tall card can be scrolled on a short screen', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 320 });
    await page.goto('/');
    await page.locator('.cities button').nth(1).click();
    const card = page.getByRole('dialog', { name: 'Melaka' });
    await card.getByText('Media crew').scrollIntoViewIfNeeded();
    await expect(card.getByText('Media crew')).toBeInViewport({ ratio: 1 });
    await card.getByRole('button', { name: 'Close' }).click();
    await expect(card).toBeHidden();
  });

  for (const how of ['mouse', 'keyboard']) {
    test(`one group is open at a time by ${how}`, async ({ page }) => {
      await page.goto('/');
      const groups = page.locator('#skills details');
      await expect(groups).toHaveCount(4);
      await expect(groups.first()).toHaveAttribute('open');
      for (const i of [1, 2, 3, 0]) {
        const name = groups.nth(i).locator('summary');
        if (how === 'mouse') await name.click();
        else await name.press('Enter');
        await expect(page.locator('#skills details[open]')).toHaveCount(1);
        await expect(groups.nth(i).locator('p')).toBeInViewport();
      }
      await groups.first().locator('summary').press('Enter');
      await expect(page.locator('#skills details[open]')).toHaveCount(0);
    });
  }
});

// Stands in for Spotify, so the tests need no internet. It keeps a place in the song as the real player does,
// and window.spotify lets a test press play, let time pass or end the song.
const full = 223_000;
const standIn = (duration: number) => {
  const state = ((window as any).spotify = {
    position: 0,
    playing: false,
    loads: 0,
    alive: false,
    tell: (position: number) => {},
    press: () => {},
    end: () => {},
  });
  (window as any).onSpotifyIframeApiReady({
    createController(spot: HTMLElement, { height }: { height: number }, created: (controller: unknown) => void) {
      const frame = document.createElement('iframe');
      frame.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
      frame.width = '100%';
      frame.height = String(height);
      frame.style.border = '0';
      spot.replaceWith(frame);
      state.alive = true;
      const heard: Record<string, ((event: unknown) => void)[]> = {};
      const fire = (name: string, data = {}) => heard[name]?.forEach((listener) => listener({ data }));
      let ready = false;
      let waiting = false;
      state.tell = (position) => {
        state.position = position;
        fire('playback_update', { duration, position, isPaused: !state.playing, isBuffering: false });
      };
      state.press = () => {
        state.playing = true;
        // The first news has no length yet.
        fire('playback_update', { duration: 0, position: 0, isPaused: false, isBuffering: true });
        state.tell(state.position);
      };
      // The real one says it is over twice.
      state.end = () => {
        state.tell(duration);
        fire('playback_update', { duration, position: duration, isPaused: false, isBuffering: false });
      };
      created({
        addListener: (name: string, listener: () => void) => (heard[name] ??= []).push(listener),
        loadEntity(uri: string, video: boolean, startAt = 0) {
          state.loads++;
          state.playing = ready = waiting = false;
          state.position = Math.min(startAt * 1000, duration);
          frame.src = `https://open.spotify.com/embed/${uri.split(':').slice(1).join('/')}?t=${startAt}`;
          frame.onload = () => {
            ready = true;
            fire('ready');
            if (waiting) state.press();
          };
        },
        play: () => (ready ? state.press() : (waiting = true)),
        destroy() {
          state.alive = state.playing = false;
          frame.remove();
        },
      });
    },
  });
};
const spotify = async (page: Page, duration = full) => {
  const asked: string[] = [];
  page.on('request', (request) => /spotify|scdn/.test(new URL(request.url()).host) && asked.push(request.url()));
  await page.route(/spotify|scdn/, (route) =>
    route.request().url().includes('iframe-api')
      ? route.fulfill({ contentType: 'text/javascript', body: `(${standIn})(${duration})` })
      : route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en"><title>Player</title><button>Play</button></html>' }),
  );
  return asked;
};

test.describe('music card', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  const parts = (page: Page) => {
    const card = page.getByRole('region', { name: 'Music player' });
    const button = (name: string) => card.getByRole('button', { name, exact: true });
    return { card, button, frame: card.locator('iframe'), link: card.getByRole('link', { name: 'Open in Spotify' }), open: page.locator('#play-music') };
  };
  const state = (page: Page) => page.evaluate(() => { const { position, playing, loads, alive } = (window as any).spotify ?? {}; return { position, playing, loads, alive }; });
  const arrived = (page: Page) => expect(page.locator('.music')).not.toHaveClass(/arriving/);

  test('asks Spotify for nothing before a press, then shows its player and starts at 2:28', async ({ page }) => {
    const asked = await spotify(page);
    await page.goto('/', { waitUntil: 'networkidle' });
    const { card, button, frame, open } = parts(page);
    await expect(card).toBeHidden();
    await expect(open).toBeVisible();
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(400);
    expect(asked).toEqual([]);
    await expect(frame).toHaveCount(0);

    await open.click();
    await expect(card).toContainText('Secret Door');
    await expect(card).toContainText('Arctic Monkeys');
    await expect(frame).toBeVisible();
    await expect(frame).toHaveAttribute('title', 'Spotify player');
    await expect(frame).toHaveAttribute('allow', /autoplay.*encrypted-media/);
    await expect(frame).toHaveAttribute('src', /4dtP86vkhzwNXCFpCtizce\?t=148$/);
    await expect(button('Play music')).toBeHidden();
    await expect.poll(() => state(page)).toEqual({ position: 148_000, playing: true, loads: 1, alive: true });
    // Whole, and as wide as it needs to be.
    await arrived(page);
    const [own, inner] = [(await card.boundingBox())!, (await frame.boundingBox())!];
    expect([inner.width, inner.height]).toEqual([300, 80]);
    expect(inner.y + inner.height).toBeLessThanOrEqual(own.y + own.height);
    expect(await frame.evaluate((el) => { const { x, y, width, height } = el.getBoundingClientRect(); return [[5, 5], [width / 2, 5], [width / 2, height - 5], [width - 40, 40]].every(([dx, dy]) => document.elementFromPoint(x + dx, y + dy) === el); })).toBe(true);
  });

  for (const how of ['stops at its last second', 'goes back to 0:00']) {
    test(`does not start again when the song ${how}, and the next press starts at 2:28`, async ({ page }) => {
      await spotify(page);
      await page.goto('/');
      await page.locator('#play-music').click();
      await expect.poll(() => state(page)).toMatchObject({ playing: true });
      await page.evaluate((how) => {
        const { spotify } = window as any;
        for (const at of [180_000, 222_500]) spotify.tell(at);
        if (how === 'goes back to 0:00') spotify.tell(0);
        else spotify.end();
      }, how);
      const over = { position: 148_000, playing: false, loads: 2, alive: true };
      await expect.poll(() => state(page)).toEqual(over);
      await page.waitForTimeout(500);
      expect(await state(page)).toEqual(over);
      await page.evaluate(() => (window as any).spotify.press());
      expect(await state(page)).toEqual({ ...over, playing: true });
    });
  }

  test('a short preview plays from its own start, without a jump', async ({ page }) => {
    await spotify(page, 29_713);
    await page.goto('/');
    await page.locator('#play-music').click();
    const whole = { position: 0, playing: true, loads: 2, alive: true };
    await expect.poll(() => state(page)).toEqual(whole);
    await page.evaluate(() => [1000, 15_000, 29_000].forEach((window as any).spotify.tell));
    expect(await state(page)).toEqual({ ...whole, position: 29_000 });
    await page.evaluate(() => (window as any).spotify.end());
    await expect.poll(() => state(page)).toEqual({ ...whole, playing: false, loads: 3 });
  });

  test('shows a link when Spotify cannot be reached, and tries again the next time', async ({ page }) => {
    await spotify(page);
    await page.route(/iframe-api/, (route) => route.abort());
    await page.goto('/');
    const { button, frame, link } = parts(page);
    await page.locator('#play-music').click();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute('href', 'https://open.spotify.com/track/4dtP86vkhzwNXCFpCtizce');
    await expect(frame).toHaveCount(0);
    await button('Close music player').click();
    await page.unroute(/iframe-api/);
    await page.locator('#play-music').click();
    await expect(frame).toBeVisible();
    await expect(link).toHaveCount(0);
  });

  test('shows the link when Spotify never answers', async ({ page }) => {
    await spotify(page);
    await page.route(/iframe-api/, (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.goto('/');
    await page.locator('#play-music').click();
    await expect(parts(page).link).toBeVisible({ timeout: 13_000 });
  });

  test('stops when the visitor leaves the page', async ({ page }) => {
    await spotify(page);
    await page.goto('/');
    const { button, frame } = parts(page);
    await page.locator('#play-music').click();
    await expect.poll(() => state(page)).toMatchObject({ playing: true });
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
    await expect(frame).toHaveCount(0);
    await expect(button('Play music')).toBeVisible();
    expect(await state(page)).toMatchObject({ playing: false, alive: false });
  });

  test('closing stops the song and removes the player, and the card is closed on every new page', async ({ page }) => {
    await spotify(page);
    await page.goto('/');
    const { card, button, frame, open } = parts(page);
    await page.locator('#play-music').click();
    await expect.poll(() => state(page)).toMatchObject({ playing: true });
    await button('Close music player').click();
    await expect(card).toBeHidden();
    await expect(frame).toHaveCount(0);
    expect(await state(page)).toMatchObject({ playing: false, alive: false });
    await expect(open).toBeFocused();

    await page.goto('/playground/');
    await expect(page.locator('.music, #play-music')).toHaveCount(0);
    await page.goto('/');
    await expect(open).toBeVisible();
    await expect(card).toBeHidden();
    await open.click();
    await expect(card).toBeVisible();
    await expect(open).toBeHidden();
    await expect(card).toBeFocused();
    await expect.poll(() => state(page)).toMatchObject({ position: 148_000, playing: true });
    await page.reload();
    await expect(card).toBeHidden();
    await expect(open).toBeVisible();
  });

  for (const width of [320, 390, 861, 1024, 1366, 1440]) {
    test(`starts closed at ${width}px, with the button under the player, and fits when open`, async ({ page }) => {
      await spotify(page);
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      const { card, button, frame, open } = parts(page);
      await expect(card).toBeHidden();
      const [player, own] = [(await page.locator('.player .key.play').boundingBox())!, (await open.boundingBox())!];
      expect(own.y).toBeGreaterThan(player.y + player.height);
      expect(Math.abs(own.x + own.width / 2 - player.x - player.width / 2)).toBeLessThan(6);
      expect(own.height).toBeGreaterThanOrEqual(44);
      await open.click();
      await arrived(page);
      await expect(frame).toBeInViewport({ ratio: 1 });
      await expect(button('Close music player')).toBeInViewport({ ratio: 1 });
      const box = (await card.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      await button('Close music player').click();
      await expect(open).toBeVisible();
    });
  }

  test('moves by drag and arrow keys, and cannot leave the screen', async ({ page }) => {
    await spotify(page);
    await page.goto('/');
    const { card, button } = parts(page);
    await page.locator('#play-music').click();
    await arrived(page);
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
    const grip = button('Move the music player. Drag it, or use the arrow keys.');
    const box = async () => (await card.boundingBox())!;
    const inside = async () => {
      const { x, y, width, height } = await box();
      const size = page.viewportSize()!;
      // The header takes the top 60px.
      return x >= 7 && y >= 60 && x + width <= size.width - 7 && y + height <= size.height - 7;
    };
    const drag = async (x: number, y: number) => {
      const at = await grip.boundingBox();
      await page.mouse.move(at!.x + 60, at!.y + 25);
      await page.mouse.down();
      await page.mouse.move(at!.x + 60 + x, at!.y + 25 + y, { steps: 5 });
      await page.mouse.up();
    };
    const start = await box();
    await drag(500, -300);
    const dragged = await box();
    expect([dragged.x - start.x, dragged.y - start.y].map(Math.round)).toEqual([500, -300]);
    await page.mouse.move(700, 100);
    expect(await box()).toEqual(dragged);

    for (const [key, x, y] of [['ArrowLeft', -24, 0], ['ArrowUp', 0, -24], ['ArrowRight', 24, 0], ['ArrowDown', 0, 24]] as const) {
      const before = await box();
      await grip.press(key);
      const after = await box();
      expect([after.x - before.x, after.y - before.y].map(Math.round)).toEqual([x, y]);
    }
    expect(await page.evaluate(() => scrollY)).toBe(0);
    for (const [x, y] of [[-3000, -3000], [3000, 3000], [-3000, 3000], [3000, -3000]]) {
      await drag(x, y);
      expect(await inside()).toBe(true);
    }
    // At the bottom of the screen the player needs room, and the grip still works above it.
    await drag(3000, 3000);
    await button('Play music').click();
    await expect(card.locator('iframe')).toBeVisible();
    expect(await inside()).toBe(true);
    await drag(-200, -200);
    expect(await inside()).toBe(true);
    await expect.poll(() => state(page)).toMatchObject({ position: 148_000, playing: true });
    // Where the visitor put it, it stays, even over the lift.
    await page.locator('#work').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
    expect(await inside()).toBe(true);
    for (const [width, height] of [[900, 500], [390, 700], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await expect.poll(inside).toBe(true);
    }
  });

  test('comes back up under the mouse and for the keyboard, but not after a mouse press', async ({ page }) => {
    await spotify(page);
    await page.goto('/');
    const { card, button } = parts(page);
    await page.locator('#play-music').click();
    await arrived(page);
    await expect(card.locator('iframe')).toBeVisible();
    // A press inside Spotify's player must not hold the card up either.
    await card.frameLocator('iframe').getByRole('button').click();
    await page.mouse.move(300, 300);
    const top = async () => (await card.boundingBox())!.y;
    const up = await top();
    // The lift is in view, but not yet its own buttons at the bottom.
    await page.locator('#work').evaluate((el) => scrollTo({ top: el.getBoundingClientRect().top + scrollY - 200, behavior: 'instant' }));
    await expect.poll(top).toBeGreaterThan(up + 80);
    await page.mouse.move(200, (await top()) + 10);
    await expect.poll(top).toBeCloseTo(up, 0);
    await page.mouse.move(300, 300);
    await expect.poll(top).toBeGreaterThan(up + 80);
    // Into Spotify's player, and out of it to the close button.
    await button('Move the music player. Drag it, or use the arrow keys.').press('Tab');
    await expect(card.locator('iframe')).toBeFocused();
    await expect.poll(top).toBeCloseTo(up, 0);
    await button('Close music player').press('Shift+Tab');
    await expect.poll(top).toBeCloseTo(up, 0);
  });

  test('works with motion off', async ({ page }) => {
    await spotify(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.locator('#play-music').click();
    await expect.poll(() => state(page)).toMatchObject({ position: 148_000, playing: true });
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  });

  for (const [width, height] of [[390, 844], [861, 900], [1024, 768], [1366, 768], [1440, 900]]) {
    test(`never covers a button that matters at ${width} x ${height}`, async ({ page }) => {
      // Motion off, so the card is in its place at once.
      await spotify(page);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      await page.goto('/');
      // Playing, when the card is at its tallest.
      await page.locator('#play-music').click();
      await expect(parts(page).frame).toBeVisible();
      await page.mouse.move(5, 5);
      const covered = await page.evaluate(async () => {
        (document.activeElement as HTMLElement).blur();
        const found: string[] = [];
        let shown = 0;
        const frame = () => new Promise((done) => requestAnimationFrame(done));
        for (let y = 0; y <= document.documentElement.scrollHeight - innerHeight + 40; y += 40) {
          scrollTo({ top: y, behavior: 'instant' });
          await frame();
          await frame();
          const cards = [...document.querySelectorAll('.music, .music .close')].map((el) => el.getBoundingClientRect()).filter((c) => c.top < innerHeight);
          if (cards[0]?.top < innerHeight - 100) shown++;
          for (const el of document.querySelectorAll('.floor, .player .key, #work .controls button, #contact :is(a, button), footer :is(a, button)')) {
            const b = el.getBoundingClientRect();
            if (b.top >= innerHeight || b.bottom <= 0) continue;
            if (cards.some((c) => c.left < b.right && c.right > b.left && c.top < b.bottom && c.bottom > b.top)) found.push(`${y} ${el.className} ${el.textContent}`);
          }
        }
        return { found, shown };
      });
      expect(covered.found).toEqual([]);
      // It is really there for the rest of the page.
      expect(covered.shown).toBeGreaterThan(20);
    });
  }
});

test.describe('accessibility', () => {
  // Motion off, so nothing is caught half way through fading in.
  test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));
  const problems = async (page: Page) =>
    (await new AxeBuilder({ page }).analyze()).violations.map(({ id, nodes }) => [id, nodes.map((node) => node.target)]);

  for (const width of [390, 1440]) {
    for (const path of pages) {
      test(`axe finds nothing on ${path} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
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
    test(`axe finds nothing with a place card or the music card open at ${width}px`, async ({ page }) => {
      await spotify(page);
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      const card = page.getByRole('dialog', { name: 'Melaka' });
      await page.locator(width === 390 ? '.cities button' : '.pin').nth(1).click();
      await expect(card).toBeVisible();
      expect(await problems(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(card).toBeHidden();
      await page.locator('#play-music').click();
      await expect(page.locator('.music iframe')).toBeVisible();
      expect(await problems(page)).toEqual([]);
    });
  }

  for (const width of [390, 1440]) {
    for (const path of pages) {
      test(`the keyboard reaches everything in order on ${path} at ${width}px`, async ({ page, browserName }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto(path);
        // Safari's Tab key passes over links unless its settings say otherwise.
        const links = browserName === 'webkit' ? '' : 'a[href], ';
        const controls = page.locator(`${links}button, input, summary, [tabindex="0"]`).filter({ visible: true });
        const wanted = await controls.count();
        for (let i = 0; i < wanted; i++) {
          // The cameras' arrows come and go one frame after the row scrolls.
          await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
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

test('an unknown address shows the 404 page with a black button home', async ({ page }) => {
  expect((await page.goto('/no-such-page'))!.status()).toBe(404);
  await expect(page.locator('h1')).toHaveAccessibleName('Page not found');
  const button = page.getByRole('link', { name: 'Go to the home page' });
  await expect(button).toHaveCSS('background-color', 'rgb(13, 13, 13)');
  await expect(button).toHaveCSS('color', 'rgb(255, 255, 255)');
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await button.click();
  await expect(page).toHaveURL('/');
});

test('the favicon, share picture and robots.txt are there', async ({ page, request }) => {
  await page.goto('/playground/');
  const share = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(share).toBe('https://naimy.netlify.app/share.jpg');
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', 'https://naimy.netlify.app/playground/');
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
