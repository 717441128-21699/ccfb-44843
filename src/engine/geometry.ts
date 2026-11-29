// 几何工具：点、线段距离、折线处理
import type { Pt } from '../types';

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

export const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
export const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
export const scale = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });

export const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

/** 点到线段最近点 */
export function closestOnSegment(p: Pt, a: Pt, b: Pt): Pt {
  const ab = sub(b, a);
  const len2 = ab.x * ab.x + ab.y * ab.y;
  if (len2 === 0) return a;
  const t = clamp(((p.x - a.x) * ab.x + (p.y - a.y) * ab.y) / len2, 0, 1);
  return add(a, scale(ab, t));
}

/** 两线段最近距离（含端点） */
export function segmentDistance(a1: Pt, a2: Pt, b1: Pt, b2: Pt): number {
  // 端点到另一线段的四个距离即可覆盖折线线段对的最近距离
  return Math.min(
    dist(closestOnSegment(a1, b1, b2), a1),
    dist(closestOnSegment(a2, b1, b2), a2),
    dist(closestOnSegment(b1, a1, a2), b1),
    dist(closestOnSegment(b2, a1, a2), b2),
  );
}

/** 两折线之间的最近距离（逐线段对） */
export function polylineDistance(polyA: Pt[], polyB: Pt[]): number {
  let min = Infinity;
  for (let i = 0; i < polyA.length - 1; i++) {
    for (let j = 0; j < polyB.length - 1; j++) {
      const d = segmentDistance(polyA[i], polyA[i + 1], polyB[j], polyB[j + 1]);
      if (d < min) min = d;
    }
  }
  return min;
}

/** 两折线是否相交（线段求交，含共线重叠） */
function segmentsIntersect(a1: Pt, a2: Pt, b1: Pt, b2: Pt): boolean {
  const cross = (o: Pt, p: Pt, q: Pt) =>
    (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
      ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  // 共线/端点相接
  const onSeg = (p: Pt, a: Pt, b: Pt) =>
    Math.abs(cross(a, b, p)) < 1e-9 &&
    p.x >= Math.min(a.x, b.x) - 1e-9 && p.x <= Math.max(a.x, b.x) + 1e-9 &&
    p.y >= Math.min(a.y, b.y) - 1e-9 && p.y <= Math.max(a.y, b.y) + 1e-9;
  return onSeg(a1, b1, b2) || onSeg(a2, b1, b2) ||
         onSeg(b1, a1, a2) || onSeg(b2, a1, a2);
}

export function polylinesIntersect(polyA: Pt[], polyB: Pt[]): boolean {
  for (let i = 0; i < polyA.length - 1; i++) {
    for (let j = 0; j < polyB.length - 1; j++) {
      if (segmentsIntersect(polyA[i], polyA[i + 1], polyB[j], polyB[j + 1])) return true;
    }
  }
  return false;
}

/** 折线总长度 */
export function polylineLength(poly: Pt[]): number {
  let len = 0;
  for (let i = 0; i < poly.length - 1; i++) len += dist(poly[i], poly[i + 1]);
  return len;
}

/** 沿笔势方向伸缩末端点：返回新端点 */
export function extendEndpoint(poly: Pt[], endIndex: number, amount: number): Pt {
  const end = poly[endIndex];
  const neighbor = poly[endIndex === 0 ? 1 : poly.length - 2];
  const dir = sub(end, neighbor);
  const len = Math.hypot(dir.x, dir.y) || 1;
  return { x: end.x + (dir.x / len) * amount, y: end.y + (dir.y / len) * amount };
}
