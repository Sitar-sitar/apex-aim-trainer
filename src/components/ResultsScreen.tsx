import React, { useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  CloudUpload,
  Crosshair,
  ExternalLink,
  Home,
  RotateCcw,
  Target,
  Zap,
} from 'lucide-react';
import { ARMOR_TIERS, MODES } from '../data/modes';
import { getWeaponOrFallback } from '../data/weapons';
import { getStandaloneUrl } from '../lib/firebase';
import type { SessionResult, WeaponDefinition } from '../types/game';

interface Props {
  result: SessionResult;
  weapons: WeaponDefinition[];
  isSignedIn: boolean;
  userEmail: string | null;
  bestScoreForMode: number | null;
  onSaveResult: (result: SessionResult) => Promise<{
    ok: boolean;
    needsExternalBrowser?: boolean;
    message?: string;
  }>;
  onRetry: () => void;
  onBackToLobby: () => void;
}

function getRank(result: SessionResult): {
  grade: string;
  label: string;
  color: string;
} {
  const composite =
    result.accuracy * 0.55 +
    result.headshotRate * 0.3 +
    Math.min(100, result.dps / 2.2) * 0.35;
  if (composite >= 72)
    return { grade: 'PRED', label: 'APEX PREDATOR TIER', color: '#f43f5e' };
  if (composite >= 58)
    return { grade: 'MASTER', label: 'MASTER TIER', color: '#c084fc' };
  if (composite >= 45)
    return { grade: 'DIAMOND', label: 'DIAMOND TIER', color: '#38bdf8' };
  if (composite >= 32)
    return { grade: 'PLAT', label: 'PLATINUM TIER', color: '#00f5d4' };
  return { grade: 'GOLD', label: 'GOLD TIER', color: '#f59e0b' };
}

export const ResultsScreen: React.FC<Props> = ({
  result,
  weapons,
  isSignedIn,
  userEmail,
  bestScoreForMode,
  onSaveResult,
  onRetry,
  onBackToLobby,
}) => {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showBrowserLink, setShowBrowserLink] = useState(false);

  const mode = MODES[result.modeId] ?? MODES.close_strafe;
  const weapon = getWeaponOrFallback(weapons, result.weaponId);
  const armor = ARMOR_TIERS[result.armorTier] ?? ARMOR_TIERS.purple;
  const rank = getRank(result);
  const isNewBest =
    bestScoreForMode !== null && result.score > bestScoreForMode;

  const handleSave = async () => {
    if (saved || saving) return;
    setSaving(true);
    setErrorMsg(null);
    setShowBrowserLink(false);
    try {
      const res = await onSaveResult(result);
      if (res.ok) {
        setSaved(true);
      } else {
        setErrorMsg(res.message || '保存に失敗しました。');
        if (res.needsExternalBrowser) setShowBrowserLink(true);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0b0e14] px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-800 bg-[#101622] p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-rose-400">
              <Award className="h-4 w-4" />
              SESSION COMPLETE
              {isNewBest && (
                <span className="ml-2 rounded bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-300 border border-amber-400/40">
                  NEW PERSONAL BEST!
                </span>
              )}
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
              {mode.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="rounded bg-slate-800/90 px-2.5 py-1 text-slate-200 font-medium">
                {weapon.name}
              </span>
              <span
                className="rounded border px-2.5 py-1 font-medium"
                style={{
                  borderColor: `${armor.colorHex}55`,
                  color: armor.colorHex,
                  backgroundColor: `${armor.colorHex}14`,
                }}
              >
                {armor.label}
              </span>
              <span className="rounded bg-slate-800/70 px-2.5 py-1">
                リコイル: {result.recoilEnabled ? 'ON' : 'OFF'}
              </span>
              {result.recoilEnabled && (
                <span className="rounded bg-cyan-500/10 border border-cyan-500/30 px-2.5 py-1 text-cyan-300">
                  スムージング: {result.recoilSmoothingEnabled ? 'ON' : 'OFF'}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                TOTAL SCORE
              </div>
              <div className="font-mono-num text-4xl font-bold text-white">
                {result.score.toLocaleString()}
              </div>
            </div>
            <div
              className="tactical-clip-sm flex flex-col items-center justify-center px-4 py-2.5 border"
              style={{
                borderColor: `${rank.color}66`,
                backgroundColor: `${rank.color}1a`,
              }}
            >
              <span
                className="font-display text-xl font-bold tracking-wider"
                style={{ color: rank.color }}
              >
                {rank.grade}
              </span>
              <span className="text-[9px] font-semibold tracking-widest text-slate-300">
                RATING
              </span>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#0b0f18] p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Crosshair className="h-3.5 w-3.5 text-[#00f5d4]" />
              命中率 (ACCURACY)
            </div>
            <div className="mt-1.5 font-mono-num text-2xl font-bold text-[#00f5d4]">
              {result.accuracy.toFixed(1)}%
            </div>
            <div className="mt-1 font-mono-num text-[11px] text-slate-500">
              {result.shotsHit} / {result.shotsFired} hits
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0b0f18] p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Target className="h-3.5 w-3.5 text-amber-400" />
              ヘッドショット率
            </div>
            <div className="mt-1.5 font-mono-num text-2xl font-bold text-amber-300">
              {result.headshotRate.toFixed(1)}%
            </div>
            <div className="mt-1 font-mono-num text-[11px] text-slate-500">
              {result.headshots} headshots
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0b0f18] p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Activity className="h-3.5 w-3.5 text-rose-400" />
              DPS / 総ダメージ
            </div>
            <div className="mt-1.5 font-mono-num text-2xl font-bold text-white">
              {result.dps.toFixed(0)}
              <span className="ml-1 text-xs font-normal text-slate-400">/s</span>
            </div>
            <div className="mt-1 font-mono-num text-[11px] text-slate-500">
              計 {result.totalDamage.toLocaleString()} DMG
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0b0f18] p-4">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <Zap className="h-3.5 w-3.5 text-cyan-400" />
              スムージング発動率
            </div>
            <div className="mt-1.5 font-mono-num text-2xl font-bold text-cyan-300">
              {result.smoothingActivePct.toFixed(1)}%
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              横トラッキング中の発射割合
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-800/80 bg-[#0c111b] px-4 py-3 flex items-center justify-between">
            <span className="text-xs text-slate-400">撃破数 (KILLS)</span>
            <span className="font-mono-num text-lg font-bold text-white">
              {result.kills}
            </span>
          </div>
          <div className="rounded-lg border border-slate-800/80 bg-[#0c111b] px-4 py-3 flex items-center justify-between">
            <span className="text-xs text-slate-400">ワンマガ率 (ONE-CLIP)</span>
            <span className="font-mono-num text-lg font-bold text-emerald-400">
              {result.oneClipRate.toFixed(0)}%{' '}
              <span className="text-xs font-normal text-slate-400">
                ({result.oneClips})
              </span>
            </span>
          </div>
          <div className="rounded-lg border border-slate-800/80 bg-[#0c111b] px-4 py-3 flex items-center justify-between">
            <span className="text-xs text-slate-400">平均 TTK</span>
            <span className="font-mono-num text-lg font-bold text-slate-100">
              {result.avgTtkMs > 0
                ? `${(result.avgTtkMs / 1000).toFixed(2)}s`
                : '—'}
            </span>
          </div>
        </div>

        {saved && (
          <div className="mt-5 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              クラウドに記録を保存しました（{userEmail ?? 'ログイン済'}
              ）。戦績画面から成長グラフを確認できます。
            </span>
          </div>
        )}
        {errorMsg && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <span>{errorMsg}</span>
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

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={onBackToLobby}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800/70 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700 transition"
          >
            <Home className="h-4 w-4" />
            モード選択へ戻る
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={saving || saved}
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-lg border border-[#00f5d4]/50 bg-[#00f5d4]/15 px-5 py-2.5 text-sm font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/25 disabled:opacity-50 transition"
            >
              <CloudUpload className="h-4 w-4" />
              {saved
                ? '保存済み'
                : saving
                  ? '保存中...'
                  : isSignedIn
                    ? 'クラウドに記録を保存'
                    : 'Googleサインインして記録を保存'}
            </button>

            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-500 px-6 py-2.5 text-sm font-bold text-white hover:bg-rose-400 transition shadow-lg shadow-rose-500/20"
            >
              <RotateCcw className="h-4 w-4" />
              もう一度プレイ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
