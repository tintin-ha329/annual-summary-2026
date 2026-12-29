import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3100';
const fixtures = ['photo-field.jpg', 'photo-street.jpg', 'photo-window.jpg'].map((name) =>
  path.resolve('tests/e2e/fixtures', name),
);
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 1000 },
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
const requests = [];

page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
page.on('request', (request) => {
  if (!request.url().includes('/api/generate') || request.method() !== 'POST') return;
  try {
    requests.push(JSON.parse(request.postData() || '{}'));
  } catch {
    requests.push({ unreadable: true });
  }
});

const summary = {};

async function exportFromMore(optionName, expectedTitle, filename) {
  const downloadPromise = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
  await page.getByRole('button', { name: '更多导出', exact: true }).click();
  const options = page.locator('.export-more-options');
  await options.waitFor();
  await options.getByRole('button', { name: optionName }).click();
  const preview = page.locator('.export-preview');
  await preview.waitFor({ state: 'visible', timeout: 40000 });
  const modal = page.locator('.modal').filter({ has: preview });
  const title = await modal.locator('.modal-title').innerText();
  assert.ok(title.includes(expectedTitle), `导出弹窗标题应为 ${expectedTitle}，实际为 ${title}`);
  await page.waitForFunction(
    () => {
      const img = document.querySelector('.export-preview img');
      return Boolean(img && img.complete && img.naturalWidth > 0);
    },
    null,
    { timeout: 15000 },
  );
  const dimensions = await preview.locator('img').evaluate((img) => ({
    width: img.naturalWidth,
    height: img.naturalHeight,
  }));
  let download = await downloadPromise;
  if (!download) {
    const [fallback] = await Promise.all([
      page.waitForEvent('download', { timeout: 20000 }),
      modal.getByRole('link', { name: '保存图片' }).click(),
    ]);
    download = fallback;
  }
  const target = path.resolve('tests/e2e/artifacts', filename);
  await download.saveAs(target);
  const size = fs.statSync(target).size;
  assert.ok(size > 30000);
  await modal.locator('.modal-foot').getByRole('button', { name: '关闭', exact: true }).click();
  await preview.waitFor({ state: 'hidden' });
  return { ...dimensions, size, filename: target };
}

try {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '开始整理我的 2026' }).click();
  await page.locator('#step-experience-title').waitFor();
  await page.locator('#free-text').fill(
    '今年六月期末周很焦虑，但和朋友在操场看完了整场日落。八月开始每周跑步，读完了十本书。十一月坐火车回家，窗外下着雪。',
  );
  await page.getByRole('button', { name: '下一步：整理照片' }).click();
  await page.locator('#step-photos-title').waitFor();
  await page.locator('input[type=file]').setInputFiles(fixtures);
  await page.waitForFunction(() => document.querySelectorAll('.photo-card').length === 3, null, {
    timeout: 60000,
  });
  await page.waitForFunction(() => !document.body.innerText.includes('正在处理照片'), null, {
    timeout: 60000,
  });
  await page.getByRole('button', { name: '下一步：选择风格' }).click();
  await page.locator('#step-style-title').waitFor();
  await page.getByRole('button', { name: '下一步：生成总结' }).click();
  await page.locator('#step-generate-title').waitFor();
  await page.locator('#ai-consent').check();
  await page.getByRole('button', { name: '生成我的 2026' }).click();
  await page.locator('#step-result-title').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('dialog.story[open]').waitFor();
  await page.getByRole('button', { name: '返回编辑' }).click();
  await page.waitForTimeout(400);

  // These local UI actions must never call the AI endpoint.
  const before = requests.length;
  await page.getByRole('button', { name: '极简杂志', exact: true }).click();
  await page.getByRole('button', { name: '模块', exact: true }).click();
  await page.locator('.album-module-panel').waitFor();
  await page.getByRole('button', { name: '原始素材', exact: true }).click();
  await page.locator('[data-source-panel]').waitFor();
  await page.waitForTimeout(300);
  assert.equal(requests.length, before, 'theme, modules and source panel must not call AI');

  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  const firstSection = page.locator('.r-section').first();
  await firstSection.getByRole('button', { name: 'AI 局部修改', exact: true }).click();
  await page.locator('.local-revision-options').waitFor();
  assert.deepEqual(
    await page.locator('.local-revision-option strong').allTextContents(),
    ['精简内容', '减少煽情', '减少模板化表达', '增强叙事连贯性', '保留用户原句', '自定义指令'],
  );
  summary.actions = await page.locator('.local-revision-option strong').allTextContents();

  await page.locator('.local-revision-option').filter({ hasText: '精简内容' }).click();
  await page.locator('.revision-grid').waitFor({ timeout: 20000 });
  assert.equal(requests.length, before + 1);
  const concise = requests[before];
  assert.deepEqual(Object.keys(concise).sort(), ['mode', 'revision', 'style', 'target']);
  assert.equal(concise.mode, 'section');
  assert.equal(concise.revision.kind, 'concise');
  assert.deepEqual(Object.keys(concise.revision), ['kind']);
  assert.deepEqual(Object.keys(concise.target).sort(), ['body', 'heading']);
  assert.equal('input' in concise, false);
  assert.equal('report' in concise, false);
  assert.equal('photoIds' in concise.target, false);

  const beforeText = await page.locator('.revision-grid article').nth(0).innerText();
  const afterText = await page.locator('.revision-grid article').nth(1).innerText();
  assert.notEqual(afterText, beforeText);
  summary.conciseChanged = true;

  await page.getByRole('button', { name: '替换这一段', exact: true }).click();
  await page.locator('.undo-bar').waitFor();
  const afterApply = await firstSection.locator('textarea').inputValue();
  assert.notEqual(afterApply, concise.target.body);
  summary.appliedAndUndoBar = true;

  await firstSection.getByRole('button', { name: 'AI 局部修改', exact: true }).click();
  await page.locator('.local-revision-options').waitFor();
  await page.getByLabel('自定义指令', { exact: true }).fill('更口语一点');
  await page.getByRole('button', { name: '按指令修改', exact: true }).click();
  await page.locator('.revision-grid').waitFor({ timeout: 20000 });
  assert.equal(requests.length, before + 2);
  const custom = requests[before + 1];
  assert.deepEqual(Object.keys(custom).sort(), ['mode', 'revision', 'style', 'target']);
  assert.deepEqual(custom.revision, { kind: 'custom', instruction: '更口语一点' });
  summary.customInstructionSent = true;
  await page.getByRole('button', { name: '保留原稿', exact: true }).click();
  await page.locator('.revision-grid').waitFor({ state: 'detached' });

  const futureModule = page.locator('[data-album-module="future"]');
  const letterInput = futureModule.getByLabel('写给未来自己的信', { exact: true });
  await letterInput.scrollIntoViewIfNeeded();
  const letterText = '希望你还愿意记录，也别忘了今年在操场看日落的那天。\n\n不用急着变得很厉害，先把日子过得诚实一点。';
  await letterInput.fill(letterText);
  const beforeLetter = requests.length;
  await futureModule.getByRole('button', { name: 'AI 润色', exact: true }).click();
  await page.locator('.revision-grid').waitFor({ timeout: 20000 });
  assert.equal(requests.length, beforeLetter + 1);
  const letterRequest = requests[beforeLetter];
  assert.deepEqual(Object.keys(letterRequest).sort(), ['mode', 'text']);
  assert.equal(letterRequest.mode, 'letter');
  assert.equal(letterRequest.text, letterText);
  await page.getByRole('button', { name: '应用润色后的信', exact: true }).click();
  await page.locator('.revision-grid').waitFor({ state: 'detached' });
  const polishedLetter = await letterInput.inputValue();
  assert.notEqual(polishedLetter, letterText);
  assert.match(polishedLetter, /亲爱的自己/);
  summary.letterPolish = true;
  await page.locator('.revision-grid').waitFor({ state: 'detached' });

  const cover = await exportFromMore('年度封面', '年度封面已生成', 'export-annual-cover.jpg');
  assert.equal(cover.width, 1080);
  assert.ok(cover.height >= 1440);
  const share34 = await exportFromMore('3:4 分享卡片', '3:4 分享卡片已生成', 'export-share34.jpg');
  assert.deepEqual({ width: share34.width, height: share34.height }, { width: 1080, height: 1440 });
  const story916 = await exportFromMore('9:16 故事卡片', '9:16 故事卡片已生成', 'export-story916.jpg');
  assert.deepEqual({ width: story916.width, height: story916.height }, { width: 1080, height: 1920 });
  const wall = await exportFromMore(/^照片墙/, '照片墙已生成', 'export-photo-wall.jpg');
  assert.equal(wall.width, 1080);
  assert.ok(wall.height > 0);
  summary.exports = { cover, share34, story916, wall };

  const photoModule = page.locator('[data-album-module="photos"]');
  await photoModule.getByRole('button', { name: '胶片拼贴', exact: true }).click();
  await photoModule.locator('.r-photo-wall--film').waitFor();
  const wallFilm = await exportFromMore(/^照片墙/, '照片墙已生成', 'export-photo-wall-film.jpg');
  assert.equal(wallFilm.width, 1080);
  await photoModule.getByRole('button', { name: '瀑布流', exact: true }).click();
  await photoModule.locator('.r-photo-wall--masonry').waitFor();
  const wallMasonry = await exportFromMore(/^照片墙/, '照片墙已生成', 'export-photo-wall-masonry.jpg');
  assert.equal(wallMasonry.width, 1080);
  summary.wallLayouts = { film: wallFilm, masonry: wallMasonry };

  assert.deepEqual(errors, []);
  summary.errors = errors;
  summary.aiRequests = requests.length;
  console.log(JSON.stringify(summary, null, 2));
} catch (error) {
  summary.error = error.message;
  summary.errors = errors;
  console.log(JSON.stringify(summary, null, 2));
  await page
    .screenshot({ path: path.resolve('tests/e2e/artifacts/local-revision-error.png'), fullPage: true })
    .catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
