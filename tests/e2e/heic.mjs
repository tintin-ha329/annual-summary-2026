import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3100';
const artifacts = path.resolve('tests/e2e/artifacts');
fs.mkdirSync(artifacts, { recursive: true });
const heic = path.resolve('tests/e2e/fixtures/photo-heic.heic');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

await page.goto(baseUrl, { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);
await page.getByRole('button', { name: '开始整理我的 2026' }).click();
await page.getByRole('button', { name: '下一步：整理照片' }).click();
await page.locator('#step-photos-title').waitFor();
await page.locator('input[type=file]').setInputFiles(heic);
let result = 'timeout';
try {
  await page.waitForFunction(
    () =>
      document.querySelectorAll('.photo-card').length === 1 ||
      document.querySelectorAll('.form-errors li').length > 0,
    null,
    { timeout: 45000 },
  );
  result =
    (await page.locator('.photo-card').count()) === 1
      ? 'photo-added'
      : `error:${(await page.locator('.form-errors').innerText()).replace(/\s+/g, ' ').slice(0, 240)}`;
} catch {
  result = 'timeout';
}
console.log(JSON.stringify({ result, errors }, null, 2));
await page.screenshot({ path: path.join(artifacts, 'heic-upload.png'), fullPage: true });
await browser.close();
if (result !== 'photo-added') process.exitCode = 1;
