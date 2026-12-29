import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

// Real-API browser smoke test. Start the server with a valid key and MOCK_AI=0,
// then run with BASE_URL pointing at that server (or a public tunnel to it).
const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3000';
const artifacts = path.resolve('tests/e2e/artifacts');
fs.mkdirSync(artifacts, { recursive: true });
const fixtures = ['photo-field.jpg', 'photo-desk.jpg', 'photo-street.jpg'].map((name) =>
  path.resolve('tests/e2e/fixtures', name),
);

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`console: ${message.text()}`);
});
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));

const summary = {};
try {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByRole('button', { name: '开始整理我的 2026' }).click();
  await page.locator('#step-experience-title').waitFor({ timeout: 15000 });

  await page.locator('#free-text').fill(
    '今年六月期末周很焦虑，但和朋友在操场看完了整场日落。八月开始每周跑步，读完了十本书。十一月坐火车回家，窗外下着雪，觉得这一年真的过去了。',
  );
  await page.getByRole('tab', { name: /引导式记录/ }).click();
  await page.locator('#q1').fill('六月和室友在操场看日落；八月开始跑步。');
  await page.locator('#q8').fill('希望 2027 年少一点内耗，继续跑步和读书。');
  await page.getByRole('button', { name: /添加事件/ }).click();
  const eventRow = page.locator('.event-row').last();
  await eventRow.locator('select').selectOption('6');
  await eventRow.locator('input').fill('傍晚在操场看了一次完整的日落');
  await page.getByRole('button', { name: '下一步：整理照片' }).click();
  await page.locator('#step-photos-title').waitFor();

  await page.locator('input[type=file]').setInputFiles(fixtures);
  await page.waitForFunction(
    (expected) => document.querySelectorAll('.photo-card').length === expected,
    3,
    { timeout: 60000 },
  );
  await page.waitForFunction(
    () => !document.body.innerText.includes('正在处理照片'),
    null,
    { timeout: 60000 },
  );
  const cards = page.locator('.photo-card');
  await cards.nth(0).locator('input[id^="caption-"]').fill('傍晚的操场');
  await cards.nth(0).locator('input[id^="date-"]').fill('2026.06');
  await cards.nth(0).locator('input[id^="location-"]').fill('学校操场');
  await cards.nth(0).locator('select[id^="link-"]').selectOption('month:6');
  await page.getByRole('button', { name: '下一步：选择风格' }).click();
  await page.locator('#step-style-title').waitFor();
  await page.locator('label.option-card', { hasText: '温暖治愈' }).click();
  await page.locator('label.option-card', { hasText: '按时间顺序' }).click();
  await page.locator('label.option-card', { hasText: '标准年度总结' }).click();
  await page.locator('label.option-card', { hasText: '温暖手账' }).click();
  await page.getByRole('button', { name: '下一步：生成总结' }).click();
  await page.locator('#step-generate-title').waitFor();
  await page.locator('#ai-consent').check();
  const started = Date.now();
  await page.getByRole('button', { name: '生成我的 2026' }).click();
  await page.locator('#step-result-title').waitFor({ state: 'visible', timeout: 180000 });
  await page.waitForTimeout(800);
  await page.getByRole('button', { name: '返回编辑' }).click();
  summary.generationMs = Date.now() - started;

  const title = (await page.locator('.r-title').innerText()).trim();
  const keywords = await page.locator('.r-keywords li').count();
  const sectionCount = await page.locator('.r-section').count();
  const heroPhotoId = await page.locator('.r-hero').getAttribute('data-photo-id');
  const sectionPhotoIds = await page
    .locator('.r-photo')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-photo-id')));
  const allPhotoIds = [heroPhotoId, ...sectionPhotoIds].filter(Boolean);
  summary.title = title;
  summary.keywords = keywords;
  summary.sections = sectionCount;
  summary.photoPlacement = { count: allPhotoIds.length, unique: new Set(allPhotoIds).size };
  assert.ok(title.length > 0, '生成后的标题为空');
  assert.ok(keywords >= 3 && keywords <= 6, `关键词数量应为 3–6，实际为 ${keywords}`);
  assert.ok(sectionCount >= 2, '生成结果至少应有两个正文段落');

  await page.screenshot({ path: path.join(artifacts, 'real-result.png'), fullPage: true });

  await page.getByRole('button', { name: '编辑文字' }).click();
  await page.locator('#report-title-input').waitFor();
  const firstSection = page.locator('.r-section').first();
  const bodyField = firstSection.locator('.r-section-body');
  const bodyBefore = (await bodyField.inputValue()).trim();
  await firstSection.locator('.r-regen-button').click();
  await page.getByRole('button', { name: '发送并重写' }).click();
  await page.getByRole('button', { name: '替换这一段' }).click({ timeout: 135000 });
  await page.waitForFunction(
    (before) => {
      const section = document.querySelector('.r-section');
      const field = section?.querySelector('.r-section-body');
      const button = section?.querySelector('.r-regen-button');
      if (!field || !button) return false;
      const value = field instanceof HTMLTextAreaElement ? field.value : field.textContent || '';
      return value.trim() !== before && !button.classList.contains('is-loading');
    },
    bodyBefore,
    { timeout: 120000 },
  );
  const bodyAfter = (await bodyField.inputValue()).trim();
  assert.notEqual(bodyBefore, bodyAfter, '单段重新生成没有改变段落内容');
  summary.sectionRegenerated = true;
  await page.getByRole('button', { name: '完成编辑' }).click();
  await page.waitForTimeout(300);
  summary.consoleErrors = errors;
  console.log(JSON.stringify(summary, null, 2));
} catch (error) {
  summary.error = error?.message || String(error);
  summary.consoleErrors = errors;
  console.log(JSON.stringify(summary, null, 2));
  await page.screenshot({ path: path.join(artifacts, 'real-smoke-error.png'), fullPage: true }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
