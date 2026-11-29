// 核心类型定义

/** 印面类型：朱文（阳刻，红字白底）/ 白文（阴刻，白字红底） */
export type SealMode = 'zhu' | 'bai';

/** 一个点，字符局部坐标系为 0..100 */
export interface Pt {
  x: number;
  y: number;
}

/** 笔画的可编辑覆盖量（都在字符局部坐标系 0..100 内） */
export interface StrokeOverride {
  /** 内部点（非端点）的位移覆盖；key 为点索引 */
  innerPoints?: Record<number, Pt>;
  /** 末端点（仅长笔）沿笔势方向的伸缩量，单位为局部坐标 */
  endExtend?: [number, number];
  /** 笔画粗细覆盖，单位为局部坐标，基准 5 */
  width?: number;
}

/** 篆字中的一笔：一条折线（可被弯折） */
export interface Stroke {
  id: string;
  /** 折线点列，局部坐标 0..100 */
  points: Pt[];
  /** 基准粗细（局部坐标） */
  width: number;
  /** 是否为长笔：允许端点伸缩（如竖画拉长顶边） */
  long?: boolean;
  /** 该笔在字内的结构角色，供点评文案使用 */
  role?: string;
}

/** 篆字字形数据 */
export interface Glyph {
  id: string;
  /** 汉字 */
  char: string;
  /** 笔画数（用于章法“繁简”判断） */
  strokeCount: number;
  strokes: Stroke[];
}

/** 玩家布置的一个字（印面坐标 0..1） */
export interface PlacedChar {
  glyphId: string;
  /** 包围盒中心 */
  x: number;
  y: number;
  /** 包围盒宽高（印面比例） */
  w: number;
  h: number;
  /** 笔画级编辑覆盖，key 为 stroke id */
  overrides: Record<string, StrokeOverride>;
}

/** 关卡的特殊要求 */
export interface LevelRequirement {
  /** 强制印式，不指定则允许玩家切换 */
  mode?: SealMode;
  /**
   * 至少留一块大空白（无笔画的整块）：
   * 朱文该格红墨（笔画）须 ≤ maxInk；白文该格红底须 ≥ minInk（即无白字笔画）
   */
  blankCell?: { cell: number; maxInk?: number; minInk?: number };
  /** 要求出现长笔顶边的次数 */
  frameTouches?: number;
  /** 描述 */
  text: string;
}

/** 关卡定义 */
export interface Level {
  id: string;
  name: string;
  /** 关卡给出的字（glyph id），顺序即阅读顺序（传统右上起） */
  glyphIds: string[];
  /** 建议排列行列 */
  cols: number;
  rows: number;
  /** 默认印式 */
  defaultMode: SealMode;
  /** 是否允许玩家切换朱白 */
  allowModeSwitch: boolean;
  requirement: LevelRequirement;
  /** 教学提示 */
  hint: string;
}

/** 单关存档 */
export interface LevelState {
  layout: PlacedChar[];
  mode: SealMode;
  bestScore: number;
  unlocked: boolean;
}

/** 全局存档 */
export interface SaveData {
  levels: Record<string, LevelState>;
}

/** 九宫格单格统计 */
export interface CellStat {
  cell: number;
  /** 红墨占比 0..1 */
  ink: number;
  /** 状态 */
  status: 'dense' | 'empty' | 'ok';
}

/** 撞笔/穿插检测结果 */
export interface CollisionInfo {
  aChar: number;
  bChar: number;
  aStroke: string;
  bStroke: string;
  /** 两笔中心线最近距离（印面比例） */
  distance: number;
  kind: 'collision' | 'weave';
}

/** 章法评分明细 */
export interface ScoreBreakdown {
  total: number;
  inkRatio: { score: number; actual: number; target: number };
  densityBalance: { score: number; cells: CellStat[] };
  cornerCare: { score: number; corners: number[] };
  frameMargin: { score: number; touches: number };
  weightFit: { score: number; details: string[] };
  collision: { score: number; collisions: CollisionInfo[]; weaves: CollisionInfo[] };
  requirement: { score: number; met: boolean; detail: string };
}

export type Page = 'levels' | 'layout' | 'strokes' | 'review';
