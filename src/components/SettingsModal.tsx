import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Crosshair,
  ExternalLink,
  Keyboard,
  Lock,
  RotateCcw,
  Sliders,
  Volume2,
  X,
} from 'lucide-react';
import {
  DEFAULT_KEYBINDS,
  KEYBIND_ACTION_LIST,
  KEYBIND_PRESETS,
  formatKeyCode,
  isValidBindCode,
} from '../data/keybinds';
import { DEFAULT_SETTINGS } from '../data/modes';
import {
  apexFovTo16x9HorizontalDeg,
  calcCmPer360,
} from '../data/weapons';
import { getStandaloneUrl } from '../lib/firebase';
import type { AimAssistConfig, KeybindAction, UserSettings } from '../types/game';

export type SettingsTab = 'general' | 'keybinds' | 'crosshair';

interface Props {
  isOpen: boolean;
  initialTab?: SettingsTab;
  settings: UserSettings;
  aimAssist: AimAssistConfig;
  aimAssistVisible: boolean;
  isSignedIn: boolean;
  userEmail: string | null;
  onChange: (next: UserSettings) => void;
  onChangeAimAssist: (next: AimAssistConfig) => void;
  onOpenAimAssistAdmin: () => void;
  onSaveToCloud: (next: UserSettings) => Promise<{
    ok: boolean;
    needsExternalBrowser?: boolean;
    message?: string;
  }>;
  onClose: () => void;
}

const COLOR_PRESETS = ['#00f5d4', '#22c55e', '#f43f5e', '#fde047', '#38bdf8', '#ffffff'];

export const SettingsModal: React.FC<Props> = ({
  isOpen,
  initialTab = 'general',
  settings,
  aimAssist,
  aimAssistVisible,
  isSignedIn,
  userEmail,
  onChange,
  onChangeAimAssist,
  onOpenAimAssistAdmin,
  onSaveToCloud,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [listeningAction, setListeningAction] = useState<KeybindAction | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<'ok' | 'err'>('ok');
  const [showBrowserLink, setShowBrowserLink] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setListeningAction(null);
      setStatusMsg(null);
    }
  }, [isOpen, initialTab]);

  // Interactive key / mouse side-button / scroll wheel capture when listening
  useEffect(() => {
    if (!isOpen || !listeningAction) return;
    const actionMeta = KEYBIND_ACTION_LIST.find((a) => a.action === listeningAction);
    const allowWheel = Boolean(actionMeta?.allowWheel);

    const assignCode = (code: string) => {
      if (!isValidBindCode(code, false)) return;
      onChange({
        ...settings,
        keybinds: {
          ...settings.keybinds,
          [listeningAction]: code,
        },
      });
      setListeningAction(null);
      setStatusMsg(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListeningAction(null);
        return;
      }
      assignCode(e.code);
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 1 || e.button === 3 || e.button === 4) {
        e.preventDefault();
        e.stopPropagation();
        assignCode(`Mouse${e.button}`);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (!allowWheel) return;
      e.preventDefault();
      e.stopPropagation();
      assignCode(e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('mousedown', handleMouseDown, true);
    window.addEventListener('wheel', handleWheel, { capture: true, passive: false });

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('mousedown', handleMouseDown, true);
      window.removeEventListener('wheel', handleWheel, true);
    };
  }, [isOpen, listeningAction, settings, onChange]);

  const conflictMap = useMemo(() => {
    const counts = new Map<string, KeybindAction[]>();
    for (const meta of KEYBIND_ACTION_LIST) {
      const code = settings.keybinds[meta.action];
      if (!code || code === 'None') continue;
      const list = counts.get(code) ?? [];
      list.push(meta.action);
      counts.set(code, list);
    }
    const conflicts = new Set<KeybindAction>();
    for (const actions of counts.values()) {
      if (actions.length > 1) {
        for (const a of actions) conflicts.add(a);
      }
    }
    return conflicts;
  }, [settings.keybinds]);

  if (!isOpen) return null;

  const cm360 = calcCmPer360(settings.apexSens, settings.mouseDpi);
  const hfov16x9 = apexFovTo16x9HorizontalDeg(settings.fov);

  const update = <K extends keyof UserSettings>(key: K, val: UserSettings[K]) => {
    setStatusMsg(null);
    onChange({ ...settings, [key]: val });
  };

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg(null);
    setShowBrowserLink(false);
    try {
      const res = await onSaveToCloud(settings);
      if (res.ok) {
        setStatusKind('ok');
        setStatusMsg(res.message || 'クラウドに設定を保存しました。');
      } else {
        setStatusKind('err');
        setStatusMsg(res.message || '保存に失敗しました。');
        if (res.needsExternalBrowser) {
          setShowBrowserLink(true);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#101622] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-500/15 text-rose-400">
              {activeTab === 'keybinds' ? (
                <Keyboard className="h-5 w-5 text-[#00f5d4]" />
              ) : activeTab === 'crosshair' ? (
                <Crosshair className="h-5 w-5 text-amber-400" />
              ) : (
                <Sliders className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                感度・キーコンフィグ・クロスヘア設定
              </h2>
              <p className="text-xs text-slate-400">
                Apex Legends (m_yaw = 0.022 / 4:3基準FOV) ＆ カスタムMnK操作に対応
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setListeningAction(null);
              onClose();
            }}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            aria-label="閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-slate-800 bg-[#0c111b] px-6 py-2">
          {(
            [
              { id: 'general', label: '感度・リコイル', icon: Sliders },
              { id: 'keybinds', label: 'キーコンフィグ', icon: Keyboard },
              { id: 'crosshair', label: 'クロスヘア', icon: Crosshair },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setListeningAction(null);
                  setActiveTab(tab.id);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-slate-800 text-white border border-slate-600'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
                {tab.id === 'keybinds' && conflictMap.size > 0 && (
                  <span className="ml-1 rounded-full bg-amber-500/20 px-1.5 text-[10px] text-amber-300">
                    重複
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {activeTab === 'general' && (
            <>
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#00f5d4]">
                    マウス感度 &amp; 視野角 (FOV)
                  </h3>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono-num text-xs font-semibold text-cyan-300">
                      振り向き: {cm360.toFixed(1)} cm / 360°
                    </span>
                    <span className="rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 font-mono-num text-xs text-slate-300">
                      16:9 実FOV: {hfov16x9.toFixed(1)}°
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3.5">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <label className="font-medium text-slate-300">
                        APEX ゲーム内感度
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0.1"
                        max="20"
                        value={settings.apexSens}
                        onChange={(e) =>
                          update('apexSens', Math.max(0.1, Number(e.target.value) || 0.1))
                        }
                        className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-right font-mono-num text-xs text-white"
                      />
                    </div>
                    <input
                      type="range"
                      min="0.2"
                      max="6.0"
                      step="0.05"
                      value={Math.min(6, settings.apexSens)}
                      onChange={(e) => update('apexSens', Number(e.target.value))}
                      className="w-full accent-rose-500"
                    />
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3.5">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <label className="font-medium text-slate-300">
                        マウス DPI（振り向き換算用）
                      </label>
                      <input
                        type="number"
                        step="50"
                        min="100"
                        max="25600"
                        value={settings.mouseDpi}
                        onChange={(e) =>
                          update('mouseDpi', Math.max(100, Number(e.target.value) || 800))
                        }
                        className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-right font-mono-num text-xs text-white"
                      />
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      {[400, 800, 1200, 1600].map((dpi) => (
                        <button
                          key={dpi}
                          type="button"
                          onClick={() => update('mouseDpi', dpi)}
                          className={`flex-1 rounded py-1 font-mono-num text-[11px] transition ${
                            settings.mouseDpi === dpi
                              ? 'bg-rose-500 text-white font-semibold'
                              : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                          }`}
                        >
                          {dpi}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3.5">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <label className="font-medium text-slate-300">
                        ADS 感度倍率
                      </label>
                      <span className="font-mono-num font-semibold text-white">
                        {settings.adsMultiplier.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0.3"
                      max="2.0"
                      step="0.05"
                      value={settings.adsMultiplier}
                      onChange={(e) => update('adsMultiplier', Number(e.target.value))}
                      className="w-full accent-rose-500"
                    />
                  </div>

                  <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3.5">
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <label className="font-medium text-slate-300">
                        視野角 (APEX FOV)
                      </label>
                      <span className="font-mono-num font-semibold text-white">
                        {settings.fov}
                      </span>
                    </div>
                    <input
                      type="range"
                      min="70"
                      max="110"
                      step="1"
                      value={settings.fov}
                      onChange={(e) => update('fov', Number(e.target.value))}
                      className="w-full accent-rose-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-2.5 text-xs">
                  <span className="text-slate-300">右クリック ADS 方式</span>
                  <div className="flex rounded-md bg-slate-900 p-0.5">
                    {(['hold', 'toggle'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => update('adsMode', m)}
                        className={`rounded px-2.5 py-1 text-xs transition ${
                          settings.adsMode === m
                            ? 'bg-slate-700 text-white font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m === 'hold' ? 'ホールド' : 'トグル'}
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              <section className="space-y-3 border-t border-slate-800 pt-5">
                <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-rose-400">
                  リコイル＆戦闘フィードバック
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-3">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        武器リコイルパターン
                      </div>
                      <div className="text-[11px] text-slate-400">
                        武器固有の縦・横リコイルを再現
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.recoilEnabled}
                      onChange={(e) => update('recoilEnabled', e.target.checked)}
                      className="h-4 w-4 accent-rose-500"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-3">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        APEX リコイルスムージング
                      </div>
                      <div className="text-[11px] text-slate-400">
                        横トラッキング中のリコイル大幅軽減を再現
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.recoilSmoothingEnabled}
                      disabled={!settings.recoilEnabled}
                      onChange={(e) =>
                        update('recoilSmoothingEnabled', e.target.checked)
                      }
                      className="h-4 w-4 accent-[#00f5d4]"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-3">
                    <div>
                      <div className="text-xs font-semibold text-white">
                        HUD リコイルスムージング計器
                      </div>
                      <div className="text-[11px] text-slate-400">
                        射撃中にスムージング発動率をリアルタイム表示
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.showRecoilGraph}
                      onChange={(e) => update('showRecoilGraph', e.target.checked)}
                      className="h-4 w-4 accent-[#00f5d4]"
                    />
                  </label>

                  <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-3 text-xs">
                    <div>
                      <div className="font-semibold text-white">ダメージ数値表示</div>
                      <div className="text-[11px] text-slate-400">
                        累積（スタッキング）または単発フローティング
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={settings.showDamageNumbers}
                        onChange={(e) => update('showDamageNumbers', e.target.checked)}
                        className="h-4 w-4 accent-rose-500"
                      />
                      <select
                        value={settings.damageNumberMode}
                        disabled={!settings.showDamageNumbers}
                        onChange={(e) =>
                          update(
                            'damageNumberMode',
                            e.target.value as 'stacking' | 'floating'
                          )
                        }
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
                      >
                        <option value="stacking">累積</option>
                        <option value="floating">フローティング</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Aim Assist Controls */}
                {aimAssistVisible ? (
                  <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-white">
                          エイムアシスト (AIM ASSIST)
                        </div>
                        <div className="text-[11px] text-slate-400">
                          ローテーショナル追尾＋エイム減速（OFF時は100%純粋なMnK入力）
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={onOpenAimAssistAdmin}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white transition cursor-pointer"
                          title="エイムアシストの表示／非表示を管理（パスワード認証）"
                        >
                          <Lock className="h-3 w-3 text-slate-400" />
                          管理
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onChangeAimAssist({
                              ...aimAssist,
                              enabled: !aimAssist.enabled,
                            })
                          }
                          className={`rounded-md border px-3 py-1 text-xs font-bold tracking-wider transition cursor-pointer ${
                            aimAssist.enabled
                              ? 'border-[#00f5d4] bg-[#00f5d4]/20 text-[#00f5d4]'
                              : 'border-slate-700 bg-slate-900 text-slate-400 hover:bg-slate-800'
                          }`}
                        >
                          {aimAssist.enabled ? 'ON' : 'OFF'}
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {(
                        [
                          { v: 0.3, label: '0.3 PC' },
                          { v: 0.4, label: '0.4 旧PC' },
                          { v: 0.6, label: '0.6 CS' },
                          { v: 0.8, label: '0.8 強' },
                        ] as const
                      ).map((preset) => {
                        const isMatch =
                          Math.abs(aimAssist.strength - preset.v) < 0.01;
                        return (
                          <button
                            key={preset.v}
                            type="button"
                            onClick={() =>
                              onChangeAimAssist({
                                enabled: true,
                                strength: preset.v,
                              })
                            }
                            className={`rounded border px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                              aimAssist.enabled && isMatch
                                ? 'border-[#00f5d4]/80 bg-[#00f5d4]/15 text-[#00f5d4]'
                                : 'border-slate-800 bg-slate-900 text-slate-400 hover:bg-slate-800'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-slate-400 shrink-0">
                        アシスト強度
                      </span>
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
                        className="flex-1 accent-[#00f5d4]"
                      />
                      <span className="w-10 text-right font-mono-num text-xs font-bold text-[#00f5d4]">
                        {aimAssist.strength.toFixed(2)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={onOpenAimAssistAdmin}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-800/90 bg-[#0b0f18]/70 px-2.5 py-1 text-[10px] font-medium text-slate-500 hover:border-slate-600 hover:text-slate-300 transition cursor-pointer"
                      title="管理"
                    >
                      <Lock className="h-3 w-3" />
                      管理
                    </button>
                  </div>
                )}

                <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-2.5">
                  <Volume2 className="h-4 w-4 text-slate-400" />
                  <span className="text-xs text-slate-300 w-24">効果音ボリューム</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    value={settings.soundVolume}
                    onChange={(e) => update('soundVolume', Number(e.target.value))}
                    className="flex-1 accent-rose-500"
                  />
                  <span className="w-10 text-right font-mono-num text-xs text-slate-300">
                    {Math.round(settings.soundVolume * 100)}%
                  </span>
                </div>
              </section>
            </>
          )}

          {activeTab === 'keybinds' && (
            <section className="space-y-4">
              {/* Presets */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-[#00f5d4]">
                    キーコンフィグ・プリセット
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setListeningAction(null);
                      update('keybinds', { ...DEFAULT_KEYBINDS });
                    }}
                    className="text-[11px] text-slate-400 hover:text-white transition cursor-pointer"
                  >
                    キーのみ初期化
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {KEYBIND_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setListeningAction(null);
                        update('keybinds', { ...preset.keybinds });
                      }}
                      className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3 text-left hover:border-[#00f5d4]/50 hover:bg-slate-900 transition cursor-pointer"
                    >
                      <div className="font-display text-xs font-bold text-white">
                        {preset.label}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-400 leading-relaxed">
                        {preset.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {conflictMap.size > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    同じキーが複数のアクションに割り当てられています（黄色枠）。意図しない動作を防ぐため必要に応じて変更してください。
                  </span>
                </div>
              )}

              <div className="rounded-lg border border-slate-800/90 bg-[#0b0f18] px-3.5 py-2 text-[11px] text-slate-400">
                変更したいボタンをクリックし、割り当てたい <strong className="text-slate-200">キーボードキー・マウスサイドボタン（戻る／進む）・ホイール上下</strong> を入力してください（<code className="text-slate-200">ESC</code> でキャンセル）。射撃＝左クリック、ADS＝右クリック、武器スロット＝<code className="text-slate-200">1〜0</code> です。
              </div>

              {/* Action list */}
              <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#0b0f18] overflow-hidden">
                {KEYBIND_ACTION_LIST.map((meta) => {
                  const code = settings.keybinds[meta.action];
                  const isListening = listeningAction === meta.action;
                  const hasConflict = conflictMap.has(meta.action);

                  return (
                    <div
                      key={meta.action}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 hover:bg-slate-900/50 transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-white">
                            {meta.label}
                          </span>
                          {meta.allowWheel && (
                            <span className="rounded bg-cyan-500/10 border border-cyan-500/25 px-1.5 py-0.2 text-[9px] text-cyan-300">
                              ホイール対応
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {meta.description}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setListeningAction(isListening ? null : meta.action)
                          }
                          className={`min-w-[126px] rounded-lg border px-3 py-1.5 font-mono-num text-xs font-bold transition cursor-pointer ${
                            isListening
                              ? 'border-[#00f5d4] bg-[#00f5d4]/20 text-[#00f5d4] animate-pulse'
                              : hasConflict
                                ? 'border-amber-400/80 bg-amber-500/15 text-amber-200'
                                : code === 'None'
                                  ? 'border-slate-800 bg-slate-900 text-slate-500 hover:border-slate-600'
                                  : 'border-slate-700 bg-slate-800/90 text-white hover:border-slate-500'
                          }`}
                        >
                          {isListening
                            ? '入力待機中...'
                            : formatKeyCode(code)}
                        </button>

                        {meta.allowUnbind && code !== 'None' && (
                          <button
                            type="button"
                            onClick={() => {
                              setListeningAction(null);
                              update('keybinds', {
                                ...settings.keybinds,
                                [meta.action]: 'None',
                              });
                            }}
                            className="rounded-lg border border-slate-800 p-1.5 text-slate-500 hover:border-rose-500/40 hover:text-rose-300 transition cursor-pointer"
                            title="割り当て解除"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {activeTab === 'crosshair' && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <Crosshair className="h-4 w-4 text-amber-400" />
                <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-amber-400">
                  クロスヘア・カスタマイズ
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="flex flex-col items-center justify-center rounded-lg border border-slate-800 bg-[#0a0f18] p-4 min-h-[150px]">
                  <div className="relative h-24 w-24 rounded-md border border-slate-800/80 bg-[radial-gradient(circle_at_center,#1e293b_0%,#0b0f17_100%)] flex items-center justify-center">
                    <div className="relative h-0 w-0">
                      <div
                        style={{
                          position: 'absolute',
                          left: -settings.crosshairThickness / 2,
                          top: -(settings.crosshairGap + settings.crosshairSize),
                          width: settings.crosshairThickness,
                          height: settings.crosshairSize,
                          backgroundColor: settings.crosshairColor,
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          left: -settings.crosshairThickness / 2,
                          top: settings.crosshairGap,
                          width: settings.crosshairThickness,
                          height: settings.crosshairSize,
                          backgroundColor: settings.crosshairColor,
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          left: -(settings.crosshairGap + settings.crosshairSize),
                          top: -settings.crosshairThickness / 2,
                          width: settings.crosshairSize,
                          height: settings.crosshairThickness,
                          backgroundColor: settings.crosshairColor,
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          left: settings.crosshairGap,
                          top: -settings.crosshairThickness / 2,
                          width: settings.crosshairSize,
                          height: settings.crosshairThickness,
                          backgroundColor: settings.crosshairColor,
                        }}
                      />
                      {settings.crosshairDot && (
                        <div
                          style={{
                            position: 'absolute',
                            left: -Math.max(1.5, settings.crosshairThickness / 2),
                            top: -Math.max(1.5, settings.crosshairThickness / 2),
                            width: Math.max(3, settings.crosshairThickness),
                            height: Math.max(3, settings.crosshairThickness),
                            borderRadius: '9999px',
                            backgroundColor: settings.crosshairColor,
                          }}
                        />
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-1.5">
                    {COLOR_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => update('crosshairColor', hex)}
                        className={`h-5 w-5 rounded-full border-2 transition ${
                          settings.crosshairColor.toLowerCase() === hex
                            ? 'border-white scale-110'
                            : 'border-slate-700'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Color ${hex}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3">
                    <div className="mb-1 flex justify-between text-xs text-slate-300">
                      <span>長さ</span>
                      <span className="font-mono-num">{settings.crosshairSize}px</span>
                    </div>
                    <input
                      type="range"
                      min="2"
                      max="20"
                      value={settings.crosshairSize}
                      onChange={(e) => update('crosshairSize', Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3">
                    <div className="mb-1 flex justify-between text-xs text-slate-300">
                      <span>太さ</span>
                      <span className="font-mono-num">{settings.crosshairThickness}px</span>
                    </div>
                    <input
                      type="range"
                      min="1"
                      max="5"
                      value={settings.crosshairThickness}
                      onChange={(e) =>
                        update('crosshairThickness', Number(e.target.value))
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3">
                    <div className="mb-1 flex justify-between text-xs text-slate-300">
                      <span>中心ギャップ</span>
                      <span className="font-mono-num">{settings.crosshairGap}px</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="16"
                      value={settings.crosshairGap}
                      onChange={(e) => update('crosshairGap', Number(e.target.value))}
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div className="flex flex-col justify-center gap-2 rounded-lg border border-slate-800 bg-[#0b0f18] p-3 text-xs">
                    <label className="flex cursor-pointer items-center justify-between">
                      <span className="text-slate-300">センタードット</span>
                      <input
                        type="checkbox"
                        checked={settings.crosshairDot}
                        onChange={(e) => update('crosshairDot', e.target.checked)}
                        className="h-4 w-4 accent-amber-400"
                      />
                    </label>
                    <label className="flex cursor-pointer items-center justify-between">
                      <span className="text-slate-300">動的拡散（腰撃ち連動）</span>
                      <input
                        type="checkbox"
                        checked={settings.crosshairDynamic}
                        onChange={(e) => update('crosshairDynamic', e.target.checked)}
                        className="h-4 w-4 accent-amber-400"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </section>
          )}

          {statusMsg && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs ${
                statusKind === 'ok'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              }`}
            >
              <span className="flex items-center gap-2">
                {statusKind === 'ok' && <CheckCircle2 className="h-4 w-4" />}
                {statusMsg}
              </span>
              {showBrowserLink && (
                <a
                  href={getStandaloneUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20"
                >
                  Open in Browser to Sign In
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#0c111b] px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              setListeningAction(null);
              onChange({
                ...DEFAULT_SETTINGS,
                keybinds: { ...DEFAULT_KEYBINDS },
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            全設定を初期化
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-lg bg-[#00f5d4]/15 border border-[#00f5d4]/40 px-4 py-2 text-xs font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/25 disabled:opacity-50 transition"
            >
              <CloudUpload className="h-4 w-4" />
              {saving
                ? '保存中...'
                : isSignedIn
                  ? `クラウドに保存 (${userEmail ?? 'ログイン済'})`
                  : 'Googleサインインしてクラウドに保存'}
            </button>
            <button
              type="button"
              onClick={() => {
                setListeningAction(null);
                onClose();
              }}
              className="rounded-lg bg-rose-500 px-5 py-2 text-xs font-semibold text-white hover:bg-rose-400 transition"
            >
              完了
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
