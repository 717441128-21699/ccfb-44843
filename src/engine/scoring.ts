// 章法评分引擎：红白白采样、九宫格分布、七项章法分数
import type {
  CellStat, Level, PlacedChar, ScoreBreakdown, SealMode,
} from '../types';
import { getGlyph } from '../data/glyphs';
import { closestOnSegment, dist } from './geometry';
import {
  buildModel, findCrossInteractions, findFrameTouches,
  findStructuralViolations,
} from './layout';
import type { SealStroke } from './glyphModel';

const GRID_N = 33; // 采样分辨率（奇数，采样点落在中线上）

interface Segment {
  ax: number; ay: number; bx: number; by: number; half: number;
}

function strokeSegments(strokes: SealStroke[]): Segment[] {
  const segs: Segment[] = [];
  for (const st of strokes) {
    for (let i = 0; i < st.points.length - 1; i++) {
      segs.push({
        ax: st.points[i].x, ay: st.points[i].y,
        bx: st.points[i + 1].x, by: st.points[i + 1].y,
        half: st.halfWidth,
      });
    }
  }
  return segs;
}

/** 点到所有笔画的最小“边到点”有符号距离（负=在笔画内） */
function minStrokeDistance(x: number, y: number, segs: Segment[]): number {
  let min = Infinity;
  for (const sg of segs) {
    const cp = closestOnSegment({ x, y }, { x: sg.ax, y: sg.ay }, { x: sg.bx, y: sg.by });
    const d = dist({ x, y }, cp) - sg.half;
    if (d < min) min = d;
  }
  return min;
}

export interface RasterResult {
  /** 每个采样点是否为红 */
  red: boolean[];
  n: number;
  /** 全局红墨占比 */
  inkRatio: number;
  /** 九宫格红墨占比，索引 0..8（先行后列） */
  cellInk: number[];
  cellStats: CellStat[];
}

const FRAME_BAND = 0.018;

/** 栅格化整方印，统计红墨分布 */
export function rasterize(layout: PlacedChar[], mode: SealMode): RasterResult {
  const model = buildModel(layout);
  const segs: Segment[] = [];
  for (const ch of model) segs.push(...strokeSegments(ch.strokes));

  const n = GRID_N;
  const red = new Array<boolean>(n * n);
  let redCount = 0;
  const step = 1 / n;

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = (c + 0.5) * step;
      const y = (r + 0.5) * step;
      const onFrame = x < FRAME_BAND || x > 1 - FRAME_BAND || y < FRAME_BAND || y > 1 - FRAME_BAND;
      const insideStroke = minStrokeDistance(x, y, segs) <= 0;
      // 朱文：笔画（含红边栏）为红；白文：红底为红，笔画处留白
      const isRed = mode === 'zhu' ? onFrame || insideStroke : !insideStroke;
      red[r * n + c] = isRed;
      if (isRed) redCount++;
    }
  }

  // 聚合到九宫格
  const cellInk = new Array<number>(9).fill(0);
  const cellN = n / 3;
  for (let cell = 0; cell < 9; cell++) {
    const cr = Math.floor(cell / 3);
    const cc = cell % 3;
    let cnt = 0;
    let total = 0;
    for (let r = Math.floor(cr * cellN); r < Math.floor((cr + 1) * cellN); r++) {
      for (let c = Math.floor(cc * cellN); c < Math.floor((cc + 1) * cellN); c++) {
        total++;
        if (red[r * n + c]) cnt++;
      }
    }
    cellInk[cell] = cnt / total;
  }

  const cellStats: CellStat[] = cellInk.map((ink, cell) => ({
    cell,
    ink,
    status: cellStatus(ink, mode),
  }));

  return { red, n, inkRatio: redCount / (n * n), cellInk, cellStats };
}

/**
 * 单格疏密判定。
 * 朱文看红墨（笔画）占比；白文红白相反，看白字笔画占比（= 1 - 红底占比），
 * 两种印式共用同一套疏密尺度。
 */
export function cellStatus(ink: number, mode: SealMode): CellStat['status'] {
  const strokeCoverage = mode === 'zhu' ? ink : 1 - ink;
  if (strokeCoverage > 0.6) return 'dense';
  if (strokeCoverage < 0.09) return 'empty';
  return 'ok';
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const decay = (diff: number, full: number, zero: number) =>
  clamp01(1 - Math.max(0, diff - full) / (zero - full));

/** 主评分入口 */
export function scoreLayout(layout: PlacedChar[], mode: SealMode, level: Level): ScoreBreakdown {
  const raster = rasterize(layout, mode);
  const interactions = findCrossInteractions(layout);
  const collisions = interactions.filter((x) => x.kind === 'collision');
  const weaves = interactions.filter((x) => x.kind === 'weave');
  const violations = findStructuralViolations(layout);
  const touches = findFrameTouches(layout);
  const glyphs = layout.map((p) => getGlyph(p.glyphId));

  // 1. 红白比例
  const targetInk = mode === 'zhu' ? 0.3 : 0.62;
  const inkScore = Math.round(100 * decay(Math.abs(raster.inkRatio - targetInk), 0.12, 0.34));

  // 2. 疏密均衡：允许有疏有密（标准差不罚），只惩罚被判为过密/过空的极端格
  const extremes = raster.cellStats.filter((c) => c.status !== 'ok').length;
  const balanceScore = Math.round(clamp01(1 - extremes * 0.22) * 100);

  // 3. 四角照顾：朱白都按“笔画覆盖”衡量，阈值共用
  const cornerCells = [0, 2, 6, 8];
  const cornerCoverage = cornerCells.map((i) =>
    mode === 'zhu' ? raster.cellInk[i] : 1 - raster.cellInk[i]);
  const [lo, hi] = [0.1, 0.62];
  const cornerParts = cornerCoverage.map((cov) => {
    if (cov < lo) return decay(lo - cov, 0, lo); // 越空越低
    if (cov > hi) return decay(cov - hi, 0, 1 - hi);
    return 1;
  });
  const cornerScore = Math.round(cornerParts.reduce((a, b) => a + b, 0) / 4 * 100);

  // 4. 边框与边距
  const overflow = layout.filter((p) =>
    p.x - p.w / 2 < -0.02 || p.x + p.w / 2 > 1.02 ||
    p.y - p.h / 2 < -0.02 || p.y + p.h / 2 > 1.02).length;
  const frameScore = Math.max(20, 100 - overflow * 30);

  // 5. 繁简配重：章法讲究“繁简有别但不悬殊”——
  // 目标面积取“按笔画数分配”与“均匀分配”的折中，鼓励差别、惩罚悬殊
  const totalArea = layout.reduce((a, p) => a + p.w * p.h, 0);
  const totalCount = glyphs.reduce((a, g0) => a + g0.strokeCount, 0);
  const weightDetails: string[] = [];
  let devSum = 0;
  layout.forEach((p, i) => {
    const g0 = glyphs[i];
    const byStroke = totalArea * (g0.strokeCount / totalCount);
    const even = totalArea / layout.length;
    const target = byStroke * 0.55 + even * 0.45;
    const actual = p.w * p.h;
    const dev = Math.abs(actual - target) / target;
    devSum += Math.max(0, dev - 0.3);
    if (dev > 0.4) {
      const dir = actual > target ? '占地偏大' : '占地偏小';
      weightDetails.push(`「${g0.char}」${g0.strokeCount}笔，${dir} ${Math.round(dev * 100)}%`);
    }
  });
  const weightScore = Math.round(clamp01(1 - devSum / layout.length / 0.8) * 100);

  // 6. 撞笔 / 穿插 / 结构
  let collScore = 100;
  collScore -= collisions.length * 35;
  collScore -= violations.length * 25;
  collScore += Math.min(20, weaves.length * 8);
  collScore = Math.max(0, Math.min(100, collScore));

  // 7. 关卡要求
  const req = level.requirement;
  const reqFails: string[] = [];
  if (req.blankCell) {
    const ink = raster.cellInk[req.blankCell.cell];
    if (req.blankCell.maxInk !== undefined && ink > req.blankCell.maxInk) {
      reqFails.push(`指定留白的九宫格红墨占比 ${(ink * 100).toFixed(0)}%，超出 ${(req.blankCell.maxInk * 100).toFixed(0)}% 的上限`);
    }
    if (req.blankCell.minInk !== undefined && ink < req.blankCell.minInk) {
      reqFails.push(`指定留白的九宫格红底仅占 ${(ink * 100).toFixed(0)}%，未达到 ${(req.blankCell.minInk * 100).toFixed(0)}%，白字笔画侵入了留白`);
    }
  }
  if (req.frameTouches && touches.length < req.frameTouches) {
    reqFails.push(`需要 ${req.frameTouches} 笔长笔顶边，当前只有 ${touches.length} 笔`);
  }
  const met = reqFails.length === 0;
  const reqScore = met ? 100 : 0;

  const weighted =
    inkScore * 0.18 + balanceScore * 0.2 + cornerScore * 0.15 +
    frameScore * 0.12 + weightScore * 0.15 + collScore * 0.2;
  const total = Math.round(weighted * (met ? 1 : 0.82));

  return {
    total,
    inkRatio: { score: inkScore, actual: raster.inkRatio, target: targetInk },
    densityBalance: { score: balanceScore, cells: raster.cellStats },
    cornerCare: { score: cornerScore, corners: cornerCoverage },
    frameMargin: { score: frameScore, touches: touches.length },
    weightFit: { score: weightScore, details: weightDetails },
    collision: {
      score: collScore,
      collisions: collisions.map((c) => ({
        aChar: c.aChar, bChar: c.bChar, aStroke: c.aStroke, bStroke: c.bStroke,
        distance: c.edgeGap, kind: 'collision' as const,
      })),
      weaves: weaves.map((c) => ({
        aChar: c.aChar, bChar: c.bChar, aStroke: c.aStroke, bStroke: c.bStroke,
        distance: c.edgeGap, kind: 'weave' as const,
      })),
    },
    requirement: {
      score: reqScore,
      met,
      detail: met ? '本关章法要求已达成' : reqFails.join('；'),
    },
  };
}

export type ScoreGrade = { label: string; tone: 'great' | 'good' | 'pass' | 'fail' };

export function gradeOf(score: number, met: boolean): ScoreGrade {
  if (!met) return { label: '章法未成', tone: 'fail' };
  if (score >= 90) return { label: '神品', tone: 'great' };
  if (score >= 78) return { label: '妙品', tone: 'good' };
  if (score >= 60) return { label: '能品', tone: 'pass' };
  return { label: '章法未成', tone: 'fail' };
}
