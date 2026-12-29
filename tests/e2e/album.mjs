import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3100';
const artifacts = path.resolve('tests/e2e/artifacts');
fs.mkdirSync(artifacts, { recursive: true });
const fixtures = ['photo-field.jpg', 'photo-desk.jpg'].map((name) =>
  path.resolve('tests/e2e/fixtures', name),
);

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 1000 },
  acceptDownloads: true,
});
const page = await context.newPage();
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
const summary = {};

async function visibleModules() {
  return page
    .locator('[data-album-module]')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-album-module')));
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
  await page.waitForFunction(() => document.querySelectorAll('.photo-card').length === 2, null, {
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

  summary.initialModules = await visibleModules();

  await page.getByRole('button', { name: '模块', exact: true }).click();
  await page.locator('.album-module-panel').waitFor();
  assert.equal(await page.locator('.album-module-row').count(), 9);
  await page.getByLabel('显示记忆清单模块').uncheck();
  await page.waitForTimeout(200);
  summary.afterHide = await visibleModules();
  assert.ok(!summary.afterHide.includes('memories'));
  await page.getByLabel('显示记忆清单模块').check();
  await page.waitForTimeout(200);

  await page.getByRole('button', { name: '编辑文字', exact: true }).click();
  await page.getByRole('button', { name: '原始素材', exact: true }).click();
  await page.locator('[data-source-panel]').waitFor();
  summary.sourcePanelVisible = await page.locator('[data-source-panel]').isVisible();

  const dataModule = page.locator('[data-album-module="data"]');
  await dataModule.getByRole('button', { name: /添加一项/ }).click();
  await dataModule.getByPlaceholder('比如：读完的书').fill('读完的书');
  await dataModule.getByPlaceholder('比如：12').fill('12');
  await dataModule.getByPlaceholder('本 / 次 / 小时').fill('本');
  summary.dataCardVisible = await dataModule.locator('.r-data-card').isVisible();

  const memoriesModule = page.locator('[data-album-module="memories"]');
  await memoriesModule.getByLabel('最难忘的瞬间').fill('六月操场上的那场日落。');
  await memoriesModule.getByLabel('最勇敢的决定').fill('第一次一个人去南京。');

  const moodModule = page.locator('[data-album-module="mood"]');
  await moodModule.getByLabel('6 月生活状态评分').selectOption('4');
  await moodModule.getByLabel('6 月备注').fill('期末周很难，但那天傍晚很好。');
  await moodModule.getByLabel('11 月生活状态评分').selectOption('5');
  await page.waitForTimeout(200);
  summary.moodChartVisible = await moodModule.locator('.r-mood-svg').isVisible();

  const futureModule = page.locator('[data-album-module="future"]');
  await futureModule.getByRole('button', { name: /添加愿望/ }).click();
  await futureModule.getByLabel('第 1 个愿望').fill('继续跑步，读完二十本书。');
  await futureModule.getByLabel('写给未来自己的信').fill(
    '亲爱的 2027 年的我：\n\n希望你还记得操场上那场日落。不用急着变得很厉害，先把日子过诚实。',
  );

  const photosModule = page.locator('[data-album-module="photos"]');
  await photosModule.getByRole('button', { name: '胶片拼贴', exact: true }).click();
  summary.photoWallFilm = await photosModule.locator('.r-photo-wall--film').count();

  await page.getByRole('button', { name: '完成编辑', exact: true }).click();
  await page.waitForTimeout(300);
  summary.visibleAfterEdit = await visibleModules();
  assert.ok(summary.visibleAfterEdit.includes('data'));
  assert.ok(summary.visibleAfterEdit.includes('memories'));
  assert.ok(summary.visibleAfterEdit.includes('mood'));
  assert.ok(summary.visibleAfterEdit.includes('photos'));
  assert.ok(summary.visibleAfterEdit.includes('future'));
  assert.ok(await page.locator('[data-album-module="data"]').getByText('读完的书').isVisible());
  assert.ok(await page.locator('[data-album-module="mood"] .r-mood-svg').isVisible());
  assert.ok(await page.locator('[data-album-module="future"]').getByText('继续跑步，读完二十本书。').isVisible());

  await page.getByRole('button', { name: '极简杂志', exact: true }).click();
  await page.waitForTimeout(200);
  assert.ok(await page.locator('[data-album-module="data"]').getByText('读完的书').isVisible());
  summary.themeSwitchKeepsAlbum = true;

  await page.evaluate(() => {
    window.__albumLongSource = '';
    const observer = new MutationObserver(() => {
      const node = document.querySelector('[data-album-export-source] .report-sheet');
      if (node && !window.__albumLongSource) window.__albumLongSource = node.innerText;
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  });
  const longDownload = page
    .waitForEvent('download', { timeout: 120000 })
    .catch(() => null);
  await page.getByRole('button', { name: '保存长图', exact: true }).click();
  const exportPreview = page.locator('.export-preview');
  await exportPreview.waitFor({ state: 'visible', timeout: 120000 });
  const exportModal = page.locator('.modal').filter({ has: exportPreview });
  assert.match(await exportModal.locator('.modal-title').innerText(), /长图已生成/);
  let download = await longDownload;
  if (!download) {
    const [fallback] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      exportModal.locator('.modal-foot').getByRole('link', { name: '保存图片' }).click(),
    ]);
    download = fallback;
  }
  const albumLongPath = path.join(artifacts, 'export-album-long.jpg');
  await download.saveAs(albumLongPath);
  assert.ok(fs.statSync(albumLongPath).size > 50000);
  const exportedSource = await page.evaluate(() => window.__albumLongSource || '');
  assert.match(exportedSource, /读完的书/);
  assert.match(exportedSource, /操场上的那场日落/);
  assert.match(exportedSource, /继续跑步，读完二十本书/);
  await page.waitForFunction(() => !document.querySelector('[data-album-export-source]'), null, {
    timeout: 10000,
  });
  await exportModal.locator('.modal-foot').getByRole('button', { name: '关闭', exact: true }).click();
  await exportPreview.waitFor({ state: 'hidden' });
  summary.albumLongExport = { file: albumLongPath, size: fs.statSync(albumLongPath).size };

  await page.screenshot({ path: path.join(artifacts, 'album-desktop.png'), fullPage: true });

  // Reload and confirm album content is restored from the local draft.
  await page.waitForTimeout(1000);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#step-result-title').waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(400);
  assert.ok(await page.locator('[data-album-module="data"]').getByText('读完的书').isVisible());
  assert.ok(await page.locator('.r-photo-wall--film').count());
  summary.reloadRestored = true;

  // The module panel should still be able to restore a hidden module.
  await page.getByRole('button', { name: '模块', exact: true }).click();
  await page.getByLabel('显示数据卡片模块').uncheck();
  await page.waitForTimeout(250);
  assert.equal(await page.locator('[data-album-module="data"]').count(), 0);
  await page.getByLabel('显示数据卡片模块').check();
  await page.waitForTimeout(250);
  assert.equal(await page.locator('[data-album-module="data"]').count(), 1);
  summary.hideRestore = true;

  summary.errors = errors;
  console.log(JSON.stringify(summary, null, 2));
  assert.deepEqual(errors, []);
} catch (error) {
  summary.error = error.message;
  summary.errors = errors;
  console.log(JSON.stringify(summary, null, 2));
  await page.screenshot({ path: path.join(artifacts, 'album-error.png'), fullPage: true }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
