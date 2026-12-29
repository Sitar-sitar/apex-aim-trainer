import React, { useEffect, useRef, useState } from 'react';
import {
  Eraser,
  Flag,
  Home,
  Keyboard,
  Lock,
  Maximize2,
  MousePointerClick,
  RotateCcw,
  Shield,
  Sliders,
  Wrench,
  Zap,
} from 'lucide-react';
import { formatCompactKey, formatKeyCode } from '../data/keybinds';
import { ARMOR_LIST, ARMOR_TIERS, MODES } from '../data/modes';
import {
  WEAPON_ARCHETYPE_META,
  WEAPON_ARCHETYPE_ORDER,
  getWeaponOrFallback,
} from '../data/weapons';
import { AimEngine } from '../engine/aimEngine';
import type {
  AimAssistConfig,
  ArmorTier,
  DummyFireMode,
  LiveHudState,
  ModeId,
  SessionResult,
  UserSettings,
  WeaponArchetype,
  WeaponDefinition,
  WeaponId,
} from '../types/game';
import { CrosshairOverlay } from './CrosshairOverlay';
import { RecoilPatternPreview } from './RecoilPatternPreview';

interface Props {
  modeId: ModeId;
  weapons: WeaponDefinition[];
  initialWeaponId: WeaponId;
  armorTier: ArmorTier;
  dummyFireMode: DummyFireMode;
  aimAssist: AimAssistConfig;
  aimAssistVisible: boolean;
  settings: UserSettings;
  onChangeArmor: (tier: ArmorTier) => void;
  onChangeDummyFireMode: (mode: DummyFireMode) => void;
  onChangeAimAssist: (next: AimAssistConfig) => void;
  onOpenAimAssistAdmin: () => void;
  onChangeWeapon: (weaponId: WeaponId) => void;
  onOpenSettings: () => void;
  onOpenKeybinds: () => void;
  onOpenWeaponEditor: () => void;
  onSessionComplete: (result: SessionResult) => void;
  onExitToLobby: () => void;
}

const INITIAL_HUD: LiveHudState = {
  timeRemaining: 60,
  elapsedSec: 0,
  score: 0,
  ammo: 27,
  magSize: 27,
  isReloading: false,
  reloadProgress: 0,
  isHeatWeapon: false,
  heatLevel: 0,
  isOverheated: false,
  isAds: false,
  isCrouching: false,
  movementState: 'stand',
  moveSpeedMps: 0,
  activeKeys: {
    w: false,
    a: false,
    s: false,
    d: false,
    crouch: false,
    jump: false,
    tapStrafe: false,
  },
  nemesisCharge: 0,
  weaponId: 'r99_smg',
  accuracy: 0,
  headshotRate: 0,
  kills: 0,
  oneClips: 0,
  dps: 0,
  fps: 60,
  smoothingFactor: 0,
  yawSpeedDegPerSec: 0,
  recoilShotIndex: 0,
  chokeProgress: 0,
  dynamicSpreadPx: 0,
  isPointerLocked: false,
  bannerMessage: null,
  bannerTone: 'info',
  hitMarker: null,
  damagePopups: [],
  superglide: {
    isMantling: false,
    mantleProgress: 0,
    inWindow: false,
    attempts: 0,
    successes: 0,
    streak: 0,
    bestStreak: 0,
    lastStatus: 'none',
    lastDeltaMs: null,
    feedbackTimer: 0,
  },
  wallBounces: 0,
  wallClimbStamina: 1,
  playerCombat: {
    enabled: false,
    fireMode: 'normal',
    shield: 100,
    maxShield: 100,
    health: 100,
    maxHealth: 100,
    deaths: 0,
    damageTaken: 0,
    isRegenerating: false,
    isKnocked: false,
    damageFlash: 0,
    damageFlashKind: 'shield',
    damageIndicator: null,
  },
  aimAssist: {
    enabled: false,
    strength: 0.3,
    locked: false,
  },
};

export const TrainingArena: React.FC<Props> = ({
  modeId,
  weapons,
  initialWeaponId,
  armorTier,
  dummyFireMode,
  aimAssist,
  aimAssistVisible,
  settings,
  onChangeArmor,
  onChangeDummyFireMode,
  onChangeAimAssist,
  onOpenAimAssistAdmin,
  onChangeWeapon,
  onOpenSettings,
  onOpenKeybinds,
  onOpenWeaponEditor,
  onSessionComplete,
  onExitToLobby,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AimEngine | null>(null);
  const initialWeapon = getWeaponOrFallback(weapons, initialWeaponId);

  const [hud, setHud] = useState<LiveHudState>({
    ...INITIAL_HUD,
    weaponId: initialWeapon.id,
    ammo: initialWeapon.magSize,
    magSize: initialWeapon.magSize,
    isHeatWeapon: initialWeapon.id === 'lstar_lmg',
    timeRemaining: MODES[modeId].durationSec,
    playerCombat: {
      ...INITIAL_HUD.playerCombat,
      enabled: dummyFireMode !== 'off',
      fireMode: dummyFireMode,
    },
    aimAssist: {
      enabled: aimAssist.enabled,
      strength: aimAssist.strength,
      locked: false,
    },
  });
  const [isLocked, setIsLocked] = useState(false);
  const [pauseWeaponFilter, setPauseWeaponFilter] = useState<
    'all' | WeaponArchetype
  >('all');

  const mode = MODES[modeId];
  const activeWeapon = getWeaponOrFallback(weapons, hud.weaponId);
  const armorCfg = ARMOR_TIERS[armorTier];
  const kb = settings.keybinds;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new AimEngine(
      el,
      modeId,
      weapons,
      initialWeaponId,
      armorTier,
      dummyFireMode,
      aimAssist,
      settings,
      {
        onHudUpdate: (state) => setHud(state),
        onSessionComplete: (result) => onSessionComplete(result),
        onPointerLockChange: (locked) => setIsLocked(locked),
        onWeaponChange: (wid) => onChangeWeapon(wid),
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeId]);

  useEffect(() => {
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  useEffect(() => {
    engineRef.current?.setWeapons(weapons);
  }, [weapons]);

  useEffect(() => {
    engineRef.current?.setArmorTier(armorTier);
  }, [armorTier]);

  useEffect(() => {
    engineRef.current?.setDummyFireMode(dummyFireMode);
  }, [dummyFireMode]);

  useEffect(() => {
    engineRef.current?.setAimAssist(aimAssist);
  }, [aimAssist]);

  const handleLockClick = () => {
    engineRef.current?.requestLock();
  };

  const handleFullscreenAndStart = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        const nav = navigator as Navigator & {
          keyboard?: { lock?: (keys?: string[]) => Promise<void> };
        };
        const lockKeys = Array.from(
          new Set(
            Object.values(kb).filter(
              (c) =>
                c !== 'None' &&
                !c.startsWith('Mouse') &&
                !c.startsWith('Wheel')
            )
          )
        );
        nav.keyboard?.lock?.(lockKeys).catch(() => {});
      }
    } catch {
      // Ignore fullscreen denials
    }
    engineRef.current?.requestLock();
  };

  const handleReset = () => {
    engineRef.current?.resetSession();
    engineRef.current?.requestLock();
  };

  const handleWeaponSelect = (wid: WeaponId) => {
    engineRef.current?.setWeapon(wid);
    onChangeWeapon(wid);
  };

  const smoothingPct = Math.round(hud.smoothingFactor * 100);
  const isSmoothingLit =
    settings.recoilEnabled &&
    settings.recoilSmoothingEnabled &&
    hud.smoothingFactor >= 0.35;

  const stateBadgeColor =
    hud.movementState === 'superglide'
      ? 'border-amber-300 bg-gradient-to-r from-amber-500/30 to-[#00f5d4]/30 text-amber-100 shadow-[0_0_14px_rgba(251,191,36,0.45)]'
      : hud.movementState === 'wallbounce'
        ? 'border-fuchsia-300 bg-gradient-to-r from-purple-500/35 to-[#00f5d4]/25 text-fuchsia-100 shadow-[0_0_14px_rgba(217,70,239,0.45)]'
        : hud.movementState === 'wallclimb'
          ? 'border-cyan-300 bg-gradient-to-r from-cyan-500/30 to-sky-500/25 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.4)]'
          : hud.movementState === 'wallcling'
            ? 'border-purple-400/90 bg-purple-500/25 text-purple-200'
            : hud.movementState === 'mantle'
              ? 'border-sky-400/80 bg-sky-500/25 text-sky-200'
              : hud.movementState === 'lurch'
                ? 'border-[#00f5d4] bg-[#00f5d4]/25 text-[#00f5d4] shadow-[0_0_12px_rgba(0,245,212,0.35)]'
                : hud.movementState === 'slide'
                  ? 'border-cyan-400/70 bg-cyan-500/20 text-cyan-200'
                  : hud.movementState === 'crouch'
                    ? 'border-amber-400/70 bg-amber-500/20 text-amber-200'
                    : hud.movementState === 'air'
                      ? 'border-purple-400/70 bg-purple-500/20 text-purple-200'
                      : 'border-slate-700 bg-slate-900/80 text-slate-400';

  const stateLabel =
    hud.movementState === 'superglide'
      ? 'SUPERGLIDE'
      : hud.movementState === 'wallbounce'
        ? 'WALL BOUNCE'
        : hud.movementState === 'wallclimb'
          ? 'WALL CLIMB'
          : hud.movementState === 'wallcling'
            ? 'WALL CLING'
            : hud.movementState === 'mantle'
              ? 'MANTLE'
              : hud.movementState === 'lurch'
                ? 'TAP STRAFE'
                : hud.movementState;

  const sg = hud.superglide;
  const sgSuccessRate =
    sg.attempts > 0 ? Math.round((sg.successes / sg.attempts) * 100) : 0;
  const sgDeltaLabel =
    sg.lastDeltaMs !== null
      ? `${sg.lastDeltaMs >= 0 ? `+${sg.lastDeltaMs}` : sg.lastDeltaMs}ms`
      : '';
  const sgFeedback = (() => {
    switch (sg.lastStatus) {
      case 'perfect':
        return {
          text: `PERFECT SUPERGLIDE (${sgDeltaLabel})`,
          cls: 'border-[#00f5d4] bg-[#00f5d4]/20 text-[#00f5d4]',
        };
      case 'good':
        return {
          text: `SUPERGLIDE (${sgDeltaLabel})`,
          cls: 'border-amber-400 bg-amber-500/20 text-amber-200',
        };
      case 'early':
        return {
          text: '早すぎ！登り切りで同時押し',
          cls: 'border-rose-400/70 bg-rose-500/20 text-rose-200',
        };
      case 'late':
        return {
          text: '遅すぎ！登り終わりの瞬間',
          cls: 'border-rose-400/70 bg-rose-500/20 text-rose-200',
        };
      case 'crouch_late':
        return {
          text: `しゃがみ遅れ (${sgDeltaLabel} / 30ms以内)`,
          cls: 'border-orange-400/70 bg-orange-500/20 text-orange-200',
        };
      case 'crouch_early':
        return {
          text: `しゃがみ早すぎ (${sgDeltaLabel}) — Jumpが先！`,
          cls: 'border-orange-400/70 bg-orange-500/20 text-orange-200',
        };
      case 'jump_only':
        return {
          text: 'しゃがみ未入力 (Jumpのみ)',
          cls: 'border-slate-500 bg-slate-800/90 text-slate-200',
        };
      case 'crouch_only':
        return {
          text: 'ジャンプ未入力 (Crouchのみ)',
          cls: 'border-slate-500 bg-slate-800/90 text-slate-200',
        };
      default:
        return null;
    }
  })();

  return (
    <div
      ref={containerRef}
      className="relative h-screen w-screen overflow-hidden bg-[#0b0f17] select-none"
    >
      <div ref={mountRef} className="h-full w-full" />

      {isLocked && (
        <CrosshairOverlay
          settings={settings}
          dynamicSpreadPx={hud.dynamicSpreadPx}
          hitMarker={hud.hitMarker}
          isShotgun={activeWeapon.hasChoke}
          isSniper={activeWeapon.archetype === 'sniper'}
          chokeProgress={hud.chokeProgress}
          isAds={hud.isAds}
        />
      )}

      {/* Full-screen Incoming Damage Vignette */}
      {isLocked &&
        hud.playerCombat.enabled &&
        hud.playerCombat.damageFlash > 0 && (
          <div
            className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-75"
            style={{
              opacity: hud.playerCombat.damageFlash,
              boxShadow:
                hud.playerCombat.damageFlashKind === 'crack'
                  ? 'inset 0 0 110px 28px rgba(34,211,238,0.55), inset 0 0 170px 44px rgba(168,85,247,0.45)'
                  : hud.playerCombat.damageFlashKind === 'shield'
                    ? 'inset 0 0 95px 20px rgba(168,85,247,0.42)'
                    : 'inset 0 0 120px 30px rgba(244,63,94,0.58)',
            }}
          />
        )}

      {/* Directional Damage Indicator Arc around Crosshair */}
      {isLocked &&
        hud.playerCombat.enabled &&
        hud.playerCombat.damageIndicator && (
          <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
            <svg
              viewBox="0 0 120 120"
              className="h-36 w-36"
              style={{
                opacity: hud.playerCombat.damageIndicator.alpha,
                transform: `rotate(${hud.playerCombat.damageIndicator.angleDeg}deg)`,
              }}
            >
              <path
                d="M 38 14 A 50 50 0 0 1 82 14"
                fill="none"
                stroke={
                  hud.playerCombat.damageIndicator.isShield
                    ? '#c084fc'
                    : '#f43f5e'
                }
                strokeWidth="5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        )}

      {isLocked && settings.showDamageNumbers && (
        <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
          {hud.damagePopups.map((p) => (
            <div
              key={`${p.id}-${p.value}`}
              className="animate-dmg-float absolute font-mono-num font-extrabold drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]"
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                color: p.color,
                fontSize: p.isHeadshot ? '22px' : '17px',
              }}
            >
              {p.value}
              {p.shieldCrack && (
                <span className="ml-1 text-[11px] font-bold uppercase text-rose-400">
                  CRACK
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Top HUD */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex items-start justify-between px-5 pt-4">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2 rounded-md border border-slate-700/70 bg-[#0b0f18]/80 px-3 py-1.5 backdrop-blur-sm">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: mode.accent }}
            />
            <span className="font-display text-xs font-bold tracking-wider text-white">
              {mode.shortName}
            </span>
            <span className="text-slate-600">|</span>
            <span
              className="text-[11px] font-semibold"
              style={{ color: armorCfg.colorHex }}
            >
              {armorCfg.label}
            </span>
            {hud.playerCombat.enabled && (
              <>
                <span className="text-slate-600">|</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-display text-[10px] font-bold uppercase tracking-wider ${
                    hud.playerCombat.fireMode === 'hard'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                  }`}
                >
                  反撃: {hud.playerCombat.fireMode === 'hard' ? 'HARD' : 'NORMAL'}
                </span>
              </>
            )}
            {aimAssistVisible && hud.aimAssist.enabled && (
              <>
                <span className="text-slate-600">|</span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold uppercase tracking-wider transition-colors ${
                    hud.aimAssist.locked
                      ? 'border border-[#00f5d4] bg-[#00f5d4]/25 text-[#00f5d4] shadow-[0_0_8px_rgba(0,245,212,0.45)]'
                      : 'border border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                  }`}
                >
                  AA {hud.aimAssist.strength.toFixed(2)}
                  {hud.aimAssist.locked ? ' LOCK' : ''}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 px-1 font-mono-num text-[11px] text-slate-400">
            <span>{hud.fps} FPS</span>
            <span>·</span>
            <span>SENS {settings.apexSens}</span>
            <span>·</span>
            <span>FOV {settings.fov}</span>
          </div>
          {modeId === 'movement_gym' && (
            <div className="mt-1 rounded-md border border-amber-400/40 bg-[#0b0f18]/85 px-3 py-1.5 backdrop-blur-sm text-[11px] font-mono-num">
              <div className="flex items-center justify-between gap-3 text-amber-300 font-bold">
                <span>SG 成功</span>
                <span>
                  {sg.successes} / {sg.attempts} ({sgSuccessRate}%)
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-3 text-[10px] text-slate-300">
                <span>STREAK {sg.streak}</span>
                <span className="text-slate-400">BEST {sg.bestStreak}</span>
              </div>
              <div className="mt-1 pt-1 border-t border-slate-800 flex items-center justify-between gap-3 text-[10px] text-fuchsia-300 font-bold">
                <span>WALL BOUNCE</span>
                <span>{hud.wallBounces}</span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-5 rounded-lg border border-slate-700/70 bg-[#0b0f18]/85 px-6 py-2 backdrop-blur-sm">
          <div className="text-center">
            <div className="text-[10px] uppercase tracking-widest text-slate-400">
              {mode.durationSec > 0 ? 'TIME' : 'ELAPSED'}
            </div>
            <div
              className={`font-mono-num text-2xl font-bold ${
                mode.durationSec > 0 && hud.timeRemaining <= 10
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              {mode.durationSec > 0
                ? hud.timeRemaining.toFixed(1)
                : `${Math.floor(hud.elapsedSec)}s`}
            </div>
          </div>

          <div className="h-8 w-px bg-slate-800" />

          <div className="text-center">
            <div className="text-[10px] uppercase tracking-widest text-slate-400">
              SCORE
            </div>
            <div className="font-mono-num text-2xl font-bold text-rose-400">
              {hud.score.toLocaleString()}
            </div>
          </div>

          <div className="h-8 w-px bg-slate-800" />

          <div className="text-center">
            <div className="text-[10px] uppercase tracking-widest text-slate-400">
              ACC
            </div>
            <div className="font-mono-num text-2xl font-bold text-[#00f5d4]">
              {hud.accuracy.toFixed(0)}%
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-md border border-slate-700/70 bg-[#0b0f18]/80 px-4 py-1.5 backdrop-blur-sm text-right">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              KILLS
            </div>
            <div className="font-mono-num text-lg font-bold text-white">
              {hud.kills}
              {hud.oneClips > 0 && (
                <span className="ml-1 text-[11px] font-semibold text-emerald-400">
                  ({hud.oneClips} 1-CLIP)
                </span>
              )}
            </div>
          </div>
          <div className="h-7 w-px bg-slate-800" />
          <div>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              DPS
            </div>
            <div className="font-mono-num text-lg font-bold text-amber-300">
              {hud.dps.toFixed(0)}
            </div>
          </div>
        </div>
      </div>

      {isLocked && hud.bannerMessage && (
        <div className="pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2">
          <div
            className={`rounded-md border px-4 py-1 font-display text-xs font-bold tracking-widest uppercase shadow-lg ${
              hud.bannerTone === 'oneclip'
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                : hud.bannerTone === 'crack'
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-200'
                  : hud.bannerTone === 'kill'
                    ? 'border-rose-400/60 bg-rose-500/20 text-rose-200'
                    : 'border-slate-600 bg-slate-900/80 text-slate-200'
            }`}
          >
            {hud.bannerMessage}
          </div>
        </div>
      )}

      {/* Bottom-Left: Player Evo Shield / HP & Recoil Smoothing Telemetry */}
      {(hud.playerCombat.enabled || settings.showRecoilGraph) && (
        <div className="pointer-events-none fixed bottom-5 left-5 z-20 flex flex-col items-start gap-2">
          {hud.playerCombat.enabled && (
            <div className="w-56 rounded-lg border border-slate-700/80 bg-[#0b0f18]/88 px-3 py-2.5 backdrop-blur-sm">
              <div className="flex items-center justify-between text-[10px] font-bold tracking-wider">
                <span className="flex items-center gap-1.5 text-purple-300">
                  <Shield className="h-3.5 w-3.5 text-purple-400" />
                  <span>SHIELD / HP</span>
                  {hud.playerCombat.isRegenerating && (
                    <span className="rounded bg-emerald-500/20 px-1 py-0.2 text-[9px] text-emerald-300 border border-emerald-400/40">
                      REGEN
                    </span>
                  )}
                  {hud.playerCombat.isKnocked && (
                    <span className="rounded bg-rose-500/25 px-1 py-0.2 text-[9px] text-rose-300 animate-pulse">
                      KNOCKED
                    </span>
                  )}
                </span>
                <span className="font-mono-num text-slate-200">
                  {hud.playerCombat.shield} / {hud.playerCombat.health}
                  {hud.playerCombat.deaths > 0 && (
                    <span className="ml-1.5 text-[9px] text-rose-300">
                      DOWN {hud.playerCombat.deaths}
                    </span>
                  )}
                </span>
              </div>

              {/* 4-segment Purple Evo Shield */}
              <div className="mt-1.5 grid grid-cols-4 gap-1">
                {[0, 1, 2, 3].map((seg) => {
                  const segFill = Math.max(
                    0,
                    Math.min(1, (hud.playerCombat.shield - seg * 25) / 25)
                  );
                  return (
                    <div
                      key={seg}
                      className="h-2 overflow-hidden rounded-[2px] bg-slate-800"
                    >
                      <div
                        className="h-full bg-purple-400 transition-all duration-75"
                        style={{ width: `${Math.round(segFill * 100)}%` }}
                      />
                    </div>
                  );
                })}
              </div>

              {/* White Player Health Bar */}
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-[2px] bg-slate-800">
                <div
                  className={`h-full transition-all duration-75 ${
                    hud.playerCombat.health <= 30
                      ? 'bg-rose-400'
                      : 'bg-slate-100'
                  }`}
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(
                        100,
                        (hud.playerCombat.health /
                          hud.playerCombat.maxHealth) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {settings.showRecoilGraph && (
            <div className="flex items-end gap-3">
              <div className="rounded-lg border border-slate-700/75 bg-[#0b0f18]/85 p-3 backdrop-blur-sm w-56">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1 font-display font-semibold tracking-wider text-slate-200">
                    <Zap
                      className={`h-3.5 w-3.5 ${
                        isSmoothingLit ? 'text-[#00f5d4]' : 'text-slate-500'
                      }`}
                    />
                    RECOIL SMOOTHING
                  </span>
                  <span
                    className={`font-mono-num font-bold ${
                      isSmoothingLit ? 'text-[#00f5d4]' : 'text-slate-400'
                    }`}
                  >
                    {settings.recoilEnabled && settings.recoilSmoothingEnabled
                      ? `${smoothingPct}%`
                      : 'OFF'}
                  </span>
                </div>

                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full transition-all duration-75"
                    style={{
                      width: `${
                        settings.recoilEnabled &&
                        settings.recoilSmoothingEnabled
                          ? smoothingPct
                          : 0
                      }%`,
                      backgroundColor: isSmoothingLit ? '#00f5d4' : '#38bdf8',
                    }}
                  />
                </div>

                <div className="mt-1.5 flex items-center justify-between font-mono-num text-[10px] text-slate-400">
                  <span>YAW {hud.yawSpeedDegPerSec.toFixed(1)}°/s</span>
                  <span>
                    {isSmoothingLit
                      ? 'BEAM ACTIVE'
                      : `閾値 ${activeWeapon.smoothingMinDegPerSec}°/s`}
                  </span>
                </div>
              </div>

              <div className="hidden lg:block rounded-lg border border-slate-700/75 bg-[#0b0f18]/85 p-2 backdrop-blur-sm">
                <RecoilPatternPreview
                  weapon={activeWeapon}
                  recoilSmoothingEnabled={
                    settings.recoilEnabled && settings.recoilSmoothingEnabled
                  }
                  activeShotIndex={hud.recoilShotIndex - 1}
                  compact
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom-Center: Superglide Timing Gauge, Feedback Pill & Dynamic Keybind HUD */}
      <div className="pointer-events-none fixed bottom-5 left-1/2 z-20 -translate-x-1/2 flex flex-col items-center gap-2">
        {isLocked && sg.feedbackTimer > 0 && sgFeedback && (
          <div
            className={`rounded-md border px-3 py-1 font-display text-[11px] font-bold tracking-wider shadow-lg backdrop-blur-sm whitespace-nowrap ${sgFeedback.cls}`}
          >
            {sgFeedback.text}
          </div>
        )}

        {isLocked && (sg.isMantling || sg.inWindow) && (
          <div className="w-60 rounded-md border border-slate-700/80 bg-[#0b0f18]/90 px-3 py-1.5 backdrop-blur-sm shadow-lg">
            <div className="flex items-center justify-between text-[10px] font-bold tracking-wider mb-1">
              <span className={sg.inWindow ? 'text-[#00f5d4] animate-pulse' : 'text-sky-300'}>
                {sg.inWindow ? 'JUMP + CROUCH NOW!' : 'MANTLE...'}
              </span>
              <span className="font-mono-num text-slate-300">
                {Math.round(sg.mantleProgress * 100)}%
              </span>
            </div>
            <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
              {/* Highlighted GLIDE ZONE (89% - 100%) */}
              <div
                className="absolute top-0 bottom-0 right-0 bg-gradient-to-r from-[#00f5d4]/50 to-amber-400/70 border-l border-[#00f5d4]"
                style={{ width: '11%' }}
              />
              {/* Current mantle progress fill */}
              <div
                className={`absolute top-0 bottom-0 left-0 ${
                  sg.inWindow
                    ? 'bg-gradient-to-r from-[#00f5d4] to-amber-300'
                    : 'bg-sky-400'
                }`}
                style={{ width: `${Math.round(sg.mantleProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        {isLocked && hud.movementState === 'wallclimb' && (
          <div className="w-60 rounded-md border border-cyan-400/50 bg-[#0b0f18]/90 px-3 py-1.5 backdrop-blur-sm shadow-lg">
            <div className="flex items-center justify-between text-[10px] font-bold tracking-wider mb-1">
              <span className="text-cyan-300">WALL CLIMB</span>
              <span className="font-mono-num text-slate-300">
                {Math.round(hud.wallClimbStamina * 100)}%
              </span>
            </div>
            <div className="relative h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`absolute top-0 bottom-0 left-0 transition-all duration-75 ${
                  hud.wallClimbStamina > 0.45
                    ? 'bg-gradient-to-r from-cyan-400 to-[#00f5d4]'
                    : hud.wallClimbStamina > 0.2
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                }`}
                style={{ width: `${Math.round(hud.wallClimbStamina * 100)}%` }}
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[9px] font-mono-num text-slate-400">
              <span>{formatCompactKey(kb.moveForward)} 登攀</span>
              <span>{formatKeyCode(kb.jump)} 壁キック</span>
            </div>
          </div>
        )}

        <div className="hidden sm:flex items-center gap-3 rounded-lg border border-slate-700/70 bg-[#0b0f18]/80 px-3.5 py-2 backdrop-blur-sm">
        <div className="flex flex-col items-center gap-1 font-mono-num text-[10px] font-bold">
          <div className="flex items-center gap-1">
            <div
              className={`flex h-5 min-w-[22px] px-1 items-center justify-center rounded border ${
                hud.activeKeys.w
                  ? 'border-[#00f5d4] bg-[#00f5d4]/25 text-[#00f5d4]'
                  : 'border-slate-700 bg-slate-900/90 text-slate-500'
              }`}
            >
              {formatCompactKey(kb.moveForward)}
            </div>
            {kb.tapStrafe !== 'None' && (
              <div
                className={`flex h-5 min-w-[24px] px-1 items-center justify-center rounded border ${
                  hud.activeKeys.tapStrafe
                    ? 'border-[#00f5d4] bg-[#00f5d4]/30 text-[#00f5d4]'
                    : 'border-slate-700/80 bg-slate-900/80 text-slate-500'
                }`}
              >
                {formatCompactKey(kb.tapStrafe)}
              </div>
            )}
          </div>
          <div className="flex gap-1">
            {(
              [
                { k: 'a', code: kb.moveLeft },
                { k: 's', code: kb.moveBackward },
                { k: 'd', code: kb.moveRight },
              ] as const
            ).map(({ k, code }) => (
              <div
                key={k}
                className={`flex h-5 min-w-[22px] px-1 items-center justify-center rounded border ${
                  hud.activeKeys[k]
                    ? 'border-[#00f5d4] bg-[#00f5d4]/25 text-[#00f5d4]'
                    : 'border-slate-700 bg-slate-900/90 text-slate-500'
                }`}
              >
                {formatCompactKey(code)}
              </div>
            ))}
          </div>
        </div>

        <div className="h-9 w-px bg-slate-800" />

        <div className="flex flex-col gap-1 min-w-[94px]">
          <span
            className={`rounded border px-2 py-0.5 text-center font-display text-[10px] font-bold uppercase tracking-wider ${stateBadgeColor}`}
          >
            {stateLabel}
          </span>
          <span className="text-center font-mono-num text-[10px] text-slate-300">
            {hud.moveSpeedMps.toFixed(1)} m/s
          </span>
        </div>
        </div>
      </div>

      {/* Bottom-Right: Weapon, Nemesis Charge & Ammo */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-20 flex flex-col items-end gap-2">
        {activeWeapon.hasRampUp && (
          <div className="w-56 rounded-md border border-lime-400/50 bg-[#0b0f18]/90 px-3 py-1.5">
            <div className="flex justify-between text-[10px] font-bold tracking-wider text-lime-300">
              <span>
                {activeWeapon.burstCount > 1 ? 'ENERGY CHARGE' : 'SPIN-UP'}
              </span>
              <span className="font-mono-num">
                {Math.round(hud.nemesisCharge * 100)}%
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-lime-400 transition-all duration-75"
                style={{ width: `${hud.nemesisCharge * 100}%` }}
              />
            </div>
          </div>
        )}

        {hud.isHeatWeapon && (
          <div
            className={`w-56 rounded-md border bg-[#0b0f18]/90 px-3 py-1.5 backdrop-blur-sm ${
              hud.isOverheated
                ? 'border-rose-500/80 shadow-[0_0_12px_rgba(244,63,94,0.35)]'
                : hud.heatLevel >= 0.8
                  ? 'border-orange-400/75'
                  : hud.heatLevel >= 0.55
                    ? 'border-amber-400/60'
                    : 'border-cyan-400/45'
            }`}
          >
            <div
              className={`flex justify-between text-[10px] font-bold tracking-wider ${
                hud.isOverheated
                  ? 'text-rose-300 animate-pulse'
                  : hud.heatLevel >= 0.8
                    ? 'text-orange-300'
                    : hud.heatLevel >= 0.55
                      ? 'text-amber-300'
                      : 'text-cyan-300'
              }`}
            >
              <span>
                {hud.isOverheated
                  ? 'OVERHEATED · レンズ交換中'
                  : hud.heatLevel >= 0.8
                    ? 'HEAT · 過熱注意'
                    : 'THERMAL HEAT'}
              </span>
              <span className="font-mono-num">
                {Math.round(hud.heatLevel * 100)}%
              </span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full transition-all duration-75 ${
                  hud.isOverheated
                    ? 'bg-gradient-to-r from-orange-500 to-rose-500 animate-pulse'
                    : hud.heatLevel >= 0.8
                      ? 'bg-gradient-to-r from-amber-400 to-rose-500'
                      : hud.heatLevel >= 0.55
                        ? 'bg-amber-400'
                        : 'bg-gradient-to-r from-cyan-400 to-sky-400'
                }`}
                style={{ width: `${Math.round(hud.heatLevel * 100)}%` }}
              />
            </div>
          </div>
        )}

        {hud.isReloading && !hud.isHeatWeapon && (
          <div className="w-56 rounded-md border border-amber-400/50 bg-[#0b0f18]/90 px-3 py-1.5">
            <div className="flex justify-between text-[10px] font-bold tracking-wider text-amber-300">
              <span>RELOADING</span>
              <span>{Math.round(hud.reloadProgress * 100)}%</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${hud.reloadProgress * 100}%` }}
              />
            </div>
          </div>
        )}

        <div className="tactical-clip-sm border border-slate-700/80 bg-[#0b0f18]/88 px-5 py-3 backdrop-blur-sm min-w-[240px]">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <div
                className="font-display text-sm font-bold tracking-wider"
                style={{ color: activeWeapon.accentColor }}
              >
                {activeWeapon.name}
              </div>
              <div className="text-[10px] text-slate-400">
                {hud.isHeatWeapon
                  ? 'オーバーヒート式・自動冷却'
                  : activeWeapon.burstCount > 1
                    ? `${activeWeapon.burstCount}点バースト`
                    : activeWeapon.category}{' '}
                · {hud.isAds ? 'ADS' : 'HIP'}
              </div>
            </div>
            <div className="font-mono-num text-right">
              {hud.isHeatWeapon && hud.isOverheated ? (
                <span className="font-display text-lg font-bold tracking-wider text-rose-400 animate-pulse">
                  OVERHEAT
                </span>
              ) : (
                <>
                  <span
                    className={`text-3xl font-bold ${
                      hud.ammo <= Math.ceil(hud.magSize * 0.25)
                        ? 'text-rose-400'
                        : 'text-white'
                    }`}
                  >
                    {hud.ammo}
                  </span>
                  <span className="ml-1 text-sm text-slate-500">
                    / {hud.magSize}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2 text-[10px] font-mono-num text-slate-500">
            <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-slate-300">
              {WEAPON_ARCHETYPE_META[activeWeapon.archetype].shortLabel}{' '}
              {Math.max(1, weapons.findIndex((w) => w.id === activeWeapon.id) + 1)}/
              {weapons.length}
            </span>
            <span>[1-0] / ホイール / [ESC] 全{weapons.length}武器</span>
          </div>
        </div>

        {modeId === 'firing_range' && (
          <div className="text-[10px] text-slate-400 bg-[#0b0f18]/75 px-2.5 py-1 rounded border border-slate-800">
            左の壁で弾痕確認 · 右奥の赤ダミーが反撃 · [{formatKeyCode(kb.clearWall)}] 壁クリア · [1-0] 武器切替 · [ESC] メニュー
          </div>
        )}
        {modeId === 'movement_gym' && (
          <div className="text-[10px] text-amber-200/90 bg-[#0b0f18]/80 px-2.5 py-1 rounded border border-amber-500/30">
            中央: 低/中/高ボックス · 左: ギャップ越え · 左奥: 3.4m/4.4mよじ登りタワー · 右＆奥: 壁ジャンプ＆登攀ウォール · 赤ダミーが反撃
          </div>
        )}
      </div>

      {/* Pause Overlay */}
      {!isLocked && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#070a10]/72 backdrop-blur-[3px] p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-700/80 bg-[#101622]/95 p-6 shadow-2xl max-h-[94vh] overflow-y-auto">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-widest text-[#00f5d4]">
                {mode.shortName} · {mode.engagementRange}
              </div>
              <h2 className="mt-0.5 font-display text-2xl font-bold text-white">
                {mode.name}
              </h2>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                {mode.description}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                type="button"
                onClick={handleLockClick}
                className="sm:col-span-2 flex items-center justify-center gap-2.5 rounded-xl bg-rose-500 py-3.5 font-display text-base font-bold tracking-wider text-white hover:bg-rose-400 transition shadow-lg shadow-rose-500/25 cursor-pointer"
              >
                <MousePointerClick className="h-5 w-5" />
                {hud.elapsedSec > 0.2
                  ? 'クリックしてトレーニングを再開'
                  : 'クリックして視点ロック＆スタート'}
              </button>
              <button
                type="button"
                onClick={handleFullscreenAndStart}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#00f5d4]/40 bg-[#00f5d4]/10 py-3.5 text-xs font-bold text-[#00f5d4] hover:bg-[#00f5d4]/20 transition cursor-pointer"
                title="フルスクリーンでは Ctrl+W などのブラウザショートカット誤爆を防げます"
              >
                <Maximize2 className="h-4 w-4" />
                フルスクリーン開始
              </button>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>武器切替 (全{weapons.length}種)</span>
                  <button
                    type="button"
                    onClick={onOpenWeaponEditor}
                    className="inline-flex items-center gap-1 text-[10px] text-[#00f5d4] hover:underline cursor-pointer"
                  >
                    <Wrench className="h-3 w-3" />
                    編集
                  </button>
                </div>
                <div className="mb-2 flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setPauseWeaponFilter('all')}
                    className={`rounded px-1.5 py-0.5 text-[9px] font-bold transition cursor-pointer ${
                      pauseWeaponFilter === 'all'
                        ? 'bg-rose-500/25 text-rose-200 border border-rose-500/50'
                        : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    ALL
                  </button>
                  {WEAPON_ARCHETYPE_ORDER.map((arch) => (
                    <button
                      key={arch}
                      type="button"
                      onClick={() => setPauseWeaponFilter(arch)}
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold transition cursor-pointer ${
                        pauseWeaponFilter === arch
                          ? 'bg-[#00f5d4]/20 text-[#00f5d4] border border-[#00f5d4]/50'
                          : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                      }`}
                    >
                      {WEAPON_ARCHETYPE_META[arch].shortLabel}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-0.5">
                  {weapons
                    .map((w, idx) => ({ w, idx }))
                    .filter(
                      ({ w }) =>
                        pauseWeaponFilter === 'all' ||
                        w.archetype === pauseWeaponFilter
                    )
                    .map(({ w, idx }) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => handleWeaponSelect(w.id)}
                        className={`rounded px-2 py-1.5 text-left text-xs font-medium truncate transition cursor-pointer ${
                          activeWeapon.id === w.id
                            ? 'bg-slate-700 text-white border border-slate-500'
                            : 'bg-slate-900 text-slate-400 hover:bg-slate-800'
                        }`}
                      >
                        {idx < 10 && (
                          <span className="font-mono-num text-[10px] text-slate-500 mr-1">
                            {idx < 9 ? idx + 1 : 0}
                          </span>
                        )}
                        {w.name}
                      </button>
                    ))}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3">
                <div className="mb-2 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Shield className="h-3.5 w-3.5" />
                  ダミーアーマー
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ARMOR_LIST.map((a) => (
                    <button
                      key={a.tier}
                      type="button"
                      onClick={() => onChangeArmor(a.tier)}
                      className={`flex items-center gap-1.5 rounded px-2 py-1.5 text-xs font-medium transition border cursor-pointer ${
                        armorTier === a.tier
                          ? 'bg-slate-800 text-white border-slate-500'
                          : 'bg-slate-900 text-slate-400 border-transparent hover:bg-slate-800'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: a.colorHex }}
                      />
                      <span className="truncate">{a.totalHp} HP</span>
                    </button>
                  ))}
                </div>

                <div className="mt-2.5 pt-2.5 border-t border-slate-800">
                  <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-rose-300">
                    ダミー反撃（射撃ダミー）
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        {
                          mode: 'off',
                          label: 'OFF',
                          activeCls:
                            'border-slate-500 bg-slate-800 text-white',
                        },
                        {
                          mode: 'normal',
                          label: 'NORMAL',
                          activeCls:
                            'border-amber-400/80 bg-amber-500/20 text-amber-200',
                        },
                        {
                          mode: 'hard',
                          label: 'HARD',
                          activeCls:
                            'border-rose-500/80 bg-rose-500/20 text-rose-200',
                        },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => onChangeDummyFireMode(opt.mode)}
                        className={`rounded border px-1.5 py-1 text-[10px] font-bold tracking-wider transition cursor-pointer ${
                          dummyFireMode === opt.mode
                            ? opt.activeCls
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:bg-slate-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Aim Assist Quick Toggle Row */}
            {aimAssistVisible ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-[#0b0f18] px-3 py-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-300 shrink-0">
                  エイムアシスト
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeAimAssist({
                      ...aimAssist,
                      enabled: !aimAssist.enabled,
                    })
                  }
                  className={`rounded border px-2 py-0.5 text-[10px] font-bold tracking-wider transition cursor-pointer ${
                    aimAssist.enabled
                      ? 'border-[#00f5d4] bg-[#00f5d4]/20 text-[#00f5d4]'
                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  {aimAssist.enabled ? 'ON' : 'OFF'}
                </button>
                <div className="flex items-center gap-1">
                  {([0.3, 0.4, 0.6] as const).map((val) => {
                    const isMatch = Math.abs(aimAssist.strength - val) < 0.01;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() =>
                          onChangeAimAssist({ enabled: true, strength: val })
                        }
                        className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-semibold transition cursor-pointer ${
                          aimAssist.enabled && isMatch
                            ? 'border-[#00f5d4]/80 bg-[#00f5d4]/15 text-[#00f5d4]'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:bg-slate-800'
                        }`}
                      >
                        {val.toFixed(1)}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1.0"
                  step="0.05"
                  value={aimAssist.strength}
                  onChange={(e) =>
                    onChangeAimAssist({
                      ...aimAssist,
                      strength: Number(e.target.value),
                    })
                  }
                  className="flex-1 min-w-[80px] accent-[#00f5d4]"
                />
                <span className="w-9 text-right font-mono-num text-[10px] font-bold text-[#00f5d4]">
                  {aimAssist.strength.toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={onOpenAimAssistAdmin}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white transition cursor-pointer shrink-0"
                  title="エイムアシストの表示／非表示を管理（パスワード認証）"
                >
                  <Lock className="h-2.5 w-2.5 text-slate-400" />
                  管理
                </button>
              </div>
            ) : (
              <div className="mt-2.5 flex justify-end">
                <button
                  type="button"
                  onClick={onOpenAimAssistAdmin}
                  className="inline-flex items-center gap-1 rounded border border-slate-800/90 bg-[#0b0f18]/70 px-2 py-0.5 text-[10px] font-medium text-slate-500 hover:border-slate-600 hover:text-slate-300 transition cursor-pointer"
                  title="管理"
                >
                  <Lock className="h-2.5 w-2.5" />
                  管理
                </button>
              </div>
            )}

            {/* Dynamic Keybinds Cheat Sheet */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-lg bg-[#0b0f18] px-3 py-2.5 text-[11px] text-slate-400">
              <span>
                <strong className="text-slate-200">
                  {formatCompactKey(kb.moveForward)}
                  {formatCompactKey(kb.moveLeft)}
                  {formatCompactKey(kb.moveBackward)}
                  {formatCompactKey(kb.moveRight)}
                </strong>{' '}
                ストレイフ
              </span>
              <span>
                <strong className="text-amber-300">
                  {formatKeyCode(kb.crouchHold)}
                  {kb.crouchToggle !== 'None'
                    ? ` / ${formatKeyCode(kb.crouchToggle)}`
                    : ''}
                </strong>{' '}
                しゃがみ・スライド
              </span>
              <span>
                <strong className="text-slate-200">
                  {formatKeyCode(kb.jump)}
                  {kb.jumpAlt !== 'None'
                    ? ` / ${formatKeyCode(kb.jumpAlt)}`
                    : ''}
                </strong>{' '}
                ジャンプ
              </span>
              {kb.tapStrafe !== 'None' && (
                <span>
                  <strong className="text-[#00f5d4]">
                    {formatKeyCode(kb.tapStrafe)}
                  </strong>{' '}
                  タップストレイフ
                </span>
              )}
              <span>
                <strong className="text-slate-200">
                  {formatKeyCode(kb.reload)}
                </strong>{' '}
                リロード
              </span>
              <span>
                <strong className="text-slate-200">ESC</strong> 一時停止
              </span>
            </div>

            <div className="mt-2 rounded-lg border border-[#00f5d4]/20 bg-[#00f5d4]/5 px-3 py-1.5 text-center text-[11px] text-slate-300">
              <strong className="text-[#00f5d4]">タップストレイフ手順:</strong>{' '}
              移動／スライディング →{' '}
              <strong className="text-white">{formatKeyCode(kb.jump)}</strong>{' '}
              でジャンプ →{' '}
              <strong className="text-white">
                {formatCompactKey(kb.moveForward)}
              </strong>{' '}
              を離し{' '}
              <strong className="text-white">
                {formatCompactKey(kb.moveLeft)}/{formatCompactKey(kb.moveRight)}
              </strong>{' '}
              ＋視点旋回しながら{' '}
              <strong className="text-[#00f5d4]">
                {kb.tapStrafe !== 'None'
                  ? formatKeyCode(kb.tapStrafe)
                  : `${formatCompactKey(kb.moveForward)} 連打`}
              </strong>
            </div>

            <div className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/5 px-3 py-1.5 text-center text-[11px] text-slate-300">
              <strong className="text-amber-300">スーパーグライド手順:</strong>{' '}
              箱に向かってジャンプしてよじ登り(MANTLE) → 登り切り{' '}
              <strong className="text-white">89%〜</strong> の頂点で{' '}
              <strong className="text-white">{formatKeyCode(kb.jump)}</strong>{' '}
              を先に押し <strong className="text-amber-200">0〜30ms</strong> 以内に{' '}
              <strong className="text-white">
                {formatKeyCode(kb.crouchHold)}
                {kb.crouchToggle !== 'None'
                  ? ` / ${formatKeyCode(kb.crouchToggle)}`
                  : ''}
              </strong>{' '}
              （<strong className="text-[#00f5d4]">0〜14ms=PERFECT</strong> / しゃがみ先押し失敗）
            </div>

            <div className="mt-2 rounded-lg border border-fuchsia-400/25 bg-fuchsia-500/5 px-3 py-1.5 text-center text-[11px] text-slate-300">
              <strong className="text-fuchsia-300">壁ジャンプ手順:</strong>{' '}
              紫ラインの壁（または箱側面）へスライディング／走行ジャンプ →{' '}
              <strong className="text-white">
                {formatCompactKey(kb.moveForward)}
              </strong>{' '}
              を離して壁接触 →{' '}
              <strong className="text-white">
                {formatKeyCode(kb.jump)}
                {kb.jumpAlt !== 'None' ? ` / ${formatKeyCode(kb.jumpAlt)}` : ''}
              </strong>{' '}
              で跳ね返り（1滞空1回・着地でリセット／直後に{' '}
              <strong className="text-[#00f5d4]">
                {kb.tapStrafe !== 'None'
                  ? formatKeyCode(kb.tapStrafe)
                  : `${formatCompactKey(kb.moveForward)} 連打`}
              </strong>{' '}
              でタップストレイフ連携！）
            </div>

            <div className="mt-2 rounded-lg border border-cyan-400/25 bg-cyan-500/5 px-3 py-1.5 text-center text-[11px] text-slate-300">
              <strong className="text-cyan-300">壁のよじ登り:</strong>{' '}
              壁へジャンプ＋{' '}
              <strong className="text-white">
                {formatCompactKey(kb.moveForward)}
              </strong>{' '}
              押し続けで登攀（最大約4.4m・{' '}
              <strong className="text-white">
                {formatCompactKey(kb.moveLeft)}/{formatCompactKey(kb.moveRight)}
              </strong>{' '}
              で横移動）→頂上で自動マントル／途中{' '}
              <strong className="text-white">{formatKeyCode(kb.jump)}</strong>{' '}
              で壁キック
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  感度設定
                </button>
                <button
                  type="button"
                  onClick={onOpenKeybinds}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#00f5d4]/40 bg-[#00f5d4]/10 px-3 py-2 text-xs font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/20 transition"
                >
                  <Keyboard className="h-3.5 w-3.5" />
                  キーコンフィグ
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  リスタート
                </button>
                {modeId === 'firing_range' && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.clearRecoilWall()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition"
                  >
                    <Eraser className="h-3.5 w-3.5" />
                    弾痕クリア
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {(modeId === 'firing_range' || modeId === 'movement_gym') &&
                  hud.elapsedSec >= 3 && (
                  <button
                    type="button"
                    onClick={() =>
                      engineRef.current?.finishFiringRangeAndReport()
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#00f5d4]/40 bg-[#00f5d4]/15 px-3 py-2 text-xs font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/25 transition"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    結果を見る
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExitToLobby}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition"
                >
                  <Home className="h-3.5 w-3.5" />
                  ロビーへ戻る
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
