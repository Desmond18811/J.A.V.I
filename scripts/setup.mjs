#!/usr/bin/env node
/**
 * Install everything needed to run J.A.V.I.
 * The Playwright Chromium download is optional: J.A.V.I falls back to an installed Chrome/Edge,
 * so a blocked download must not make `npm run setup` look like a failed install.
 */
import { spawnSync } from 'node:child_process';

const run = (args) => {
  const result = spawnSync('npm', args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.error) {
    console.error(`[setup] Could not run npm ${args.join(' ')}: ${result.error.message}`);
    process.exit(1);
  }
  return result.status ?? 1;
};

for (const args of [['install'], ['--prefix', 'server', 'install'], ['--prefix', 'web', 'install']]) {
  if (run(args) !== 0) process.exit(1);
}

if (run(['--prefix', 'server', 'run', 'setup:browser']) !== 0) {
  console.warn('\n[setup] WARNING: Playwright Chromium was not installed.');
  console.warn('[setup] J.A.V.I can use an installed Chrome/Edge instead: set BROWSER_CHANNEL=chrome in server/.env.');
  console.warn('[setup] To retry later: npm --prefix server run setup:browser\n');
}

console.log('[setup] Dependencies installed. Next: cp server/.env.example server/.env and fill in the required values.');
