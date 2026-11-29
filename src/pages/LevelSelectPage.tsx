// 关卡选择页
import { useGame } from '../state/game';
import { LEVELS } from '../data/levels';
import { getGlyph } from '../data/glyphs';

export function LevelSelectPage() {
  const { state, dispatch } = useGame();

  return (
    <div>
      <p style={{ color: 'var(--muted)', lineHeight: 1.9, maxWidth: 720 }}>
        刻印七分在章法，三分在刀。每一关给出一方印的几个篆字——笔画多的字要占得大，笔画少的字要留出空，
        所谓「疏可走马，密不透风」。拖动字位、拉伸边界、改笔势走向，让红白相生、四角照应，便是一方好章法。
      </p>
      <div className="cards">
        {LEVELS.map((lv) => {
          const ls = state.save.levels[lv.id];
          const chars = lv.glyphIds.map((id) => getGlyph(id).char).join('');
          return (
            <div
              key={lv.id}
              className={`level-card${ls.unlocked ? '' : ' locked'}`}
              onClick={() => ls.unlocked && dispatch({ type: 'openLevel', levelId: lv.id })}
            >
              {ls.bestScore > 0 && <span className="lv-best">最佳 {ls.bestScore}</span>}
              <div className="lv-name">{lv.name}</div>
              <div className="lv-chars">{chars}</div>
              <div className="lv-req">
                {lv.defaultMode === 'zhu' ? '朱文' : '白文'}
                {lv.allowModeSwitch ? '（可切换朱白）' : ''} · {lv.requirement.text}
              </div>
              {!ls.unlocked && <div className="lock-badge">🔒 前关达 60 分解锁</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
