// 印面 SVG 渲染：边栏、篆字笔画、选中态、撞笔/穿插标记、九宫格叠层
import { useMemo } from 'react';
import type { PlacedChar, SealMode } from '../types';
import { getGlyph } from '../data/glyphs';
import { resolveSealStrokes, type SealStroke } from '../engine/glyphModel';
import { findCrossInteractions } from '../engine/layout';
import { rasterize } from '../engine/scoring';

const VIEW = 1000;

export function pointsAttr(pts: { x: number; y: number }[]): string {
  return pts.map((p) => `${(p.x * VIEW).toFixed(1)},${(p.y * VIEW).toFixed(1)}`).join(' ');
}

interface Props {
  layout: PlacedChar[];
  mode: SealMode;
  selectedChar?: number;
  selectedStroke?: string | null;
  showGrid?: boolean;
  showMarkers?: boolean;
  highlightCells?: boolean;
  onCharPointerDown?: (index: number, e: React.PointerEvent<SVGGElement>) => void;
  onHandlePointerDown?: (kind: 'move' | 'resize', e: React.PointerEvent<SVGRectElement>) => void;
  onStrokePointerDown?: (charIndex: number, strokeId: string, e: React.PointerEvent<SVGGElement>) => void;
  svgRef?: React.Ref<SVGSVGElement>;
}

export function SealSurface({
  layout, mode, selectedChar = -1, selectedStroke = null,
  showGrid = false, showMarkers = false, highlightCells = false,
  onCharPointerDown, onHandlePointerDown, onStrokePointerDown, svgRef,
}: Props) {
  const allStrokes = useMemo(
    () => layout.map((pc, i) => ({ pc, i, glyph: getGlyph(pc.glyphId), strokes: resolveSealStrokes(getGlyph(pc.glyphId), pc, i) })),
    [layout],
  );

  const interactions = useMemo(
    () => (showMarkers ? findCrossInteractions(layout) : []),
    [showMarkers, layout],
  );
  const collisionKeys = new Set(
    interactions.filter((x) => x.kind === 'collision').map((x) => `${x.aChar}:${x.aStroke}|${x.bChar}:${x.bStroke}`),
  );
  const weaveKeys = new Set(
    interactions.filter((x) => x.kind === 'weave').map((x) => `${x.aChar}:${x.aStroke}|${x.bChar}:${x.bStroke}`),
  );

  const raster = useMemo(
    () => (highlightCells ? rasterize(layout, mode) : null),
    [highlightCells, layout, mode],
  );

  const red = mode === 'zhu' ? '#b0342b' : '#f6efe2';
  const bg = mode === 'zhu' ? '#f6efe2' : '#b0342b';

  const strokeColor = (ci: number, st: SealStroke) => {
    if (selectedChar === ci && selectedStroke === st.id) return '#1f6feb';
    const key1 = `${ci}:${st.id}`;
    for (const k of collisionKeys) {
      if (k.includes(key1)) return '#7a120c';
    }
    for (const k of weaveKeys) {
      if (k.includes(key1)) return '#a87d3a';
    }
    return red;
  };

  return (
    <svg ref={svgRef} viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label="印面">
      {/* 底 */}
      <rect x={0} y={0} width={VIEW} height={VIEW} fill={bg} />

      {/* 九宫格疏密叠层 */}
      {raster && raster.cellStats.map((c) => {
        const col = c.cell % 3;
        const row = Math.floor(c.cell / 3);
        const v = VIEW / 3;
        const fill =
          c.status === 'dense' ? 'rgba(122,18,12,0.28)'
          : c.status === 'empty' ? 'rgba(40,40,40,0.22)'
          : 'transparent';
        return (
          <g key={c.cell}>
            <rect x={col * v} y={row * v} width={v} height={v} fill={fill} pointerEvents="none" />
            <text
              x={col * v + 10} y={row * v + 30}
              fontSize={26} fill={mode === 'zhu' ? '#8f271f' : '#f3ead8'} opacity={0.85}
              pointerEvents="none"
            >
              {(c.ink * 100).toFixed(0)}%
            </text>
          </g>
        );
      })}
      {showGrid && Array.from({ length: 4 }).map((_, i) => (
        <g key={i} pointerEvents="none" stroke={mode === 'zhu' ? '#b0342b' : '#f6efe2'} opacity={0.35}>
          <line x1={(VIEW / 3) * i} y1={0} x2={(VIEW / 3) * i} y2={VIEW} strokeWidth={1.5} strokeDasharray="6 8" />
          <line x1={0} y1={(VIEW / 3) * i} x2={VIEW} y2={(VIEW / 3) * i} strokeWidth={1.5} strokeDasharray="6 8" />
        </g>
      ))}

      {/* 边栏 */}
      <rect
        x={VIEW * 0.006} y={VIEW * 0.006}
        width={VIEW * 0.988} height={VIEW * 0.988}
        fill="none" stroke={red} strokeWidth={VIEW * 0.016}
      />

      {/* 字符包围盒与拖动手柄 */}
      {allStrokes.map(({ pc, i }) => {
        const x = (pc.x - pc.w / 2) * VIEW;
        const y = (pc.y - pc.h / 2) * VIEW;
        const w = pc.w * VIEW;
        const h = pc.h * VIEW;
        const active = selectedChar === i;
        return (
          <g key={`box-${i}`}>
            {active && (
              <rect
                x={x - 6} y={y - 6} width={w + 12} height={h + 12}
                fill="none" stroke="#1f6feb" strokeWidth={2.5} strokeDasharray="10 7" rx={6}
                pointerEvents="none"
              />
            )}
            {active && onCharPointerDown && (
              <rect
                x={x} y={y} width={w} height={h}
                fill="transparent"
                style={{ cursor: 'move' }}
                onPointerDown={(e) => onCharPointerDown(i, e)}
              />
            )}
            {active && onHandlePointerDown && (
              <rect
                x={x + w - 14} y={y + h - 14} width={28} height={28}
                fill="#1f6feb" rx={4} style={{ cursor: 'nwse-resize' }}
                onPointerDown={(e) => onHandlePointerDown('resize', e)}
              />
            )}
          </g>
        );
      })}

      {/* 笔画 */}
      {allStrokes.map(({ pc, i, glyph, strokes }) => (
        <g key={`glyph-${i}-${pc.glyphId}`}>
          {strokes.map((st) => {
            const color = strokeColor(i, st);
            const widthPx = st.halfWidth * 2 * VIEW;
            const interactive = selectedChar === i && !!onStrokePointerDown;
            return (
              <g key={st.id}>
                {/* 透明粗线扩大点击热区 */}
                {interactive && (
                  <polyline
                    points={pointsAttr(st.points)}
                    fill="none" stroke="transparent" strokeWidth={Math.max(widthPx + 16, 26)}
                    strokeLinecap="round" strokeLinejoin="round"
                    style={{ cursor: 'pointer' }}
                    onPointerDown={(e) => onStrokePointerDown(i, st.id, e)}
                  />
                )}
                <polyline
                  points={pointsAttr(st.points)}
                  fill="none" stroke={color}
                  strokeWidth={widthPx}
                  strokeLinecap="round" strokeLinejoin="round"
                  pointerEvents={interactive ? 'none' : 'auto'}
                />
                {selectedChar === i && selectedStroke === st.id && st.points.map((p, pi) => (
                  <circle
                    key={pi}
                    cx={p.x * VIEW} cy={p.y * VIEW}
                    r={pi === 0 || pi === st.points.length - 1 ? 9 : 7}
                    fill="#fff" stroke="#1f6feb" strokeWidth={2.5}
                    pointerEvents="none"
                  />
                ))}
              </g>
            );
          })}
          {/* 未选中时整字可拖 */}
          {onCharPointerDown && selectedChar !== i && (
            <rect
              x={(pc.x - pc.w / 2) * VIEW} y={(pc.y - pc.h / 2) * VIEW}
              width={pc.w * VIEW} height={pc.h * VIEW}
              fill="transparent" style={{ cursor: 'move' }}
              onPointerDown={(e) => onCharPointerDown(i, e)}
            />
          )}
          {/* 字序角标 */}
          <text
            x={(pc.x - pc.w / 2) * VIEW + 8}
            y={(pc.y - pc.h / 2) * VIEW + 28}
            fontSize={22} fill={mode === 'zhu' ? '#b0342b' : '#f6efe2'} opacity={0.75}
            pointerEvents="none"
          >
            {glyph.char}
          </text>
        </g>
      ))}
    </svg>
  );
}
