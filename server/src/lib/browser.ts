import { chromium, type Browser } from 'playwright';
import { logger } from './logger';

let browser: Browser | null = null;

/**
 * Launch a browser for PDF rendering and the headless form adapter.
 * Uses Playwright's bundled Chromium when it is installed; otherwise falls back to the local
 * Chrome/Edge so a missing `playwright install chromium` does not block CV generation.
 * BROWSER_CHANNEL (e.g. `chrome`) forces a specific installed browser.
 */
async function launch(): Promise<Browser> {
  // Only Playwright's named channels are valid here; BROWSER_CHANNEL=brave is handled by the live browser.
  const forced = process.env.BROWSER_CHANNEL?.trim();
  if (forced === 'chrome' || forced === 'msedge') return chromium.launch({ headless: true, channel: forced });
  try {
    return await chromium.launch({ headless: true });
  } catch (err: any) {
    for (const channel of ['chrome', 'msedge'] as const) {
      try {
        const b = await chromium.launch({ headless: true, channel });
        logger.info({ channel }, 'Bundled Playwright Chromium unavailable; using the installed browser');
        return b;
      } catch {
        /* try the next channel */
      }
    }
    logger.error({ err: err?.message }, 'No headless browser available; run `npm run setup:browser` or set BROWSER_CHANNEL=chrome');
    throw err;
  }
}

/** One shared browser per worker process (used for PDF rendering and the form adapter). */
export async function getBrowser(): Promise<Browser> {
  if (!browser || !browser.isConnected()) browser = await launch();
  return browser;
}

export async function closeBrowser(): Promise<void> {
  await browser?.close();
  browser = null;
}
