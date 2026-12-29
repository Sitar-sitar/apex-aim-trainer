import React from 'react';
import type { LiveHudState, UserSettings } from '../types/game';

interface Props {
  settings: UserSettings;
  dynamicSpreadPx: number;
  hitMarker: LiveHudState['hitMarker'];
  isShotgun: boolean;
  isSniper?: boolean;
  chokeProgress: number;
  isAds: boolean;
}

export const CrosshairOverlay: React.FC<Props> = ({
  settings,
  dynamicSpreadPx,
  hitMarker,
  isShotgun,
  isSniper = false,
  chokeProgress,
  isAds,
}) => {
  const gap = settings.crosshairGap + dynamicSpreadPx;
  const len = settings.crosshairSize;
  const thick = settings.crosshairThickness;
  const color = settings.crosshairColor;

  // PK-11 Choke bracket radius
  const chokeRadius = Math.round(34 - chokeProgress * 22);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
      <div className="relative h-0 w-0">
        {/* Top line */}
        <div
          style={{
            position: 'absolute',
            left: -thick / 2,
            top: -(gap + len),
            width: thick,
            height: len,
            backgroundColor: color,
            boxShadow: '0 0 2px rgba(0,0,0,0.9)',
          }}
        />
        {/* Bottom line */}
        <div
          style={{
            position: 'absolute',
            left: -thick / 2,
            top: gap,
            width: thick,
            height: len,
            backgroundColor: color,
            boxShadow: '0 0 2px rgba(0,0,0,0.9)',
          }}
        />
        {/* Left line */}
        <div
          style={{
            position: 'absolute',
            left: -(gap + len),
            top: -thick / 2,
            width: len,
            height: thick,
            backgroundColor: color,
            boxShadow: '0 0 2px rgba(0,0,0,0.9)',
          }}
        />
        {/* Right line */}
        <div
          style={{
            position: 'absolute',
            left: gap,
            top: -thick / 2,
            width: len,
            height: thick,
            backgroundColor: color,
            boxShadow: '0 0 2px rgba(0,0,0,0.9)',
          }}
        />
        {/* Center dot */}
        {settings.crosshairDot && (
          <div
            style={{
              position: 'absolute',
              left: -Math.max(1.5, thick / 2),
              top: -Math.max(1.5, thick / 2),
              width: Math.max(3, thick),
              height: Math.max(3, thick),
              borderRadius: '9999px',
              backgroundColor: color,
              boxShadow: '0 0 3px rgba(0,0,0,0.95)',
            }}
          />
        )}

        {/* PK-11 / Triple Take Precision Choke indicator ring */}
        {isShotgun && (
          <div
            style={{
              position: 'absolute',
              left: -chokeRadius,
              top: -chokeRadius,
              width: chokeRadius * 2,
              height: chokeRadius * 2,
              borderRadius: '9999px',
              border: `1.5px solid ${
                isAds && chokeProgress > 0.15 ? '#c084fc' : 'rgba(226,232,240,0.45)'
              }`,
              transition: 'width 50ms linear, height 50ms linear, left 50ms linear, top 50ms linear',
            }}
          />
        )}

        {/* Sniper ADS tactical stadia reticle */}
        {isSniper && isAds && (
          <svg
            width={280}
            height={280}
            viewBox="-140 -140 280 280"
            style={{
              position: 'absolute',
              left: -140,
              top: -140,
            }}
          >
            <circle
              cx="0"
              cy="0"
              r="116"
              fill="none"
              stroke="rgba(148,163,184,0.35)"
              strokeWidth="1.2"
            />
            <line x1="-116" y1="0" x2="-22" y2="0" stroke="rgba(148,163,184,0.5)" strokeWidth="1" />
            <line x1="22" y1="0" x2="116" y2="0" stroke="rgba(148,163,184,0.5)" strokeWidth="1" />
            <line x1="0" y1="22" x2="0" y2="116" stroke="rgba(148,163,184,0.5)" strokeWidth="1" />
            <line x1="-8" y1="40" x2="8" y2="40" stroke="rgba(0,245,212,0.65)" strokeWidth="1.2" />
            <line x1="-6" y1="64" x2="6" y2="64" stroke="rgba(0,245,212,0.55)" strokeWidth="1.1" />
            <line x1="-4" y1="88" x2="4" y2="88" stroke="rgba(0,245,212,0.45)" strokeWidth="1" />
          </svg>
        )}

        {/* Hitmarker X */}
        {hitMarker && (
          <svg
            key={hitMarker.id}
            width={34}
            height={34}
            viewBox="0 0 34 34"
            className="animate-hit-pulse"
            style={{
              position: 'absolute',
              left: -17,
              top: -17,
            }}
          >
            <g
              stroke={hitMarker.color}
              strokeWidth={hitMarker.kind === 'kill' || hitMarker.kind === 'head' ? 2.6 : 2}
              strokeLinecap="round"
            >
              <line x1="6" y1="6" x2="12" y2="12" />
              <line x1="28" y1="6" x2="22" y2="12" />
              <line x1="6" y1="28" x2="12" y2="22" />
              <line x1="28" y1="28" x2="22" y2="22" />
            </g>
          </svg>
        )}
      </div>
    </div>
  );
};
