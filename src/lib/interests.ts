const topics: Record<string, RegExp> = {
  音乐: /音乐|听歌|歌单|演唱会|吉他|钢琴|民谣|摇滚|说唱|爵士|流行乐|网易云|jazz|rock\b|hip.?hop|k.?pop|r&b|music/i,
  影视: /电影|纪录片|追剧|剧集|影评|科幻片|影展|影视|movie/i,
  运动: /跑步|马拉松|健身|爬山|徒步|骑行|游泳|篮球|足球|羽毛球|瑜伽|运动|慢跑|散步|running/i,
  旅行: /旅行|旅游|出游|露营|自驾|背包游|攻略|环岛|travel/i,
  摄影: /摄影|拍照|胶片|相机|拍摄|修图|镜头|photography/i,
  阅读: /读书|阅读|小说|文学|散文|诗集|书单|图书馆|书店|reading/i,
  游戏: /游戏|电竞|手游|单机|通关|游戏实况|gaming/i,
  美食: /美食|咖啡|烘焙|做饭|食谱|甜点|烹饪|探店|做菜|cooking/i,
  科技: /编程|程序设计|开源|人工智能|算法|数码|科技|机器人|python|javascript|typescript|coding/i,
  艺术: /画画|绘画|素描|插画|画展|美术|手工|油画|设计|舞蹈|手账/i,
  动漫: /动画|动漫|番剧|漫画|二次元|追番|anime/i,
};

export function analyzeRecords(text: string, json: boolean) {
  const rows: unknown = json ? JSON.parse(text) : text.split(/\r?\n/);
  if (!Array.isArray(rows)) throw Error('JSON 请使用记录数组，每项可以是文字或对象。');
  const counts = new Map<string, number>();
  let total = 0;
  for (const row of rows) {
    const line = typeof row === 'string' ? row : row && typeof row === 'object'
      ? Object.values(row).filter(v => typeof v === 'string').join(' ') : '';
    if (!line.trim()) continue;
    total++;
    for (const [name, pattern] of Object.entries(topics)) {
      if (pattern.test(line)) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
  }
  return {
    total,
    topics: Array.from(counts, ([label, count]) => ({ label, count }))
      .sort((a, b) => b.count - a.count).slice(0, 6),
  };
}

export type InterestSummary = ReturnType<typeof analyzeRecords>;

export function describeInterests(data: InterestSummary) {
  return '我选取的 ' + data.total + ' 条记录中，' +
    data.topics.map(t => t.count + ' 条提到' + t.label).join('，') + '。';
}

// Read the last confirmed summary from the draft, never keep a hidden copy of the imported data.
export function storyTopics(lines: string[]) {
  const records = lines.join('\n').split(/\r?\n/).map(s => s.trim());
  for (const line of records.slice().reverse()) {
    const match = /^我选取的 (\d{1,7}) 条记录中，(.+)。$/.exec(line);
    if (!match) continue;
    const total = Number(match[1]);
    const selected = Array.from(match[2].matchAll(/(\d{1,7}) 条提到([^，]+)/g), ([, n, label]) =>
      ({ count: Number(n), label })).filter(t => Object.keys(topics).includes(t.label) && t.count > 0 && t.count <= total);
    if (selected.length && selected.length <= 6 && describeInterests({ total, topics: selected }) === line) {
      return { total, topics: selected.sort((a, b) => b.count - a.count), source: '最近一次确认的文件摘要' };
    }
  }
  const sentences = records.join('\n').split(/[。！？!?\n]+/);
  const data = analyzeRecords(sentences.join('\n'), false);
  return { ...data, source: '本机文字素材，按句统计' };
}
