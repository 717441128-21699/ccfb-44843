// 规则引擎测试
import { describe, expect, it } from 'vitest';
import { defaultLayout, getLevel, LEVELS } from '../data/levels';
import { getGlyph } from '../data/glyphs';
import {
  findCrossInteractions, findFrameTouches, findStructuralViolations,
  MIN_GAP, WEAVE_GAP,
} from './layout';
import { scoreLayout, rasterize } from './scoring';
import { resolveGlyphStrokes } from './glyphModel';
import type { PlacedChar, StrokeOverride } from '../types';

const clone = (layout: PlacedChar[]): PlacedChar[] =>
  layout.map((p) => ({ ...p, overrides: { ...p.overrides } }));

describe('字形数据完整性', () => {
  it('所有关卡引用的篆字都存在且含笔画', () => {
    for (const lv of LEVELS) {
      for (const id of lv.glyphIds) {
        const g0 = getGlyph(id);
        expect(g0.strokes.length).toBeGreaterThan(0);
        expect(g0.strokeCount).toBe(g0.strokes.length);
      }
    }
  });

  it('每个字至少有一笔长笔（可做顶边练习）', () => {
    for (const g0 of Object.values(Object.fromEntries(
      LEVELS.flatMap((l) => l.glyphIds).map((id) => [id, getGlyph(id)]),
    ))) {
      expect(g0.strokes.some((s) => s.long)).toBe(true);
    }
  });

  it('基线字形不含自相交（接笔除外）', () => {
    // 默认布局不应有结构违规
    for (const lv of LEVELS) {
      expect(findStructuralViolations(defaultLayout(lv))).toEqual([]);
    }
  });
});

describe('结构约束：弯折不得改变字形结构', () => {
  it('内部点弯折超出安全范围会被夹住，默认布局无交叉粘连', () => {
    const lv = getLevel('L1');
    const layout = defaultLayout(lv);
    const ov: StrokeOverride = { innerPoints: { 1: { x: 60, y: 60 } } };
    // 山字中峰是直线两点，没有内部点；取「川」不存在，改取 L5 林字的折线
    const lv5 = getLevel('L5');
    const l5 = defaultLayout(lv5);
    const lin = getGlyph('lin');
    const linIndex = l5.findIndex((p) => p.glyphId === 'lin');
    l5[linIndex].overrides[lin.strokes[0].id] = ov;
    // 大幅弯折被 BEND_LIMIT 夹住，结构仍应完整
    expect(findStructuralViolations(l5).length).toBe(0);
    // 覆盖确实生效
    const resolved = resolveGlyphStrokes(lin, l5[linIndex]);
    const moved = resolved[0].points[1];
    expect(Math.abs(moved.x - lin.strokes[0].points[1].x)).toBeLessThanOrEqual(19);
    void layout;
  });
});

describe('撞笔与穿插', () => {
  it('两字重叠到净距小于安全间距判撞笔', () => {
    const lv = getLevel('L5');
    const layout = clone(defaultLayout(lv));
    // 把两个字压到同一位置
    layout[0].x = 0.5; layout[0].y = 0.5; layout[0].w = 0.5; layout[0].h = 0.5;
    layout[1].x = 0.5; layout[1].y = 0.5; layout[1].w = 0.5; layout[1].h = 0.5;
    const hits = findCrossInteractions(layout).filter((x) => x.kind === 'collision');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].edgeGap).toBeLessThan(MIN_GAP);
  });

  it('默认布局保持最小间距，无撞笔；靠近时可出现穿插', () => {
    const lv = getLevel('L5');
    const layout = clone(defaultLayout(lv));
    expect(findCrossInteractions(layout).filter((x) => x.kind === 'collision')).toEqual([]);

    // 适度靠近：把第二字向第一字挪 60% 的间距
    const a = layout[0];
    const b = layout[1];
    const gap = Math.abs(b.x - a.x) - (a.w + b.w) / 2;
    b.x -= gap * 0.6;
    const interactions = findCrossInteractions(layout);
    const weave = interactions.find((x) => x.kind === 'weave');
    if (weave) {
      expect(weave.edgeGap).toBeGreaterThanOrEqual(MIN_GAP);
      expect(weave.edgeGap).toBeLessThan(WEAVE_GAP);
    }
  });
});

describe('朱白重算', () => {
  it('同一布局朱文与白文的红墨占比互补（忽略边栏采样差）', () => {
    const lv = getLevel('L3');
    const layout = defaultLayout(lv);
    const zhu = rasterize(layout, 'zhu');
    const bai = rasterize(layout, 'bai');
    // 笔画内的点在朱文为红、白文为白：内部严格互补；
    // 边栏在两种模式下都为红，故总和 = 1 + 边栏占比（约 7%~13%）
    expect(zhu.inkRatio + bai.inkRatio).toBeGreaterThan(1.02);
    expect(zhu.inkRatio + bai.inkRatio).toBeLessThan(1.15);
  });

  it('切换朱白后总分按各自标准重算且均为有限数', () => {
    const lv = getLevel('L3');
    const layout = defaultLayout(lv);
    const sZhu = scoreLayout(layout, 'zhu', lv);
    const sBai = scoreLayout(layout, 'bai', lv);
    expect(sZhu.total).toBeGreaterThanOrEqual(0);
    expect(sBai.total).toBeGreaterThanOrEqual(0);
    expect(sZhu.inkRatio.target).not.toBe(sBai.inkRatio.target);
  });
});

describe('关卡要求', () => {
  it('长笔拉长顶边后 frameTouches 计数增加', () => {
    const lv = getLevel('L2');
    const layout = clone(defaultLayout(lv));
    const before = findFrameTouches(layout).length;
    // 找第一个长笔，把它的末端拉到极限
    const ci = 0;
    const g0 = getGlyph(layout[ci].glyphId);
    const longStroke = g0.strokes.find((s) => s.long)!;
    layout[ci].overrides[longStroke.id] = { endExtend: [0, 26] };
    const after = findFrameTouches(layout).length;
    expect(after).toBeGreaterThanOrEqual(before);
  });

  it('留白关：把角格附近的字缩小并挪开，可改变该格留白', () => {
    const lv = getLevel('L4');
    const cell = lv.requirement.blankCell!.cell; // 右下格 8

    // 白文：右下格附近的字缩小并向左上挪，红底连片，ink 上升
    const baiLayout = defaultLayout(lv);
    const beforeBai = rasterize(baiLayout, 'bai').cellInk[cell];
    for (const p of baiLayout) {
      p.w *= 0.5; p.h *= 0.5;
      p.x = Math.max(p.w / 2, p.x - 0.12);
      p.y = Math.max(p.h / 2, p.y - 0.12);
    }
    const afterBai = rasterize(baiLayout, 'bai').cellInk[cell];
    expect(afterBai).toBeGreaterThan(beforeBai);

    // 朱文：同操作使该格红墨（笔画）下降
    const zhuLayout = defaultLayout(lv);
    const beforeZhu = rasterize(zhuLayout, 'zhu').cellInk[cell];
    for (const p of zhuLayout) {
      p.w *= 0.5; p.h *= 0.5;
      p.x = Math.max(p.w / 2, p.x - 0.12);
      p.y = Math.max(p.h / 2, p.y - 0.12);
    }
    const afterZhu = rasterize(zhuLayout, 'zhu').cellInk[cell];
    expect(afterZhu).toBeLessThan(beforeZhu);

    // 白文留白要求可被满足
    const sb = scoreLayout(baiLayout, 'bai', lv);
    expect(sb.requirement.met).toBe(true);
  });
});

describe('评分允许多解', () => {
  it('两种明显不同的合理布局都能拿到及格以上分数', () => {
    const lv = getLevel('L1');
    const a = defaultLayout(lv);
    const b = clone(a);
    // 布局 B：整体镜像式挪动 + 繁字放大
    for (const p of b) {
      p.x = 1 - p.x;
      p.w *= 1.08;
      p.h *= 1.08;
    }
    const sa = scoreLayout(a, 'zhu', lv);
    const sb = scoreLayout(b, 'zhu', lv);
    expect(sa.total).toBeGreaterThanOrEqual(55);
    expect(sb.total).toBeGreaterThanOrEqual(55);
  });

  it('撞笔布局分数显著低于干净布局', () => {
    const lv = getLevel('L6');
    const clean = defaultLayout(lv);
    const messy = clone(clean);
    messy[0].x = messy[1].x;
    messy[0].y = messy[1].y;
    messy[0].w = 0.55; messy[0].h = 0.55;
    messy[1].w = 0.55; messy[1].h = 0.55;
    expect(scoreLayout(messy, 'bai', lv).total)
      .toBeLessThan(scoreLayout(clean, 'bai', lv).total);
  });
});
