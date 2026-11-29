// 字形解析：把 Glyph + 玩家覆盖量解析为最终笔画（局部坐标 0..100）
import type { Glyph, PlacedChar, Pt, Stroke, StrokeOverride } from '../types';
import { clamp, extendEndpoint } from './geometry';

/** 弯折位移的活动范围：内部点可移动 ±18，保证不出字框、结构不变 */
export const BEND_LIMIT = 18;
/**
 * 长笔伸缩范围（局部坐标）。
 * 注意：实际印面位移 = 伸缩量 × 字的包围盒尺度（约 0.3~0.4），
 * 120 局部单位约可探出 0.4 印面单位，足以从分格内部顶到边栏。
 */
export const EXTEND_MIN = -16;
export const EXTEND_MAX = 120;
/** 粗细调整范围 */
export const WIDTH_MIN = 3;
export const WIDTH_MAX = 9;

/** 解析单笔：应用弯折、伸缩、粗细覆盖 */
export function resolveStroke(stroke: Stroke, ov: StrokeOverride | undefined): Stroke {
  let points: Pt[] = stroke.points.map((p) => ({ ...p }));
  let width = stroke.width;

  if (ov) {
    if (ov.innerPoints) {
      for (const [key, delta] of Object.entries(ov.innerPoints)) {
        const idx = Number(key);
        if (idx <= 0 || idx >= points.length - 1) continue; // 端点不允许弯折
        const base = stroke.points[idx];
        points[idx] = {
          x: clamp(base.x + delta.x, 4, 96),
          y: clamp(base.y + delta.y, 4, 96),
        };
      }
    }
    if (ov.endExtend && stroke.long) {
      const [e0, e1] = ov.endExtend;
      // 长笔端点要能探出字框直抵边栏：允许覆盖整个印面（局部 -60..160），
      // 伸缩量本身已受 EXTEND_MAX 约束，字形骨架（内部点与邻笔）不受影响
      const loose = (p: Pt): Pt => ({ x: clamp(p.x, -60, 160), y: clamp(p.y, -60, 160) });
      if (e0) points[0] = loose(extendEndpoint(stroke.points, 0, e0));
      if (e1) points[points.length - 1] = loose(
        extendEndpoint(stroke.points, stroke.points.length - 1, e1),
      );
    }
    if (ov.width !== undefined) width = ov.width;
  }
  return { ...stroke, points, width };
}

/** 解析一个字的全部笔画（局部坐标） */
export function resolveGlyphStrokes(glyph: Glyph, pc: PlacedChar): Stroke[] {
  return glyph.strokes.map((s) => resolveStroke(s, pc.overrides[s.id]));
}

/** 局部坐标点 → 印面坐标点（0..1） */
export function toSealPoint(p: Pt, pc: PlacedChar): Pt {
  return {
    x: pc.x - pc.w / 2 + (p.x / 100) * pc.w,
    y: pc.y - pc.h / 2 + (p.y / 100) * pc.h,
  };
}

/** 解析一个字在印面上的全部笔画（印面坐标，宽度同样换算） */
export interface SealStroke {
  id: string;
  role?: string;
  points: Pt[];
  /** 印面坐标下的半宽 */
  halfWidth: number;
  charIndex: number;
}

export function resolveSealStrokes(
  glyph: Glyph,
  pc: PlacedChar,
  charIndex: number,
): SealStroke[] {
  const scale = Math.max(pc.w, pc.h); // 粗细按字的主尺度换算，避免压扁变形
  return resolveGlyphStrokes(glyph, pc).map((s) => ({
    id: s.id,
    role: s.role,
    points: s.points.map((p) => toSealPoint(p, pc)),
    halfWidth: (s.width / 100) * scale / 2,
    charIndex,
  }));
}
