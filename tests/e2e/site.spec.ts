import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const PAGES = [
  '',
  'projects/',
  'projects/ai-blink-auth-app/',
  'devops/',
  'cloud/',
  'ai/',
  'work-with-me/',
  '404.html',
];

const fall = (page: Page, to: number) =>
  page.evaluate((f) => {
    const room = document.querySelector<HTMLElement>('[data-scene] .fall')?.offsetHeight ?? 0;
    scrollTo({ top: room * f, behavior: 'instant' });
  }, to);

/** A building on the map that this screen size shows. */
const building = (page: Page, title: string) =>
  page.locator('.view:visible .node', { hasText: title }).locator('.hit');

/** Before the fall, either the sky has its backing or the hole has finished fading in over it. */
const cityIsCovered = (page: Page) =>
  page.evaluate(() => {
    const style = (selector: string) => getComputedStyle(document.querySelector(selector) as Element);
    return style('.sky').backgroundColor !== 'rgba(0, 0, 0, 0)' || style('canvas.hole').opacity === '1';
  });

/** Lets software rendering stand in for a GPU, so the shaders run on test machines. */
const allowSoftwareGl = (page: Page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      options?: object,
    ) {
      return original.call(this, type, {
        ...options,
        failIfMajorPerformanceCaveat: false,
        preserveDrawingBuffer: true,
      });
    } as typeof original;
  });

for (const path of PAGES) {
  test(`${path || 'home'}: no errors, no sideways scroll, accessible`, async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`)).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('scrolling falls through the hole into the city, and a building opens its project', async ({ page }) => {
  await page.goto('');
  const intro = page.locator('.intro');
  await expect(intro).toBeVisible();
  expect(await cityIsCovered(page)).toBe(true);
  await fall(page, 1);
  await expect(page.locator('[data-scene]')).toHaveClass(/inside/);
  await expect(intro).toBeHidden();
  await building(page, 'OpenML').click();
  await expect(page.getByRole('heading', { level: 1, name: 'OpenML' })).toBeVisible();
});

test('every building can be clicked, none is buried under another', async ({ page }) => {
  await page.goto('projects/');
  const blocked = await page.evaluate(() => {
    const out: string[] = [];
    let seen = 0;
    for (const node of document.querySelectorAll<SVGElement>('.node')) {
      const shape = node.querySelector('.hit');
      if (!shape?.getClientRects().length) continue;
      seen++;
      shape.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
      const r = shape.getBoundingClientRect();
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!node.contains(hit)) out.push(node.textContent ?? '');
    }
    return { out, seen };
  });
  expect(blocked.out).toEqual([]);
  expect(blocked.seen).toBeGreaterThan(20);
});

test('picking a floor opens the tower there and links to that day', async ({ page }) => {
  await page.goto('projects/iac-ai-agent/');
  const floor = page.locator('li[data-floor="2"]');
  await floor.locator('button').click();
  await expect(floor.locator('button')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('li.lifted')).toHaveCount((await page.locator('li[data-floor]').count()) - 3);
  await expect(page.locator('.day')).toHaveText((await floor.getAttribute('data-label')) ?? '-');
  await expect(page.locator('.day-link')).toHaveAttribute(
    'href',
    /github\.com\/SAGE-Rebirth\/iac-ai-agent\/commits\?author=.*since=.*until=/,
  );
});

test('the message form asks what fits, checks answers and writes the message', async ({ page }) => {
  await page.goto('work-with-me/#sponsor');
  await expect(page.getByLabel('Which project would you like to support?')).toBeVisible();
  await expect(page.getByLabel('What do you need built?')).toBeHidden();
  const write = page.getByRole('button', { name: 'Write it and open LinkedIn' });
  await write.click();
  await expect(page.getByLabel('Your message')).toBeHidden();
  await page.getByLabel('Which project would you like to support?').fill('OpenML');
  await page.getByLabel('Your name').fill('Asha');
  await page.getByLabel(/so I can reply/).fill('asha@example.com');
  await page.context().route('https://www.linkedin.com/**', (route) => route.fulfill({ body: 'LinkedIn' }));
  const linkedin = page.context().waitForEvent('page');
  await write.click();
  expect((await linkedin).url()).toBe('https://www.linkedin.com/in/abhipavi/');
  await expect(page.getByLabel('Your message')).toHaveValue(/Sponsorship[\s\S]*Asha[\s\S]*OpenML/);
  await expect(page.getByRole('status')).not.toBeEmpty();
});

test('with reduced motion the city follows the hole without a pinned scroll', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('');
  const ratio = await page
    .locator('[data-scene]')
    .evaluate((el) => (el as HTMLElement).offsetHeight / innerHeight);
  // Nothing is added for the fall: just the hole, then the city at its own height.
  expect(ratio).toBeLessThan(5);
  await expect(page.locator('.fall')).toBeHidden();
  await building(page, 'EstateFlow').click();
  await expect(page.getByRole('heading', { level: 1, name: 'EstateFlow' })).toBeVisible();
  await context.close();
});

test('every internal link leads somewhere', async ({ page, request, baseURL }, info) => {
  test.skip(info.project.name !== 'desktop', 'links are the same on every device');
  const seen = new Set<string>();
  for (const path of PAGES) {
    await page.goto(path);
    for (const href of await page
      .locator('a[href]')
      .evaluateAll((as) => as.map((a) => new URL(a.getAttribute('href') ?? '', location.href).href))) {
      if (baseURL && href.startsWith(baseURL)) seen.add(href.split('#')[0] ?? href);
    }
  }
  expect(seen.size).toBeGreaterThan(25);
  for (const url of seen) expect((await request.get(url)).status(), url).toBe(200);
});

test('a visited page opens offline', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'desktop', 'one browser is enough for the worker logic');
  await page.goto('devops/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.reload();
  await page.waitForFunction(async () => {
    for (const name of await caches.keys())
      if (name.includes(':pages:') && (await (await caches.open(name)).keys()).length) return true;
    return false;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('DevOps');
});

test('a returning visitor gets a new release at once', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'one browser is enough for the worker logic');
  test.skip(!!process.env.SITE_URL, 'needs the local build');
  // Serves the built worker with the ten-minute cache GitHub Pages puts on every file.
  const worker = readFileSync('dist/sw.js');
  let release = 'old';
  const server = createServer((req, res) => {
    const isWorker = req.url === '/site/sw.js';
    res.setHeader('cache-control', 'max-age=600');
    res.setHeader('content-type', isWorker ? 'text/javascript' : 'text/html');
    res.end(
      isWorker ? worker : `<h1>${release}</h1><script>navigator.serviceWorker.register('sw.js')</script>`,
    );
  });
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready));
  try {
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/site/`;
    await page.goto(url);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    release = 'new';
    await page.goto('about:blank');
    await page.goto(url);
    await expect(page.getByRole('heading')).toHaveText('new');
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('the black hole shader compiles and draws a dark centre', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'needs the software GL flag of Chromium');
  await allowSoftwareGl(page);
  await page.goto('');
  await page.waitForSelector('canvas.hole.ready');
  expect(await cityIsCovered(page)).toBe(true);
  await expect(page.locator('[data-scene]')).toHaveClass(/deep/);
  expect(await cityIsCovered(page)).toBe(true);
  const [darkest, brightest] = await page.locator('canvas.hole').evaluate((el) => {
    const gl = (el as HTMLCanvasElement).getContext('webgl2');
    if (!gl) return [255, 0];
    const px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
    gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let low = 255;
    let high = 0;
    for (let i = 0; i < px.length; i += 4) {
      low = Math.min(low, px[i] ?? 255);
      high = Math.max(high, px[i] ?? 0);
    }
    return [low, high];
  });
  expect(darkest).toBeLessThan(3);
  expect(brightest).toBeGreaterThan(200);
});

test('the neural network shaders compile and light up the centre', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'needs the software GL flag of Chromium');
  await allowSoftwareGl(page);
  await page.goto('ai/');
  await page.locator('[data-neural]').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-neural]')).toHaveClass(/live/);
  const centre = await page.locator('[data-neural] canvas').evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const gl = canvas.getContext('webgl2');
    const px = new Uint8Array(4);
    gl?.readPixels(canvas.width / 2, canvas.height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return [...px];
  });
  expect(centre[0]).toBeGreaterThan(60);
  expect(centre[3]).toBeGreaterThan(200);
});
