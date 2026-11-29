// 全局状态管理：页面流转、布局编辑、存档（localStorage）
import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react';
import type { LevelState, Page, PlacedChar, SaveData, SealMode, StrokeOverride } from '../types';
import { defaultLayout, getLevel, LEVELS } from '../data/levels';
import { scoreLayout } from '../engine/scoring';

const SAVE_KEY = 'zhuanfa-yinju-save-v1';

interface GameState {
  page: Page;
  levelId: string;
  layout: PlacedChar[];
  mode: SealMode;
  selectedChar: number;
  selectedStroke: string | null;
  save: SaveData;
}

type Action =
  | { type: 'goto'; page: Page }
  | { type: 'openLevel'; levelId: string }
  | { type: 'moveChar'; index: number; x: number; y: number }
  | { type: 'resizeChar'; index: number; w: number; h: number }
  | { type: 'setMode'; mode: SealMode }
  | { type: 'selectChar'; index: number }
  | { type: 'selectStroke'; strokeId: string | null }
  | { type: 'setOverride'; index: number; strokeId: string; override: StrokeOverride }
  | { type: 'reset' }
  | { type: 'recordScore'; score: number };

function freshLevelState(levelId: string): LevelState {
  const level = getLevel(levelId);
  return {
    layout: defaultLayout(level),
    mode: level.defaultMode,
    bestScore: 0,
    unlocked: levelId === LEVELS[0].id,
  };
}

function initSave(): SaveData {
  const save: SaveData = { levels: {} };
  for (const lv of LEVELS) save.levels[lv.id] = freshLevelState(lv.id);
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SaveData;
      for (const lv of LEVELS) {
        if (parsed.levels[lv.id]) {
          save.levels[lv.id] = {
            ...freshLevelState(lv.id),
            ...parsed.levels[lv.id],
            layout: parsed.levels[lv.id].layout ?? freshLevelState(lv.id).layout,
          };
        }
      }
    }
  } catch {
    /* 存档损坏则重建 */
  }
  return save;
}

const firstLevel = LEVELS[0];
const initLevel = firstLevel.id;

function init(): GameState {
  const save = initSave();
  return {
    page: 'levels',
    levelId: initLevel,
    layout: save.levels[initLevel].layout,
    mode: save.levels[initLevel].mode,
    selectedChar: 0,
    selectedStroke: null,
    save,
  };
}

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'goto':
      return { ...state, page: action.page };

    case 'openLevel': {
      const ls = state.save.levels[action.levelId];
      return {
        ...state,
        levelId: action.levelId,
        layout: ls.layout.map((p) => ({ ...p, overrides: { ...p.overrides } })),
        mode: ls.mode,
        selectedChar: 0,
        selectedStroke: null,
        page: 'layout',
      };
    }

    case 'moveChar': {
      const layout = state.layout.map((p, i) =>
        i === action.index
          ? {
              ...p,
              x: Math.min(Math.max(action.x, p.w / 2), 1 - p.w / 2),
              y: Math.min(Math.max(action.y, p.h / 2), 1 - p.h / 2),
            }
          : p,
      );
      return { ...state, layout };
    }

    case 'resizeChar': {
      const layout = state.layout.map((p, i) => {
        if (i !== action.index) return p;
        const w = Math.min(Math.max(action.w, 0.1), 0.62);
        const h = Math.min(Math.max(action.h, 0.1), 0.62);
        return {
          ...p,
          w, h,
          x: Math.min(Math.max(p.x, w / 2), 1 - w / 2),
          y: Math.min(Math.max(p.y, h / 2), 1 - h / 2),
        };
      });
      return { ...state, layout };
    }

    case 'setMode':
      return { ...state, mode: action.mode };

    case 'selectChar':
      return { ...state, selectedChar: action.index, selectedStroke: null };

    case 'selectStroke':
      return { ...state, selectedStroke: action.strokeId };

    case 'setOverride': {
      const layout = state.layout.map((p, i) => {
        if (i !== action.index) return p;
        return {
          ...p,
          overrides: { ...p.overrides, [action.strokeId]: action.override },
        };
      });
      return { ...state, layout };
    }

    case 'reset': {
      const level = getLevel(state.levelId);
      const layout = defaultLayout(level);
      return {
        ...state,
        layout,
        mode: level.defaultMode,
        selectedChar: 0,
        selectedStroke: null,
      };
    }

    case 'recordScore': {
      const ls = state.save.levels[state.levelId];
      const best = Math.max(ls.bestScore, action.score);
      const save: SaveData = {
        levels: {
          ...state.save.levels,
          [state.levelId]: { ...ls, bestScore: best, layout: state.layout, mode: state.mode },
        },
      };
      // 解锁下一关（60 分且要求达成）
      const idx = LEVELS.findIndex((l) => l.id === state.levelId);
      const next = LEVELS[idx + 1];
      if (next && action.score >= 60) {
        save.levels[next.id] = { ...save.levels[next.id], unlocked: true };
      }
      return { ...state, save };
    }

    default:
      return state;
  }
}

interface GameApi {
  state: GameState;
  dispatch: React.Dispatch<Action>;
  currentScore: number;
  level: ReturnType<typeof getLevel>;
}

const GameContext = createContext<GameApi | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, init);

  useEffect(() => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(state.save));
    } catch {
      /* 忽略写入失败 */
    }
  }, [state.save]);

  const value = useMemo<GameApi>(() => {
    const level = getLevel(state.levelId);
    const currentScore = scoreLayout(state.layout, state.mode, level).total;
    return { state, dispatch, currentScore, level };
  }, [state]);

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameApi {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame 必须在 GameProvider 内使用');
  return ctx;
}
