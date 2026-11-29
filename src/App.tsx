import { GameProvider, useGame } from './state/game';
import { LevelSelectPage } from './pages/LevelSelectPage';
import { LayoutPage } from './pages/LayoutPage';
import { StrokePage } from './pages/StrokePage';
import { ReviewPage } from './pages/ReviewPage';

function Shell() {
  const { state } = useGame();
  return (
    <div className="app">
      <header className="app-header">
        <h1>章法印局</h1>
        <span className="sub">篆刻章法解谜 · 疏可走马，密不透风</span>
      </header>
      {state.page === 'levels' && <LevelSelectPage />}
      {state.page === 'layout' && <LayoutPage />}
      {state.page === 'strokes' && <StrokePage />}
      {state.page === 'review' && <ReviewPage />}
    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <Shell />
    </GameProvider>
  );
}
