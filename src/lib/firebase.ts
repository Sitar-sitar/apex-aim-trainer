import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getFirestore,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { sanitizeKeybinds } from '../data/keybinds';
import { DEFAULT_SETTINGS } from '../data/modes';
import { sanitizeWeaponDefinition, sanitizeWeaponSlug } from '../data/weapons';
import type {
  SessionResult,
  StoredTrainingSession,
  UserSettings,
  WeaponDefinition,
} from '../types/game';

interface FirebaseClientConfig {
  apiKey: string;
  appId: string;
  authDomain: string;
  messagingSenderId?: string;
  projectId: string;
  storageBucket?: string;
  firestoreDatabaseId?: string;
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
let initPromise: Promise<boolean> | null = null;

export async function initFirebase(): Promise<boolean> {
  if (appInstance && authInstance && dbInstance) return true;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const resp = await fetch('/api/firebase-config', { cache: 'no-store' });
      if (!resp.ok) {
        initPromise = null;
        return false;
      }
      const cfg = (await resp.json()) as FirebaseClientConfig;
      if (!cfg?.apiKey || !cfg?.projectId) {
        initPromise = null;
        return false;
      }

      appInstance = initializeApp(cfg);
      authInstance = getAuth(appInstance);
      dbInstance = cfg.firestoreDatabaseId
        ? getFirestore(appInstance, cfg.firestoreDatabaseId)
        : getFirestore(appInstance);
      return true;
    } catch {
      initPromise = null;
      return false;
    }
  })();

  return initPromise;
}

export function getCurrentUser(): User | null {
  return authInstance?.currentUser ?? null;
}

export function subscribeAuthState(
  callback: (user: User | null) => void
): Unsubscribe {
  if (!authInstance) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(authInstance, callback);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export class FirestoreOperationError extends Error {
  public readonly info: FirestoreErrorInfo;
  public readonly userMessage: string;

  constructor(info: FirestoreErrorInfo, userMessage: string) {
    super(userMessage);
    this.name = 'FirestoreOperationError';
    this.info = info;
    this.userMessage = userMessage;
  }
}

function toUserFriendlyFirestoreMessage(
  error: unknown,
  operationType: OperationType
): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  if (code === 'permission-denied') {
    return 'クラウドへのアクセス権限エラーが発生しました。再ログインしてお試しください。';
  }
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return 'クラウドサーバーに接続できませんでした。ネットワーク接続を確認して再試行してください。';
  }
  if (code === 'resource-exhausted') {
    return 'クラウド利用上限に達しました。しばらく時間を置いて再試行してください。';
  }
  if (operationType === OperationType.DELETE) {
    return 'クラウド上のデータ削除に失敗しました。';
  }
  return 'クラウドへの保存に失敗しました。時間をおいて再度お試しください。';
}

export function getUserFriendlyErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (error instanceof FirestoreOperationError) {
    return error.userMessage;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = authInstance?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid,
      email: u?.email,
      emailVerified: u?.emailVerified,
      isAnonymous: u?.isAnonymous,
      tenantId: u?.tenantId,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new FirestoreOperationError(
    errInfo,
    toUserFriendlyFirestoreMessage(error, operationType)
  );
}

export function getStandaloneUrl(): string {
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export function isEmbeddedIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export interface SignInAttemptResult {
  user: User | null;
  needsExternalBrowser?: boolean;
  errorMessage?: string;
}

export async function signInWithGoogle(): Promise<SignInAttemptResult> {
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === '127.0.0.1') {
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return { user: null };
  }

  const ready = await initFirebase();
  if (!ready || !authInstance) {
    return {
      user: null,
      errorMessage:
        'クラウド設定が読み込まれていません（firebase-applet-config.json を配置してください）。',
    };
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const credential = await signInWithPopup(authInstance, provider);
    return { user: credential.user };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain'
    ) {
      return {
        user: null,
        needsExternalBrowser: true,
        errorMessage:
          code === 'auth/unauthorized-domain'
            ? 'このドメインでのサインイン設定が反映中です。数秒待って再試行するか、ブラウザの別タブで開いてください。'
            : 'サインインポップアップがブロックまたは閉じられました。新しいタブで開いてサインインしてください。',
      };
    }
    return {
      user: null,
      errorMessage:
        err instanceof Error ? err.message : 'Googleサインインに失敗しました。',
    };
  }
}

export async function signOutUser(): Promise<void> {
  if (!authInstance) return;
  await signOut(authInstance);
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function sanitizeSettings(
  raw: Partial<UserSettings> & { crouchKey?: string }
): UserSettings {
  const merged = { ...DEFAULT_SETTINGS, ...raw };
  const hexOk = /^#[0-9a-fA-F]{6}$/.test(merged.crosshairColor);
  return {
    apexSens: Number(clamp(merged.apexSens, 0.1, 20).toFixed(3)),
    adsMultiplier: Number(clamp(merged.adsMultiplier, 0.2, 3.0).toFixed(3)),
    mouseDpi: Math.round(clamp(merged.mouseDpi, 100, 25600)),
    fov: Math.round(clamp(merged.fov, 70, 110)),
    adsMode: merged.adsMode === 'toggle' ? 'toggle' : 'hold',
    keybinds: sanitizeKeybinds(merged.keybinds, raw.crouchKey),
    recoilEnabled: Boolean(merged.recoilEnabled),
    recoilSmoothingEnabled: Boolean(merged.recoilSmoothingEnabled),
    soundVolume: Number(clamp(merged.soundVolume, 0, 1).toFixed(2)),
    showDamageNumbers: Boolean(merged.showDamageNumbers),
    damageNumberMode:
      merged.damageNumberMode === 'floating' ? 'floating' : 'stacking',
    showRecoilGraph: Boolean(merged.showRecoilGraph),
    crosshairColor: hexOk
      ? merged.crosshairColor
      : DEFAULT_SETTINGS.crosshairColor,
    crosshairSize: Math.round(clamp(merged.crosshairSize, 2, 24)),
    crosshairThickness: Math.round(clamp(merged.crosshairThickness, 1, 6)),
    crosshairGap: Math.round(clamp(merged.crosshairGap, 0, 20)),
    crosshairDot: Boolean(merged.crosshairDot),
    crosshairDynamic: Boolean(merged.crosshairDynamic),
  };
}

function requireDb(): Firestore {
  if (!dbInstance) {
    throw new Error('Firebase is not initialized');
  }
  return dbInstance;
}

export async function saveTrainingSession(
  result: SessionResult,
  user: User
): Promise<string> {
  const path = 'training_sessions';
  try {
    const db = requireDb();
    const shotsFired = Math.round(clamp(result.shotsFired, 0, 100000));
    const shotsHit = Math.min(
      shotsFired,
      Math.round(clamp(result.shotsHit, 0, 100000))
    );
    const headshots = Math.min(
      shotsHit,
      Math.round(clamp(result.headshots, 0, 100000))
    );
    const kills = shotsHit > 0 ? Math.round(clamp(result.kills, 0, 1000)) : 0;
    const oneClips = Math.min(
      kills,
      Math.round(clamp(result.oneClips, 0, 1000))
    );
    const accuracy =
      shotsHit > 0 ? Number(clamp(result.accuracy, 0, 100).toFixed(1)) : 0;
    const headshotRate =
      headshots > 0 ? Number(clamp(result.headshotRate, 0, 100).toFixed(1)) : 0;
    const totalDamage =
      shotsHit > 0 ? Math.round(clamp(result.totalDamage, 0, 1000000)) : 0;
    const dps =
      shotsHit > 0 ? Number(clamp(result.dps, 0, 10000).toFixed(1)) : 0;
    const score =
      shotsHit > 0 ? Math.round(clamp(result.score, 0, 1000000)) : 0;
    const avgTtkMs =
      kills > 0 ? Math.round(clamp(result.avgTtkMs, 0, 60000)) : 0;
    const oneClipRate =
      kills > 0 ? Number(clamp(result.oneClipRate, 0, 100).toFixed(1)) : 0;
    const smoothingActivePct =
      shotsFired > 0
        ? Number(clamp(result.smoothingActivePct, 0, 100).toFixed(1))
        : 0;
    const payload = {
      ownerId: user.uid,
      modeId: result.modeId,
      weaponId: sanitizeWeaponSlug(result.weaponId),
      armorTier: result.armorTier,
      recoilEnabled: Boolean(result.recoilEnabled),
      recoilSmoothingEnabled: Boolean(result.recoilSmoothingEnabled),
      score,
      accuracy,
      headshotRate,
      dps,
      avgTtkMs,
      kills,
      oneClips,
      oneClipRate,
      shotsFired,
      shotsHit,
      headshots,
      totalDamage,
      durationSec: Math.round(clamp(result.durationSec, 1, 3600)),
      smoothingActivePct,
      createdAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, path), payload);
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteTrainingSession(sessionId: string): Promise<void> {
  const path = `training_sessions/${sessionId}`;
  try {
    const db = requireDb();
    await deleteDoc(doc(db, 'training_sessions', sessionId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveUserSettings(
  settings: UserSettings,
  user: User
): Promise<void> {
  const path = `user_settings/${user.uid}`;
  try {
    const db = requireDb();
    const clean = sanitizeSettings(settings);
    await setDoc(doc(db, 'user_settings', user.uid), {
      ...clean,
      ownerId: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function getUserWeaponDocId(uid: string, weaponId: string): string {
  return `${uid}_${sanitizeWeaponSlug(weaponId)}`;
}

function formatRecoilCoord(n: number): string {
  const clamped = clamp(Number(n), -5, 5);
  const rounded = Number(clamped.toFixed(3)) + 0;
  return String(rounded);
}

export function serializeRecoilPattern(
  steps: { dx: number; dy: number }[]
): string {
  const safeSteps =
    steps.length > 0 ? steps.slice(0, 60) : [{ dx: 0, dy: 0.35 }];
  return safeSteps
    .map((s) => `${formatRecoilCoord(s.dx)},${formatRecoilCoord(s.dy)}`)
    .join(';');
}

export function parseRecoilPattern(
  raw: unknown
): { dx: number; dy: number }[] {
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const parsed = raw
      .split(';')
      .slice(0, 60)
      .map((pair) => {
        const [dxStr, dyStr] = pair.split(',');
        const dx = Number(dxStr);
        const dy = Number(dyStr);
        return {
          dx: Number.isFinite(dx) ? dx : 0,
          dy: Number.isFinite(dy) ? dy : 0.35,
        };
      });
    return parsed.length > 0 ? parsed : [{ dx: 0, dy: 0.35 }];
  }
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.slice(0, 60).map((item) => ({
      dx: Number((item as { dx?: unknown })?.dx ?? 0) || 0,
      dy: Number((item as { dy?: unknown })?.dy ?? 0.35) || 0,
    }));
  }
  return [{ dx: 0, dy: 0.35 }];
}

export async function saveUserWeapon(
  weapon: WeaponDefinition,
  user: User
): Promise<void> {
  const clean = sanitizeWeaponDefinition(weapon);
  const docId = getUserWeaponDocId(user.uid, clean.id);
  const path = `user_weapons/${docId}`;
  try {
    const db = requireDb();
    const { isCustom: _ignored, recoilPattern, ...storedFields } = clean;
    await setDoc(doc(db, 'user_weapons', docId), {
      ...storedFields,
      recoilPattern: serializeRecoilPattern(recoilPattern),
      ownerId: user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteUserWeapon(
  weaponId: string,
  user: User
): Promise<void> {
  const docId = getUserWeaponDocId(user.uid, weaponId);
  const path = `user_weapons/${docId}`;
  try {
    const db = requireDb();
    await deleteDoc(doc(db, 'user_weapons', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

const VALID_MODE_IDS = new Set([
  'close_strafe',
  'mid_tracking',
  'flick_switch',
  'aerial_arc',
  'firing_range',
  'movement_gym',
]);
const VALID_ARMOR_TIERS = new Set(['white', 'blue', 'purple', 'red']);

export function subscribeUserSessions(
  uid: string,
  onData: (sessions: StoredTrainingSession[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!dbInstance) return () => {};
  const path = 'training_sessions';
  const q = query(collection(dbInstance, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: StoredTrainingSession[] = snap.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' });
        const ts = data.createdAt as Timestamp | null | undefined;
        const createdAtMs =
          ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now();
        const modeId = VALID_MODE_IDS.has(data.modeId)
          ? data.modeId
          : 'close_strafe';
        const armorTier = VALID_ARMOR_TIERS.has(data.armorTier)
          ? data.armorTier
          : 'purple';
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? uid),
          modeId,
          weaponId: String(data.weaponId ?? 'r99_smg'),
          armorTier,
          recoilEnabled: Boolean(data.recoilEnabled),
          recoilSmoothingEnabled: Boolean(data.recoilSmoothingEnabled),
          score: Number(data.score ?? 0) || 0,
          accuracy: Number(data.accuracy ?? 0) || 0,
          headshotRate: Number(data.headshotRate ?? 0) || 0,
          dps: Number(data.dps ?? 0) || 0,
          avgTtkMs: Number(data.avgTtkMs ?? 0) || 0,
          kills: Number(data.kills ?? 0) || 0,
          oneClips: Number(data.oneClips ?? 0) || 0,
          oneClipRate: Number(data.oneClipRate ?? 0) || 0,
          shotsFired: Number(data.shotsFired ?? 0) || 0,
          shotsHit: Number(data.shotsHit ?? 0) || 0,
          headshots: Number(data.headshots ?? 0) || 0,
          totalDamage: Number(data.totalDamage ?? 0) || 0,
          durationSec: Number(data.durationSec ?? 60) || 60,
          smoothingActivePct: Number(data.smoothingActivePct ?? 0) || 0,
          createdAtMs,
        };
      });
      items.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeUserSettings(
  uid: string,
  onData: (settings: UserSettings | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!dbInstance) return () => {};
  const path = `user_settings/${uid}`;
  return onSnapshot(
    doc(dbInstance, 'user_settings', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData(sanitizeSettings(data as Partial<UserSettings>));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export function subscribeUserWeapons(
  uid: string,
  onData: (weapons: WeaponDefinition[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (!dbInstance) return () => {};
  const path = 'user_weapons';
  const q = query(collection(dbInstance, path), where('ownerId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data();
        return sanitizeWeaponDefinition({
          ...(data as Partial<WeaponDefinition>),
          recoilPattern: parseRecoilPattern(data.recoilPattern),
          isCustom: true,
        });
      });
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}
