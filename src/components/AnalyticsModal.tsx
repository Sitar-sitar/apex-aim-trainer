import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  ExternalLink,
  LogIn,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { ARMOR_TIERS, MODE_LIST, MODES } from '../data/modes';
import { buildWeaponMap } from '../data/weapons';
import { getStandaloneUrl, isEmbeddedIframe } from '../lib/firebase';
import type {
  ModeId,
  StoredTrainingSession,
  WeaponDefinition,
} from '../types/game';

interface Props {
  isOpen: boolean;
  isSignedIn: boolean;
  userEmail: string | null;
  sessions: StoredTrainingSession[];
  weapons: WeaponDefinition[];
  onSignIn: () => Promise<{
    ok: boolean;
    needsExternalBrowser?: boolean;
    message?: string;
  }>;
  onDeleteSession: (id: string) => Promise<void>;
  onClose: () => void;
}

export const AnalyticsModal: React.FC<Props> = ({
  isOpen,
  isSignedIn,
  userEmail,
  sessions,
  weapons,
  onSignIn,
  onDeleteSession,
  onClose,
}) => {
  const [filterMode, setFilterMode] = useState<ModeId | 'all'>('all');
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsExternal, setNeedsExternal] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const weaponMap = useMemo(() => buildWeaponMap(weapons), [weapons]);

  const filtered = useMemo(() => {
    if (filterMode === 'all') return sessions;
    return sessions.filter((s) => s.modeId === filterMode);
  }, [sessions, filterMode]);

  const personalBests = useMemo(() => {
    const map = new Map<ModeId, StoredTrainingSession>();
    for (const s of sessions) {
      const prev = map.get(s.modeId);
      if (!prev || s.score > prev.score) {
        map.set(s.modeId, s);
      }
    }
    return map;
  }, [sessions]);

  const chartData = useMemo(() => {
    const recent = [...filtered].slice(0, 14).reverse();
    if (recent.length < 2) return null;
    const w = 640;
    const h = 150;
    const padX = 28;
    const padY = 18;
    const maxScore = Math.max(100, ...recent.map((r) => r.score));

    const scorePts = recent.map((r, i) => {
      const x = padX + (i / (recent.length - 1)) * (w - padX * 2);
      const y = h - padY - (r.score / maxScore) * (h - padY * 2);
      return { x, y, r };
    });

    const accPts = recent.map((r, i) => {
      const x = padX + (i / (recent.length - 1)) * (w - padX * 2);
      const y = h - padY - (r.accuracy / 100) * (h - padY * 2);
      return { x, y, r };
    });

    const scorePath = scorePts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const accPath = accPts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');

    return { w, h, scorePts, accPts, scorePath, accPath, maxScore };
  }, [filtered]);

  if (!isOpen) return null;

  const handleSignIn = async () => {
    setAuthError(null);
    setNeedsExternal(false);
    const res = await onSignIn();
    if (!res.ok) {
      setAuthError(res.message || 'サインインに失敗しました。');
      if (res.needsExternalBrowser) setNeedsExternal(true);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await onDeleteSession(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#101622] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#00f5d4]/15 text-[#00f5d4]">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                戦績履歴・成長アナリティクス
              </h2>
              <p className="text-xs text-slate-400">
                {isSignedIn
                  ? `${userEmail ?? ''} のクラウド記録 (${sessions.length}件)`
                  : 'Googleサインインでモード別の自己ベストや命中率推移を記録'}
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

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {!isSignedIn ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800 bg-[#0b0f18] py-12 px-6 text-center">
              <Trophy className="mb-3 h-10 w-10 text-amber-400" />
              <h3 className="font-display text-base font-bold text-white">
                トレーニング記録をクラウドに保存しよう
              </h3>
              <p className="mt-1.5 max-w-md text-xs text-slate-400 leading-relaxed">
                Googleアカウントでサインインすると、各モードのハイスコア・命中率・ヘッドショット率・リコイルスムージング発動率の推移グラフと感度・武器設定が自動で同期されます。
              </p>

              <button
                type="button"
                onClick={handleSignIn}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-rose-400 transition"
              >
                <LogIn className="h-4 w-4" />
                Sign in with Google
              </button>

              {(needsExternal || isEmbeddedIframe()) && (
                <a
                  href={getStandaloneUrl()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#00f5d4] hover:underline"
                >
                  Open in Browser to Sign In
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}

              {authError && (
                <p className="mt-3 text-xs text-rose-300">{authError}</p>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {MODE_LIST.map((m) => {
                  const best = personalBests.get(m.id);
                  return (
                    <div
                      key={m.id}
                      className="rounded-lg border border-slate-800 bg-[#0b0f18] p-3"
                    >
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 truncate">
                        {m.shortName}
                      </div>
                      <div className="mt-1 font-mono-num text-lg font-bold text-white">
                        {best ? best.score.toLocaleString() : '—'}
                      </div>
                      <div className="mt-0.5 font-mono-num text-[11px] text-slate-400">
                        {best
                          ? `命中 ${best.accuracy.toFixed(1)}% · ${best.kills}K`
                          : '記録なし'}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    filterMode === 'all'
                      ? 'bg-rose-500 text-white'
                      : 'bg-slate-800/80 text-slate-400 hover:text-white'
                  }`}
                >
                  すべて ({sessions.length})
                </button>
                {MODE_LIST.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setFilterMode(m.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      filterMode === m.id
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-800/80 text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.shortName}
                  </button>
                ))}
              </div>

              {chartData ? (
                <div className="rounded-xl border border-slate-800 bg-[#0b0f18] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-display font-semibold text-slate-200">
                      直近セッション推移（スコア &amp; 命中率）
                    </span>
                    <div className="flex items-center gap-4 text-[11px] text-slate-400">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-rose-500" />
                        スコア (Max {chartData.maxScore.toLocaleString()})
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-[#00f5d4]" />
                        命中率 (%)
                      </span>
                    </div>
                  </div>
                  <svg
                    viewBox={`0 0 ${chartData.w} ${chartData.h}`}
                    className="w-full h-36 overflow-visible"
                  >
                    <line
                      x1={24}
                      y1={chartData.h - 18}
                      x2={chartData.w - 24}
                      y2={chartData.h - 18}
                      stroke="#1e293b"
                    />
                    <line
                      x1={24}
                      y1={chartData.h / 2}
                      x2={chartData.w - 24}
                      y2={chartData.h / 2}
                      stroke="#1e293b"
                      strokeDasharray="4 4"
                    />
                    <path
                      d={chartData.scorePath}
                      fill="none"
                      stroke="#f43f5e"
                      strokeWidth={2.2}
                    />
                    <path
                      d={chartData.accPath}
                      fill="none"
                      stroke="#00f5d4"
                      strokeWidth={1.8}
                      strokeDasharray="4 2"
                    />
                    {chartData.scorePts.map((p) => (
                      <circle
                        key={`sc-${p.r.id}`}
                        cx={p.x}
                        cy={p.y}
                        r={3.5}
                        fill="#f43f5e"
                      />
                    ))}
                    {chartData.accPts.map((p) => (
                      <circle
                        key={`ac-${p.r.id}`}
                        cx={p.x}
                        cy={p.y}
                        r={3}
                        fill="#00f5d4"
                      />
                    ))}
                  </svg>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800/80 bg-[#0b0f18] p-5 text-center text-xs text-slate-400">
                  2件以上のセッションを記録するとスコアと命中率の成長グラフが表示されます。
                </div>
              )}

              {filtered.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  まだこのモードの記録がありません。トレーニング後に「クラウドに記録を保存」を押してください。
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0c111b] text-[11px] uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5">日時</th>
                        <th className="px-3.5 py-2.5">モード</th>
                        <th className="px-3.5 py-2.5">武器 / アーマー</th>
                        <th className="px-3.5 py-2.5 text-right">スコア</th>
                        <th className="px-3.5 py-2.5 text-right">命中率</th>
                        <th className="px-3.5 py-2.5 text-right">HS率</th>
                        <th className="px-3.5 py-2.5 text-right">DPS</th>
                        <th className="px-3.5 py-2.5 text-right">スムージング</th>
                        <th className="px-3 py-2.5 text-right">削除</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 bg-[#0b0f18]">
                      {filtered.map((s) => {
                        const mode = MODES[s.modeId];
                        const weapon = weaponMap[s.weaponId];
                        const armor = ARMOR_TIERS[s.armorTier];
                        return (
                          <tr
                            key={s.id}
                            className="hover:bg-slate-800/40 transition"
                          >
                            <td className="px-3.5 py-2.5 font-mono-num text-slate-400 whitespace-nowrap">
                              {new Date(s.createdAtMs).toLocaleString('ja-JP', {
                                month: '2-digit',
                                day: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="px-3.5 py-2.5 font-medium text-white whitespace-nowrap">
                              {mode?.shortName ?? s.modeId}
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                              <span className="text-slate-200">
                                {weapon?.name ?? s.weaponId}
                              </span>
                              <span
                                className="ml-2 inline-block h-2 w-2 rounded-full"
                                style={{ backgroundColor: armor?.colorHex ?? '#fff' }}
                                title={armor?.label}
                              />
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono-num font-bold text-rose-400">
                              {s.score.toLocaleString()}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono-num text-[#00f5d4]">
                              {s.accuracy.toFixed(1)}%
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono-num text-amber-300">
                              {s.headshotRate.toFixed(1)}%
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono-num text-slate-200">
                              {s.dps.toFixed(0)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-mono-num text-cyan-300">
                              {s.smoothingActivePct.toFixed(0)}%
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                type="button"
                                disabled={deletingId === s.id}
                                onClick={() => handleDelete(s.id)}
                                className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-400 disabled:opacity-40 transition"
                                title="この記録を削除"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
