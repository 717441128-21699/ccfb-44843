// 可玩性探针：各关默认布局分数、要求可达性、九宫格分布
import { describe, it } from 'vitest';
import { LEVELS, defaultLayout } from '../data/levels';
import { scoreLayout } from './scoring';
import { findFrameTouches } from './layout';
import { getGlyph } from '../data/glyphs';
import type { PlacedChar } from '../types';

const clone = (l: PlacedChar[]) => l.map((p) => ({ ...p, overrides: { ...p.overrides } }));

describe('可玩性探针', () => {
  it('打印各关默认布局评分', () => {
    const lines: string[] = [];
    for (const lv of LEVELS) {
      const layout = defaultLayout(lv);
      const b = scoreLayout(layout, lv.defaultMode, lv);
      lines.push(
        `${lv.id} ${lv.name} mode=${lv.defaultMode} total=${b.total} ` +
        `ink=${(b.inkRatio.actual * 100).toFixed(1)}% balance=${b.densityBalance.score} ` +
        `corner=${b.cornerCare.score} weight=${b.weightFit.score} ` +
        `coll=${b.collision.score} reqMet=${b.requirement.met} touches=${b.frameMargin.touches}`,
      );
    }
    console.log('\n' + lines.join('\n'));
    expect(true).toBe(true);
  });

  it('顶边关：拉长各字最长笔后能满足 frameTouches 要求', () => {
    for (const lv of LEVELS.filter((l) => l.requirement.frameTouches)) {
      const layout = defaultLayout(lv);
      layout.forEach((pc, ci) => {
        const g0 = getGlyph(pc.glyphId);
        const longOne = g0.strokes.find((s) => s.long)!;
        // 两端都拉满，保证至少一端朝向边框
        layout[ci].overrides[longOne.id] = { endExtend: [120, 120] };
      });
      const touches = findFrameTouches(layout).length;
      const b = scoreLayout(layout, lv.defaultMode, lv);
      console.log(`${lv.id} 拉满长笔后 touches=${touches} reqMet=${b.requirement.met} total=${b.total}`);
      expect(b.requirement.met).toBe(true);
    }
  });

  it('留白关可达：缩字并让开右下格后满足要求', () => {
    const lv = LEVELS.find((l) => l.requirement.blankCell)!;
    const layout = defaultLayout(lv);
    for (const p of layout) {
      p.w *= 0.5; p.h *= 0.5;
      p.x = Math.max(p.w / 2, p.x - 0.12);
      p.y = Math.max(p.h / 2, p.y - 0.12);
    }
    const b = scoreLayout(layout, lv.defaultMode, lv);
    console.log(`${lv.id} 让开留白格后 reqMet=${b.requirement.met} total=${b.total} detail=${b.requirement.detail}`);
    expect(b.requirement.met).toBe(true);
  });

  it('任何关卡都存在多种及格布局（镜像 + 缩放变体）', () => {
    for (const lv of LEVELS) {
      const base = defaultLayout(lv);
      const variants: PlacedChar[][] = [base];
      const mirrored = clone(base).map((p) => ({ ...p, x: 1 - p.x }));
      const scaled = clone(base).map((p) => ({ ...p, w: p.w * 0.92, h: p.h * 1.06 }));
      variants.push(mirrored, scaled);
      const scores = variants.map((v) => scoreLayout(v, lv.defaultMode, lv).total);
      console.log(`${lv.id} 变体分数=${scores.join(', ')}`);
      // 未做任何专门优化的随机变体也要大体可玩（留白关本身需专门操作，门槛放宽）
      const floor = lv.requirement.blankCell ? 45 : 55;
      expect(scores.filter((s) => s >= floor).length).toBeGreaterThanOrEqual(2);
    }
  });
});
