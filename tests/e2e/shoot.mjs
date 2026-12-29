import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3100';
const artifacts = path.resolve('tests/e2e/artifacts');
fs.mkdirSync(artifacts, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

await page.goto(baseUrl, { waitUntil: 'networkidle' });
await page.waitForTimeout(1400);
await page.screenshot({ path: path.join(artifacts, 'landing-desktop.png'), fullPage: true });

await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1400);
await page.screenshot({ path: path.join(artifacts, 'landing-mobile.png'), fullPage: true });

await page.goto(`${baseUrl}/#/create`, { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(artifacts, 'step1-mobile.png'), fullPage: true });

console.log(JSON.stringify({ errors }, null, 2));
await browser.close();
