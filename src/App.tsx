import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  Crosshair,
  ExternalLink,
  Flame,
  History,
  Keyboard,
  Lock,
  LogIn,
  LogOut,
  Play,
  Shield,
  Sliders,
  Sparkles,
  Target,
  Wrench,
  Zap,
} from 'lucide-react';
import { AimAssistAdminModal } from './components/AimAssistAdminModal';
import { AnalyticsModal } from './components/AnalyticsModal';
import { ChangelogPage } from './components/ChangelogPage';
import { RecoilPatternPreview } from './components/RecoilPatternPreview';
import { ResultsScreen } from './components/ResultsScreen';
import { SettingsModal, type SettingsTab } from './components/SettingsModal';
import { TrainingArena } from './components/TrainingArena';
import { WeaponEditorModal } from './components/WeaponEditorModal';
import { LATEST_APP_VERSION } from './data/changelog';
import {
  ARMOR_LIST,
  DEFAULT_SETTINGS,
  MODE_LIST,
  MODES,
} from './data/modes';
import {
  DEFAULT_WEAPON_LIST,
  WEAPON_ARCHETYPE_META,
  WEAPON_ARCHETYPE_ORDER,
  WEAPON_PATCH_VERSION,
  calcCmPer360,
  getWeaponOrFallback,
  mergeWeaponsWithOverrides,
} from './data/weapons';
import {
  deleteTrainingSession,
  deleteUserWeapon,
  getCurrentUser,
  getStandaloneUrl,
  initFirebase,
  isEmbeddedIframe,
  saveTrainingSession,
  saveUserSettings,
  saveUserWeapon,
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
  subscribeUserSessions,
  subscribeUserSettings,
  subscribeUserWeapons,
} from './lib/firebase';
import type {
  AimAssistConfig,
  ArmorTier,
  DummyFireMode,
  ModeId,
  SessionResult,
  StoredTrainingSession,
  UserSettings,
  WeaponArchetype,
  WeaponDefinition,
  WeaponId,
} from './types/game';

const AIM_ASSIST_STORAGE_KEY = 'apex_aim_lab_aim_assist_v1';
const AIM_ASSIST_VISIBLE_STORAGE_KEY = 'apex_aim_lab_aim_assist_visible_v1';

function loadInitialAimAssist(): AimAssistConfig {
  try {
    const raw = window.localStorage.getItem(AIM_ASSIST_STORAGE_KEY);
    if (!raw) return { enabled: false, strength: 0.3 };
    const parsed = JSON.parse(raw) as Partial<AimAssistConfig>;
    const strength =
      typeof parsed.strength === 'number' && Number.isFinite(parsed.strength)
        ? Math.max(0.1, Math.min(1.0, Math.round(parsed.strength * 20) / 20))
        : 0.3;
    return { enabled: Boolean(parsed.enabled), strength };
  } catch {
    return { enabled: false, strength: 0.3 };
  }
}

function loadInitialAimAssistVisible(): boolean {
  try {
    const raw = window.localStorage.getItem(AIM_ASSIST_VISIBLE_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

type Screen = 'lobby' | 'training' | 'results' | 'changelog';

function getInitialScreen(): Screen {
  try {
    if (window.location.pathname === '/changelog') {
      return 'changelog';
    }
  } catch {
    // Ignore non-browser environments
  }
  return 'lobby';
}

export default function App() {
  const [screen, setScreen] = useState<Screen>(getInitialScreen);

  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname === '/changelog') {
        setScreen('changelog');
      } else {
        setScreen((prev) => (prev === 'changelog' ? 'lobby' : prev));
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openChangelog = () => {
    setScreen('changelog');
    try {
      if (window.location.pathname !== '/changelog') {
        window.history.pushState({}, '', '/changelog');
      }
    } catch {
      // Ignore history API restrictions
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeChangelogToLobby = () => {
    setScreen('lobby');
    try {
      if (window.location.pathname === '/changelog') {
        window.history.pushState({}, '', '/');
      }
    } catch {
      // Ignore history API restrictions
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const [selectedMode, setSelectedMode] = useState<ModeId>('close_strafe');
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('r99_smg');
  const [weaponCategoryFilter, setWeaponCategoryFilter] = useState<
    'all' | WeaponArchetype
  >('all');
  const [armorTier, setArmorTier] = useState<ArmorTier>('purple');
  const [dummyFireMode, setDummyFireMode] = useState<DummyFireMode>('normal');
  const [aimAssist, setAimAssist] = useState<AimAssistConfig>(loadInitialAimAssist);
  const [aimAssistVisible, setAimAssistVisible] = useState<boolean>(
    loadInitialAimAssistVisible
  );
  const [aimAssistAdminOpen, setAimAssistAdminOpen] = useState(false);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    try {
      window.localStorage.setItem(AIM_ASSIST_STORAGE_KEY, JSON.stringify(aimAssist));
    } catch {
      // Ignore storage quota/access errors
    }
  }, [aimAssist]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        AIM_ASSIST_VISIBLE_STORAGE_KEY,
        String(aimAssistVisible)
      );
    } catch {
      // Ignore storage quota/access errors
    }
  }, [aimAssistVisible]);

  const handleConfirmAimAssistVisibility = (nextVisible: boolean) => {
    setAimAssistVisible(nextVisible);
    if (!nextVisible) {
      setAimAssist((prev) => (prev.enabled ? { ...prev, enabled: false } : prev));
    }
  };

  const effectiveAimAssist = useMemo<AimAssistConfig>(
    () => (aimAssistVisible ? aimAssist : { ...aimAssist, enabled: false }),
    [aimAssist, aimAssistVisible]
  );
  const [weapons, setWeapons] = useState<WeaponDefinition[]>(DEFAULT_WEAPON_LIST);
  const [lastResult, setLastResult] = useState<SessionResult | null>(null);
  const [arenaKey, setArenaKey] = useState(1);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] =
    useState<SettingsTab>('general');
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [weaponEditorOpen, setWeaponEditorOpen] = useState(false);

  const openSettingsAt = (tab: SettingsTab) => {
    setSettingsInitialTab(tab);
    setSettingsOpen(true);
  };

  const [user, setUser] = useState<User | null>(null);
  const [sessions, setSessions] = useState<StoredTrainingSession[]>([]);
  const [authNotice, setAuthNotice] = useState<{
    message: string;
    needsExternalBrowser?: boolean;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let unsubAuth: (() => void) | null = null;
    let unsubSessions: (() => void) | null = null;
    let unsubSettings: (() => void) | null = null;
    let unsubWeapons: (() => void) | null = null;

    initFirebase().then((ready) => {
      if (cancelled || !ready) return;

      unsubAuth = subscribeAuthState((nextUser) => {
        unsubSessions?.();
        unsubSessions = null;
        unsubSettings?.();
        unsubSettings = null;
        unsubWeapons?.();
        unsubWeapons = null;
        setUser(nextUser);

        if (!nextUser) {
          setSessions([]);
          setWeapons(DEFAULT_WEAPON_LIST);
          return;
        }

        unsubSessions = subscribeUserSessions(
          nextUser.uid,
          (items) => setSessions(items),
          (err) => console.error('Session subscription error:', err.message)
        );

        unsubSettings = subscribeUserSettings(
          nextUser.uid,
          (cloudSettings) => {
            if (cloudSettings) {
              setSettings(cloudSettings);
            }
          },
          (err) => console.error('Settings subscription error:', err.message)
        );

        unsubWeapons = subscribeUserWeapons(
          nextUser.uid,
          (cloudOverrides) => {
            setWeapons(mergeWeaponsWithOverrides(cloudOverrides));
          },
          (err) => console.error('Weapons subscription error:', err.message)
        );
      });
    });

    return () => {
      cancelled = true;
      unsubAuth?.();
      unsubSessions?.();
      unsubSettings?.();
      unsubWeapons?.();
    };
  }, []);

  const ensureSignedInUser = async (): Promise<{
    user: User | null;
    needsExternalBrowser?: boolean;
    errorMessage?: string;
  }> => {
    const current = getCurrentUser();
    if (current) {
      return { user: current };
    }
    return signInWithGoogle();
  };

  const handleHeaderSignIn = async () => {
    setAuthNotice(null);
    const res = await signInWithGoogle();
    if (!res.user && res.errorMessage) {
      setAuthNotice({
        message: res.errorMessage,
        needsExternalBrowser: res.needsExternalBrowser,
      });
    }
    return {
      ok: Boolean(res.user),
      needsExternalBrowser: res.needsExternalBrowser,
      message: res.errorMessage,
    };
  };

  const handleSaveSettingsToCloud = async (nextSettings: UserSettings) => {
    const authRes = await ensureSignedInUser();
    if (!authRes.user) {
      return {
        ok: false,
        needsExternalBrowser: authRes.needsExternalBrowser,
        message:
          authRes.errorMessage || '保存するにはGoogleサインインが必要です。',
      };
    }
    try {
      await saveUserSettings(nextSettings, authRes.user);
      return { ok: true, message: '感度・クロスヘア設定をクラウドに保存しました。' };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? `保存エラー: ${err.message}`
            : '設定の保存に失敗しました。',
      };
    }
  };

  const handleApplyLocalWeapon = (updated: WeaponDefinition) => {
    setWeapons((prev) => {
      const exists = prev.some((w) => w.id === updated.id);
      if (exists) {
        return prev.map((w) => (w.id === updated.id ? updated : w));
      }
      return [...prev, updated];
    });
    setSelectedWeapon(updated.id);
  };

  const handleSaveWeaponToCloud = async (weapon: WeaponDefinition) => {
    const authRes = await ensureSignedInUser();
    if (!authRes.user) {
      return {
        ok: false,
        needsExternalBrowser: authRes.needsExternalBrowser,
        message:
          authRes.errorMessage || '武器を保存するにはGoogleサインインが必要です。',
      };
    }
    try {
      await saveUserWeapon(weapon, authRes.user);
      return {
        ok: true,
        message: `武器「${weapon.name}」をクラウドに保存しました。`,
      };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? `保存エラー: ${err.message}`
            : '武器の保存に失敗しました。',
      };
    }
  };

  const handleResetOrDeleteWeapon = async (weaponId: string) => {
    const base = DEFAULT_WEAPON_LIST.find((w) => w.id === weaponId);
    setWeapons((prev) => {
      if (base) {
        return prev.map((w) => (w.id === weaponId ? base : w));
      }
      const next = prev.filter((w) => w.id !== weaponId);
      return next.length > 0 ? next : DEFAULT_WEAPON_LIST;
    });
    if (!base && selectedWeapon === weaponId) {
      setSelectedWeapon(DEFAULT_WEAPON_LIST[0].id);
    }

    const currentUser = getCurrentUser();
    if (currentUser) {
      try {
        await deleteUserWeapon(weaponId, currentUser);
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error
              ? `削除エラー: ${err.message}`
              : 'クラウド上の削除に失敗しました。',
        };
      }
    }
    return {
      ok: true,
      message: base
        ? `「${base.name}」を初期データに戻しました。`
        : 'カスタム武器を削除しました。',
    };
  };

  const handleSaveSessionToCloud = async (result: SessionResult) => {
    const authRes = await ensureSignedInUser();
    if (!authRes.user) {
      return {
        ok: false,
        needsExternalBrowser: authRes.needsExternalBrowser,
        message:
          authRes.errorMessage || '記録を保存するにはGoogleサインインが必要です。',
      };
    }
    try {
      await saveTrainingSession(result, authRes.user);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message:
          err instanceof Error
            ? `保存エラー: ${err.message}`
            : '記録の保存に失敗しました。',
      };
    }
  };

  const handleDeleteSession = async (id: string) => {
    await deleteTrainingSession(id);
  };

  const handleSelectMode = (modeId: ModeId) => {
    setSelectedMode(modeId);
    const rec = MODES[modeId].recommendedWeapon;
    if (weapons.some((w) => w.id === rec)) {
      setSelectedWeapon(rec);
    }
  };

  const handleStartTraining = () => {
    setLastResult(null);
    setArenaKey((k) => k + 1);
    setScreen('training');
  };

  const bestScoreForSelectedMode = useMemo(() => {
    const targetMode = lastResult?.modeId ?? selectedMode;
    const modeSessions = sessions.filter((s) => s.modeId === targetMode);
    if (modeSessions.length === 0) return null;
    return Math.max(...modeSessions.map((s) => s.score));
  }, [sessions, lastResult, selectedMode]);

  const cm360 = calcCmPer360(settings.apexSens, settings.mouseDpi);
  const currentMode = MODES[selectedMode];
  const currentWeapon = getWeaponOrFallback(weapons, selectedWeapon);

  return (
    <>
      {screen === 'training' ? (
        <TrainingArena
          key={`${selectedMode}-${arenaKey}`}
          modeId={selectedMode}
          weapons={weapons}
          initialWeaponId={currentWeapon.id}
          armorTier={armorTier}
          dummyFireMode={dummyFireMode}
          aimAssist={effectiveAimAssist}
          aimAssistVisible={aimAssistVisible}
          settings={settings}
          onChangeArmor={setArmorTier}
          onChangeDummyFireMode={setDummyFireMode}
          onChangeAimAssist={setAimAssist}
          onOpenAimAssistAdmin={() => setAimAssistAdminOpen(true)}
          onChangeWeapon={setSelectedWeapon}
          onOpenSettings={() => openSettingsAt('general')}
          onOpenKeybinds={() => openSettingsAt('keybinds')}
          onOpenWeaponEditor={() => setWeaponEditorOpen(true)}
          onSessionComplete={(res) => {
            setLastResult(res);
            setScreen('results');
          }}
          onExitToLobby={() => setScreen('lobby')}
        />
      ) : screen === 'results' && lastResult ? (
        <ResultsScreen
          result={lastResult}
          weapons={weapons}
          isSignedIn={Boolean(user)}
          userEmail={user?.email ?? null}
          bestScoreForMode={bestScoreForSelectedMode}
          onSaveResult={handleSaveSessionToCloud}
          onRetry={handleStartTraining}
          onBackToLobby={() => setScreen('lobby')}
        />
      ) : screen === 'changelog' ? (
        <ChangelogPage onBackToLobby={closeChangelogToLobby} />
      ) : (
        <div className="min-h-screen bg-[#0b0e14] text-slate-100">
          <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(244,63,94,0.12),transparent_48%),radial-gradient(ellipse_at_bottom_left,rgba(0,245,212,0.08),transparent_45%)]" />

          {/* Header */}
          <header className="relative z-10 border-b border-slate-800/80 bg-[#0b0e14]/85 backdrop-blur-md">
            <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 py-3.5">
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
                      MnK EDITION
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    キーマウ専用 3Dエイム＆リコイルスムージング訓練場
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-2.5">
                <button
                  type="button"
                  onClick={openChangelog}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#00f5d4]/60 hover:bg-slate-800 transition cursor-pointer"
                  title="更新履歴・パッチノートを見る"
                >
                  <History className="h-3.5 w-3.5 text-amber-300" />
                  <span className="hidden sm:inline">更新履歴</span>
                  <span className="hidden lg:inline rounded bg-slate-800 px-1.5 py-0.2 font-mono-num text-[10px] text-[#00f5d4]">
                    {LATEST_APP_VERSION}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openSettingsAt('general')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 hover:bg-slate-800 transition cursor-pointer"
                >
                  <Sliders className="h-3.5 w-3.5 text-rose-400" />
                  <span className="hidden md:inline">感度</span>
                  <span className="font-mono-num text-[11px] text-[#00f5d4]">
                    {settings.apexSens} ({cm360.toFixed(0)}cm)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => openSettingsAt('keybinds')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-[#00f5d4]/60 hover:bg-slate-800 transition cursor-pointer"
                >
                  <Keyboard className="h-3.5 w-3.5 text-[#00f5d4]" />
                  <span className="hidden sm:inline">キーコンフィグ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setAnalyticsOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-slate-900/90 px-3 py-2 text-xs font-semibold text-slate-200 hover:border-slate-500 hover:bg-slate-800 transition"
                >
                  <BarChart3 className="h-3.5 w-3.5 text-[#00f5d4]" />
                  <span>戦績</span>
                  {sessions.length > 0 && (
                    <span className="rounded-full bg-[#00f5d4]/20 px-1.5 py-0.2 font-mono-num text-[10px] text-[#00f5d4]">
                      {sessions.length}
                    </span>
                  )}
                </button>

                {user ? (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-900/90 pl-3 pr-1.5 py-1">
                    <span className="hidden md:inline max-w-[140px] truncate text-xs text-slate-300">
                      {user.displayName || user.email}
                    </span>
                    <button
                      type="button"
                      onClick={() => signOutUser()}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-300 transition"
                      title="サインアウト"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleHeaderSignIn}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition"
                  >
                    <LogIn className="h-3.5 w-3.5 text-[#00f5d4]" />
                    <span className="hidden sm:inline">Sign in with Google</span>
                    <span className="sm:hidden">ログイン</span>
                  </button>
                )}
              </div>
            </div>
          </header>

          {authNotice && (
            <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
                <span>{authNotice.message}</span>
                {(authNotice.needsExternalBrowser || isEmbeddedIframe()) && (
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
            </div>
          )}

          {/* Main Lobby */}
          <main className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 py-7 space-y-7">
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left 7 cols: Mode Selection */}
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-white flex items-center gap-2">
                    <Target className="h-5 w-5 text-rose-500" />
                    トレーニングモードを選択
                  </h1>
                  <p className="text-xs text-slate-400 mt-0.5">
                    ログイン不要ですぐに練習開始できます。WASD移動とマウスで実戦感覚を鍛えましょう。
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {MODE_LIST.map((m) => {
                    const active = selectedMode === m.id;
                    const best = sessions
                      .filter((s) => s.modeId === m.id)
                      .reduce((mx, s) => Math.max(mx, s.score), 0);

                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelectMode(m.id)}
                        className={`group relative text-left rounded-xl border p-4 transition cursor-pointer ${
                          active
                            ? 'border-rose-500/80 bg-[#141c2b] shadow-lg shadow-rose-500/10'
                            : 'border-slate-800 bg-[#101622]/90 hover:border-slate-700 hover:bg-[#131b29]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="font-display text-[11px] font-bold tracking-widest uppercase"
                            style={{ color: m.accent }}
                          >
                            {m.shortName}
                          </span>
                          <span className="rounded bg-slate-900/90 px-2 py-0.5 font-mono-num text-[10px] text-slate-400">
                            {m.engagementRange}
                          </span>
                        </div>

                        <div className="mt-1.5 font-display text-base font-bold text-white group-hover:text-rose-200 transition">
                          {m.name}
                        </div>
                        <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                          {m.subtitle}
                        </p>

                        <div className="mt-3 flex items-center justify-between text-[11px]">
                          <span className="rounded-md bg-slate-900/80 px-2 py-0.5 text-slate-300 border border-slate-800">
                            {m.focusTag}
                          </span>
                          {best > 0 && (
                            <span className="font-mono-num font-semibold text-amber-300">
                              BEST {best.toLocaleString()}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right 5 cols: Loadout, Weapon Editor, Recoil Preview & Launch */}
              <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-slate-800 bg-[#101622] p-5 shadow-xl">
                <div className="space-y-5">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-display text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <Flame className="h-4 w-4 text-rose-400" />
                        ロードアウト（全{weapons.length}武器）
                      </span>
                      <button
                        type="button"
                        onClick={() => setWeaponEditorOpen(true)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#00f5d4]/40 bg-[#00f5d4]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/20 transition cursor-pointer"
                      >
                        <Wrench className="h-3 w-3" />
                        武器編集・追加
                      </button>
                    </div>
                    <div className="mb-2 flex items-center justify-between text-[10px] text-slate-400">
                      <span className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 font-mono-num text-cyan-300">
                        {WEAPON_PATCH_VERSION}
                      </span>
                      <span>1〜0 / ホイール切替</span>
                    </div>

                    {/* 7-class Apex weapon category tabs */}
                    <div className="mb-2 flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => setWeaponCategoryFilter('all')}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                          weaponCategoryFilter === 'all'
                            ? 'border-rose-500/70 bg-rose-500/20 text-rose-200'
                            : 'border-slate-800 bg-[#0b0f18] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                        }`}
                      >
                        すべて ({weapons.length})
                      </button>
                      {WEAPON_ARCHETYPE_ORDER.map((arch) => {
                        const count = weapons.filter(
                          (w) => w.archetype === arch
                        ).length;
                        if (count === 0) return null;
                        const active = weaponCategoryFilter === arch;
                        return (
                          <button
                            key={arch}
                            type="button"
                            onClick={() => setWeaponCategoryFilter(arch)}
                            className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                              active
                                ? 'border-[#00f5d4]/70 bg-[#00f5d4]/15 text-[#00f5d4]'
                                : 'border-slate-800 bg-[#0b0f18] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                            }`}
                          >
                            {WEAPON_ARCHETYPE_META[arch].shortLabel} ({count})
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-0.5">
                      {weapons
                        .filter(
                          (w) =>
                            weaponCategoryFilter === 'all' ||
                            w.archetype === weaponCategoryFilter
                        )
                        .map((w) => {
                          const active = currentWeapon.id === w.id;
                          return (
                            <button
                              key={w.id}
                              type="button"
                              onClick={() => setSelectedWeapon(w.id)}
                              className={`rounded-lg border p-2.5 text-left transition cursor-pointer ${
                                active
                                  ? 'border-slate-500 bg-slate-800/90'
                                  : 'border-slate-800 bg-[#0b0f18] hover:border-slate-700'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="font-display text-xs font-bold truncate"
                                  style={{ color: w.accentColor }}
                                >
                                  {w.name}
                                </span>
                                <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
                                  {w.magSize}発
                                </span>
                              </div>
                              <div className="mt-0.5 flex items-center justify-between text-[10px] text-slate-400">
                                <span className="truncate">{w.inspiredBy}</span>
                                {w.isCustom && (
                                  <span className="ml-1 rounded bg-[#00f5d4]/15 px-1 text-[9px] font-bold text-[#00f5d4]">
                                    MOD
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {/* Recoil Pattern & Smoothing Showcase */}
                  <div className="rounded-xl border border-slate-800 bg-[#0b0f18] p-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-5 items-center">
                      <div className="sm:col-span-3 space-y-2.5">
                        <div className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-[#00f5d4]">
                          <Zap className="h-3.5 w-3.5" />
                          リコイル＆スムージング
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          {currentWeapon.description}
                        </p>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              setSettings((s) => ({
                                ...s,
                                recoilEnabled: !s.recoilEnabled,
                              }))
                            }
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                              settings.recoilEnabled
                                ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                                : 'border-slate-700 bg-slate-900 text-slate-500'
                            }`}
                          >
                            リコイル: {settings.recoilEnabled ? 'ON' : 'OFF'}
                          </button>

                          <button
                            type="button"
                            disabled={!settings.recoilEnabled}
                            onClick={() =>
                              setSettings((s) => ({
                                ...s,
                                recoilSmoothingEnabled:
                                  !s.recoilSmoothingEnabled,
                              }))
                            }
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer disabled:opacity-40 ${
                              settings.recoilEnabled &&
                              settings.recoilSmoothingEnabled
                                ? 'border-[#00f5d4]/60 bg-[#00f5d4]/15 text-[#00f5d4]'
                                : 'border-slate-700 bg-slate-900 text-slate-500'
                            }`}
                          >
                            スムージング:{' '}
                            {settings.recoilSmoothingEnabled ? 'ON' : 'OFF'}
                          </button>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 pt-1 font-mono-num text-[10px]">
                          <div className="rounded bg-slate-900 px-2 py-1 text-center">
                            <div className="text-slate-500">BODY/HEAD</div>
                            <div className="font-bold text-slate-200">
                              {currentWeapon.pellets > 1
                                ? `${currentWeapon.bodyDamage * currentWeapon.pellets}/${currentWeapon.headDamage * currentWeapon.pellets}`
                                : `${currentWeapon.bodyDamage}/${currentWeapon.headDamage}`}
                            </div>
                          </div>
                          <div className="rounded bg-slate-900 px-2 py-1 text-center">
                            <div className="text-slate-500">RPM</div>
                            <div className="font-bold text-slate-200">
                              {currentWeapon.rpm}
                            </div>
                          </div>
                          <div className="rounded bg-slate-900 px-2 py-1 text-center">
                            <div className="text-slate-500">ADS移動</div>
                            <div className="font-bold text-slate-200">
                              {Math.round(currentWeapon.adsStrafeMult * 100)}%
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="sm:col-span-2 flex justify-center">
                        <RecoilPatternPreview
                          weapon={currentWeapon}
                          recoilSmoothingEnabled={
                            settings.recoilEnabled &&
                            settings.recoilSmoothingEnabled
                          }
                        />
                      </div>
                    </div>
                  </div>

                  {/* Evo Shield Selector */}
                  <div>
                    <div className="mb-2 flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-300">
                      <Shield className="h-3.5 w-3.5 text-purple-400" />
                      ターゲット Evo シールド
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {ARMOR_LIST.map((a) => (
                        <button
                          key={a.tier}
                          type="button"
                          onClick={() => setArmorTier(a.tier)}
                          className={`flex flex-col items-center rounded-lg border py-2 px-1 text-xs font-semibold transition cursor-pointer ${
                            armorTier === a.tier
                              ? 'bg-slate-800 text-white'
                              : 'border-slate-800 bg-[#0b0f18] text-slate-400 hover:border-slate-700'
                          }`}
                          style={
                            armorTier === a.tier
                              ? { borderColor: a.colorHex }
                              : undefined
                          }
                        >
                          <span
                            className="mb-1 h-2 w-8 rounded-full"
                            style={{ backgroundColor: a.colorHex }}
                          />
                          <span className="font-mono-num text-[11px]">
                            {a.totalHp} HP
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Shooting Combat Dummy Selector */}
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-300">
                        <Crosshair className="h-3.5 w-3.5 text-rose-400" />
                        ダミー反撃（射撃ダミー）
                      </span>
                      <span className="text-[10px] text-slate-400">
                        遮蔽物＆キャラコンで回避
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          {
                            mode: 'off',
                            label: 'OFF',
                            sub: '射撃なし',
                            activeCls:
                              'border-slate-500 bg-slate-800 text-white',
                          },
                          {
                            mode: 'normal',
                            label: 'NORMAL',
                            sub: '標準精度・回避可',
                            activeCls:
                              'border-amber-400/80 bg-amber-500/15 text-amber-200',
                          },
                          {
                            mode: 'hard',
                            label: 'HARD',
                            sub: '高精度・高速弾',
                            activeCls:
                              'border-rose-500/80 bg-rose-500/15 text-rose-200',
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.mode}
                          type="button"
                          onClick={() => setDummyFireMode(opt.mode)}
                          className={`flex flex-col items-center rounded-lg border py-2 px-1 text-xs font-semibold transition cursor-pointer ${
                            dummyFireMode === opt.mode
                              ? opt.activeCls
                              : 'border-slate-800 bg-[#0b0f18] text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <span className="font-display text-[11px] font-bold tracking-wider">
                            {opt.label}
                          </span>
                          <span className="text-[10px] opacity-80">
                            {opt.sub}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Aim Assist Controls */}
                  {aimAssistVisible ? (
                    <div className="rounded-xl border border-slate-800 bg-[#0b0f18] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-300">
                          <Target className="h-3.5 w-3.5 text-[#00f5d4]" />
                          エイムアシスト (AIM ASSIST)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAimAssistAdminOpen(true)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white transition cursor-pointer"
                            title="エイムアシストの表示／非表示を管理（パスワード認証）"
                          >
                            <Lock className="h-2.5 w-2.5 text-slate-400" />
                            管理
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setAimAssist((prev) => ({
                                ...prev,
                                enabled: !prev.enabled,
                              }))
                            }
                            className={`rounded-md border px-2.5 py-0.5 text-[11px] font-bold tracking-wider transition cursor-pointer ${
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
                                setAimAssist({
                                  enabled: true,
                                  strength: preset.v,
                                })
                              }
                              className={`rounded border px-1.5 py-1 text-[10px] font-semibold transition cursor-pointer ${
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

                      <div className="flex items-center gap-2.5">
                        <span className="text-[10px] text-slate-400 shrink-0">
                          強度
                        </span>
                        <input
                          type="range"
                          min="0.1"
                          max="1.0"
                          step="0.05"
                          value={aimAssist.strength}
                          onChange={(e) =>
                            setAimAssist((prev) => ({
                              ...prev,
                              strength: Number(e.target.value),
                            }))
                          }
                          className="flex-1 accent-[#00f5d4]"
                        />
                        <span className="w-9 text-right font-mono-num text-[11px] font-bold text-[#00f5d4]">
                          {aimAssist.strength.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setAimAssistAdminOpen(true)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-800/90 bg-[#0b0f18]/70 px-2.5 py-1 text-[10px] font-medium text-slate-500 hover:border-slate-600 hover:text-slate-300 transition cursor-pointer"
                        title="管理"
                      >
                        <Lock className="h-3 w-3" />
                        管理
                      </button>
                    </div>
                  )}
                </div>

                {/* Launch Button */}
                <div className="mt-6 pt-4 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={handleStartTraining}
                    className="tactical-clip flex w-full items-center justify-center gap-2.5 bg-rose-500 py-4 font-display text-base font-bold tracking-wider text-white hover:bg-rose-400 transition shadow-xl shadow-rose-500/25 cursor-pointer"
                  >
                    <Play className="h-5 w-5 fill-current" />
                    {currentMode.shortName} を開始する
                  </button>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Keyboard className="h-3.5 w-3.5" />
                      WASD移動 + マウス視点 (Pointer Lock)
                    </span>
                    <span className="font-mono-num">
                      {currentMode.durationSec > 0
                        ? `${currentMode.durationSec}秒セッション`
                        : '時間無制限'}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* Apex MnK Pro Tip Strip */}
            <section className="rounded-xl border border-slate-800/90 bg-[#101622]/80 px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3 max-w-3xl">
                <div className="mt-0.5 rounded-lg bg-[#00f5d4]/10 p-2 text-[#00f5d4]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="font-display text-xs font-bold uppercase tracking-wider text-[#00f5d4]">
                    APEX キーマウ上達のコツ：リコイルスムージング
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">
                    撃ちながら{' '}
                    <strong className="text-slate-200">
                      A / D で逆ストレイフ（アンチミラー）
                    </strong>{' '}
                    し、マウスを一定速度（約4°/秒以上）で横に動かし続けると、HUD左下の{' '}
                    <strong className="text-[#00f5d4]">RECOIL SMOOTHING</strong>{' '}
                    が発動し縦横リコイルが最大90%軽減されます。フリー射撃場の左壁で「静止撃ち（赤弾痕）」と「横トラッキング撃ち（シアン弾痕）」の集弾差を体感してみてください。
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMode('movement_gym');
                    setSelectedWeapon('r99_smg');
                    setArenaKey((k) => k + 1);
                    setScreen('training');
                  }}
                  className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition cursor-pointer"
                >
                  スーパーグライド練習場へ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMode('firing_range');
                    setSelectedWeapon('r301_ar');
                    setArenaKey((k) => k + 1);
                    setScreen('training');
                  }}
                  className="rounded-lg border border-[#00f5d4]/40 bg-[#00f5d4]/10 px-4 py-2 text-xs font-semibold text-[#00f5d4] hover:bg-[#00f5d4]/20 transition cursor-pointer"
                >
                  リコイル壁で試す
                </button>
              </div>
            </section>
          </main>
        </div>
      )}

      <SettingsModal
        isOpen={settingsOpen}
        initialTab={settingsInitialTab}
        settings={settings}
        aimAssist={effectiveAimAssist}
        aimAssistVisible={aimAssistVisible}
        isSignedIn={Boolean(user)}
        userEmail={user?.email ?? null}
        onChange={setSettings}
        onChangeAimAssist={setAimAssist}
        onOpenAimAssistAdmin={() => setAimAssistAdminOpen(true)}
        onSaveToCloud={handleSaveSettingsToCloud}
        onClose={() => setSettingsOpen(false)}
      />

      <WeaponEditorModal
        isOpen={weaponEditorOpen}
        weapons={weapons}
        selectedWeaponId={currentWeapon.id}
        isSignedIn={Boolean(user)}
        userEmail={user?.email ?? null}
        onApplyLocalWeapon={handleApplyLocalWeapon}
        onSaveWeaponToCloud={handleSaveWeaponToCloud}
        onResetOrDeleteWeapon={handleResetOrDeleteWeapon}
        onClose={() => setWeaponEditorOpen(false)}
      />

      <AnalyticsModal
        isOpen={analyticsOpen}
        isSignedIn={Boolean(user)}
        userEmail={user?.email ?? null}
        sessions={sessions}
        weapons={weapons}
        onSignIn={handleHeaderSignIn}
        onDeleteSession={handleDeleteSession}
        onClose={() => setAnalyticsOpen(false)}
      />

      <AimAssistAdminModal
        isOpen={aimAssistAdminOpen}
        isAimAssistVisible={aimAssistVisible}
        onConfirmVisibility={handleConfirmAimAssistVisibility}
        onClose={() => setAimAssistAdminOpen(false)}
      />
    </>
  );
}
