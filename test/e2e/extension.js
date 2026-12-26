import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { chromium, expect, test as base } from '@playwright/test';

const url = 'http://127.0.0.1:4155/test/index.html';
const pageFile = resolve(import.meta.dirname, '../../test/index.html');
const dict = 'https://dict.joeyzcode.com';
const translate = 'https://translate.joeyzcode.com';

// Keep the extension and its closed roots intact. Read the visible UI over CDP,
// then drive the mouse at the current center of the target, with hit testing.
async function shadow(cdp, host) {
  const { root } = await cdp.send('DOM.getDocument');
  const { nodeId } = await cdp.send('DOM.querySelector', {
    nodeId: root.nodeId,
    selector: host,
  });
  const { node } = await cdp.send('DOM.describeNode', {
    nodeId,
    depth: 1,
    pierce: true,
  });
  const { object } = await cdp.send('DOM.resolveNode', {
    backendNodeId: node.shadowRoots[0].backendNodeId,
  });
  return async (selector) => {
    const { result, exceptionDetails } = await cdp.send(
      'Runtime.callFunctionOn',
      {
        objectId: object.objectId,
        functionDeclaration: function (selector) {
          const el = this.querySelector(selector);
          if (
            !el?.checkVisibility({
              opacityProperty: true,
              visibilityProperty: true,
            })
          )
            return null;
          const box = el.getBoundingClientRect();
          const x = box.x + box.width / 2;
          const y = box.y + box.height / 2;
          return {
            x,
            y,
            text: el.innerText.trim(),
            hit: el.contains(this.elementFromPoint(x, y)),
          };
        }.toString(),
        arguments: [{ value: selector }],
        returnByValue: true,
      },
    );
    if (exceptionDetails)
      throw new Error(
        exceptionDetails.exception?.description ?? exceptionDetails.text,
      );
    return result.value;
  };
}

async function click(page, read, selector) {
  let center;
  await expect
    .poll(
      async () => {
        center = await read(selector);
        return center?.hit;
      },
      { message: 'Click target ' + selector },
    )
    .toBe(true);
  await page.mouse.click(center.x, center.y);
}

export const test = base.extend({
  context: async ({ headless }, use) => {
    const path = process.env.E2E_EXTENSION_PATH;
    const browser = process.env.E2E_BROWSER;
    // Windows developers can use their installed Chrome before downloading Chromium.
    const useChrome =
      browser === 'chrome' ||
      (!browser &&
        !process.env.CI &&
        process.platform === 'win32' &&
        !existsSync(chromium.executablePath()));
    const context = await chromium.launchPersistentContext('', {
      headless,
      slowMo: headless ? 0 : 250,
      channel: useChrome ? 'chrome' : 'chromium',
      chromiumSandbox: process.platform === 'win32',
      reducedMotion: 'reduce',
      viewport: { width: 1200, height: 800 },
      ignoreDefaultArgs: useChrome ? ['--disable-extensions'] : [],
      // No outbound traffic even if a browser version misses a route.
      args: [
        '--proxy-server=http://127.0.0.1:1',
        ...(useChrome
          ? ['--enable-unsafe-extension-debugging']
          : [
              '--disable-extensions-except=' + path,
              '--load-extension=' + path,
            ]),
      ],
    });
    try {
      if (useChrome) {
        // CDP pipe only, temporary Chrome profile. Do not attach to an existing browser.
        const browser = await context.browser().newBrowserCDPSession();
        await browser.send('Extensions.loadUnpacked', { path });
        await browser.detach();
      }
      const isExtension = (worker) =>
        /^chrome-extension:\/\/[^/]+\/background\.js$/.test(worker.url());
      if (!context.serviceWorkers().some(isExtension)) {
        await context.waitForEvent('serviceworker', {
          predicate: isExtension,
          timeout: 8000,
        });
      }
      await use(context);
    } finally {
      await context.close();
    }
  },
  app: async ({ page, context }, use, info) => {
    const calls = [];
    const warmups = [];
    const unexpected = [];
    const replies = [];
    const reply = (status, json) =>
      replies.push(async () => ({ status, json }));
    await context.route(/^https?:/, async (route) => {
      const req = route.request();
      const target = req.url();
      if (target === url)
        return route.fulfill({
          path: pageFile,
          contentType: 'text/html; charset=utf-8',
        });
      if (target === new URL('/favicon.ico', url).href)
        return route.fulfill({ status: 204 });
      if (req.serviceWorker()) {
        if (
          req.method() === 'GET' &&
          [dict + '/health', translate + '/health'].includes(target)
        ) {
          warmups.push(target);
          return route.fulfill({ json: { message: 'ok' } });
        }
        if (
          req.method() === 'POST' &&
          [dict + '/lookup', translate + '/translate'].includes(target)
        ) {
          calls.push([new URL(target).pathname, req.postDataJSON()]);
          const respond = replies.shift();
          if (respond) return route.fulfill(await respond());
        }
      }
      unexpected.push(req.method() + ' ' + target);
      return route.abort();
    });
    const cdp = await context.newCDPSession(page);
    let readPanel, readLogo;
    const frames = () =>
      page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(() => done())),
          ),
      );
    async function visit() {
      await page.bringToFront();
      await page.goto(url);
      await page.locator('#puzzledict-panel').waitFor({ state: 'attached' });
      readLogo = await shadow(cdp, '#puzzledict-logo-button');
      readPanel = await shadow(cdp, '#puzzledict-panel');
    }
    await visit();
    async function select(text, gesture = 'drag') {
      const sample = page.getByText(text, { exact: true }).first();
      if (!(await sample.count())) {
        const input = page.locator('#add-word-input');
        await input.fill(text);
        await input.press('Enter');
      }
      // Measure the actual glyph bounds, not the whole paragraph.
      const { start, end, center } = await sample.evaluate((el) => {
        el.scrollIntoView({ block: 'center', behavior: 'instant' });
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = [...range.getClientRects()];
        const a = rects[0],
          b = rects.at(-1);
        // Start inside the first glyph and finish just beyond the last one.
        // Exact edges can miss the text after device-pixel rounding.
        return {
          start: [a.left + 2, a.top + a.height / 2],
          end: [
            Math.min(
              Math.ceil(b.right) + 3,
              document.documentElement.clientWidth - 1,
            ),
            b.top + b.height / 2,
          ],
          center: [(a.left + a.right) / 2, a.top + a.height / 2],
        };
      });
      const selected = () =>
        page.evaluate(() => getSelection().toString().trim());
      if (gesture === 'double') {
        await page.mouse.dblclick(...center);
        await expect.poll(selected).toBe(text);
        return;
      }

      let needsReset = false;
      await expect
        .poll(
          async () => {
            // Reposition the caret if Chromium left the first drag incomplete.
            if (needsReset) await page.mouse.click(...start);
            needsReset = true;
            await page.mouse.move(...start);
            await page.mouse.down();
            try {
              await page.mouse.move(...end, { steps: 8 });
              // Let Chromium apply the final position before mouseup.
              await frames();
            } finally {
              await page.mouse.up();
            }
            return selected();
          },
          { message: 'Dragged text' },
        )
        .toBe(text);
    }
    async function lookup(text, gesture) {
      await select(text, gesture);
      await click(page, readLogo, '.logo-button');
      await expect(page.locator('#puzzledict-panel')).toHaveClass(
        /\bis-open\b/,
      );
    }
    const panel = (selector) =>
      expect.poll(async () => (await readPanel(selector))?.text ?? null, {
        message: 'Visible panel text for ' + selector,
      });
    try {
      await use({
        calls,
        warmups,
        reply,
        defer: (fn) => replies.push(fn),
        visit,
        select,
        lookup,
        panel,
        frames,
        logo: () => readLogo('.logo-button'),
        click: (selector) => click(page, readPanel, selector),
        outside: () => page.mouse.click(16, 16),
      });
      if (info.errors.length === 0) {
        expect(unexpected, 'Unmocked traffic').toEqual([]);
        expect(replies, 'Unused responses').toHaveLength(0);
      }
    } finally {
      await info.attach('requests.json', {
        contentType: 'application/json',
        body: JSON.stringify({ warmups, calls, unexpected }, null, 2),
      });
    }
  },
});

export { expect };
