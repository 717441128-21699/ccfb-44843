// 关卡数据与默认布局
import type { Level, PlacedChar } from '../types';
import { getGlyph } from './glyphs';

export const LEVELS: Level[] = [
  {
    id: 'L1',
    name: '第一课 · 疏可走马',
    glyphIds: ['shan', 'da', 'chuan', 'yi'],
    cols: 2,
    rows: 2,
    defaultMode: 'zhu',
    allowModeSwitch: false,
    requirement: {
      text: '朱文二字二画：「一」仅一笔，要给它留出呼吸的空白，又不能让印面失衡。',
    },
    hint: '笔画少的字边界小一些，让相邻的繁字占更多地方；匀匀排满反而呆板。',
  },
  {
    id: 'L2',
    name: '第二课 · 长笔顶边',
    glyphIds: ['wen', 'zhi', 'yin'],
    cols: 2,
    rows: 2,
    defaultMode: 'zhu',
    allowModeSwitch: false,
    requirement: {
      text: '朱文「文之印」：至少让一笔长笔拉长顶住边框，立住整方印的气。',
      frameTouches: 1,
    },
    hint: '在笔画页选中带「主笔」标记的长笔，拖动端点向边框延伸。',
  },
  {
    id: 'L3',
    name: '第三课 · 朱白之间',
    glyphIds: ['an', 'zhi', 'ru', 'yi'],
    cols: 2,
    rows: 2,
    defaultMode: 'zhu',
    allowModeSwitch: true,
    requirement: {
      text: '同一布局可在朱文与白文间切换，红白比例完全反过来，分数按各自标准重算。',
    },
    hint: '先按朱文排好，再切到白文看点评：过密与过空的判断会整体翻转。',
  },
  {
    id: 'L4',
    name: '第四课 · 计白当黑',
    glyphIds: ['xiao', 'xin', 'zhi', 'yin'],
    cols: 2,
    rows: 2,
    defaultMode: 'bai',
    allowModeSwitch: false,
    requirement: {
      text: '白文「小心之印」：右下角必须留出一大块空白——让该格红底连成一片（红底占比不低于 85%，无白字笔画）。',
      blankCell: { cell: 8, minInk: 0.85 },
    },
    hint: '「小」只有三笔。把它的边界收紧、字位往内收，右下角不被白字笔画占据，红底自然连成一片。',
  },
  {
    id: 'L5',
    name: '第五课 · 让就穿插',
    glyphIds: ['lin', 'shan', 'zhi', 'yin'],
    cols: 2,
    rows: 2,
    defaultMode: 'zhu',
    allowModeSwitch: true,
    requirement: {
      text: '「林」繁而「山」简：让相邻两笔互相揖让穿插（一次成功穿插加分），但撞笔要重罚。',
    },
    hint: '把「林」的撇捺向「山」的竖隙之间引，最近距离落在穿插区间内即为得笔。',
  },
  {
    id: 'L6',
    name: '第六课 · 繁简相宜',
    glyphIds: ['long', 'ma', 'jing', 'shen'],
    cols: 2,
    rows: 2,
    defaultMode: 'bai',
    allowModeSwitch: true,
    requirement: {
      text: '四字皆繁：谁的边界过大、谁被挤得失衡，九宫格会把过密的格子标红。',
    },
    hint: '繁字要写细笔、收紧中宫；拖动边界让四个字的重量与笔画数相称。',
  },
  {
    id: 'L7',
    name: '第七课 · 气贯四角',
    glyphIds: ['dong', 'lin', 'shu', 'hua'],
    cols: 2,
    rows: 2,
    defaultMode: 'zhu',
    allowModeSwitch: true,
    requirement: {
      text: '「東林書畫」：至少两次长笔顶边，四角都要被照顾到，不能有死角。',
      frameTouches: 2,
    },
    hint: '顶边笔可以落在不同方向的边框；角部九宫格红墨过少会被判为死角。',
  },
  {
    id: 'L8',
    name: '第八课 · 春风得意',
    glyphIds: ['chun', 'feng', 'de', 'yi4'],
    cols: 2,
    rows: 2,
    defaultMode: 'zhu',
    allowModeSwitch: true,
    requirement: {
      text: '综合关：疏密、边角、让就、红白，逐项过关，才算一方好章法。',
    },
    hint: '没有标准答案——几种不同的布局都可以拿高分，试着做出你自己的章法。',
  },
];

/** 阅读顺序（右上起）→ 网格位置索引，返回 [col,row] */
export function gridPosition(index: number, cols: number, _rows: number): [number, number] {
  const r = Math.floor(index / cols);
  const c = index % cols;
  // 传统印章：列自右向左，行自上而下
  return [cols - 1 - c, r];
}

/** 生成关卡的初始布局：均匀田字格 */
export function defaultLayout(level: Level): PlacedChar[] {
  const margin = 0.1; // 印边留白
  const inner = 1 - margin * 2;
  const cellW = inner / level.cols;
  const cellH = inner / level.rows;

  const counts = level.glyphIds.map((id) => getGlyph(id).strokeCount);
  const maxCount = Math.max(...counts);
  const minCount = Math.min(...counts);

  return level.glyphIds.map((glyphId, i) => {
    const [c, r] = gridPosition(i, level.cols, level.rows);
    // 初始已按繁简给一点大小差异，但留足调整空间
    const t = maxCount === minCount ? 0.5 : (counts[i] - minCount) / (maxCount - minCount);
    const fill = 0.72 + t * 0.16; // 0.72 .. 0.88 的单元格填充率
    const w = cellW * fill;
    const h = cellH * fill;
    return {
      glyphId,
      x: margin + cellW * (c + 0.5),
      y: margin + cellH * (r + 0.5),
      w,
      h,
      overrides: {},
    };
  });
}

export const getLevel = (id: string): Level => {
  const lv = LEVELS.find((l) => l.id === id);
  if (!lv) throw new Error(`未知关卡: ${id}`);
  return lv;
};
