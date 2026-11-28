import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { env } from '../config/env';
import { logger } from './logger';
import { storageRoot } from './storage';

/**
 * The visible browser JAVI applies with. We start Brave (or Chrome) ourselves as a normal app with
 * a remote-debugging port and attach over CDP, instead of letting Playwright launch it:
 *  - a normally started browser isn't flagged as automated, so Google lets you sign in, and
 *    "Continue with Google" then works on every site;
 *  - it uses a dedicated profile (storage/browser-profile). Chrome/Brave refuse remote debugging
 *    on your everyday profile, and this keeps JAVI's tabs out of your personal browsing.
 * Sign in to Google once in that window; the session persists across restarts.
 */

// Chrome first: Brave kept switching off remote control of its window. Brave stays as a fallback.
const CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/usr/bin/brave-browser',
  'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
];

const isBrave = (exe: string) => /brave/i.test(exe);

/** Each browser keeps its own JAVI profile, so switching browsers never mixes their data. */
export const liveProfileDir =
  env.LIVE_BROWSER_PROFILE ||
  path.join(storageRoot, (() => {
    try {
      return isBrave(browserPath()) ? 'browser-profile' : 'chrome-profile';
    } catch {
      return 'chrome-profile';
    }
  })());

let browser: Browser | null = null;
let connecting: Promise<Browser> | null = null;

function browserPath(): string {
  if (env.LIVE_BROWSER_PATH) return env.LIVE_BROWSER_PATH;
  const found = CANDIDATES.find((p) => fs.existsSync(p));
  if (!found) throw new Error('No Brave or Chrome found. Install one, or set LIVE_BROWSER_PATH, or set APPLY_BROWSER=headless.');
  return found;
}

const endpoint = () => `http://127.0.0.1:${env.LIVE_BROWSER_PORT}`;

async function devtoolsUp(): Promise<boolean> {
  try {
    const res = await fetch(`${endpoint()}/json/version`, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function launchAndConnect(): Promise<Browser> {
  if (!(await devtoolsUp())) {
    fs.mkdirSync(liveProfileDir, { recursive: true });
    const exe = browserPath();
    logger.info({ exe, profile: liveProfileDir }, 'Opening the JAVI browser window');
    const child = spawn(
      exe,
      [
        `--remote-debugging-port=${env.LIVE_BROWSER_PORT}`,
        `--user-data-dir=${liveProfileDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        ...(env.LIVE_BROWSER_HEADLESS ? ['--headless=new'] : []),
        'about:blank',
      ],
      { detached: true, stdio: 'ignore' },
    );
    child.unref();
    // First launch of a fresh profile can take a while (and longer under Rosetta).
    for (let i = 0; i < 120 && !(await devtoolsUp()); i++) await new Promise((r) => setTimeout(r, 250));
    if (!(await devtoolsUp())) throw new Error(`The browser started but its debugging port ${env.LIVE_BROWSER_PORT} never opened`);
  }
  const b = await chromium.connectOverCDP(endpoint());
  b.on('disconnected', () => {
    browser = null;
  });
  return b;
}

/** Connect to the JAVI browser window, opening it if needed. Safe to call concurrently. */
export async function getLiveBrowser(): Promise<Browser> {
  if (browser?.isConnected()) return browser;
  connecting ??= launchAndConnect().finally(() => {
    connecting = null;
  });
  browser = await connecting;
  return browser;
}

/** The window's real profile context (cookies, Google session). New tabs open here. */
export async function getLiveContext(): Promise<BrowserContext> {
  const b = await getLiveBrowser();
  return b.contexts()[0] ?? (await b.newContext());
}

/** Detach without closing the user's window. */
export async function disconnectLiveBrowser(): Promise<void> {
  // For a CDP connection, close() just disconnects; the browser and its tabs stay open.
  await browser?.close().catch(() => undefined);
  browser = null;
}

const EMPTY = /^(about:blank|chrome:\/\/newtab\/?|chrome:\/\/new-tab-page\/?|brave:\/\/newtab\/?)$/;
let readerTab: Page | null = null;

/** A new tab in the JAVI window itself. With no window open (macOS keeps the app running), opens one. */
async function newTabInWindow(context: BrowserContext): Promise<Page> {
  const b = await getLiveBrowser();
  const cdp = await b.newBrowserCDPSession();
  try {
    const opened = context.waitForEvent('page', { timeout: 15_000 });
    try {
      await cdp.send('Target.createTarget', { url: 'about:blank', newWindow: false, background: false });
    } catch (err) {
      if (!/no browser is open/i.test(String((err as Error)?.message))) throw err;
      await cdp.send('Target.createTarget', { url: 'about:blank', newWindow: true, background: false });
    }
    return await opened;
  } finally {
    await cdp.detach().catch(() => undefined);
  }
}

/**
 * Shows `url` as a tab in the JAVI window and brings it to the front. An empty tab is used before opening
 * another. `reuse: 'reader'` keeps one tab for reading job pages. `navigate: false` leaves loading to the caller.
 */
export async function openLiveTab(url: string, opts: { reuse?: 'reader'; navigate?: boolean } = {}): Promise<Page> {
  const context = await getLiveContext();
  let page: Page | null = null;
  if (opts.reuse === 'reader' && readerTab && !readerTab.isClosed()) page = readerTab;
  page ??= context.pages().find((p) => !p.isClosed() && EMPTY.test(p.url())) ?? null;
  page ??= await newTabInWindow(context);
  if (opts.reuse === 'reader') readerTab = page;
  await page.bringToFront().catch(() => undefined);
  if (opts.navigate !== false) await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  return page;
}
