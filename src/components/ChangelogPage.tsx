import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Crosshair,
  History,
  Sparkles,
  Tag,
} from 'lucide-react';
import {
  CHANGELOG_CATEGORY_META,
  CHANGELOG_CATEGORY_ORDER,
  CHANGELOG_ENTRIES,
  LATEST_APP_VERSION,
  type ChangelogCategory,
} from '../data/changelog';

interface Props {
  onBackToLobby: () => void;
}

export const ChangelogPage: React.FC<Props> = ({ onBackToLobby }) => {
  const [selectedCategory, setSelectedCategory] = useState<
    'all' | ChangelogCategory
  >('all');

  const filteredEntries = useMemo(() => {
    if (selectedCategory === 'all') return CHANGELOG_ENTRIES;
    return CHANGELOG_ENTRIES.filter(
      (entry) =>
        entry.categories.includes(selectedCategory) ||
        entry.items.some((item) => item.category === selectedCategory)
    );
  }, [selectedCategory]);

  const totalItemsCount = useMemo(
    () => CHANGELOG_ENTRIES.reduce((sum, e) => sum + e.items.length, 0),
    []
  );

  return (
    <div className="min-h-screen bg-[#0b0e14] text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(244,63,94,0.12),transparent_48%),radial-gradient(ellipse_at_bottom_left,rgba(0,245,212,0.08),transparent_45%)]" />

      {/* Header */}
      <header className="relative z-10 border-b border-slate-800/80 bg-[#0b0e14]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-3">
            <div className="tactical-clip-sm flex h-10 w-10 items-center justify-center bg-rose-500 text-white shadow-lg shadow-rose-500/25">
              <Crosshair className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-lg font-bold tracking-wider text-white">
                  APEX AIM LAB
                </span>
                <span className="rounded border border-[#00f5d4]/40 bg-[#00f5d4]/10 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-[#00f5d4]">
                  {LATEST_APP_VERSION}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                アップデート履歴・パッチノート
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToLobby}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-[#00f5d4]/60 hover:bg-slate-800 transition cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#00f5d4]" />
            <span>ロビーに戻る</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
        {/* Title & Summary Card */}
        <section className="rounded-xl border border-slate-800/90 bg-[#101622]/90 p-5 sm:p-6 shadow-xl">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/10 px-2.5 py-0.5 font-display text-[10px] font-bold tracking-widest text-rose-300 uppercase">
                <History className="h-3 w-3" />
                CHANGELOG / PATCH NOTES
              </div>
              <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
                更新履歴
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                APEX AIM LAB (MnK Edition) の機能追加・武器バランス調整・ムーブメント物理アップデート・不具合修正の記録です。
              </p>
            </div>

            <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/70 px-4 py-2.5">
              <div className="text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  最新バージョン
                </div>
                <div className="font-mono-num text-base font-bold text-[#00f5d4]">
                  {LATEST_APP_VERSION}
                </div>
              </div>
              <div className="h-7 w-px bg-slate-800" />
              <div className="text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  リリース数
                </div>
                <div className="font-mono-num text-base font-bold text-white">
                  {CHANGELOG_ENTRIES.length}
                </div>
              </div>
              <div className="h-7 w-px bg-slate-800" />
              <div className="text-center">
                <div className="text-[10px] uppercase tracking-wider text-slate-500">
                  変更項目
                </div>
                <div className="font-mono-num text-base font-bold text-rose-400">
                  {totalItemsCount}
                </div>
              </div>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-4">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 mr-1">
              <Tag className="h-3.5 w-3.5" />
              絞り込み:
            </span>
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-md border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                selectedCategory === 'all'
                  ? 'border-[#00f5d4] bg-[#00f5d4]/15 text-[#00f5d4]'
                  : 'border-slate-700/80 bg-slate-900/80 text-slate-400 hover:border-slate-600 hover:text-slate-200'
              }`}
            >
              すべて ({CHANGELOG_ENTRIES.length})
            </button>
            {CHANGELOG_CATEGORY_ORDER.map((cat) => {
              const meta = CHANGELOG_CATEGORY_META[cat];
              const count = CHANGELOG_ENTRIES.filter(
                (e) =>
                  e.categories.includes(cat) ||
                  e.items.some((i) => i.category === cat)
              ).length;
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-md border px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? meta.activeClass
                      : 'border-slate-700/80 bg-slate-900/80 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                  }`}
                >
                  {meta.label} ({count})
                </button>
              );
            })}
          </div>
        </section>

        {/* Timeline List */}
        <section className="relative space-y-4">
          <div className="pointer-events-none absolute top-4 bottom-4 left-[15px] hidden sm:block w-px bg-gradient-to-b from-[#00f5d4]/60 via-slate-700/70 to-transparent" />

          {filteredEntries.map((entry, idx) => {
            const isLatest =
              selectedCategory === 'all' && idx === 0
                ? true
                : entry.version === LATEST_APP_VERSION;
            const visibleItems =
              selectedCategory === 'all'
                ? entry.items
                : entry.items.filter((i) => i.category === selectedCategory);
            const itemsToRender =
              visibleItems.length > 0 ? visibleItems : entry.items;

            return (
              <article
                key={entry.version}
                className="relative sm:pl-10"
              >
                {/* Timeline Dot */}
                <div
                  className={`hidden sm:flex absolute left-[9px] top-6 h-3.5 w-3.5 items-center justify-center rounded-full border-2 ${
                    isLatest
                      ? 'border-[#00f5d4] bg-[#00f5d4]/30 shadow-[0_0_10px_rgba(0,245,212,0.55)]'
                      : 'border-slate-600 bg-[#0b0e14]'
                  }`}
                />

                <div
                  className={`rounded-xl border p-5 transition ${
                    isLatest
                      ? 'border-[#00f5d4]/45 bg-[#111927]/95 shadow-lg shadow-[#00f5d4]/5'
                      : 'border-slate-800/90 bg-[#101622]/85 hover:border-slate-700/90'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-0.5 font-mono-num text-xs font-bold text-white">
                        {entry.version}
                      </span>
                      {isLatest && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#00f5d4]/50 bg-[#00f5d4]/15 px-2 py-0.5 font-display text-[10px] font-bold tracking-wider text-[#00f5d4]">
                          <Sparkles className="h-3 w-3" />
                          LATEST
                        </span>
                      )}
                      {entry.categories.map((cat) => (
                        <span
                          key={cat}
                          className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${CHANGELOG_CATEGORY_META[cat].badgeClass}`}
                        >
                          {CHANGELOG_CATEGORY_META[cat].label}
                        </span>
                      ))}
                    </div>

                    <div className="inline-flex items-center gap-1.5 font-mono-num text-xs text-slate-400">
                      <Calendar className="h-3.5 w-3.5 text-slate-500" />
                      <span>{entry.date}</span>
                    </div>
                  </div>

                  <h2 className="mt-3 font-display text-base sm:text-lg font-bold text-white">
                    {entry.title}
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400 leading-relaxed">
                    {entry.summary}
                  </p>

                  <ul className="mt-4 space-y-2 border-t border-slate-800/80 pt-3.5">
                    {itemsToRender.map((item, itemIdx) => (
                      <li
                        key={`${entry.version}-${itemIdx}`}
                        className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-200 leading-relaxed"
                      >
                        <span
                          className={`mt-0.5 shrink-0 rounded border px-1.5 py-0.2 text-[10px] font-semibold ${CHANGELOG_CATEGORY_META[item.category].badgeClass}`}
                        >
                          {CHANGELOG_CATEGORY_META[item.category].label}
                        </span>
                        <span>{item.text}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </section>

        {/* Bottom Back CTA */}
        <div className="flex justify-center pt-2 pb-6">
          <button
            type="button"
            onClick={onBackToLobby}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-5 py-2.5 text-xs font-semibold text-slate-200 hover:border-[#00f5d4]/60 hover:bg-slate-800 transition cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 text-[#00f5d4]" />
            <span>ロビーに戻ってトレーニングする</span>
          </button>
        </div>
      </main>
    </div>
  );
};
