/**
 * Photographs the live black hole for devices that can't run it, and for link previews.
 * Run after changing the shader: make stills (needs a fresh build).
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const URL_ = `http://127.0.0.1:4321${process.env.SITE_BASE ?? '/abhinav-profile/'}`;
const server = spawn('npx', ['astro', 'preview', '--host', '127.0.0.1', '--ignore-lock'], {
  stdio: 'ignore',
});
const ready = async () => {
  for (let i = 0; i < 100; i++) {
    if (
      await fetch(URL_).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await new Promise((done) => setTimeout(done, 100));
  }
  throw new Error(`Nothing is answering on ${URL_}. Is dist/ built?`);
};
await ready();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  for (const shot of [
    { file: 'src/assets/hole-wide.webp', width: 1600, height: 900, bare: true },
    { file: 'src/assets/hole-tall.webp', width: 600, height: 1200, bare: true },
    { file: 'public/card.jpg', width: 1200, height: 630, bare: false },
  ]) {
    const page = await browser.newPage({ viewport: { width: shot.width, height: shot.height } });
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      // Software rendering is slow but exact, which is all a photograph needs.
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        options?: object,
      ) {
        return original.call(this, type, { ...options, failIfMajorPerformanceCaveat: false });
      } as typeof original;
    });
    await page.goto(URL_, { waitUntil: 'load' });
    await page.evaluate((bare) => {
      for (const el of document.querySelectorAll<HTMLElement>(bare ? '.top,.intro' : '.top,.hint'))
        el.hidden = true;
      for (const el of document.querySelectorAll<HTMLElement>('[hidden]')) el.style.display = 'none';
      const hole = document.querySelector<HTMLElement>('canvas.hole');
      if (hole) hole.style.transition = 'none';
    }, shot.bare);
    await page.waitForSelector('canvas.hole.ready');
    const format = shot.file.endsWith('.webp') ? 'webp' : 'jpeg';
    const cdp = await page.context().newCDPSession(page);
    const { data } = await cdp.send('Page.captureScreenshot', { format, quality: 82 });
    writeFileSync(shot.file, Buffer.from(data, 'base64'));
    console.log(`${shot.file} ${Math.round((data.length * 0.75) / 1024)} KiB`);
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
