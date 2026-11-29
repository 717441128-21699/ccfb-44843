// 章法点评页：九宫格红白分布、疏密标注、七项批语、朱白重算
import { useMemo } from 'react';
import { useGame } from '../state/game';
import { SealSurface } from '../components/SealSurface';
import { gradeOf, scoreLayout } from '../engine/scoring';
import { buildCritique, CELL_NAMES } from '../engine/review';

export function ReviewPage() {
  const { state, dispatch, level } = useGame();
  const breakdown = useMemo(
    () => scoreLayout(state.layout, state.mode, level),
    [state.layout, state.mode, level],
  );
  const grade = gradeOf(breakdown.total, breakdown.requirement.met);
  const critique = useMemo(
    () => buildCritique(breakdown, state.mode),
    [breakdown, state.mode],
  );

  const saveScore = () => dispatch({ type: 'recordScore', score: breakdown.total });

  return (
    <div>
      <div className="crumb">
        <a onClick={() => dispatch({ type: 'goto', page: 'levels' })}>关卡选择</a>
        {' / '}{level.name}
        {' / '}<a onClick={() => dispatch({ type: 'goto', page: 'layout' })}>印面布局</a>
        {' / '}章法点评
      </div>

      <div className="workbench">
        <div className="seal-wrap">
          <SealSurface
            layout={state.layout}
            mode={state.mode}
            highlightCells
            showMarkers
          />
          <div style={{ display: 'flex', gap: 16, marginTop: 12, fontSize: 12.5, color: 'var(--muted)', flexWrap: 'wrap' }}>
            <span><i style={{ background: 'rgba(122,18,12,0.45)', display: 'inline-block', width: 14, height: 14, borderRadius: 3 }} /> 过密之格</span>
            <span><i style={{ background: 'rgba(40,40,40,0.35)', display: 'inline-block', width: 14, height: 14, borderRadius: 3 }} /> 过空之格</span>
            <span>格内数字为该格红墨占比</span>
          </div>

          {level.allowModeSwitch && (
            <>
              <h3 style={{ marginTop: 18 }}>朱白切换（同布局按各自标准重算）</h3>
              <div className="mode-switch">
                <button
                  className={state.mode === 'zhu' ? 'active' : ''}
                  onClick={() => dispatch({ type: 'setMode', mode: 'zhu' })}
                >朱文 · 红字白底</button>
                <button
                  className={state.mode === 'bai' ? 'active' : ''}
                  onClick={() => dispatch({ type: 'setMode', mode: 'bai' })}
                >白文 · 白字红底</button>
              </div>
            </>
          )}

          <div className="btn-row" style={{ marginTop: 18 }}>
            <button onClick={() => dispatch({ type: 'goto', page: 'layout' })}>← 调字位</button>
            <button onClick={() => dispatch({ type: 'goto', page: 'strokes' })}>调笔画</button>
            <button className="primary" onClick={saveScore}>记录成绩</button>
          </div>
        </div>

        <div className="side-panel">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
            <span className="score-big">{breakdown.total}</span>
            <span className="grade">{grade.label}</span>
          </div>
          <div className="stat-line">
            <span>全印红墨占比</span>
            <strong>{(breakdown.inkRatio.actual * 100).toFixed(1)}%</strong>
          </div>
          <div className="stat-line">
            <span>长笔顶边</span><strong>{breakdown.frameMargin.touches} 处</strong>
          </div>
          <div className="stat-line">
            <span>撞笔 / 穿插</span>
            <strong>
              {breakdown.collision.collisions.length} / {breakdown.collision.weaves.length}
            </strong>
          </div>

          {!breakdown.requirement.met && (
            <div className="bad-box">{breakdown.requirement.detail}</div>
          )}

          <div style={{ marginTop: 14 }}>
            {critique.map((item) => (
              <div key={item.key} className={`rule-item ${item.tone}`}>
                <div className="head">
                  <span className="t">{item.title}</span>
                  <span className={`mini-score ${item.tone}`}>{item.score}</span>
                </div>
                <div className="lines">
                  {item.lines.map((ln, i) => <div key={i}>{ln}</div>)}
                </div>
              </div>
            ))}
          </div>

          <h3 style={{ marginTop: 18 }}>九宫格红白明细</h3>
          <div className="nine-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
            {breakdown.densityBalance.cells.map((c) => (
              <div
                key={c.cell}
                style={{
                  border: '1px solid var(--line)', borderRadius: 6, padding: '6px 4px',
                  textAlign: 'center', fontSize: 12,
                  background:
                    c.status === 'dense' ? 'rgba(176,52,43,0.18)'
                    : c.status === 'empty' ? 'rgba(80,80,80,0.12)'
                    : 'transparent',
                }}
              >
                <div style={{ color: 'var(--muted)' }}>{CELL_NAMES[c.cell]}</div>
                <strong>{(c.ink * 100).toFixed(0)}%</strong>
                <div style={{ color: c.status === 'ok' ? 'var(--ok)' : 'var(--bad)' }}>
                  {c.status === 'dense' ? '过密' : c.status === 'empty' ? '过空' : '得宜'}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
