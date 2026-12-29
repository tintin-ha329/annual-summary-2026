import { existsSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { config } from '../server/config.mjs';
import { validateGenerateRequest } from '../server/validate.mjs';
import { extractFacts, generateFull } from '../server/ai.mjs';
import { cases } from './cases.mjs';

const style = { tone: 'plain', structure: 'chronological', length: 'short' };
const live = process.argv.includes('--live');
if (live && (config.ai.mock || !config.ai.apiKey)) throw Error('真实评测要求配置密钥并关闭 MOCK_AI');
const dir = new URL('./results/', import.meta.url);
if (live) mkdirSync(dir, { recursive: true });
for (const sample of cases) {
  const checked = validateGenerateRequest({ mode: 'full', input: sample.input, style });
  if (!checked.ok) throw Error(sample.id + ' ' + checked.message);
  const { input } = checked.value;
  if (!live) {
    console.log(sample.label, checked.chars, '字，标准事实', sample.gold.length, '项');
    continue;
  }
  // Checkpoint each paid call. Re-running resumes the same experiment.
  const file = new URL(sample.id + '.json', dir);
  const record = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) :
    { model: config.ai.model, style, sample, at: new Date().toISOString() };
  if (JSON.stringify([record.model, record.style, record.sample]) !== JSON.stringify([config.ai.model, style, sample])) {
    throw Error('评测参数已变，请先归档 results 目录。');
  }
  for (const [key, run] of [
    ['direct', () => generateFull({ input, style })],
    ['facts', () => extractFacts(input)],
    ['staged', () => generateFull({ input, style, facts: record.facts })],
  ]) {
    if (record[key]) continue;
    console.log(sample.id, key);
    record[key] = await run();
    writeFileSync(file, JSON.stringify(record, null, 2) + '\n');
  }
}
if (!live) console.log('已离线校验。加 --live 将调用已配置的模型，每组最多 3 次。');
