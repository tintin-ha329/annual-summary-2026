import { readFileSync, writeFileSync } from 'node:fs';
import { cases } from './cases.mjs';
import { annotations } from './annotations.mjs';

const groups = ['direct', 'staged'];
const names = ['直接写作', '提取后写作'];
const records = cases.map(({ id }) => JSON.parse(readFileSync(new URL('./results/' + id + '.json', import.meta.url))));
const total = cases.reduce((sum, sample) => sum + sample.gold.length, 0);
function article(r) {
  return [r.opening, ...r.sections.map(s => s.heading + '\n' + s.body), r.closing, '给 2027 的自己\n' + r.futureMessage].join('\n\n');
}

const lines = ['# 2026 年报事实核对', '',
  '2026-12-29 对 4 组虚构素材各运行一次。两组均使用 deepseek-flash，朴素语气、时间顺序、短篇，写作温度 1.0。直接写作调用 4 次，分类摘录再写作调用 8 次（摘录温度 0）。', '',
  '以下为 Codex 阅读八篇输出后的初审，未经过真人复核。覆盖率按全部关键事实合并计算。新增数是逐项标记的初步计数，不能当作模型错误率。', '',
  '|组别|新增细节合计|每篇平均新增|关键事实覆盖|人工评分|', '|---|---:|---:|---:|---|'];
groups.forEach((method, i) => {
  const rows = cases.map(c => annotations[c.id][method]);
  const extras = rows.reduce((sum, row) => sum + row.added.length, 0);
  const hits = rows.reduce((sum, row) => sum + row.covered.length, 0);
  lines.push('|'+[names[i], extras, extras / cases.length, hits + '/' + total + '（' + (100 * hits / total).toFixed(1) + '%）', '待盲评'].join('|')+'|');
});
lines.push('', '两组都写到了 18 项关键事实，同时都加入了原文没有的细节。先提取事实在薄荷和做菜样例中减少了新增细节，在跑步与借书样例中增加。样本少且每组仅跑一次，无法据此断言两阶段更好。应用保留单次生成。', '',
  '## 标注口径', '',
  '- 在开篇、各段小标题与正文、结语和寄语内逐条对照素材。备选标题、关键词、配图位置和朋友圈文案不在本轮统计范围。',
  '- 新增细节按无直接依据的具体动作、人物属性、时地或外部状态去重计数。不统计一般感悟、情绪、条件句、推测、建议和对记录多少的评论。引文为定位片段，部分附判定说明。',
  '- 覆盖按标准事实是否被明确提及判定，同义改写算命中，重复只计一次。覆盖并不保证上下文一致。比如先提取后写作在借书组提到读完两本，又写了中途停下，容易让人误解。',
  '- 人工分请用同目录的 review.html 独立填写，1 分表示关键事实颠倒，3 分表示主线正确但需要修改多处细节，5 分表示信息完整且无新增事实。2 分与 4 分取相邻档之间。', '');
for (const { sample } of records) {
  lines.push('## ' + sample.label, '', '标准事实共 ' + sample.gold.length + ' 项，分别为' + sample.gold.join('、') + '。', '');
  groups.forEach((method, i) => {
    const row = annotations[sample.id][method];
    lines.push('- ' + names[i] + '新增 ' + row.added.length + ' 项。' + row.added.join('、') + '。');
  });
  lines.push('', '[查看输入、两份输出与中间摘录](results/' + sample.id + '.json)', '');
}
writeFileSync(new URL('./REPORT.md', import.meta.url), lines.join('\n'));

// Self-contained review form. No API or local server required.
const escape = s => s.replaceAll('&', '&amp;').replaceAll('<','&lt;').replaceAll('>', '&gt;');
const sections = records.map(({sample,...outputs}, n) => {
  const order = n % 3 ? groups.toReversed() : groups;
  return `<section><h2>${sample.label}</h2><pre>${escape(JSON.stringify(sample.input, null, 2))}</pre>
  <p>${sample.caution}</p><div class="pair">${order.map((m,i) => `<article data-id="${sample.id}" data-method="${m}">
  <h3>版本 ${i ? '乙' : '甲'}</h3><p>${escape(article(outputs[m]))}</p>
  <h4>勾选提到的标准事实</h4>${sample.gold.map(item => '<label><input type="checkbox"> '+item+'</label>').join('')}
  <label>新增事实数 <input type="number" min="0" required></label>
  <label>人工评分（1–5） <input type="number" min="1" max="5" required></label></article>`).join('')}</div></section>`;
}).join('');
const html = `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>年度总结 · 事实盲评</title><style>
body{font:16px/1.85 system-ui;color:#163858;background:#edf6ff;margin:auto;padding:4vw;max-width:1120px}
.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(360px,100%),1fr));gap:18px}
p,pre{white-space:pre-wrap;overflow-wrap:anywhere}pre{font-size:14px;padding:16px;background:#dfecfa}
article{background:white;border-radius:16px;padding:22px}label{display:block}input{accent-color:#0866c8}
input[type=number]{width:5em;padding:6px}button{padding:16px 32px;margin:30px 0;border:0;color:white;background:#0967c9;border-radius:40px;font:inherit}
</style><h1>年度总结 · 事实盲评</h1>
<p>对照每组的虚构素材，独立评阅甲、乙两篇，版本次序会变换。统计没有依据的具体动作、人物属性、时间地点和外部状态，重复只算一次。忽略情绪、推测、建议、一般感悟和对记录多少的评论。</p>
<p>1 分为关键事实颠倒，3 分为主线正确但多处细节需要修改，5 分为事实完整且无新增。评分只在本页处理，完成后请导出 CSV 保存。</p>
<form>${sections}<button>揭晓分组并导出评分</button><output></output></form>
<script>
document.querySelector('form').onsubmit=e=>{
 e.preventDefault();
 const rows=[['素材','方法','覆盖项数','标准项数','覆盖率','新增事实数','人工评分']];
 const sums={direct:0,staged:0};
 for (const a of document.querySelectorAll('article')){
   const count=a.querySelectorAll('input:checked').length,total=a.querySelectorAll('input[type=checkbox]').length;
   const [added,score]=a.querySelectorAll('input[type=number]');
   sums[a.dataset.method]+=Number(score.value);
   rows.push([a.dataset.id,a.dataset.method,count,total,(100*count/total).toFixed(1)+'%',added.value,score.value]);
 }
 document.querySelector('output').textContent='　直接写作均分 '+sums.direct/4+'　先摘录后写作均分 '+sums.staged/4;
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob(['\\ufeff'+rows.map(row=>row.join(',')).join('\\r\\n')],{type:'text/csv;charset=utf-8'}));
 link.download='年报事实盲评.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000);
}
</script></html>`;
writeFileSync(new URL('./review.html', import.meta.url),html);
