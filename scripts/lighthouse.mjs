// Runs Lighthouse (mobile) against the production build and fails below the targets of the
// specification. Uses the Chromium installed for Playwright. Run after `npm run build`.
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';

const PORT = Number(process.env.LIGHTHOUSE_PORT) || 4317;
const URL_UNDER_TEST = `http://127.0.0.1:${PORT}/`;
const TARGETS = { performance: 90, accessibility: 95, 'best-practices': 95 };
const REPORT = new URL('../lighthouse-report.json', import.meta.url);

async function waitForServer(url, timeoutMs = 30_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Vorschau unter ${url} nicht erreichbar.`);
}

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'ignore',
});

let chrome;
let failed = false;
try {
  await waitForServer(URL_UNDER_TEST);
  chrome = await chromeLauncher.launch({
    chromePath: chromium.executablePath(),
    chromeFlags: ['--headless=new', '--no-first-run', '--disable-gpu'],
  });
  const result = await lighthouse(URL_UNDER_TEST, {
    port: chrome.port,
    output: 'json',
    logLevel: 'error',
    onlyCategories: Object.keys(TARGETS),
  });
  await writeFile(REPORT, result.report);

  for (const [id, target] of Object.entries(TARGETS)) {
    const category = result.lhr.categories[id];
    const score = Math.round(category.score * 100);
    const ok = score >= target;
    failed ||= !ok;
    console.log(`${ok ? '✓' : '✗'} ${category.title}: ${score} (Ziel ≥ ${target})`);
    if (!ok) {
      for (const ref of category.auditRefs) {
        const audit = result.lhr.audits[ref.id];
        if (ref.weight > 0 && audit.score !== null && audit.score < 1) console.log(`    – ${audit.title}`);
      }
    }
  }
  const metrics = ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift'];
  for (const id of metrics) console.log(`  ${result.lhr.audits[id].title}: ${result.lhr.audits[id].displayValue}`);
} finally {
  await chrome?.kill();
  server.kill();
}
process.exit(failed ? 1 : 0);
