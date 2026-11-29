// 印面布局页：拖动字位、拉伸字的边界
import { useRef, useState } from 'react';
import { useGame } from '../state/game';
import { SealSurface } from '../components/SealSurface';
import { getGlyph } from '../data/glyphs';
import { findCrossInteractions, findStructuralViolations } from '../engine/layout';

type Drag =
  | { kind: 'move'; index: number; pointerId: number }
  | { kind: 'resize'; index: number; pointerId: number }
  | null;

export function LayoutPage() {
  const { state, dispatch, currentScore, level } = useGame();
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag>(null);
  const [hint, setHint] = useState<string | null>(null);

  const toSeal = (e: React.PointerEvent) => {
    const svg = svgRef.current!;
    const rect = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width),
      y: ((e.clientY - rect.top) / rect.height),
    };
  };

  const onCharDown = (index: number, e: React.PointerEvent<SVGGElement>) => {
    dispatch({ type: 'selectChar', index });
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { kind: 'move', index, pointerId: e.pointerId };
  };

  const onHandleDown = (kind: 'move' | 'resize', e: React.PointerEvent<SVGRectElement>) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { kind, index: state.selectedChar, pointerId: e.pointerId };
  };

  const onMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const p = toSeal(e);
    if (d.kind === 'move') {
      dispatch({ type: 'moveChar', index: d.index, x: p.x, y: p.y });
    } else {
      const pc = state.layout[d.index];
      const w = Math.max(0.1, (p.x - (pc.x - pc.w / 2)));
      const h = Math.max(0.1, (p.y - (pc.y - pc.h / 2)));
      dispatch({ type: 'resizeChar', index: d.index, w, h });
    }
  };

  const onUp = () => {
    drag.current = null;
    const violations = findStructuralViolations(state.layout);
    const interactions = findCrossInteractions(state.layout);
    if (violations.length) {
      setHint(`字形结构受损：${violations.length} 处笔画交叉粘连，请回退笔画调整。`);
    } else if (interactions.some((x) => x.kind === 'collision')) {
      setHint(`撞笔 ${interactions.filter((x) => x.kind === 'collision').length} 处：两字笔画净距小于安全间距，需让位或改走势。`);
    } else if (interactions.some((x) => x.kind === 'weave')) {
      setHint(`穿插得笔 ${interactions.filter((x) => x.kind === 'weave').length} 处：揖让有情，章法加分。`);
    } else {
      setHint(null);
    }
  };

  const selectedGlyph = getGlyph(state.layout[state.selectedChar].glyphId);

  return (
    <div>
      <div className="crumb">
        <a onClick={() => dispatch({ type: 'goto', page: 'levels' })}>关卡选择</a>
        {' / '}{level.name}
      </div>
      <div className="workbench">
        <div
          className="seal-wrap"
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        >
          <SealSurface
            layout={state.layout}
            mode={state.mode}
            selectedChar={state.selectedChar}
            showGrid
            showMarkers
            svgRef={svgRef}
            onCharPointerDown={onCharDown}
            onHandlePointerDown={onHandleDown}
          />
        </div>

        <div className="side-panel">
          <h3>布置字位</h3>
          <p>拖动字身移动位置；选中字后拖动右下角蓝色手柄拉伸边界。笔画繁者占地宜大，简者宜留空。</p>

          <div className="char-list">
            {state.layout.map((pc, i) => (
              <div
                key={pc.glyphId}
                className={`char-chip${state.selectedChar === i ? ' active' : ''}`}
                onClick={() => dispatch({ type: 'selectChar', index: i })}
              >
                {getGlyph(pc.glyphId).char}
                <div className="tag" style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {getGlyph(pc.glyphId).strokeCount}笔
                </div>
              </div>
            ))}
          </div>

          {level.allowModeSwitch && (
            <>
              <h3 style={{ marginTop: 16 }}>朱白切换</h3>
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

          <div className="stat-line" style={{ marginTop: 14 }}>
            <span>当前章法分</span><strong>{currentScore}</strong>
          </div>
          <div className="stat-line">
            <span>选中</span><strong>「{selectedGlyph.char}」{selectedGlyph.strokeCount} 笔</strong>
          </div>

          {hint && (
            <div className={hint.includes('撞笔') || hint.includes('受损') ? 'bad-box' : 'ok-box'}>
              {hint}
            </div>
          )}

          <div className="btn-row" style={{ marginTop: 16 }}>
            <button onClick={() => dispatch({ type: 'goto', page: 'strokes' })}>调笔画 →</button>
            <button onClick={() => dispatch({ type: 'goto', page: 'review' })} className="primary">章法点评</button>
          </div>
          <div className="btn-row">
            <button className="ghost" onClick={() => dispatch({ type: 'reset' })}>重置本关</button>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--muted)' }}>{level.hint}</p>
        </div>
      </div>
    </div>
  );
}
