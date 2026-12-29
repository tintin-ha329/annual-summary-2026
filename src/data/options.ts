import type {
  AlbumModuleId,
  ArticleLength,
  MemoryKind,
  MoodScore,
  PhotoWallLayout,
  SectionRevisionKind,
  Step,
  Structure,
  StyleSettings,
  TemplateId,
  Tone,
} from '../types';

export interface GuidedQuestion {
  id: string;
  question: string;
  placeholder: string;
}

export interface Option<T extends string> {
  id: T;
  label: string;
  description: string;
}

export const GUIDED_QUESTIONS: GuidedQuestion[] = [
  {
    id: 'q1',
    question: '今年有哪些令你印象深刻的事情？',
    placeholder: '比如一次出发、一个决定、某个很普通的下午……',
  },
  {
    id: 'q2',
    question: '今年取得了哪些进步或完成了哪些目标？',
    placeholder: '不用是很大的成就，哪怕只是坚持了一件小事。',
  },
  {
    id: 'q3',
    question: '今年遇到了哪些困难和遗憾？',
    placeholder: '写下来，不需要给它一个答案。',
  },
  {
    id: 'q4',
    question: '今年与哪些人留下了珍贵的回忆？',
    placeholder: '朋友、家人、老师，或某个只见过一面的人。',
  },
  {
    id: 'q5',
    question: '今年去过哪些地方，尝试了哪些新鲜事物？',
    placeholder: '一座城市、一家小店、第一次做的事。',
  },
  {
    id: 'q6',
    question: '今年的你发生了怎样的变化？',
    placeholder: '也许说不清，先把想到的词写下来。',
  },
  {
    id: 'q7',
    question: '如果用三个关键词概括2026年，你会选择什么？',
    placeholder: '三个词就好，比如：慢、勇敢、重新开始。',
  },
  {
    id: 'q8',
    question: '对2027年的自己有什么期待？',
    placeholder: '想对一年后的自己说什么？',
  },
];

export const TONE_OPTIONS: Option<Tone>[] = [
  { id: 'warm', label: '温暖治愈', description: '温和、有陪伴感，像一位了解你的朋友。' },
  { id: 'plain', label: '真诚朴素', description: '不修饰、不拔高，保留你原本的语气。' },
  { id: 'humorous', label: '幽默轻松', description: '可以自嘲和吐槽，但不消解真实的感受。' },
  { id: 'literary', label: '文艺抒情', description: '在意节奏与意象，但不堆砌辞藻。' },
  { id: 'concise', label: '简洁纪实', description: '句子短一些，把事说清楚。' },
];

export const STRUCTURE_OPTIONS: Option<Structure>[] = [
  { id: 'chronological', label: '按时间顺序', description: '跟着月份走，让记忆自然流动。' },
  { id: 'thematic', label: '按主题分类', description: '把同类的事放在一起讲。' },
  { id: 'growth', label: '个人成长叙事', description: '围绕“我如何变化”展开。' },
  { id: 'letter', label: '写给自己的一封信', description: '用书信的口吻回望这一年。' },
];

export const LENGTH_OPTIONS: Option<ArticleLength>[] = [
  { id: 'short', label: '朋友圈短文', description: '短小精悍，适合配图分享。' },
  { id: 'medium', label: '标准年度总结', description: '适合认真读完的完整篇幅。' },
  { id: 'long', label: '长篇年度回忆录', description: '更细致地展开这一年的故事。' },
];

export const TEMPLATE_OPTIONS: Option<TemplateId>[] = [
  { id: 'journal', label: '温暖手账', description: '米白纸张、手写感标题与胶带照片。' },
  { id: 'magazine', label: '极简杂志', description: '大留白、细线与醒目的大字号。' },
  { id: 'film', label: '胶片回忆', description: '深色背板、齿孔边框与暖色文字。' },
];

export interface AlbumModuleOption {
  id: AlbumModuleId;
  label: string;
  hint: string;
}

export const ALBUM_MODULE_OPTIONS: AlbumModuleOption[] = [
  { id: 'cover', label: '封面', hint: '标题、年份与封面照片' },
  { id: 'body', label: '年度正文', hint: '开篇、正文段落与结语' },
  { id: 'timeline', label: '时间轴', hint: '记录过的年度事件' },
  { id: 'keywords', label: '年度关键词', hint: '概括这一年的几个词' },
  { id: 'data', label: '数据卡片', hint: '自己添加的年度数字' },
  { id: 'memories', label: '记忆清单', hint: '难忘、勇敢、感谢、遗憾与收获' },
  { id: 'mood', label: '情绪曲线', hint: '按月份填写的状态与备注' },
  { id: 'photos', label: '照片墙', hint: '复用已上传的照片' },
  { id: 'future', label: '未来展望', hint: '2027 愿望、寄语与给未来的信' },
];

export const DEFAULT_ALBUM_MODULE_ORDER: AlbumModuleId[] = ALBUM_MODULE_OPTIONS.map(
  (option) => option.id,
);

export const ALBUM_MODULE_LABELS: Record<AlbumModuleId, string> = Object.fromEntries(
  ALBUM_MODULE_OPTIONS.map((option) => [option.id, option.label]),
) as Record<AlbumModuleId, string>;

export const PHOTO_WALL_LAYOUT_OPTIONS: Option<PhotoWallLayout>[] = [
  { id: 'grid', label: '九宫格', description: '整齐的三列方格，快速浏览。' },
  { id: 'film', label: '胶片拼贴', description: '深色胶片边框和齿孔，像一段旧底片。' },
  { id: 'masonry', label: '瀑布流', description: '保留照片原有比例，错落排布。' },
];

export const PHOTO_WALL_LAYOUT_LABELS: Record<PhotoWallLayout, string> = Object.fromEntries(
  PHOTO_WALL_LAYOUT_OPTIONS.map((option) => [option.id, option.label]),
) as Record<PhotoWallLayout, string>;

export const MEMORY_PRESET_OPTIONS: {
  kind: Exclude<MemoryKind, 'custom'>;
  label: string;
  placeholder: string;
}[] = [
  { kind: 'unforgettable', label: '最难忘的瞬间', placeholder: '那一个画面、一句话或一个下午……' },
  { kind: 'brave', label: '最勇敢的决定', placeholder: '哪怕是很小的一步。' },
  { kind: 'grateful', label: '最感谢的人', placeholder: '想感谢谁？因为什么？' },
  { kind: 'regret', label: '最大的遗憾', placeholder: '不用给它一个答案，写下来就好。' },
  { kind: 'surprise', label: '最意外的收获', placeholder: '没想到会发生的事，或没想到会喜欢的事。' },
];

export const MOOD_SCORE_OPTIONS: { value: MoodScore; label: string }[] = [
  { value: 1, label: '很低落' },
  { value: 2, label: '有点难' },
  { value: 3, label: '平常' },
  { value: 4, label: '还不错' },
  { value: 5, label: '很舒展' },
];

export const REVISION_OPTIONS: {
  id: Exclude<SectionRevisionKind, 'custom'>;
  label: string;
  description: string;
}[] = [
  { id: 'concise', label: '精简内容', description: '删掉重复和赘余，把话缩短一点。' },
  { id: 'less_sentimental', label: '减少煽情', description: '少一点情绪渲染，保留事实和真实感受。' },
  { id: 'less_template', label: '减少模板化表达', description: '换掉套路句式和空泛总结。' },
  { id: 'coherent', label: '增强叙事连贯性', description: '让前后句和段落衔接更自然。' },
  { id: 'keep_voice', label: '保留用户原句', description: '尽量保留这一段里你写下和改过的句子，不做大幅重写。' },
];

export const STEP_LABELS: Record<Step, { full: string; short: string }> = {
  1: { full: '写下经历', short: '记录' },
  2: { full: '整理照片', short: '照片' },
  3: { full: '选择风格', short: '风格' },
  4: { full: '生成总结', short: '生成' },
  5: { full: '年报分享', short: '成册' },
};

export const TONE_LABELS: Record<Tone, string> = Object.fromEntries(
  TONE_OPTIONS.map((option) => [option.id, option.label]),
) as Record<Tone, string>;

export const STRUCTURE_LABELS: Record<Structure, string> = Object.fromEntries(
  STRUCTURE_OPTIONS.map((option) => [option.id, option.label]),
) as Record<Structure, string>;

export const LENGTH_LABELS: Record<ArticleLength, string> = Object.fromEntries(
  LENGTH_OPTIONS.map((option) => [option.id, option.label]),
) as Record<ArticleLength, string>;

export const TEMPLATE_KICKERS: Record<TemplateId, string> = {
  journal: '2026 · 年度纪念册',
  magazine: 'ANNUAL ALBUM',
  film: '2026 · FILM ALBUM',
};

export const TEMPLATE_FOOTERS: Record<TemplateId, string> = {
  journal: '2026 · 未完待续',
  magazine: '2026 — ANNUAL ALBUM',
  film: '2026 · FIN',
};

export const TEMPLATE_LABELS: Record<TemplateId, string> = Object.fromEntries(
  TEMPLATE_OPTIONS.map((option) => [option.id, option.label]),
) as Record<TemplateId, string>;

export const DEFAULT_STYLE: StyleSettings = {
  tone: 'warm',
  structure: 'chronological',
  length: 'medium',
  template: 'journal',
};

export const LIMITS = {
  maxPhotos: 12,
  maxFileBytes: 25 * 1024 * 1024,
  freeText: 5000,
  guidedAnswer: 500,
  eventDescription: 160,
  maxEvents: 20,
  caption: 80,
  dateText: 30,
  location: 30,
  title: 40,
  minChars: 20,
  maxChars: 12000,
  keyword: 20,
  maxKeywords: 6,
  dataLabel: 24,
  dataValue: 24,
  dataUnit: 10,
  maxDataCards: 10,
  customMemoryLabel: 20,
  maxCustomMemories: 5,
  memoryText: 400,
  moodNote: 120,
  maxWishes: 20,
  wishText: 80,
  futureLetter: 5000,
  revisionInstruction: 200,
} as const;

export const PHOTO_MAX_EDGE = 2048;
export const PHOTO_JPEG_QUALITY = 0.86;

export const MONTHS = Array.from({ length: 12 }, (_, index) => ({
  value: index + 1,
  label: `${index + 1} 月`,
}));

export const FREE_TEXT_PLACEHOLDER =
  '想到什么就写什么：某个下午、一次争吵、一场旅行、一句没说出口的话……\n\n不用按时间排，也不用写成文章。';

export const GENERATION_STAGES = [
  '正在读你写下的那些片段…',
  '把散落的月份慢慢排好…',
  '想着该用什么样的语气…',
  '把照片放进它们该在的位置…',
  '写下最后一段…',
];
