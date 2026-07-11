// ============================================================
// Headless render tier — for venue sites that build their
// calendars in JavaScript (The Independent, Bimbo's, …).
//
// Uses puppeteer-core driving the system Chrome (channel:
// 'chrome'), so there's no bundled browser download. The
// browser launches lazily on first use and is shared across
// a sweep; call closeRenderer() when done.
// ============================================================

let browserPromise = null;

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = import('puppeteer-core').then(({ default: puppeteer }) =>
      puppeteer.launch({
        channel: 'chrome',
        headless: true,
        args: ['--no-first-run', '--disable-extensions', '--mute-audio'],
      })
    );
  }
  return browserPromise;
}

/** Render a page in headless Chrome and return its final HTML, or null. */
export async function fetchRenderedPage(url, { timeoutMs = 25000 } = {}) {
  let page = null;
  try {
    const browser = await getBrowser();
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.goto(url, { waitUntil: 'networkidle2', timeout: timeoutMs });
    // Give late widgets a beat to paint
    await new Promise((r) => setTimeout(r, 1500));
    return await page.content();
  } catch {
    return null;
  } finally {
    if (page) await page.close().catch(() => {});
  }
}

export async function closeRenderer() {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    if (b) await b.close().catch(() => {});
    browserPromise = null;
  }
}

/** True if headless Chrome is available on this machine. */
export async function rendererAvailable() {
  try {
    await getBrowser();
    return true;
  } catch {
    return false;
  }
}
