import type {
  ArmorConfig,
  ArmorTier,
  ModeDefinition,
  ModeId,
  UserSettings,
} from '../types/game';
import { DEFAULT_KEYBINDS } from './keybinds';

export const MODES: Record<ModeId, ModeDefinition> = {
  close_strafe: {
    id: 'close_strafe',
    name: '近距離レレレ・トラッキング',
    shortName: 'CLOSE STRAFE',
    subtitle: '不規則な左右切り返し＋しゃがみ回避のワンマガ練習',
    description:
      '8〜14mの近距離でダミーが予測不能なADストレイフと屈伸を展開。WASDでミラー／アンチミラーを意識しながら、リコイルスムージングでワンマガ撃破を狙います。',
    durationSec: 60,
    recommendedWeapon: 'r99_smg',
    engagementRange: '8m – 14m',
    focusTag: '近距離追いエイム / ワンマガ',
    accent: '#f43f5e',
  },
  mid_tracking: {
    id: 'mid_tracking',
    name: '中距離トラッキング＆リコイル',
    shortName: 'MID TRACKING',
    subtitle: '中距離の滑らかな横移動をARでレーザービームする',
    description:
      '22〜32mの中距離でダミーがロングストレイフを実施。リコイルパターンの制御と、横移動に合わせたリコイルスムージング発動の感覚を身体に染み込ませます。',
    durationSec: 60,
    recommendedWeapon: 'r301_ar',
    engagementRange: '22m – 32m',
    focusTag: 'リコイル制御 / スムージング',
    accent: '#38bdf8',
  },
  flick_switch: {
    id: 'flick_switch',
    name: 'フリック＆ターゲット切替',
    shortName: 'TARGET SWITCH',
    subtitle: '3体同時の高速エイム切替＆ウィングマン／PKフリック',
    description:
      '同時に3体のダミーが中近距離に出現。1体を仕留めた瞬間に次のターゲットへ素早くフリック＆トラッキングを繋ぐ、実践的なマルチキル練習モードです。',
    durationSec: 60,
    recommendedWeapon: 'wingman_pistol',
    engagementRange: '12m – 26m',
    focusTag: 'フリック / ターゲット切替',
    accent: '#f59e0b',
  },
  aerial_arc: {
    id: 'aerial_arc',
    name: '空中・立体トラッキング',
    shortName: 'AERIAL ARC',
    subtitle: 'ジャンプパッド軌道＆重力リフト上昇の縦エイム強化',
    description:
      '放物線ジャンプや垂直リフト上昇を繰り返す空中ターゲットを追尾。水平だけでなく上下斜めのマウスコントロールと空中ワンクリップを鍛えます。',
    durationSec: 60,
    recommendedWeapon: 'r301_ar',
    engagementRange: '14m – 26m',
    focusTag: '縦トラッキング / 空中制御',
    accent: '#a855f7',
  },
  firing_range: {
    id: 'firing_range',
    name: 'フリー射撃訓練場',
    shortName: 'FIRING RANGE',
    subtitle: 'リコイル確認壁＋4種のダミーで自由に調整＆ウォームアップ',
    description:
      '時間制限なしの自由射撃場。左側のリコイル確認ウォールで弾痕パターンとリコイルスムージングの差を視覚的に確かめながら、全武器・全距離を試せます。',
    durationSec: 0,
    recommendedWeapon: 'r99_smg',
    engagementRange: '5m – 40m',
    focusTag: 'リコイル壁 / ウォームアップ',
    accent: '#00f5d4',
  },
  movement_gym: {
    id: 'movement_gym',
    name: 'スーパーグライド＆キャラコン練習場',
    shortName: 'MOVEMENT GYM',
    subtitle: '実戦準拠スーパーグライド・壁のよじ登り・壁ジャンプ・タップストレイフ専用マップ',
    description:
      '低・中・高の3種ボックス、ギャップ越えコース、3.4m/4.4mの高所よじ登りタワー、紫ラインの壁ジャンプ＆登攀ウォール、柱タップストレイフコース、実戦ダミーを備えたキャラコン専用マップ。壁のよじ登りから自動マントル＆厳格なJump先押しスーパーグライド、壁ジャンプ→タップストレイフ連携を鍛えられます。',
    durationSec: 0,
    recommendedWeapon: 'r99_smg',
    engagementRange: 'フリーマップ',
    focusTag: 'SG / よじ登り / 壁ジャンプ',
    accent: '#fbbf24',
  },
};

export const MODE_LIST: ModeDefinition[] = [
  MODES.close_strafe,
  MODES.mid_tracking,
  MODES.flick_switch,
  MODES.aerial_arc,
  MODES.firing_range,
  MODES.movement_gym,
];

export const ARMOR_TIERS: Record<ArmorTier, ArmorConfig> = {
  white: {
    tier: 'white',
    label: '白アーマー (150)',
    shieldHp: 50,
    healthHp: 100,
    totalHp: 150,
    colorHex: '#e2e8f0',
    threeColor: 0xe2e8f0,
  },
  blue: {
    tier: 'blue',
    label: '青アーマー (175)',
    shieldHp: 75,
    healthHp: 100,
    totalHp: 175,
    colorHex: '#38bdf8',
    threeColor: 0x38bdf8,
  },
  purple: {
    tier: 'purple',
    label: '紫アーマー (200)',
    shieldHp: 100,
    healthHp: 100,
    totalHp: 200,
    colorHex: '#c084fc',
    threeColor: 0xc084fc,
  },
  red: {
    tier: 'red',
    label: '赤アーマー (225)',
    shieldHp: 125,
    healthHp: 100,
    totalHp: 225,
    colorHex: '#f43f5e',
    threeColor: 0xf43f5e,
  },
};

export const ARMOR_LIST: ArmorConfig[] = [
  ARMOR_TIERS.white,
  ARMOR_TIERS.blue,
  ARMOR_TIERS.purple,
  ARMOR_TIERS.red,
];

export const DEFAULT_SETTINGS: UserSettings = {
  apexSens: 1.4,
  adsMultiplier: 1.0,
  mouseDpi: 800,
  fov: 104,
  adsMode: 'hold',
  keybinds: { ...DEFAULT_KEYBINDS },
  recoilEnabled: true,
  recoilSmoothingEnabled: true,
  soundVolume: 0.65,
  showDamageNumbers: true,
  damageNumberMode: 'stacking',
  showRecoilGraph: true,
  crosshairColor: '#00f5d4',
  crosshairSize: 7,
  crosshairThickness: 2,
  crosshairGap: 4,
  crosshairDot: true,
  crosshairDynamic: true,
};
