import type { KeybindAction, Keybinds } from '../types/game';

export const DEFAULT_KEYBINDS: Keybinds = {
  moveForward: 'KeyW',
  tapStrafe: 'WheelUp',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  jump: 'Space',
  jumpAlt: 'WheelDown',
  crouchHold: 'ShiftLeft',
  crouchToggle: 'KeyC',
  reload: 'KeyR',
  weaponNext: 'KeyQ',
  weaponPrev: 'None',
  clearWall: 'KeyG',
};

export interface KeybindPreset {
  id: string;
  label: string;
  description: string;
  keybinds: Keybinds;
}

export const KEYBIND_PRESETS: KeybindPreset[] = [
  {
    id: 'browser_safe_tapstrafe',
    label: 'ブラウザ推奨 (Tap-Strafe)',
    description:
      'Wheel↑タップストレイフ＋Wheel↓バニホ、Shiftホールドしゃがみ＋Q武器切替（標準）',
    keybinds: { ...DEFAULT_KEYBINDS },
  },
  {
    id: 'apex_standard',
    label: 'Apex 標準 (Ctrl + Tap-Strafe)',
    description:
      'Left Ctrlホールドしゃがみ＋Wheel↑タップストレイフ＋Wheel↓ジャンプ（フルスクリーン推奨）',
    keybinds: {
      ...DEFAULT_KEYBINDS,
      crouchHold: 'ControlLeft',
      crouchToggle: 'KeyC',
    },
  },
  {
    id: 'wheel_weapon_switch',
    label: 'ホイール武器切替',
    description:
      'Wheel↑/↓を武器切替に割当（ジャンプ中のW/A/S/Dタップでストレイフ可能）',
    keybinds: {
      ...DEFAULT_KEYBINDS,
      tapStrafe: 'None',
      jumpAlt: 'None',
      weaponNext: 'WheelDown',
      weaponPrev: 'WheelUp',
    },
  },
];

export interface KeybindActionMeta {
  action: KeybindAction;
  label: string;
  description: string;
  allowUnbind: boolean;
  allowWheel: boolean;
}

export const KEYBIND_ACTION_LIST: KeybindActionMeta[] = [
  {
    action: 'moveForward',
    label: '前進',
    description: '前方へ移動（オートスプリント／空中ラーチ対応）',
    allowUnbind: false,
    allowWheel: false,
  },
  {
    action: 'tapStrafe',
    label: '前進サブ（タップストレイフ）',
    description: 'ホイール上を割り当てるとジャンプ中に連続ラーチで90〜180°旋回可能',
    allowUnbind: true,
    allowWheel: true,
  },
  {
    action: 'moveBackward',
    label: '後退',
    description: '後方へ移動',
    allowUnbind: false,
    allowWheel: false,
  },
  {
    action: 'moveLeft',
    label: '左ストレイフ',
    description: '左方向へストレイフ／エアストレイフ',
    allowUnbind: false,
    allowWheel: false,
  },
  {
    action: 'moveRight',
    label: '右ストレイフ',
    description: '右方向へストレイフ／エアストレイフ',
    allowUnbind: false,
    allowWheel: false,
  },
  {
    action: 'jump',
    label: 'ジャンプ（メイン）',
    description: 'ジャンプ／スライドジャンプ／バニーホップ',
    allowUnbind: false,
    allowWheel: true,
  },
  {
    action: 'jumpAlt',
    label: 'ジャンプ（サブ / バニホ）',
    description: 'ホイール下などを割り当てて着地即ジャンプのバニーホップを実行',
    allowUnbind: true,
    allowWheel: true,
  },
  {
    action: 'crouchHold',
    label: 'しゃがみ（ホールド）',
    description: '押している間しゃがみ／走行中はスライディング（屈伸レレレ・バニホ向け）',
    allowUnbind: false,
    allowWheel: false,
  },
  {
    action: 'crouchToggle',
    label: 'しゃがみ（トグル）',
    description: '押すたびにしゃがみON/OFF切替／スライディング',
    allowUnbind: true,
    allowWheel: false,
  },
  {
    action: 'reload',
    label: 'リロード',
    description: 'マガジンをリロード',
    allowUnbind: false,
    allowWheel: false,
  },
  {
    action: 'weaponNext',
    label: '次の武器へ切替',
    description: '登録武器リストの次へ切替（1〜0キーも常時有効）',
    allowUnbind: true,
    allowWheel: true,
  },
  {
    action: 'weaponPrev',
    label: '前の武器へ切替',
    description: '登録武器リストの前へ切替',
    allowUnbind: true,
    allowWheel: true,
  },
  {
    action: 'clearWall',
    label: 'リコイル壁クリア',
    description: 'フリー射撃場のリコイル確認壁の弾痕を消去',
    allowUnbind: true,
    allowWheel: false,
  },
];

const FORBIDDEN_CODES = new Set(['Escape', 'Mouse0', 'Mouse2']);
const WHEEL_CODES = new Set(['WheelUp', 'WheelDown']);
const VALID_CODE_RE = /^[A-Za-z0-9]{1,24}$/;

export function isValidBindCode(
  code: unknown,
  allowNone = false,
  allowWheel = true
): code is string {
  if (typeof code !== 'string') return false;
  if (code === 'None') return allowNone;
  if (FORBIDDEN_CODES.has(code)) return false;
  if (!allowWheel && WHEEL_CODES.has(code)) return false;
  return VALID_CODE_RE.test(code);
}

export function sanitizeKeybinds(
  raw?: Partial<Keybinds> | null,
  legacyCrouchKey?: string
): Keybinds {
  const src = raw ?? {};
  const pick = (
    key: KeybindAction,
    fallback: string,
    allowNone: boolean,
    allowWheel: boolean
  ): string => {
    const val = src[key];
    return isValidBindCode(val, allowNone, allowWheel) ? val : fallback;
  };

  const fallbackHold =
    legacyCrouchKey && isValidBindCode(legacyCrouchKey, false, false)
      ? legacyCrouchKey
      : DEFAULT_KEYBINDS.crouchHold;

  return {
    moveForward: pick('moveForward', DEFAULT_KEYBINDS.moveForward, false, false),
    tapStrafe: pick('tapStrafe', DEFAULT_KEYBINDS.tapStrafe, true, true),
    moveBackward: pick('moveBackward', DEFAULT_KEYBINDS.moveBackward, false, false),
    moveLeft: pick('moveLeft', DEFAULT_KEYBINDS.moveLeft, false, false),
    moveRight: pick('moveRight', DEFAULT_KEYBINDS.moveRight, false, false),
    jump: pick('jump', DEFAULT_KEYBINDS.jump, false, true),
    jumpAlt: pick('jumpAlt', DEFAULT_KEYBINDS.jumpAlt, true, true),
    crouchHold: pick('crouchHold', fallbackHold, false, false),
    crouchToggle: pick('crouchToggle', DEFAULT_KEYBINDS.crouchToggle, true, false),
    reload: pick('reload', DEFAULT_KEYBINDS.reload, false, false),
    weaponNext: pick('weaponNext', DEFAULT_KEYBINDS.weaponNext, true, true),
    weaponPrev: pick('weaponPrev', DEFAULT_KEYBINDS.weaponPrev, true, true),
    clearWall: pick('clearWall', DEFAULT_KEYBINDS.clearWall, true, false),
  };
}

export function formatKeyCode(code: string): string {
  if (!code || code === 'None') return '未割当';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  const map: Record<string, string> = {
    Space: 'Space',
    ControlLeft: 'L-Ctrl',
    ControlRight: 'R-Ctrl',
    ShiftLeft: 'L-Shift',
    ShiftRight: 'R-Shift',
    AltLeft: 'L-Alt',
    AltRight: 'R-Alt',
    Tab: 'Tab',
    CapsLock: 'Caps',
    Backquote: '`',
    Minus: '-',
    Equal: '=',
    BracketLeft: '[',
    BracketRight: ']',
    Semicolon: ';',
    Quote: "'",
    Comma: ',',
    Period: '.',
    Slash: '/',
    Backslash: '\\',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Mouse1: 'M-Click',
    Mouse3: 'Mouse4 (戻)',
    Mouse4: 'Mouse5 (進)',
    WheelUp: 'Wheel ↑',
    WheelDown: 'Wheel ↓',
  };
  return map[code] ?? code;
}

export function formatCompactKey(code: string): string {
  if (!code || code === 'None') return '—';
  if (code.startsWith('Key') && code.length === 4) return code.slice(3);
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  const map: Record<string, string> = {
    Space: 'SPC',
    ControlLeft: 'CTRL',
    ControlRight: 'RCTL',
    ShiftLeft: 'SHFT',
    ShiftRight: 'RSHF',
    AltLeft: 'ALT',
    AltRight: 'RALT',
    ArrowUp: '↑',
    ArrowDown: '↓',
    ArrowLeft: '←',
    ArrowRight: '→',
    Mouse1: 'M3',
    Mouse3: 'M4',
    Mouse4: 'M5',
    WheelUp: 'W↑',
    WheelDown: 'W↓',
  };
  return map[code] ?? code.slice(0, 4).toUpperCase();
}
