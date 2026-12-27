import React, { useMemo } from 'react';
import type { WeaponDefinition } from '../types/game';

interface Props {
  weapon: WeaponDefinition;
  recoilSmoothingEnabled: boolean;
  activeShotIndex?: number;
  compact?: boolean;
}

export const RecoilPatternPreview: React.FC<Props> = ({
  weapon,
  recoilSmoothingEnabled,
  activeShotIndex = -1,
  compact = false,
}) => {
  const { rawPoints, smoothPoints, width, height } = useMemo(() => {
    const w = compact ? 110 : 180;
    const h = compact ? 130 : 190;
    const originX = w / 2;
    const originY = h - 18;

    // Auto-scale cleanly if custom weapons have larger recoil patterns
    let maxAbsX = 1.5;
    let maxY = 4.0;
    let accX = 0;
    let accY = 0;
    for (const step of weapon.recoilPattern) {
      accX += step.dx;
      accY += step.dy;
      maxAbsX = Math.max(maxAbsX, Math.abs(accX));
      maxY = Math.max(maxY, Math.abs(accY));
    }

    const scaleX = Math.min(compact ? 14 : 20, (w * 0.4) / maxAbsX);
    const scaleY = Math.min(compact ? 12 : 17, (h - 32) / maxY);

    const raw: { x: number; y: number }[] = [{ x: originX, y: originY }];
    const smooth: { x: number; y: number }[] = [{ x: originX, y: originY }];

    let rx = 0;
    let ry = 0;
    let sx = 0;
    let sy = 0;
    const smoothMult = 1 - weapon.smoothingMaxReduction;

    for (const step of weapon.recoilPattern) {
      rx += step.dx;
      ry += step.dy;
      sx += step.dx * smoothMult;
      sy += step.dy * smoothMult;
      raw.push({
        x: originX + rx * scaleX,
        y: originY - ry * scaleY,
      });
      smooth.push({
        x: originX + sx * scaleX,
        y: originY - sy * scaleY,
      });
    }

    return { rawPoints: raw, smoothPoints: smooth, width: w, height: h };
  }, [weapon, compact]);

  const rawPath = rawPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const smoothPath = smoothPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <div className="flex flex-col items-center">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible rounded bg-[#0c111b]/90 border border-slate-800/80"
      >
        <line
          x1={width / 2}
          y1={8}
          x2={width / 2}
          y2={height - 8}
          stroke="#1e293b"
          strokeDasharray="3 3"
        />
        <line
          x1={10}
          y1={height - 18}
          x2={width - 10}
          y2={height - 18}
          stroke="#1e293b"
          strokeDasharray="3 3"
        />

        <path
          d={rawPath}
          fill="none"
          stroke="#f43f5e"
          strokeWidth={compact ? 1.5 : 2}
          strokeOpacity={recoilSmoothingEnabled ? 0.55 : 0.95}
        />
        {rawPoints.slice(1).map((p, idx) => (
          <circle
            key={`raw-${idx}`}
            cx={p.x}
            cy={p.y}
            r={idx === activeShotIndex ? 4 : compact ? 1.7 : 2.3}
            fill={idx === activeShotIndex ? '#fde047' : '#f43f5e'}
            fillOpacity={idx === activeShotIndex ? 1 : 0.78}
          />
        ))}

        {recoilSmoothingEnabled && (
          <>
            <path
              d={smoothPath}
              fill="none"
              stroke="#00f5d4"
              strokeWidth={compact ? 1.8 : 2.2}
            />
            {smoothPoints.slice(1).map((p, idx) => (
              <circle
                key={`sm-${idx}`}
                cx={p.x}
                cy={p.y}
                r={compact ? 1.5 : 2}
                fill="#00f5d4"
              />
            ))}
          </>
        )}

        <circle cx={width / 2} cy={height - 18} r={3} fill="#e2e8f0" />
      </svg>

      {!compact && (
        <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2 w-2 rounded-full bg-rose-500" />
            素リコイル
          </span>
          {recoilSmoothingEnabled && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-full bg-[#00f5d4]" />
              スムージング (-{Math.round(weapon.smoothingMaxReduction * 100)}%)
            </span>
          )}
        </div>
      )}
    </div>
  );
};
