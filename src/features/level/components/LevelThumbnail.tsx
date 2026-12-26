import { memo, useId } from "react";
import type { LevelDressing } from "@/shared/types/dressing.types";
import type { Stream } from "@/shared/types/stream.types";
import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { LevelDefinition, TerrainPiece } from "@/features/level/types/levelDefinition.types";
import { useThumbnailFrame } from "@/features/level/hooks/useThumbnailFrame";
import { GAME_PALETTE, terrainSwatch, toCssColor } from "@/shared/config/gamePalette";
import { resolveBackdropTheme } from "@/features/backdrop-themes/api/backdropThemesApi";

/** Outline width as a share of the frame width (reads as the in-game ink line at card size). */
const OUTLINE_SHARE = 1 / 110;

const css = toCssColor;

const pointList = (points: readonly Vec2[]): string => points.map((p) => `${p.x},${p.y}`).join(" ");

const TerrainShapeView = ({ piece, outline }: { piece: TerrainPiece; outline: number }) => {
  const style = {
    fill: css(terrainSwatch(piece.colorId ?? "").fill),
    stroke: css(GAME_PALETTE.ink),
    strokeWidth: outline,
    strokeLinejoin: "round" as const,
  };
  const { shape } = piece;
  if (shape.type === "rect") {
    return (
      <rect
        data-terrain=""
        x={shape.x}
        y={shape.y}
        width={shape.w}
        height={shape.h}
        rx={Math.min(10, shape.h / 3)}
        style={style}
      />
    );
  }
  if (shape.type === "circle") {
    return <circle data-terrain="" cx={shape.cx} cy={shape.cy} r={shape.r} style={style} />;
  }
  return <polygon data-terrain="" points={pointList(shape.points)} style={style} />;
};

/** What lies on the ground, faces as two eyes and a mouth. */
const DressingView = ({ dressing }: { dressing: LevelDressing }) => (
  <g data-dressing="">
    {dressing.pieces.map(({ shape, colorId, tone }, i) => {
      const style = { fill: css(terrainSwatch(colorId)[tone]) };
      if (shape.type === "circle")
        return <circle key={i} cx={shape.cx} cy={shape.cy} r={shape.r} style={style} />;
      return <polygon key={i} points={pointList(shape.points)} style={style} />;
    })}
    {dressing.faces.map(({ x, y, radius, colorId }) => (
      <g key={`${x}:${y}`} style={{ fill: css(GAME_PALETTE.ink) }}>
        {colorId && (
          <circle cx={x} cy={y} r={radius} style={{ fill: css(terrainSwatch(colorId).fill) }} />
        )}
        <circle cx={x - radius * 0.36} cy={y - radius * 0.1} r={radius * 0.16} />
        <circle cx={x + radius * 0.36} cy={y - radius * 0.1} r={radius * 0.16} />
        <ellipse cx={x} cy={y + radius * 0.4} rx={radius * 0.22} ry={radius * 0.09} />
      </g>
    ))}
  </g>
);

/** A stream as a ribbon in its colour. */
const StreamShape = ({ stream }: { stream: Stream }) => {
  const { fill, seam } = terrainSwatch(stream.colorId);
  const line = `M${pointList(stream.points)}${stream.closed ? "Z" : ""}`;
  return (
    <g data-stream="" fill="none" strokeLinejoin="round">
      <path d={line} style={{ stroke: css(seam), strokeWidth: stream.width * 1.15 }} />
      <path d={line} style={{ stroke: css(fill), strokeWidth: stream.width }} />
    </g>
  );
};

export interface LevelThumbnailProps {
  level: LevelDefinition;
  className?: string;
}

/**
 * A small picture of a level's layout, drawn from its `LevelDefinition`: the sky gradient, sun or
 * moon and far band colour of the level's backdrop theme, then every terrain piece in its swatch
 * colour with the ink outline (DESIGN_LANGUAGE § 1), framed to the level bounds. Moving parts
 * show at rest. Pure: a new `level` (a re-read file) redraws it.
 */
export const LevelThumbnail = memo(({ level, className }: LevelThumbnailProps) => {
  const skyId = `sky-${useId()}`;
  const theme = resolveBackdropTheme(level.settings.themeId);
  const frame = useThumbnailFrame(level.bounds);
  const outline = frame.w * OUTLINE_SHARE;
  const { dressing } = level;
  const drains = (level.gravitySources ?? []).filter(({ isDrain }) => isDrain);
  return (
    <svg
      viewBox={`${frame.x} ${frame.y} ${frame.w} ${frame.h}`}
      role="img"
      aria-label={`Layout of ${level.meta.title}`}
      className={className}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: css(theme.sky.top) }} />
          <stop offset="1" style={{ stopColor: css(theme.sky.bottom) }} />
        </linearGradient>
      </defs>
      <rect x={frame.x} y={frame.y} width={frame.w} height={frame.h} fill={`url(#${skyId})`} />
      {theme.discs.slice(0, 1).map((disc) => (
        <circle
          key={disc.kind}
          cx={frame.x + frame.w * disc.at.x}
          cy={frame.y + frame.h * disc.at.y}
          r={frame.w * 0.05}
          style={{ fill: css(disc.color) }}
        />
      ))}
      {theme.far && (
        <ellipse
          cx={frame.x + frame.w * 0.3}
          cy={frame.y + frame.h * 1.02}
          rx={frame.w * 0.45}
          ry={frame.h * 0.22}
          style={{ fill: css(theme.far.color) }}
        />
      )}
      {drains.map(({ x, y, radius }) => (
        <circle
          key={`${x}:${y}`}
          data-drain=""
          cx={x}
          cy={y}
          r={radius * 1.2}
          style={{
            fill: css(GAME_PALETTE.drain.hole),
            stroke: css(GAME_PALETTE.drain.rim),
            strokeWidth: radius * 0.4,
          }}
        />
      ))}
      {(level.streams ?? []).map((stream, i) => (
        <StreamShape key={i} stream={stream} />
      ))}
      {level.terrain.map((piece, i) => (
        <TerrainShapeView key={i} piece={piece} outline={outline} />
      ))}
      {dressing && <DressingView dressing={dressing} />}
    </svg>
  );
});
