import type { Snapshot } from '../lib/sharing';

export const demo: Snapshot = {
  title: '慢一点，看风景',
  keywords: ['散步', '晚霞', '远行'],
  cover: '/images/landing-field.jpg',
  opening: '今年，我开始不那么着急地赶路。在学校门口，在操场边，在一列开往家的火车上，我捡到了几个想留得久一点的瞬间。',
  sections: [
    { heading: '春天，绕一点路', body: '三月，学校门口的梧桐冒出了新叶。\n\n我和小满约好每周散一次步。我们绕过最近的路，专挑有树荫的那条。走到路灯亮起来，才想起今天还没拍照。', images: ['/images/landing-street.jpg'] },
    { heading: '等一场完整的晚霞', body: '六月的期末周，我把复习计划排得满满当当。\n\n有一天，我提前合上了书。操场的看台上还有一排空位，正好够我们坐下来，等天色从橘子红慢慢变成蓝紫。', images: ['/images/landing-desk.jpg'] },
    { heading: '第一次独自远行', body: '十一月，我订了一张靠窗的车票。第一次一个人去那么远的地方，行李里塞着相机和一本没读完的小说。\n\n书没翻几页。窗外一座座山往后退，我忙着看，舍不得低头。', images: ['/images/landing-window.jpg'] },
  ],
  closing: '最后想留下的，都是那些没有排进计划里的时间。',
  futureMessage: '下次出发，记得还选靠窗的位置。也记得把每周留给散步的那一个小时，留给自己。',
};

export const demoEvents = [
  { month: 3, description: '和小满约好每周散步' },
  { month: 6, description: '在操场等到天黑' },
  { month: 6, description: '在台灯下准备期末考' },
  { month: 11, description: '第一次一个人坐火车远行' },
];
