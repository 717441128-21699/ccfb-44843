// 笔画调整页：选中某一笔，弯折内部点、伸缩长笔端点、调粗细
import { useRef } from 'react';
import { useGame } from '../state/game';
import { SealSurface } from '../components/SealSurface';
import { getGlyph } from '../data/glyphs';
import {
  BEND_LIMIT, EXTEND_MAX, EXTEND_MIN, WIDTH_MAX, WIDTH_MIN,
  resolveGlyphStrokes,
} from '../engine/glyphModel';
import { findCrossInteractions, findStructuralViolations } from '../engine/layout';
import type { Pt, StrokeOverride } from '../types';

type Drag = { pointerId: number; strokeId: string; pointIndex: number; isEnd: boolean } | null;

export function StrokePage() {
  const { state, dispatch, level } = useGame();
  const charIndex = state.selectedChar;
  const pc = state.layout[charIndex];
  const glyph = getGlyph(pc.glyphId);
  const edited = resolveGlyphStrokes(glyph, pc);
  const selectedId = state.selectedStroke ?? glyph.strokes[0].id;
  const zoomRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag>(null);

  const writeOverride = (strokeId: string, patch: StrokeOverride) => {
    const prev = pc.overrides[strokeId] ?? {};
    dispatch({
      type: 'setOverride',
      index: charIndex,
      strokeId,
      override: { ...prev, ...patch },
    });
  };

  const toLocal = (e: React.PointerEvent): Pt => {
    const svg = zoomRef.current!;
    const rect = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
    };
  };

  const onPointDown = (strokeId: string, pointIndex: number, isEnd: boolean) =>
    (e: React.PointerEvent<SVGCircleElement>) => {
      dispatch({ type: 'selectStroke', strokeId });
      (e.target as Element).setPointerCapture?.(e.pointerId);
      drag.current = { pointerId: e.pointerId, strokeId, pointIndex, isEnd };
    };

  const onZoomMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const local = toLocal(e);
    const base = glyph.strokes.find((s) => s.id === d.strokeId)!;
    if (d.isEnd) {
      if (!base.long) return;
      const isHead = d.pointIndex === 0;
      const neighbor = base.points[isHead ? 1 : base.points.length - 2];
      const end = base.points[d.pointIndex];
      const vx = end.x - neighbor.x;
      const vy = end.y - neighbor.y;
      const len = Math.hypot(vx, vy) || 1;
      const amount = ((local.x - end.x) * vx + (local.y - end.y) * vy) / len;
      const clamped = Math.min(EXTEND_MAX, Math.max(EXTEND_MIN, amount));
      const ext = (pc.overrides[d.strokeId]?.endExtend ?? [0, 0]) as [number, number];
      const next: [number, number] = isHead ? [clamped, ext[1]] : [ext[0], clamped];
      writeOverride(d.strokeId, { endExtend: next });
    } else {
      const basePt = base.points[d.pointIndex];
      const dx = Math.min(BEND_LIMIT, Math.max(-BEND_LIMIT, local.x - basePt.x));
      const dy = Math.min(BEND_LIMIT, Math.max(-BEND_LIMIT, local.y - basePt.y));
      const inner = { ...(pc.overrides[d.strokeId]?.innerPoints ?? {}) };
      inner[d.pointIndex] = { x: dx, y: dy };
      writeOverride(d.strokeId, { innerPoints: inner });
    }
  };

  const onZoomUp = () => { drag.current = null; };

  const selectedBase = glyph.strokes.find((s) => s.id === selectedId)!;
  const currentWidth = pc.overrides[selectedId]?.width ?? selectedBase.width;

  const violations = findStructuralViolations(state.layout).filter((v) => v.charIndex === charIndex);
  const interactions = findCrossInteractions(state.layout).filter(
    (x) => x.aChar === charIndex || x.bChar === charIndex,
  );
  const collisions = interactions.filter((x) => x.kind === 'collision');
  const weaves = interactions.filter((x) => x.kind === 'weave');

  return (
    <div>
      <div className="crumb">
        <a onClick={() => dispatch({ type: 'goto', page: 'levels' })}>关卡选择</a>
        {' / '}{level.name}
        {' / '}<a onClick={() => dispatch({ type: 'goto', page: 'layout' })}>印面布局</a>
        {' / '}笔画调整
      </div>

      <div className="workbench">
        <div className="seal-wrap">
          {/* 左：整方印缩略 */}
          <div style={{ maxWidth: 300, margin: '0 auto 18px' }}>
            <SealSurface
              layout={state.layout}
              mode={state.mode}
              selectedChar={charIndex}
              selectedStroke={selectedId}
              showMarkers
            />
          </div>

          {/* 右：单字放大编辑 */}
          <svg
            ref={zoomRef}
            viewBox="0 0 100 100"
            style={{
              background: '#fdf8ec', border: '1px solid var(--line)',
              borderRadius: 8, touchAction: 'none',
            }}
            onPointerMove={onZoomMove}
            onPointerUp={onZoomUp}
            onPointerLeave={onZoomUp}
          >
            {[25, 50, 75].map((v) => (
              <g key={v} stroke="#e0d4ba" strokeWidth={0.3}>
                <line x1={v} y1={0} x2={v} y2={100} />
                <line x1={0} y1={v} x2={100} y2={v} />
              </g>
            ))}
            {edited.map((st) => {
              const active = st.id === selectedId;
              const color = active ? '#1f6feb' : '#5a4632';
              return (
                <g key={st.id}>
                  <polyline
                    points={st.points.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill="none" stroke={color}
                    strokeWidth={st.width * 0.9}
                    strokeLinecap="round" strokeLinejoin="round"
                    opacity={active ? 1 : 0.55}
                    style={{ cursor: 'pointer' }}
                    onPointerDown={() => dispatch({ type: 'selectStroke', strokeId: st.id })}
                  />
                  {active && st.points.map((p, pi) => {
                    const isEnd = pi === 0 || pi === st.points.length - 1;
                    if (isEnd && !selectedBase.long) return null;
                    return (
                      <circle
                        key={pi}
                        cx={p.x} cy={p.y}
                        r={isEnd ? 3.4 : 2.8}
                        fill="#fff" stroke="#1f6feb" strokeWidth={0.9}
                        style={{ cursor: isEnd ? 'ns-resize' : 'move' }}
                        onPointerDown={onPointDown(st.id, pi, isEnd)}
                      />
                    );
                  })}
                </g>
              );
            })}
          </svg>
          <p style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 8, lineHeight: 1.7 }}>
            蓝点可拖：内部点弯折（位移受限，字形结构不变）；长笔端点沿笔势伸缩，可拉至顶边。
          </p>
        </div>

        <div className="side-panel">
          <h3>「{glyph.char}」字笔画</h3>
          <div className="stroke-list">
            {glyph.strokes.map((st, i) => (
              <div
                key={st.id}
                className={`stroke-row${st.id === selectedId ? ' active' : ''}`}
                onClick={() => dispatch({ type: 'selectStroke', strokeId: st.id })}
              >
                <span>第 {i + 1} 笔 · {st.role ?? '常笔'}</span>
                <span className="tag">{st.long ? '长笔可伸' : '可弯折'}</span>
              </div>
            ))}
          </div>

          <h3 style={{ marginTop: 18 }}>笔势调整</h3>
          <div className="slider-row">
            <label>
              <span>笔画粗细</span>
              <span>{currentWidth.toFixed(1)}</span>
            </label>
            <input
              type="range"
              min={WIDTH_MIN} max={WIDTH_MAX} step={0.5}
              value={currentWidth}
              onChange={(e) => writeOverride(selectedId, { width: Number(e.target.value) })}
            />
          </div>
          <div className="btn-row">
            <button
              className="ghost"
              onClick={() => dispatch({
                type: 'setOverride', index: charIndex, strokeId: selectedId, override: {},
              })}
            >恢复此笔</button>
            <button
              className="ghost"
              onClick={() => Object.keys(pc.overrides).forEach((sid) =>
                dispatch({ type: 'setOverride', index: charIndex, strokeId: sid, override: {} }))}
            >全字复原</button>
          </div>

          {violations.length > 0 && (
            <div className="bad-box">
              结构警告：{violations.length} 处笔画交叉粘连。弯折只能让笔势微曲，不能改变字的骨架，请回退相关点。
            </div>
          )}
          {collisions.length > 0 && (
            <div className="bad-box">
              撞笔 {collisions.length} 处：与邻字笔画净距小于安全间距（{(0.005 * 100).toFixed(1)}% 印面），需改走势或回字位。
            </div>
          )}
          {weaves.length > 0 && (
            <div className="ok-box">
              穿插得笔 {weaves.length} 处：净距落在让就区间内，两字揖让呼应，章法加分。
            </div>
          )}

          {level.allowModeSwitch && (
            <>
              <h3 style={{ marginTop: 18 }}>朱白切换</h3>
              <div className="mode-switch">
                <button
                  className={state.mode === 'zhu' ? 'active' : ''}
                  onClick={() => dispatch({ type: 'setMode', mode: 'zhu' })}
                >朱文</button>
                <button
                  className={state.mode === 'bai' ? 'active' : ''}
                  onClick={() => dispatch({ type: 'setMode', mode: 'bai' })}
                >白文</button>
              </div>
            </>
          )}

          <div className="btn-row" style={{ marginTop: 18 }}>
            <button onClick={() => dispatch({ type: 'goto', page: 'layout' })}>← 回布局</button>
            <button className="primary" onClick={() => dispatch({ type: 'goto', page: 'review' })}>章法点评</button>
          </div>
        </div>
      </div>
    </div>
  );
}
