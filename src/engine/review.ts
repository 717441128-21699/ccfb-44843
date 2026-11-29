// 章法点评文案：把评分明细转成有篆刻味道的批语
import type { ScoreBreakdown, SealMode } from '../types';

export interface CritiqueItem {
  key: string;
  title: string;
  score: number;
  tone: 'good' | 'warn' | 'bad';
  lines: string[];
}

const tone = (score: number): CritiqueItem['tone'] =>
  score >= 80 ? 'good' : score >= 55 ? 'warn' : 'bad';

export function buildCritique(b: ScoreBreakdown, mode: SealMode): CritiqueItem[] {
  const items: CritiqueItem[] = [];

  const inkPct = (b.inkRatio.actual * 100).toFixed(0);
  const targetPct = (b.inkRatio.target * 100).toFixed(0);
  items.push({
    key: 'ink',
    title: mode === 'zhu' ? '朱文红白' : '白文红白',
    score: b.inkRatio.score,
    tone: tone(b.inkRatio.score),
    lines: [
      `当前红墨占印面 ${inkPct}%，${mode === 'zhu' ? '朱文' : '白文'}宜在 ${targetPct}% 上下。`,
      b.inkRatio.score >= 80
        ? '红白相衬，火气与静气各得其所。'
        : b.inkRatio.actual > b.inkRatio.target
          ? '红处偏盛，宜收笔、留白以透气。'
          : '红处偏薄，宜展笔、加密以立骨。',
    ],
  });

  const dense = b.densityBalance.cells.filter((c) => c.status === 'dense');
  const empty = b.densityBalance.cells.filter((c) => c.status === 'empty');
  items.push({
    key: 'balance',
    title: '九宫疏密',
    score: b.densityBalance.score,
    tone: tone(b.densityBalance.score),
    lines: [
      dense.length ? `过密之格 ${dense.length} 处（红标），密处当如「密不透风」却不可壅塞。` : '无壅塞之格。',
      empty.length ? `过空之格 ${empty.length} 处（灰标），疏处当如「疏可走马」却不可失神。` : '无失守之格。',
      b.densityBalance.score >= 80
        ? '疏密相生而不失衡，此章法之正脉。'
        : '匀则呆板，偏则失衡，须于拖动字位间再求揖让。',
    ],
  });

  items.push({
    key: 'corner',
    title: '四角照应',
    score: b.cornerCare.score,
    tone: tone(b.cornerCare.score),
    lines: [
      `四角笔画覆盖：${b.cornerCare.corners.map((v) => `${Math.round(v * 100)}%`).join('、')}。`,
      b.cornerCare.score >= 80
        ? '四角均有照应，印面气象团聚。'
        : '有角落空则气泄，可拉长笔或挪字位以救之。',
    ],
  });

  items.push({
    key: 'frame',
    title: '边栏气口',
    score: b.frameMargin.score,
    tone: tone(b.frameMargin.score),
    lines: [
      `长笔顶边 ${b.frameMargin.touches} 处。`,
      b.frameMargin.score >= 100
        ? '字与边栏距离有度，长笔顶边则气贯印外。'
        : '有字溢出印面之外，边栏一破，章法先乱。',
    ],
  });

  items.push({
    key: 'weight',
    title: '繁简配重',
    score: b.weightFit.score,
    tone: tone(b.weightFit.score),
    lines: b.weightFit.details.length
      ? [
          ...b.weightFit.details.slice(0, 4),
          '刻印七分在章法：笔画多者占地宜大，笔画少者留空宜多。',
        ]
      : ['各字大小与笔画繁简相称，繁不显挤，简不显空。'],
  });

  const coll = b.collision;
  items.push({
    key: 'collision',
    title: '让就穿插',
    score: coll.score,
    tone: tone(coll.score),
    lines: [
      coll.collisions.length
        ? `撞笔 ${coll.collisions.length} 处：两笔净距小于安全间距，须改走势或让位。`
        : '无撞笔之病。',
      coll.weaves.length
        ? `得笔穿插 ${coll.weaves.length} 处：相邻笔画揖让有情，此为「让就」佳处。`
        : '尚无穿插，可令长笔探入邻字空隙以求呼应。',
    ],
  });

  items.push({
    key: 'requirement',
    title: '本关要求',
    score: b.requirement.score,
    tone: b.requirement.met ? 'good' : 'bad',
    lines: [b.requirement.detail],
  });

  return items;
}

export const CELL_NAMES = ['左上', '中上', '右上', '左中', '正中', '右中', '左下', '中下', '右下'];
