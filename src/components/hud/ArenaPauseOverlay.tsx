import React, { useState } from 'react';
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
} from 'lucide-react';
import { formatCompactKey, formatKeyCode } from '../../data/keybinds';
import { ARMOR_LIST } from '../../data/modes';
import {
  WEAPON_ARCHETYPE_META,
  WEAPON_ARCHETYPE_ORDER,
} from '../../data/weapons';
import type {
  AimAssistConfig,
  ArmorTier,
  DummyFireMode,
  Keybinds,
  ModeDefinition,
  ModeId,
  WeaponArchetype,
  WeaponDefinition,
  WeaponId,
} from '../../types/game';

interface Props {
  mode: ModeDefinition;
  modeId: ModeId;
  elapsedSec: number;
  weapons: WeaponDefinition[];
  activeWeapon: WeaponDefinition;
  armorTier: ArmorTier;
  dummyFireMode: DummyFireMode;
  aimAssist: AimAssistConfig;
  aimAssistVisible: boolean;
  keybinds: Keybinds;
  onLockClick: () => void;
  onFullscreenAndStart: () => void;
  onWeaponSelect: (weaponId: WeaponId) => void;
  onChangeArmor: (tier: ArmorTier) => void;
  onChangeDummyFireMode: (mode: DummyFireMode) => void;
  onChangeAimAssist: (next: AimAssistConfig) => void;
  onOpenAimAssistAdmin: () => void;
  onOpenSettings: () => void;
  onOpenKeybinds: () => void;
  onOpenWeaponEditor: () => void;
  onReset: () => void;
  onClearRecoilWall: () => void;
  onFinishFiringRange: () => void;
  onExitToLobby: () => void;
}

export const ArenaPauseOverlay: React.FC<Props> = React.memo(
  ({
    mode,
    modeId,
    elapsedSec,
    weapons,
    activeWeapon,
    armorTier,
    dummyFireMode,
    aimAssist,
    aimAssistVisible,
    keybinds: kb,
    onLockClick,
    onFullscreenAndStart,
    onWeaponSelect,
    onChangeArmor,
    onChangeDummyFireMode,
    onChangeAimAssist,
    onOpenAimAssistAdmin,
    onOpenSettings,
    onOpenKeybinds,
    onOpenWeaponEditor,
    onReset,
    onClearRecoilWall,
    onFinishFiringRange,
    onExitToLobby,
  }) => {
    const [pauseWeaponFilter, setPauseWeaponFilter] = useState<
      'all' | WeaponArchetype
    >('all');

    return (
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
              onClick={onLockClick}
              className="sm:col-span-2 flex items-center justify-center gap-2.5 rounded-xl bg-rose-500 py-3.5 font-display text-base font-bold tracking-wider text-white hover:bg-rose-400 transition shadow-lg shadow-rose-500/25 cursor-pointer"
            >
              <MousePointerClick className="h-5 w-5" />
              {elapsedSec > 0.2
                ? 'クリックしてトレーニングを再開'
                : 'クリックして視点ロック＆スタート'}
            </button>
            <button
              type="button"
              onClick={onFullscreenAndStart}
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
                      onClick={() => onWeaponSelect(w.id)}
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
                {kb.jumpAlt !== 'None' ? ` / ${formatKeyCode(kb.jumpAlt)}` : ''}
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition cursor-pointer"
              >
                <Sliders className="h-3.5 w-3.5" />
                感度設定
              </button>
              <button
                type="button"
                onClick={onOpenKeybinds}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#00f5d4]/40 bg-[#00f5d4]/10 px-3 py-2 text-xs font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/20 transition cursor-pointer"
              >
                <Keyboard className="h-3.5 w-3.5" />
                キーコンフィグ
              </button>
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                リスタート
              </button>
              {modeId === 'firing_range' && (
                <button
                  type="button"
                  onClick={onClearRecoilWall}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 transition cursor-pointer"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  弾痕クリア
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {(modeId === 'firing_range' || modeId === 'movement_gym') &&
                elapsedSec >= 3 && (
                  <button
                    type="button"
                    onClick={onFinishFiringRange}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#00f5d4]/40 bg-[#00f5d4]/15 px-3 py-2 text-xs font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/25 transition cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    結果を見る
                  </button>
                )}
              <button
                type="button"
                onClick={onExitToLobby}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition cursor-pointer"
              >
                <Home className="h-3.5 w-3.5" />
                ロビーへ戻る
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
