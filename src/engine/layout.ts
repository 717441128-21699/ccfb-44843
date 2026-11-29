// 布局校验：字形结构完整性、撞笔/穿插、长笔顶边
import type { Glyph, PlacedChar } from '../types';
import { getGlyph } from '../data/glyphs';
import { polylineDistance, polylinesIntersect } from './geometry';
import { resolveGlyphStrokes, resolveSealStrokes, type SealStroke } from './glyphModel';

/** 边到边最小安全间距（印面比例）：小于此值判撞笔 */
export const MIN_GAP = 0.005;
/** 穿插区间上界：MIN_GAP .. WEAVE_GAP 之间为成功穿插 */
export const WEAVE_GAP = 0.03;
/** 顶边判定：端点距边框小于此值算顶边 */
export const FRAME_TOUCH_GAP = 0.055;

export interface CharModel {
  glyph: Glyph;
  placed: PlacedChar;
  index: number;
  strokes: SealStroke[];
}

export interface StructuralViolation {
  charIndex: number;
  strokeA: string;
  strokeB: string;
  kind: 'cross' | 'stick';
}

/** 构建整方印的笔画模型（印面坐标） */
export function buildModel(layout: PlacedChar[]): CharModel[] {
  return layout.map((pc, i) => {
    const glyph = getGlyph(pc.glyphId);
    return { glyph, placed: pc, index: i, strokes: resolveSealStrokes(glyph, pc, i) };
  });
}

/**
 * 结构完整性：弯折/伸缩后，原本不相交的笔画不得出现新的交叉或粘连。
 * 字形里本就存在的接笔（如「木」横竖交点）以基线交点集豁免。
 */
export function findStructuralViolations(layout: PlacedChar[]): StructuralViolation[] {
  const out: StructuralViolation[] = [];
  layout.forEach((pc, ci) => {
    const glyph = getGlyph(pc.glyphId);
    const base = glyph.strokes;
    const edited = resolveGlyphStrokes(glyph, pc);

    for (let i = 0; i < edited.length; i++) {
      for (let j = i + 1; j < edited.length; j++) {
        const baseIntersect = polylinesIntersect(base[i].points, base[j].points);
        if (baseIntersect) continue; // 原有接笔/交点豁免
        if (polylinesIntersect(edited[i].points, edited[j].points)) {
          out.push({ charIndex: ci, strokeA: edited[i].id, strokeB: edited[j].id, kind: 'cross' });
        }
      }
    }
  });
  return out;
}

export interface CrossInteraction {
  aChar: number;
  bChar: number;
  aStroke: string;
  bStroke: string;
  /** 中心线最近距离（印面比例） */
  centerDistance: number;
  /** 边到边净距（可为负，表示重叠） */
  edgeGap: number;
  kind: 'collision' | 'weave';
}

/** 检测相邻字之间的撞笔与穿插 */
export function findCrossInteractions(layout: PlacedChar[]): CrossInteraction[] {
  const model = buildModel(layout);
  const out: CrossInteraction[] = [];

  for (let i = 0; i < model.length; i++) {
    for (let j = i + 1; j < model.length; j++) {
      const A = model[i];
      const B = model[j];
      // 包围盒完全远离则跳过
      if (bboxGap(A.placed, B.placed) > WEAVE_GAP * 2) continue;

      for (const sa of A.strokes) {
        for (const sb of B.strokes) {
          const centerDistance = polylineDistance(sa.points, sb.points);
          const edgeGap = centerDistance - sa.halfWidth - sb.halfWidth;
          const hardCross = polylinesIntersect(sa.points, sb.points);
          if (hardCross || edgeGap < MIN_GAP) {
            out.push({
              aChar: i, bChar: j, aStroke: sa.id, bStroke: sb.id,
              centerDistance, edgeGap, kind: 'collision',
            });
          } else if (edgeGap < WEAVE_GAP) {
            out.push({
              aChar: i, bChar: j, aStroke: sa.id, bStroke: sb.id,
              centerDistance, edgeGap, kind: 'weave',
            });
          }
        }
      }
    }
  }
  return out;
}

function bboxGap(a: PlacedChar, b: PlacedChar): number {
  const ax1 = a.x - a.w / 2, ax2 = a.x + a.w / 2;
  const ay1 = a.y - a.h / 2, ay2 = a.y + a.h / 2;
  const bx1 = b.x - b.w / 2, bx2 = b.x + b.w / 2;
  const by1 = b.y - b.h / 2, by2 = b.y + b.h / 2;
  const dx = Math.max(bx1 - ax2, ax1 - bx2, 0);
  const dy = Math.max(by1 - ay2, ay1 - by2, 0);
  return Math.hypot(dx, dy);
}

export interface FrameTouch {
  charIndex: number;
  strokeId: string;
  side: 'top' | 'bottom' | 'left' | 'right';
}

/** 统计长笔顶边次数（仅基线标记 long 的笔，且端点确有外伸动作或天然近边） */
export function findFrameTouches(layout: PlacedChar[]): FrameTouch[] {
  const model = buildModel(layout);
  const out: FrameTouch[] = [];
  for (const ch of model) {
    const longIds = new Set(ch.glyph.strokes.filter((s) => s.long).map((s) => s.id));
    for (const st of ch.strokes) {
      if (!longIds.has(st.id)) continue;
      const ends = [st.points[0], st.points[st.points.length - 1]];
      for (const p of ends) {
        if (p.y < FRAME_TOUCH_GAP) out.push({ charIndex: ch.index, strokeId: st.id, side: 'top' });
        else if (p.y > 1 - FRAME_TOUCH_GAP) out.push({ charIndex: ch.index, strokeId: st.id, side: 'bottom' });
        else if (p.x < FRAME_TOUCH_GAP) out.push({ charIndex: ch.index, strokeId: st.id, side: 'left' });
        else if (p.x > 1 - FRAME_TOUCH_GAP) out.push({ charIndex: ch.index, strokeId: st.id, side: 'right' });
      }
    }
  }
  // 同一笔同一侧去重
  const seen = new Set(out.map((t) => `${t.charIndex}:${t.strokeId}:${t.side}`));
  return out.filter((t) => seen.delete(`${t.charIndex}:${t.strokeId}:${t.side}`));
}
