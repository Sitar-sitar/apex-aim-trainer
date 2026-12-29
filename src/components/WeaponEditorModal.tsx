import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEFAULT_WEAPON_IDS,
  DEFAULT_WEAPON_LIST,
  WEAPON_ARCHETYPE_META,
  WEAPON_ARCHETYPE_ORDER,
  createNewWeaponTemplate,
  sanitizeWeaponDefinition,
} from '../data/weapons';
import { getStandaloneUrl } from '../lib/firebase';
import type {
  RecoilStep,
  SpreadPattern,
  WeaponArchetype,
  WeaponDefinition,
} from '../types/game';
import { RecoilPatternPreview } from './RecoilPatternPreview';

interface Props {
  isOpen: boolean;
  weapons: WeaponDefinition[];
  selectedWeaponId: string;
  isSignedIn: boolean;
  userEmail: string | null;
  onApplyLocalWeapon: (weapon: WeaponDefinition) => void;
  onSaveWeaponToCloud: (weapon: WeaponDefinition) => Promise<{
    ok: boolean;
    needsExternalBrowser?: boolean;
    message?: string;
  }>;
  onResetOrDeleteWeapon: (weaponId: string) => Promise<{
    ok: boolean;
    message?: string;
  }>;
  onClose: () => void;
}

const ARCHETYPES: { id: WeaponArchetype; label: string }[] =
  WEAPON_ARCHETYPE_ORDER.map((id) => ({
    id,
    label: WEAPON_ARCHETYPE_META[id].editorLabel,
  }));

const ACCENTS = ['#f43f5e', '#38bdf8', '#f59e0b', '#a855f7', '#00f5d4', '#22c55e'];

export const WeaponEditorModal: React.FC<Props> = ({
  isOpen,
  weapons,
  selectedWeaponId,
  isSignedIn,
  userEmail,
  onApplyLocalWeapon,
  onSaveWeaponToCloud,
  onResetOrDeleteWeapon,
  onClose,
}) => {
  const [draft, setDraft] = useState<WeaponDefinition>(
    () => weapons.find((w) => w.id === selectedWeaponId) ?? weapons[0] ?? DEFAULT_WEAPON_LIST[0]
  );
  const [filterArchetype, setFilterArchetype] = useState<'all' | WeaponArchetype>('all');
  const [patternText, setPatternText] = useState('');
  const [patternError, setPatternError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [statusKind, setStatusKind] = useState<'ok' | 'err'>('ok');
  const [showBrowserLink, setShowBrowserLink] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const found =
      weapons.find((w) => w.id === selectedWeaponId) ??
      weapons[0] ??
      DEFAULT_WEAPON_LIST[0];
    setDraft(found);
    setPatternText(JSON.stringify(found.recoilPattern, null, 2));
    setPatternError(null);
    setStatusMsg(null);
  }, [isOpen, selectedWeaponId]);

  if (!isOpen) return null;

  const selectWeaponForEdit = (w: WeaponDefinition) => {
    setDraft(w);
    setPatternText(JSON.stringify(w.recoilPattern, null, 2));
    setPatternError(null);
    setStatusMsg(null);
    setShowBrowserLink(false);
  };

  const updateField = <K extends keyof WeaponDefinition>(
    key: K,
    val: WeaponDefinition[K]
  ) => {
    setStatusMsg(null);
    setDraft((prev) => ({ ...prev, [key]: val }));
  };

  const scaleRecoil = (axis: 'dx' | 'dy', factor: number) => {
    const nextPattern: RecoilStep[] = draft.recoilPattern.map((step) => ({
      dx: axis === 'dx' ? Number((step.dx * factor).toFixed(3)) : step.dx,
      dy: axis === 'dy' ? Number((step.dy * factor).toFixed(3)) : step.dy,
    }));
    setDraft((prev) => ({ ...prev, recoilPattern: nextPattern }));
    setPatternText(JSON.stringify(nextPattern, null, 2));
    setPatternError(null);
  };

  const handlePatternTextChange = (text: string) => {
    setPatternText(text);
    try {
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setPatternError('1つ以上の { "dx": 数値, "dy": 数値 } 配列を入力してください');
        return;
      }
      const normalized: RecoilStep[] = parsed.slice(0, 60).map((item) => ({
        dx: Number(item.dx ?? 0),
        dy: Number(item.dy ?? 0),
      }));
      if (normalized.some((p) => !Number.isFinite(p.dx) || !Number.isFinite(p.dy))) {
        setPatternError('dx と dy は有効な数値にしてください');
        return;
      }
      setPatternError(null);
      setDraft((prev) => ({ ...prev, recoilPattern: normalized }));
    } catch {
      setPatternError('JSON構文エラー（修正するとプレビューに反映されます）');
    }
  };

  const handleCreateNew = () => {
    const created = createNewWeaponTemplate('ar');
    selectWeaponForEdit(created);
    onApplyLocalWeapon(created);
    setStatusKind('ok');
    setStatusMsg(`新規武器「${created.name}」を追加しました。編集して保存できます。`);
  };

  const handleDuplicate = () => {
    const copy = sanitizeWeaponDefinition({
      ...draft,
      id: `${draft.id.slice(0, 28)}_v2`,
      name: `${draft.name.slice(0, 32)} Custom`,
      isCustom: true,
    });
    selectWeaponForEdit(copy);
    onApplyLocalWeapon(copy);
    setStatusKind('ok');
    setStatusMsg(`「${copy.name}」として複製しました。`);
  };

  const handleExportJson = () => {
    const clean = sanitizeWeaponDefinition(draft);
    const { isCustom: _ignored, ...exportable } = clean;
    const blob = new Blob([JSON.stringify(exportable, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${clean.id}.weapon.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = sanitizeWeaponDefinition({ ...parsed, isCustom: true });
      selectWeaponForEdit(imported);
      onApplyLocalWeapon(imported);
      setStatusKind('ok');
      setStatusMsg(`JSONから「${imported.name}」を読み込みました。`);
    } catch {
      setStatusKind('err');
      setStatusMsg('JSONファイルの読み込みに失敗しました。形式を確認してください。');
    } finally {
      e.target.value = '';
    }
  };

  const handleApplyOnly = () => {
    if (patternError) return;
    const clean = sanitizeWeaponDefinition({ ...draft, isCustom: true });
    setDraft(clean);
    onApplyLocalWeapon(clean);
    setStatusKind('ok');
    setStatusMsg(`「${clean.name}」をこのセッションに即時反映しました。`);
  };

  const handleSaveCloud = async () => {
    if (patternError || saving) return;
    setSaving(true);
    setStatusMsg(null);
    setShowBrowserLink(false);
    try {
      const clean = sanitizeWeaponDefinition({ ...draft, isCustom: true });
      setDraft(clean);
      onApplyLocalWeapon(clean);
      const res = await onSaveWeaponToCloud(clean);
      if (res.ok) {
        setStatusKind('ok');
        setStatusMsg(res.message || `「${clean.name}」をクラウドに保存しました。`);
      } else {
        setStatusKind('err');
        setStatusMsg(res.message || 'クラウド保存に失敗しました。');
        if (res.needsExternalBrowser) setShowBrowserLink(true);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleResetOrDelete = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      const isDefault = DEFAULT_WEAPON_IDS.has(draft.id);
      const res = await onResetOrDeleteWeapon(draft.id);
      if (isDefault) {
        const base =
          DEFAULT_WEAPON_LIST.find((w) => w.id === draft.id) ??
          DEFAULT_WEAPON_LIST[0];
        selectWeaponForEdit(base);
      } else {
        selectWeaponForEdit(DEFAULT_WEAPON_LIST[0]);
      }
      setStatusKind(res.ok ? 'ok' : 'err');
      setStatusMsg(
        res.message ||
          (isDefault ? '初期バランスへリセットしました。' : 'カスタム武器を削除しました。')
      );
    } finally {
      setSaving(false);
    }
  };

  const isBuiltIn = DEFAULT_WEAPON_IDS.has(draft.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
      <div className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-700/80 bg-[#101622] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#00f5d4]/15 text-[#00f5d4]">
              <Wrench className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-white">
                武器データ管理・バランスエディタ
              </h2>
              <p className="text-xs text-slate-400">
                既存武器のシーズン調整（ダメージ・RPM・リコイル）や新規武器の追加・JSON入出力が可能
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

        {/* Main Split Layout */}
        <div className="flex flex-1 flex-col md:flex-row overflow-hidden">
          {/* Left Weapon List */}
          <aside className="w-full md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-slate-800 bg-[#0b0f18] p-3 overflow-y-auto space-y-2">
            <div className="flex items-center justify-between px-1 pb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                登録武器 ({weapons.length})
              </span>
              <button
                type="button"
                onClick={handleCreateNew}
                className="inline-flex items-center gap-1 rounded bg-rose-500/20 border border-rose-500/40 px-2 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/30 transition cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                新規追加
              </button>
            </div>

            <div className="flex flex-wrap gap-1 pb-1">
              <button
                type="button"
                onClick={() => setFilterArchetype('all')}
                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                  filterArchetype === 'all'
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
                  onClick={() => setFilterArchetype(arch)}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                    filterArchetype === arch
                      ? 'bg-[#00f5d4]/20 text-[#00f5d4] border border-[#00f5d4]/50'
                      : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {WEAPON_ARCHETYPE_META[arch].shortLabel}
                </button>
              ))}
            </div>

            <div className="flex md:flex-col gap-1.5 overflow-x-auto md:overflow-x-visible pb-1 md:pb-0">
              {weapons
                .filter(
                  (w) =>
                    filterArchetype === 'all' || w.archetype === filterArchetype
                )
                .map((w) => {
                  const active = w.id === draft.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => selectWeaponForEdit(w)}
                      className={`shrink-0 md:w-full rounded-lg border px-3 py-2 text-left transition cursor-pointer ${
                        active
                          ? 'border-slate-500 bg-slate-800/90'
                          : 'border-slate-800/90 bg-[#101622] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className="font-display text-xs font-bold truncate"
                          style={{ color: w.accentColor }}
                        >
                          {w.name}
                        </span>
                        {w.isCustom && (
                          <span className="rounded bg-[#00f5d4]/15 px-1 py-0.2 text-[9px] font-bold text-[#00f5d4]">
                            MOD
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono-num text-[10px] text-slate-400">
                        {w.rpm} RPM · {w.bodyDamage}/{w.headDamage} DMG
                      </div>
                    </button>
                  );
                })}
            </div>

            <div className="pt-2 border-t border-slate-800/80 flex gap-1.5">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-slate-800/90 px-2 py-1.5 text-[11px] text-slate-300 hover:bg-slate-700 transition cursor-pointer"
              >
                <Download className="h-3 w-3" />
                JSON出力
              </button>
              <label className="flex-1 inline-flex items-center justify-center gap-1 rounded bg-slate-800/90 px-2 py-1.5 text-[11px] text-slate-300 hover:bg-slate-700 transition cursor-pointer">
                <Upload className="h-3 w-3" />
                読込
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </label>
            </div>
          </aside>

          {/* Right Form Area */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Identity row */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  武器名
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={draft.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0f18] px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  モデル / カテゴリメモ
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={draft.inspiredBy}
                  onChange={(e) => updateField('inspiredBy', e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0f18] px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  3Dモデル＆銃声アーキタイプ
                </label>
                <select
                  value={draft.archetype}
                  onChange={(e) =>
                    updateField('archetype', e.target.value as WeaponArchetype)
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#0b0f18] px-3 py-1.5 text-xs text-white"
                >
                  {ARCHETYPES.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Core Combat Stats */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">レート (RPM)</label>
                <input
                  type="number"
                  min={30}
                  max={1800}
                  value={draft.rpm}
                  onChange={(e) => updateField('rpm', Number(e.target.value))}
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">マガジン弾数</label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={draft.magSize}
                  onChange={(e) => updateField('magSize', Number(e.target.value))}
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">胴体ダメージ</label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={draft.bodyDamage}
                  onChange={(e) =>
                    updateField('bodyDamage', Number(e.target.value))
                  }
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">頭ダメージ</label>
                <input
                  type="number"
                  min={1}
                  max={400}
                  value={draft.headDamage}
                  onChange={(e) =>
                    updateField('headDamage', Number(e.target.value))
                  }
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">リロード秒</label>
                <input
                  type="number"
                  step="0.05"
                  min={0.3}
                  max={6}
                  value={draft.reloadSec}
                  onChange={(e) =>
                    updateField('reloadSec', Number(e.target.value))
                  }
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">ADS倍率</label>
                <input
                  type="number"
                  step="0.05"
                  min={1.0}
                  max={4.0}
                  value={draft.adsZoom}
                  onChange={(e) => updateField('adsZoom', Number(e.target.value))}
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">
                  ADS移動速度倍率
                </label>
                <input
                  type="number"
                  step="0.05"
                  min={0.25}
                  max={1.2}
                  value={draft.adsStrafeMult}
                  onChange={(e) =>
                    updateField('adsStrafeMult', Number(e.target.value))
                  }
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">
                  ペレット数 (1=単弾)
                </label>
                <input
                  type="number"
                  min={1}
                  max={16}
                  value={draft.pellets}
                  onChange={(e) => updateField('pellets', Number(e.target.value))}
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>

              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">
                  バースト発数 (1=通常)
                </label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={draft.burstCount}
                  onChange={(e) =>
                    updateField('burstCount', Number(e.target.value))
                  }
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5">
                <label className="text-[10px] text-slate-400">
                  バースト間隔 (秒)
                </label>
                <input
                  type="number"
                  step="0.02"
                  min={0}
                  max={1.5}
                  value={draft.burstDelaySec}
                  onChange={(e) =>
                    updateField('burstDelaySec', Number(e.target.value))
                  }
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                />
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0b0f18] p-2.5 sm:col-span-2">
                <label className="text-[10px] text-slate-400">
                  拡散パターン形状
                </label>
                <select
                  value={draft.spreadPattern}
                  onChange={(e) =>
                    updateField(
                      'spreadPattern',
                      e.target.value as SpreadPattern
                    )
                  }
                  className="mt-1 w-full rounded bg-slate-900 px-2 py-1 text-xs text-white border border-slate-700"
                >
                  <option value="cone">通常円形 (SMG / AR / LMG / Sniper / Pistol)</option>
                  <option value="star">星型11発 (Peacekeeper系)</option>
                  <option value="horizontal">横一列 (Mastiff 8発 / Triple Take 3発)</option>
                  <option value="triangle">三角3発 (Mozambique系)</option>
                  <option value="figure8">8の字8発 (EVA-8系)</option>
                </select>
              </div>
            </div>

            {/* Flags & Accent color */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0b0f18] px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.isAuto}
                    onChange={(e) => updateField('isAuto', e.target.checked)}
                    className="accent-rose-500"
                  />
                  <span>長押し連射（オート/連続バースト）</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.hasRampUp}
                    onChange={(e) => updateField('hasRampUp', e.target.checked)}
                    className="accent-lime-400"
                  />
                  <span>チャージ / スピンアップ加速 (ネメシス・ディヴォーション型)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.hasChoke}
                    onChange={(e) => updateField('hasChoke', e.target.checked)}
                    className="accent-purple-500"
                  />
                  <span>ADSチョーク収束</span>
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400 mr-1">テーマ色:</span>
                {ACCENTS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => updateField('accentColor', hex)}
                    className={`h-4 w-4 rounded-full border-2 ${
                      draft.accentColor.toLowerCase() === hex
                        ? 'border-white scale-110'
                        : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* Recoil & Recoil Smoothing Editor */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-5 rounded-xl border border-slate-800 bg-[#0b0f18] p-4">
              <div className="lg:col-span-2 flex flex-col items-center justify-center">
                <RecoilPatternPreview weapon={draft} recoilSmoothingEnabled />
                <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scaleRecoil('dy', 0.9)}
                    className="rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                  >
                    縦 -10%
                  </button>
                  <button
                    type="button"
                    onClick={() => scaleRecoil('dy', 1.1)}
                    className="rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                  >
                    縦 +10%
                  </button>
                  <button
                    type="button"
                    onClick={() => scaleRecoil('dx', 0.9)}
                    className="rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                  >
                    横 -10%
                  </button>
                  <button
                    type="button"
                    onClick={() => scaleRecoil('dx', 1.1)}
                    className="rounded bg-slate-800 px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-700"
                  >
                    横 +10%
                  </button>
                </div>
              </div>

              <div className="lg:col-span-3 space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400">
                      スムージング開始 (°/s)
                    </label>
                    <input
                      type="number"
                      step="0.2"
                      min={0.5}
                      max={25}
                      value={draft.smoothingMinDegPerSec}
                      onChange={(e) =>
                        updateField(
                          'smoothingMinDegPerSec',
                          Number(e.target.value)
                        )
                      }
                      className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">
                      最大発動速度 (°/s)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={1}
                      max={40}
                      value={draft.smoothingFullDegPerSec}
                      onChange={(e) =>
                        updateField(
                          'smoothingFullDegPerSec',
                          Number(e.target.value)
                        )
                      }
                      className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">
                      最大軽減率 (0〜0.98)
                    </label>
                    <input
                      type="number"
                      step="0.02"
                      min={0}
                      max={0.98}
                      value={draft.smoothingMaxReduction}
                      onChange={(e) =>
                        updateField(
                          'smoothingMaxReduction',
                          Number(e.target.value)
                        )
                      }
                      className="mt-1 w-full rounded bg-slate-900 px-2 py-1 font-mono-num text-xs text-white border border-slate-700"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-slate-300">
                      リコイルパターン配列 JSON (`dx`: 横, `dy`: 縦 / 最大60発)
                    </label>
                    <span className="font-mono-num text-[10px] text-slate-500">
                      {draft.recoilPattern.length} steps
                    </span>
                  </div>
                  <textarea
                    rows={5}
                    value={patternText}
                    onChange={(e) => handlePatternTextChange(e.target.value)}
                    spellCheck={false}
                    className="w-full rounded-lg border border-slate-700 bg-[#080c14] p-2.5 font-mono-num text-[11px] text-cyan-200 focus:border-[#00f5d4] focus:outline-none"
                  />
                  {patternError && (
                    <p className="mt-1 text-[11px] text-rose-400">
                      {patternError}
                    </p>
                  )}
                </div>
              </div>
            </div>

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
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0c111b] px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDuplicate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 transition"
            >
              <Copy className="h-3.5 w-3.5" />
              複製して新規作成
            </button>
            <button
              type="button"
              disabled={saving || (isBuiltIn && !draft.isCustom)}
              onClick={handleResetOrDelete}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10 disabled:opacity-40 transition"
            >
              {isBuiltIn ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" />
                  初期値へ戻す
                </>
              ) : (
                <>
                  <Trash2 className="h-3.5 w-3.5" />
                  削除
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={Boolean(patternError)}
              onClick={handleApplyOnly}
              className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 disabled:opacity-40 transition"
            >
              このセッションに反映
            </button>
            <button
              type="button"
              disabled={saving || Boolean(patternError)}
              onClick={handleSaveCloud}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#00f5d4]/50 bg-[#00f5d4]/15 px-4 py-2 text-xs font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/25 disabled:opacity-40 transition"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              {saving
                ? '保存中...'
                : isSignedIn
                  ? `クラウドに保存 (${userEmail ?? 'ログイン済'})`
                  : 'Googleサインインして保存'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
