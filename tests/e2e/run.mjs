import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:3100';
const origin = new URL(baseUrl).origin;
const artifacts = path.resolve('tests/e2e/artifacts');
const fixtures = [
  'photo-field.jpg',
  'photo-desk.jpg',
  'photo-street.jpg',
  'photo-window.jpg',
  'photo-portrait.jpg',
].map((name) => path.resolve('tests/e2e/fixtures', name));
fs.mkdirSync(artifacts, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const results = [];
const consoleErrors = [];

function watch(page, label) {
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // The error-retention flow intentionally fulfills /api/generate with a 503.
    if (label === 'error-flow' && text.includes('503')) return;
    consoleErrors.push(`[${label}] ${text}`);
  });
  page.on('pageerror', (error) => consoleErrors.push(`[${label}] pageerror: ${error.message}`));
}

async function startWizard(page) {
  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1200);
  const startButton = page.getByRole('button', { name: '开始整理我的 2026' });
  if (await startButton.isVisible().catch(() => false)) {
    await startButton.click();
  } else {
    await page.getByRole('button', { name: '继续写 2026' }).click();
  }
  await page.locator('#step-experience-title').waitFor({ timeout: 10000 });
}

async function fillEvents(page, events) {
  for (const event of events) {
    await page.getByRole('button', { name: /添加事件/ }).click();
    const row = page.locator('.event-row').last();
    await row.locator('select').selectOption(event.month ? String(event.month) : '');
    await row.locator('input').fill(event.description);
  }
}

async function waitForPhotoCount(page, count) {
  await page.waitForFunction(
    (expected) => document.querySelectorAll('.photo-card').length === expected,
    count,
    { timeout: 30000 },
  );
  await page.waitForFunction(
    () => !document.body.innerText.includes('正在处理照片'),
    null,
    { timeout: 30000 },
  );
}

async function selectOptionContaining(page, selectLocator, text) {
  const value = await selectLocator.evaluate((select, needle) => {
    const option = Array.from(select.options).find((item) =>
      (item.textContent || '').includes(needle),
    );
    return option ? option.value : '';
  }, text);
  assert.ok(value, `没有找到包含「${text}」的选项`);
  await selectLocator.selectOption(value);
}

async function chooseOption(page, text) {
  await page.locator('label.option-card', { hasText: text }).click();
}

async function exportImage(page, buttonName, filename, expectedTitle) {
  const downloadPromise = page
    .waitForEvent('download', { timeout: 30000 })
    .catch(() => null);
  await page.getByRole('button', { name: buttonName, exact: true }).click();
  const dialog = page.locator('.modal');
  await dialog.waitFor({ state: 'visible', timeout: 30000 });
  const title = await dialog.locator('.modal-title').innerText();
  assert.ok(title.includes(expectedTitle), `导出弹窗标题应为 ${expectedTitle}，实际为 ${title}`);
  let download = await downloadPromise;
  if (!download) {
    console.log(`[${buttonName}] 未捕获自动下载，改用弹窗内保存按钮`);
    const [fallback] = await Promise.all([
      page.waitForEvent('download', { timeout: 20000 }),
      dialog.locator('.modal-foot').getByRole('link', { name: '保存图片' }).click(),
    ]);
    download = fallback;
  }
  const target = path.join(artifacts, filename);
  await download.saveAs(target);
  const size = fs.statSync(target).size;
  assert.ok(size > 30_000, `导出文件过小：${size} bytes`);
  await dialog.locator('.modal-foot').getByRole('button', { name: '关闭' }).click();
  await dialog.waitFor({ state: 'hidden' });
  return { file: target, size };
}

async function assertNoHorizontalOverflow(page, step) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth + 2,
    `${step} 出现横向溢出：scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth}`,
  );
}

async function testDesktop() {
  console.log('== desktop flow ==');
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    acceptDownloads: true,
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await context.newPage();
  watch(page, 'desktop');
  await page.goto(baseUrl);
  await page.locator('.hero-demo').click();
  await page.waitForFunction(() => document.querySelector('audio')?.currentTime > 0.1);
  const track = await page.locator('audio').elementHandle();
  await page.locator('.next-page').click();
  await page.getByRole('button', { name: '3 月，1 条事件', exact: true }).click();
  assert.match(await page.locator('.month-stories').innerText(), /散步/);
  assert.ok(await track.evaluate(a => a.isConnected && a.loop && !a.paused));
  await page.getByRole('button', { name: '暂停背景音乐' }).click();
  assert.ok(await track.evaluate(a => a.paused));
  await page.getByRole('button', { name: '播放背景音乐' }).click();
  await page.getByRole('button', { name: '第 3 页' }).click();
  await page.locator('.topic-picks button').nth(1).click();
  assert.match(await page.locator('.topic-ring').innerText(), /摄影/);
  await page.getByRole('button', { name: '第 7 页' }).click();
  await page.locator('.letter-open').click();
  await page.locator('.letter-paper').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.ok(await track.evaluate(a => a.paused));
  results.push({ test: 'story timeline, letter, autoplay, pause, resume, exit', status: 'passed' });
  await startWizard(page);
  await page.screenshot({ path: path.join(artifacts, 'flow-desktop-step1.png'), fullPage: true });

  const freeText =
    '今年三月，学校门口的梧桐树开始发芽，我常常在傍晚推着自行车走过那条路。六月期末周很难熬，有一次在操场上坐着看完了整场日落，觉得好像也没有那么糟。八月我一个人去了南京，第一次自己订票、找路、在陌生的街上走了一下午。十一月坐火车回家，窗外的田地和山慢慢退到身后。十二月很忙，也终于在台灯下把拖了很久的事做完了。';
  await page.locator('#free-text').fill(freeText);
  await page.getByRole('tab', { name: /引导式记录/ }).click();
  await page.locator('#q1').fill('夏天和室友在操场看日落，冬天一个人坐火车回家。');
  await page.locator('#q3').fill('期末周很焦虑，也没能好好陪家人。');
  await page.locator('#q6').fill('比以前更敢一个人做决定，也更愿意承认累。');
  await page.locator('#q8').fill('希望 2027 年少一点内耗，多写一些东西。');
  await fillEvents(page, [
    { month: 6, description: '傍晚在操场看了一次完整的日落' },
    { month: 11, description: '第一次一个人坐火车回家' },
  ]);
  await page.getByRole('button', { name: '下一步：整理照片' }).click();
  await page.locator('#step-photos-title').waitFor();

  await page.locator('input[type=file]').setInputFiles(fixtures);
  await waitForPhotoCount(page, 5);
  const cards = page.locator('.photo-card');
  await cards.nth(0).locator('input[id^="caption-"]').fill('傍晚的操场，风把云吹得很慢');
  await cards.nth(0).locator('input[id^="date-"]').fill('2026.06');
  await cards.nth(0).locator('input[id^="location-"]').fill('学校操场');
  await cards.nth(0).locator('select[id^="link-"]').selectOption('month:6');
  await cards.nth(1).locator('input[id^="caption-"]').fill('台灯下的期末周');
  await cards.nth(1).locator('input[id^="date-"]').fill('2026.12');
  await cards.nth(1).locator('input[id^="location-"]').fill('宿舍书桌');
  await cards.nth(1).locator('select[id^="link-"]').selectOption('month:12');
  await cards.nth(2).locator('input[id^="caption-"]').fill('梧桐树下的春天');
  await cards.nth(2).locator('input[id^="date-"]').fill('2026.03');
  await cards.nth(2).locator('input[id^="location-"]').fill('学校门口');
  await cards.nth(2).locator('select[id^="link-"]').selectOption('month:3');
  await cards.nth(3).locator('input[id^="caption-"]').fill('回家的火车');
  await cards.nth(3).locator('input[id^="date-"]').fill('2026.11');
  await cards.nth(3).locator('input[id^="location-"]').fill('回家的路上');
  await selectOptionContaining(page, cards.nth(3).locator('select[id^="link-"]'), '第一次一个人坐火车回家');
  await cards.nth(4).locator('input[id^="caption-"]').fill('一个人的南京');
  await cards.nth(4).locator('input[id^="date-"]').fill('2026.08');
  await cards.nth(4).locator('input[id^="location-"]').fill('南京');
  await cards.nth(4).locator('select[id^="link-"]').selectOption('month:8');

  await cards.nth(1).getByRole('button', { name: '设为封面' }).click();
  await page.waitForTimeout(200);
  assert.ok(await cards.nth(1).locator('.cover-badge').isVisible(), '封面标记没有出现');

  const beforeSrcs = await page
    .locator('.photo-card .photo-frame img')
    .evaluateAll((images) => images.map((image) => image.getAttribute('src')));
  // Native HTML5 drag: Playwright's dragTo() did not emit drag events in headless Edge,
  // so drive the mouse explicitly with intermediate moves.
  const dragSource = cards.nth(1).locator('.drag-handle');
  const dragTarget = cards.nth(0);
  await dragSource.scrollIntoViewIfNeeded();
  const sourceBox = await dragSource.boundingBox();
  const targetBox = await dragTarget.boundingBox();
  assert.ok(sourceBox && targetBox, '无法获取拖拽坐标');
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    sourceBox.x + sourceBox.width / 2 + 10,
    sourceBox.y + sourceBox.height / 2 + 10,
    { steps: 5 },
  );
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, {
    steps: 20,
  });
  await page.mouse.up();
  await page.waitForTimeout(600);
  const afterSrcs = await page
    .locator('.photo-card .photo-frame img')
    .evaluateAll((images) => images.map((image) => image.getAttribute('src')));
  const dragChanged = JSON.stringify(beforeSrcs) !== JSON.stringify(afterSrcs);
  console.log('drag reorder changed:', dragChanged);
  assert.ok(dragChanged, '拖拽排序没有改变照片顺序');

  await page.screenshot({ path: path.join(artifacts, 'flow-desktop-step2.png'), fullPage: true });

  await page.getByRole('button', { name: '下一步：选择风格' }).click();
  await page.locator('#step-style-title').waitFor();
  await chooseOption(page, '真诚朴素');
  await chooseOption(page, '按主题分类');
  await chooseOption(page, '标准年度总结');
  await chooseOption(page, '温暖手账');
  await page.screenshot({ path: path.join(artifacts, 'flow-desktop-step3.png'), fullPage: true });

  await page.getByRole('button', { name: '下一步：生成总结' }).click();
  await page.locator('#step-generate-title').waitFor();
  assert.equal(await page.locator('#ai-consent').isChecked(), false, '同意选项不应默认勾选');
  assert.equal(
    await page.getByRole('button', { name: '生成我的 2026' }).isDisabled(),
    true,
    '未勾选说明时生成按钮应禁用',
  );
  await page.locator('#ai-consent').check();
  await page.getByRole('button', { name: '生成我的 2026' }).click();
  await page.locator('#step-result-title').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('dialog.story[open]').waitFor();
  await page.keyboard.press('ArrowRight');
  await page.locator('.story-months').waitFor();
  await page.getByRole('button', { name: '返回编辑' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(artifacts, 'flow-desktop-step5.png'), fullPage: true });

  const generatedTitle = (await page.locator('.r-title').innerText()).trim();
  assert.ok(generatedTitle.length > 0, '生成后的标题为空');
  const keywordCount = await page.locator('.r-keywords li').count();
  assert.ok(keywordCount >= 3 && keywordCount <= 6, `关键词数量应为 3–6，实际为 ${keywordCount}`);
  const heroPhotoId = await page.locator('.r-hero').getAttribute('data-photo-id');
  const sectionPhotoIds = await page
    .locator('.r-photo')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-photo-id')));
  const allPhotoIds = [heroPhotoId, ...sectionPhotoIds].filter(Boolean);
  assert.equal(allPhotoIds.length, 5, '生成结果应恰好使用 5 张照片');
  assert.equal(new Set(allPhotoIds).size, 5, '每张照片应在整份总结中只出现一次');
  console.log('generated title:', generatedTitle);
  console.log('photo placement (cover + sections):', allPhotoIds.length, 'unique:', new Set(allPhotoIds).size, 'keywords:', keywordCount);

  // Edit title and regenerate one section.
  await page.getByRole('button', { name: '核对素材' }).click();
  assert.match(await page.locator('.fact-review article').first().innerText(), /台灯下的期末周/);
  await page.locator('.modal-foot').getByRole('button', { name: '编辑文字' }).click();
  await page.locator('#report-title-input').waitFor();
  const customTitle = '2026，我把自己慢慢捡起来';
  await page.locator('#report-title-input').fill(customTitle);
  await page.getByRole('button', { name: '完成编辑' }).click();
  await page.waitForTimeout(300);
  assert.equal((await page.locator('.r-title').innerText()).trim(), customTitle, '标题修改未生效');

  await page.getByRole('button', { name: '编辑文字' }).click();
  const firstSection = page.locator('.r-section').first();
  const bodyField = firstSection.locator('.r-section-body');
  const bodyBefore = (await bodyField.inputValue()).trim();
  await page.locator('.r-opening').fill('独立编辑的私密开篇');
  await firstSection.locator('.r-regen-button').click();
  const request = page.waitForRequest('**/api/generate');
  await page.getByRole('button', { name: '发送并重写' }).click();
  const sent = (await request).postDataJSON();
  assert.deepEqual(Object.keys(sent).sort(), ['mode', 'style', 'target']);
  assert.deepEqual(sent.target, { heading: await firstSection.locator('.r-edit-heading').inputValue(), body: bodyBefore });
  await page.locator('.revision-grid').waitFor();
  assert.equal(await bodyField.inputValue(), bodyBefore);
  await page.getByRole('button', { name: '替换这一段' }).click();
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
    { timeout: 20000 },
  );
  const bodyAfter = (await bodyField.inputValue()).trim();
  assert.notEqual(bodyBefore, bodyAfter, '单段重新生成没有改变段落内容');
  assert.ok(bodyAfter.includes('换一个入口来看'), '单段重新生成没有使用新的正文');

  await page.getByRole('button', { name: '撤销替换' }).click();
  assert.equal(await bodyField.inputValue(), bodyBefore);
  assert.equal(await page.locator('.r-opening').inputValue(), '独立编辑的私密开篇');
  results.push({ test: 'minimal rewrite, preview and undo', status: 'passed' });

  // Remove a photo, then replace another with the freed photo. Pick a section
  // that has at least two photos, since the cover photo is not in the body.
  const editSectionIndex = await page.locator('.r-section').evaluateAll((sections) =>
    sections.findIndex((section) => section.querySelectorAll('.r-photo').length >= 2),
  );
  assert.ok(editSectionIndex >= 0, '应至少有一个段落包含两张照片用于替换测试');
  const editSection = page.locator('.r-section').nth(editSectionIndex);
  const removedPhoto = editSection.locator('.r-photo').first();
  const removedId = await removedPhoto.getAttribute('data-photo-id');
  assert.ok(removedId, '被移除照片缺少 data-photo-id');
  await removedPhoto.getByRole('button', { name: '移除' }).click();
  await page.waitForTimeout(200);
  const targetPhoto = editSection.locator('.r-photo').first();
  await targetPhoto.getByRole('button', { name: '替换' }).click();
  const picker = page.locator('.modal');
  await picker.waitFor({ state: 'visible' });
  const removedPickerItem = picker.locator(`.picker-item[data-photo-id="${removedId}"]`);
  assert.equal(await removedPickerItem.isDisabled(), false, '已移除的照片应可选');
  await removedPickerItem.click();
  await picker.waitFor({ state: 'hidden' });
  const replacedIds = await editSection
    .locator('.r-photo')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-photo-id')));
  assert.ok(replacedIds.includes(removedId), '替换照片没有生效');
  // The cover photo must not be selectable for a section.
  await editSection.locator('.r-photo').first().getByRole('button', { name: '替换' }).click();
  await picker.waitFor({ state: 'visible' });
  assert.equal(
    await picker.locator(`.picker-item[data-photo-id="${heroPhotoId}"]`).isDisabled(),
    true,
    '封面照片不应能再次放进段落',
  );
  await picker.locator('.modal-foot').getByRole('button', { name: '取消' }).click();
  await picker.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '完成编辑' }).click();

  // Template switching does not regenerate text.
  for (const [label, cls] of [
    ['胶片回忆', 'tpl-film'],
    ['极简杂志', 'tpl-magazine'],
    ['温暖手账', 'tpl-journal'],
  ]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.waitForFunction(
      (target) => document.querySelector('.report-sheet')?.classList.contains(target),
      cls,
    );
    assert.equal((await page.locator('.r-title').innerText()).trim(), customTitle, '切换模板不应改变文字');
  }
  await page.getByRole('button', { name: '极简杂志', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.report-sheet')?.classList.contains('tpl-magazine'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(artifacts, 'flow-desktop-step5-magazine.png'), fullPage: true });

  // Clipboard copy.
  await page.getByRole('button', { name: '复制全文' }).click();
  await page.waitForTimeout(500);
  const copiedText = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(copiedText.includes(customTitle), '复制的全文缺少标题');
  assert.ok(copiedText.includes('给 2027 的自己'), '复制的全文缺少给 2027 的寄语');
  await page.getByRole('button', { name: '复制朋友圈文案' }).click();
  await page.waitForTimeout(300);
  const copiedMoments = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(copiedMoments.length > 10, '朋友圈文案复制为空');
  console.log('clipboard ok, full text length:', copiedText.length);

  const longExport = await exportImage(page, '保存长图', 'export-long.jpg', '长图已生成');
  results.push({ test: 'desktop export long image', status: 'passed', ...longExport });
  await page.waitForTimeout(500);
  const cardExport = await exportImage(page, '保存分享卡片', 'export-card.jpg', '分享卡片已生成');
  results.push({ test: 'desktop export cover card', status: 'passed', ...cardExport });
  await page.screenshot({
    path: path.join(artifacts, 'flow-desktop-step5-final.png'),
    fullPage: true,
  });

  // Reload: draft text, photos and report should persist locally.
  await page.waitForTimeout(900);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#step-result-title').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(500);
  assert.equal((await page.locator('.r-title').innerText()).trim(), customTitle, '刷新后标题没有保留');
  assert.ok(
    await page.locator('.report-sheet').evaluate((element) => element.classList.contains('tpl-magazine')),
    '刷新后模板没有保留',
  );
  const firstImageLoaded = await page
    .locator('.r-photo img')
    .first()
    .evaluate((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0);
  assert.ok(firstImageLoaded, '刷新后照片没有恢复');
  results.push({ test: 'desktop reload restores draft', status: 'passed' });
  console.log('reload restored draft with template and photos');

  // Share the public projection only and check a second viewer without a draft.
  await page.getByRole('button', { name: '分享链接', exact: true }).click();
  const publishing = page.waitForRequest('**/api/shares');
  await page.getByRole('button', { name: '确认创建链接' }).click();
  const published = (await publishing).postDataJSON();
  assert.equal(published.cover, null);
  assert.equal(published.futureMessage, '');
  assert.ok(published.sections.every(section => !section.images.length));
  assert.ok(!JSON.stringify(published).includes('inputFingerprint'));
  assert.ok(!JSON.stringify(published).includes('台灯下的期末周'));
  const url = await page.getByLabel('只读链接', { exact: true }).inputValue();
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  // Exercise the manual fallback without changing browser or system settings.
  await guest.addInitScript(() => {
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      HTMLMediaElement.prototype.play = original;
      return Promise.reject(new DOMException('autoplay blocked', 'NotAllowedError'));
    };
  });
  await guest.goto(url);
  await guest.getByText('开启音乐').click();
  await guest.waitForFunction(() => document.querySelector('audio')?.currentTime > 0.05);
  assert.equal(await guest.locator('.published h1').innerText(), customTitle);
  await assertNoHorizontalOverflow(guest, '访客页面');
  assert.equal(await guest.locator('.wizard-shell').count(), 0);
  await page.getByRole('button', { name: '撤销链接' }).click();
  await page.locator('.share-list').waitFor({ state: 'hidden' });
  await guest.reload();
  await guest.getByText(/已撤销/).waitFor();
  assert.equal(await guest.locator('audio').count(), 0);
  await page.getByLabel(/同时上传并公开/).check();
  await page.getByRole('button', { name: '确认创建链接' }).click();
  await guest.goto(await page.getByLabel('只读链接', { exact: true }).inputValue());
  await guest.locator('.published img').first().waitFor();
  // One of the five original assets was removed from the layout before publication.
  assert.equal(await guest.locator('.published img').count(), 4);
  // The album photo wall still includes all originals. Only cover and body photos are public.
  assert.equal(await page.locator('.r-photo-wall img').count(), 5);
  assert.equal(await guest.locator('.published img').count(), await page.locator('.r-hero img, .r-section .r-photo img').count());
  await guest.screenshot({ path: path.join(artifacts, 'guest.png'), fullPage: true });
  await guest.close();
  await page.getByRole('button', { name: '撤销链接' }).click();
  await page.locator('.share-list').waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: '取消' }).click();
  results.push({ test: 'public snapshot, optional photos and revocation', status: 'passed' });

  // Keep the manual title by default. Opt into changing it from step four.
  for (const fromStepFour of [false, true]) {
    if (fromStepFour) await page.locator('.stepper-button').nth(3).click();
    await page.getByRole('button', { name: '重新生成整篇' }).first().click();
    await page.locator('.modal-foot').getByRole('button', { name: '重新生成', exact: true }).click();
    await page.locator('.revision-grid').waitFor();
    assert.ok(await page.locator('.keep-title input').isChecked());
    if (fromStepFour) await page.locator('.keep-title input').uncheck();
    await page.getByRole('button', { name: '替换整篇' }).click();
    assert.equal(await page.locator('.r-title').innerText(), fromStepFour ? generatedTitle : customTitle);
    await page.getByRole('button', { name: '撤销替换' }).click();
    assert.equal(await page.locator('.r-title').innerText(), customTitle);
    assert.equal(await page.locator('.r-opening').innerText(), '独立编辑的私密开篇');
  }
  results.push({ test: 'whole report preview and undo in both steps', status: 'passed' });

  // Draft/privacy dialog, autosave toggle, privacy modal.
  await page.getByRole('button', { name: '打开草稿与隐私设置' }).click();
  let modal = page.locator('.modal');
  await modal.waitFor({ state: 'visible' });
  assert.equal((await modal.locator('.modal-title').innerText()).trim(), '草稿与隐私');
  await modal.getByRole('button', { name: '查看隐私与数据说明' }).click();
  const privacyModal = page.locator('.modal').last();
  await privacyModal.getByText('隐私与数据说明').first().waitFor();
  await privacyModal.getByRole('button', { name: '我知道了' }).click();
  await page.waitForTimeout(200);
  modal = page.locator('.modal');
  await modal.waitFor({ state: 'visible' });
  await modal.locator('.switch-row').click();
  assert.equal(await modal.locator('.switch-input').isChecked(), false, '自动保存开关没有关闭');
  await modal.locator('.modal-foot').getByRole('button', { name: '完成' }).click();
  await modal.waitFor({ state: 'hidden' });
  assert.ok((await page.locator('.draft-button-status').innerText()).includes('自动保存关'));
  console.log('autosave switch and privacy dialog ok');

  // Clear all local data (autosave is currently off).
  await page.getByRole('button', { name: '打开草稿与隐私设置' }).click();
  modal = page.locator('.modal');
  await modal.waitFor({ state: 'visible' });
  await modal.getByRole('button', { name: '清空全部本地数据' }).click();
  const confirmModal = page.locator('.modal').last();
  await confirmModal.waitFor({ state: 'visible' });
  assert.equal((await confirmModal.locator('.modal-title').innerText()).trim(), '清空全部本地数据？');
  await confirmModal.locator('.modal-foot').locator('.btn-danger-solid, .btn-primary').first().click();
  await page.getByRole('button', { name: '开始整理我的 2026' }).waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForTimeout(500);
  const storageAfterClear = await page.evaluate(() => ({
    draft: window.localStorage.getItem('annual2026:draft:v1'),
    autosave: window.localStorage.getItem('annual2026:autosave'),
  }));
  assert.equal(storageAfterClear.draft, null, '清空后 localStorage 仍保留草稿');
  const photoCount = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open('annual-2026-local');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('photos')) {
            resolve(0);
            return;
          }
          const tx = db.transaction('photos', 'readonly');
          const countRequest = tx.objectStore('photos').count();
          countRequest.onsuccess = () => resolve(countRequest.result);
          countRequest.onerror = () => reject(countRequest.error);
        };
      }),
  );
  assert.equal(photoCount, 0, '清空后 IndexedDB 仍保留照片');
  console.log('clear local data ok');
  results.push({ test: 'desktop draft privacy and clear data', status: 'passed' });
  await page.screenshot({ path: path.join(artifacts, 'flow-desktop-cleared-landing.png'), fullPage: true });
  await context.close();
}

async function testMobile() {
  console.log('== mobile flow ==');
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  watch(page, 'mobile');
  await startWizard(page);
  await assertNoHorizontalOverflow(page, '移动端第 1 步');
  await page.locator('#free-text').fill(
    '春天在梧桐树下骑车，夏天在操场看了一场很慢的日落，冬天坐火车回家。这一年我学会了在难受的时候先睡一觉，第二天再想办法。',
  );
  await fillEvents(page, [{ month: 6, description: '在操场看完一场日落' }]);
  await page.getByRole('button', { name: '下一步：整理照片' }).click();
  await page.locator('#step-photos-title').waitFor();
  await page.locator('input[type=file]').setInputFiles(fixtures.slice(0, 3));
  await waitForPhotoCount(page, 3);
  await page.locator('.photo-card').first().locator('input[id^="caption-"]').fill('傍晚的操场');
  await assertNoHorizontalOverflow(page, '移动端第 2 步');
  await page.getByRole('button', { name: '下一步：选择风格' }).click();
  await page.locator('#step-style-title').waitFor();
  await assertNoHorizontalOverflow(page, '移动端第 3 步');
  await page.getByRole('button', { name: '下一步：生成总结' }).click();
  await page.locator('#step-generate-title').waitFor();
  await page.locator('#ai-consent').check();
  await page.getByRole('button', { name: '生成我的 2026' }).click();
  await page.locator('#step-result-title').waitFor({ state: 'visible', timeout: 30000 });
  await page.locator('dialog.story[open]').waitFor();
  await page.keyboard.press('ArrowRight');
  await page.locator('.story-months').waitFor();
  await page.getByRole('button', { name: '返回编辑' }).click();
  await page.waitForTimeout(600);
  await assertNoHorizontalOverflow(page, '移动端第 5 步');
  await page.screenshot({ path: path.join(artifacts, 'flow-mobile-step5.png'), fullPage: true });
  await page.getByRole('button', { name: '胶片回忆', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.report-sheet')?.classList.contains('tpl-film'));
  await assertNoHorizontalOverflow(page, '移动端切换胶片模板');
  await page.screenshot({ path: path.join(artifacts, 'flow-mobile-step5-film.png'), fullPage: true });
  await page.getByRole('button', { name: '编辑文字' }).click();
  await page.locator('#report-title-input').waitFor();
  await assertNoHorizontalOverflow(page, '移动端编辑模式');
  await page.screenshot({ path: path.join(artifacts, 'flow-mobile-edit.png'), fullPage: true });
  await page.getByRole('button', { name: '完成编辑' }).click();
  const mobileExport = await exportImage(page, '保存长图', 'mobile-export-long.jpg', '长图已生成');
  results.push({ test: 'mobile flow and export', status: 'passed', ...mobileExport });
  await context.close();
}

async function testErrorRetention() {
  console.log('== error retention flow ==');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  watch(page, 'error-flow');
  let apiCalls = 0;
  await page.route('**/api/generate', async (route) => {
    apiCalls += 1;
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: false,
        code: 'AI_NOT_CONFIGURED',
        error: '测试：AI 服务暂时不可用，你的内容仍然保留在本机。',
      }),
    });
  });
  await startWizard(page);
  assert.match(await page.locator('.material-count').innerText(), /还差 20 字/);
  await page.getByText('从文件整理兴趣').click();
  await page.locator('input[type=file]').setInputFiles({
    name: 'records.txt', mimeType: 'text/plain', buffer: Buffer.from('运动 跑步 跑步 机密原文\n阅读\n跑步'),
  });
  await page.getByRole('button', { name: '加入自由记录' }).click();
  assert.match(await page.locator('#free-text').inputValue(), /2 条提到运动/);
  assert.doesNotMatch(await page.locator('#free-text').inputValue(), /机密原文/);
  await page.locator('#free-text').fill('');
  assert.equal(apiCalls, 0);
  // Attempt generation with no content: the client should stop before any API call.
  await page.getByRole('button', { name: '下一步：整理照片' }).click();
  await page.getByRole('button', { name: '下一步：选择风格' }).click();
  await page.getByRole('button', { name: '下一步：生成总结' }).click();
  await page.locator('#step-generate-title').waitFor();
  await page.locator('#ai-consent').check();
  await page.getByRole('button', { name: '生成我的 2026' }).click();
  await page.locator('.error-box').waitFor({ state: 'visible', timeout: 10000 });
  const blankError = await page.locator('.error-box').innerText();
  assert.ok(blankError.includes('还太少'), `空白输入提示异常：${blankError}`);
  assert.equal(apiCalls, 0, '空白输入不应发起 API 请求');
  results.push({ test: 'blank input is blocked client-side', status: 'passed' });
  console.log('blank input validation ok');

  const freeText = '这是一段用于测试错误处理的年度记录，至少应该超过二十个字。';
  await page.locator('.stepper-button').first().click();
  await page.locator('#step-experience-title').waitFor();
  await page.locator('#free-text').fill(freeText);
  await page.getByRole('button', { name: '下一步：整理照片' }).click();
  await page.getByRole('button', { name: '下一步：选择风格' }).click();
  await page.getByRole('button', { name: '下一步：生成总结' }).click();
  await page.locator('#step-generate-title').waitFor();
  if (!(await page.locator('#ai-consent').isChecked())) await page.locator('#ai-consent').check();
  await page.getByRole('button', { name: '生成我的 2026' }).click();
  await page.locator('.error-box').waitFor({ state: 'visible', timeout: 15000 });
  const errorText = await page.locator('.error-box').innerText();
  assert.ok(errorText.includes('AI 服务暂时不可用'), `错误提示异常：${errorText}`);
  assert.equal(apiCalls, 1, '应当只发起一次生成请求');
  assert.ok(await page.locator('#step-generate-title').isVisible(), '失败后不应离开生成步骤');
  await page.locator('.stepper-button').first().click();
  await page.locator('#step-experience-title').waitFor();
  assert.equal(await page.locator('#free-text').inputValue(), freeText, '生成失败后输入内容丢失');
  results.push({ test: 'error keeps input and shows message', status: 'passed' });
  console.log('error retention ok');
  await context.close();
}

try {
  await testDesktop();
  await testMobile();
  await testErrorRetention();
  if (consoleErrors.length > 0) {
    console.error('Browser console errors:', consoleErrors);
    throw new Error('页面出现 console/page 错误');
  }
  fs.writeFileSync(
    path.join(artifacts, 'e2e-summary.json'),
    JSON.stringify({ results, consoleErrors }, null, 2),
  );
  console.log('ALL E2E TESTS PASSED');
  console.log(JSON.stringify({ results, consoleErrors }, null, 2));
} catch (error) {
  console.error('E2E FAILED:', error);
  console.error('Browser console errors so far:', consoleErrors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
