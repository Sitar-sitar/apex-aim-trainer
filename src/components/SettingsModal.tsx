import React, { useState } from 'react';
import {
  CloudUpload,
  Crosshair,
  ExternalLink,
  RotateCcw,
  Sliders,
  Volume2,
  X,
  CheckCircle2,
} from 'lucide-react';
import { DEFAULT_SETTINGS } from '../data/modes';
import {
  apexFovTo16x9HorizontalDeg,
  calcCmPer360,
} from '../data/weapons';
import { getStandaloneUrl } from '../lib/firebase';
import type { UserSettings } from '../types/game';

interface Props {
  isOpen: boolean;
  settings: UserSettings;
  isSignedIn: boolean;
  userEmail: string | null;
  onChange: (next: UserSettings) => void;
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
  settings,
  isSignedIn,
  userEmail,
  onChange,
  onSaveToCloud,
  onClose,
}) => {
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<'ok' | 'err'>('ok');
  const [showBrowserLink, setShowBrowserLink] = useState(false);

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
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                キーマウ感度・クロスヘア設定
              </h2>
              <p className="text-xs text-slate-400">
                Apex Legends (m_yaw = 0.022 / 4:3基準FOV) 準拠の計算式を採用
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white transition"
            aria-label="閉じる"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Sensitivity & FOV */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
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

            {/* Keybind behaviors */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-2.5 text-xs">
                <span className="text-slate-300">右クリック ADS</span>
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

              <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-2.5 text-xs">
                <span className="text-slate-300">しゃがみ方式</span>
                <div className="flex rounded-md bg-slate-900 p-0.5">
                  {(['hold', 'toggle'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => update('crouchMode', m)}
                      className={`rounded px-2.5 py-1 text-xs transition ${
                        settings.crouchMode === m
                          ? 'bg-slate-700 text-white font-semibold'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {m === 'hold' ? 'ホールド' : 'トグル'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-2.5 text-xs">
              <div>
                <div className="text-slate-200 font-medium">
                  しゃがみキー（スライディング兼用）
                </div>
                <div className="text-[11px] text-slate-400">
                  非フルスクリーンでは <code className="text-amber-300">Ctrl+W</code> でタブが閉じるため <strong className="text-slate-200">C</strong> または <strong className="text-slate-200">Shift</strong>（またはフルスクリーン開始）を推奨
                </div>
              </div>
              <div className="flex rounded-md bg-slate-900 p-0.5">
                {(
                  [
                    { id: 'KeyC', label: 'C キー' },
                    { id: 'ShiftLeft', label: 'Left Shift' },
                    { id: 'ControlLeft', label: 'Left Ctrl' },
                  ] as const
                ).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => update('crouchKey', k.id)}
                    className={`rounded px-2.5 py-1 text-xs transition ${
                      settings.crouchKey === k.id
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Recoil & Combat Settings */}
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

            {/* Volume */}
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

          {/* Crosshair Customizer */}
          <section className="space-y-4 border-t border-slate-800 pt-5">
            <div className="flex items-center gap-2">
              <Crosshair className="h-4 w-4 text-amber-400" />
              <h3 className="font-display text-sm font-semibold uppercase tracking-wider text-amber-400">
                クロスヘア・カスタマイズ
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {/* Live preview */}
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

              {/* Sliders */}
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
            onClick={() => onChange({ ...DEFAULT_SETTINGS })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 transition"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            初期値に戻す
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
              onClick={onClose}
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
