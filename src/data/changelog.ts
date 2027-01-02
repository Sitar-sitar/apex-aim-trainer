export type ChangelogCategory = 'weapon' | 'movement' | 'ui' | 'fix';

export interface ChangelogItem {
  category: ChangelogCategory;
  text: string;
}

export interface ChangelogEntry {
  version: string;
  date: string; // YYYY-MM-DD (JST)
  title: string;
  summary: string;
  categories: ChangelogCategory[];
  items: ChangelogItem[];
}

export const CHANGELOG_CATEGORY_META: Record<
  ChangelogCategory,
  {
    label: string;
    badgeClass: string;
    activeClass: string;
  }
> = {
  weapon: {
    label: '武器・戦闘',
    badgeClass: 'border-rose-400/40 bg-rose-500/15 text-rose-300',
    activeClass: 'border-rose-400 bg-rose-500/20 text-rose-200',
  },
  movement: {
    label: 'ムーブメント',
    badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-300',
    activeClass: 'border-cyan-400 bg-cyan-500/20 text-cyan-200',
  },
  ui: {
    label: 'UI・機能',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-300',
    activeClass: 'border-amber-400 bg-amber-500/20 text-amber-200',
  },
  fix: {
    label: '修正',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
    activeClass: 'border-emerald-400 bg-emerald-500/20 text-emerald-200',
  },
};

export const CHANGELOG_CATEGORY_ORDER: ChangelogCategory[] = [
  'weapon',
  'movement',
  'ui',
  'fix',
];

/**
 * 新しい変更は配列の先頭（最新順）に追記してください。
 * AGENTS.md のルールに従い、機能追加・仕様変更・不具合修正のたびに必ず更新します。
 */
export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: 'v1.14.0',
    date: '2027-01-02',
    title: '安定性向上リファクタリング（メモリリーク解消・物理FPS非依存化・ローカル設定保持）',
    summary:
      '長時間プレイや繰り返しリトライ時のWebGL/Web Audioリソースリークを根絶し、フレームレート差による連射速度ブレやフォーカス喪失時の入力固着、未ログイン時の設定消失を改善しました。',
    categories: ['fix', 'ui', 'weapon', 'movement'],
    items: [
      {
        category: 'fix',
        text: '3Dビューモデル切替・ターゲット再生成・終了時のGPUジオメトリ／マテリアル破棄と、トレーサー・弾痕・敵弾のオブジェクトプール化により長時間プレイ時のVRAMリークを解消。',
      },
      {
        category: 'fix',
        text: 'Web Audioの共有コンテキスト化・DynamicsCompressor（音割れ防止リミッター）・同時発音数制限・終了ノード自動切断を導入し、AudioContext枯渇による無音化を防止。',
      },
      {
        category: 'weapon',
        text: 'フルオート／バースト射撃にフレーム端数補償を導入し、60Hz〜240Hzのいずれのモニター環境でも武器の理論RPM・DPSが一致するように安定化。',
      },
      {
        category: 'movement',
        text: 'リスタート時の状態リセット漏れ（ADS・チョーク・リコイルスムージング・弾痕等）を修正し、ウィンドウフォーカス喪失・タブ切替時のキー入力固着を防止。',
      },
      {
        category: 'ui',
        text: '未ログイン状態でも感度・キーコンフィグ・カスタム武器がブラウザに自動保存されるように改善し、一時停止中の不要な3D描画・HUD更新を停止して省電力化。',
      },
      {
        category: 'fix',
        text: 'アプリ全体および3DアリーナにErrorBoundary・WebGLコンテキストロスト復旧画面を追加し、Cloud Run環境でのプロキシIPレート制限と非同期認証に対応。',
      },
    ],
  },
  {
    version: 'v1.13.0',
    date: '2026-12-29',
    title: '更新履歴ページの新設と更新ルールの整備',
    summary:
      'これまでのアップデート内容を一覧で確認できる専用ページを追加し、今後の改修でも毎回履歴を更新する運用をルール化しました。',
    categories: ['ui'],
    items: [
      {
        category: 'ui',
        text: 'ロビーヘッダーおよび /changelog から閲覧できる専用の「更新履歴」ページを追加。',
      },
      {
        category: 'ui',
        text: 'カテゴリ別フィルター（武器・戦闘／ムーブメント／UI・機能／修正）で履歴を絞り込めるように対応。',
      },
      {
        category: 'ui',
        text: '今後の機能実装・仕様変更・修正時に必ず更新履歴へ追記する開発ルール（AGENTS.md）を整備。',
      },
    ],
  },
  {
    version: 'v1.12.0',
    date: '2026-12-29',
    title: 'L-STAR オーバーヒート仕様の実装＆Bocek 視界改善',
    summary:
      'L-STAR EMG を Apex 本家準拠のヒート／自動冷却・オーバーヒート方式へ刷新し、Bocek 構え時に敵が隠れる問題を修正しました。',
    categories: ['weapon', 'fix'],
    items: [
      {
        category: 'weapon',
        text: 'L-STAR EMG の手動リロードを廃止し、射撃停止による自動冷却と 22 発連射時のオーバーヒート（レンズ交換・2.2秒ロック）を実装。',
      },
      {
        category: 'ui',
        text: 'L-STAR 専用のサーマルゲージ HUD（過熱注意／OVERHEATED 表示）と専用オーバーヒート排気効果音を追加。',
      },
      {
        category: 'fix',
        text: 'Bocek Compound Bow の 3D ビューモデルをスリム化＋中抜きサイトリングへ刷新し、ADS 時に中央クロスヘアや敵が隠れないよう右寄りオフセット＆傾きへ修正。',
      },
    ],
  },
  {
    version: 'v1.11.0',
    date: '2026-12-29',
    title: 'Season 31: Cipher 全31武器を完全実装',
    summary:
      '全7武器クラス・全31種類の武器（アキンボ仕様含む）を Season 31: Cipher 最新バランスで追加し、武器選択 UI と演出を全面強化しました。',
    categories: ['weapon', 'ui'],
    items: [
      {
        category: 'weapon',
        text: 'SMG・AR・LMG・マークスマン・スナイパー・ショットガン・ピストルの全7クラス・全31武器（P2020 / モザンビークのアキンボ等）を実装。',
      },
      {
        category: 'weapon',
        text: '武器クラス別 3D ビューモデル、専用発砲 SFX、固有の弾拡散パターン（横一文字・星形・V字等）、スナイパー ADS スタジアレティクルを追加。',
      },
      {
        category: 'ui',
        text: 'ロビー・ポーズメニュー・武器エディタに 7 クラス別フィルタータブを導入。',
      },
    ],
  },
  {
    version: 'v1.10.0',
    date: '2026-12-28',
    title: 'エイムアシスト機能＆管理者パスワードロック',
    summary:
      '比較・検証用のエイムアシスト設定（PC/CS プリセット）と、管理者パスワードで UI 表示を切り替えられるロック機能を追加しました。',
    categories: ['ui', 'weapon'],
    items: [
      {
        category: 'weapon',
        text: 'ON/OFF 切替・強度調整および PC (0.3) / CS (0.6) プリセットに対応した Apex 式エイムアシストを実装。',
      },
      {
        category: 'ui',
        text: 'サーバー側 scrypt ハッシュ検証・レート制限付きの管理者パスワード認証によるエイムアシスト UI 表示／非表示トグルを追加。',
      },
    ],
  },
  {
    version: 'v1.9.0',
    date: '2026-12-28',
    title: '反撃コンバットダミー＆プレイヤー耐久 HUD',
    summary:
      '回避可能な弾を撃ち返してくるダミーと遮蔽物判定を導入し、被弾管理を含めた実戦的な撃ち合い練習が可能になりました。',
    categories: ['weapon', 'ui'],
    items: [
      {
        category: 'weapon',
        text: 'OFF / NORMAL / HARD の3段階で設定できる反撃ダミーと、遮蔽物による射線（LOS）遮断判定を実装。',
      },
      {
        category: 'ui',
        text: 'プレイヤー側の紫進化シールド＆HPバー、被弾方向インジケーター、自動回復・ノックダウン演出を追加。',
      },
    ],
  },
  {
    version: 'v1.8.0',
    date: '2026-12-28',
    title: 'ウォールクライム（壁登り）＆スタミナ HUD',
    summary:
      'Apex 本家仕様の壁登りとマントル連携、および高所登攀用の2段クライムタワーを実装しました。',
    categories: ['movement', 'ui'],
    items: [
      {
        category: 'movement',
        text: '壁への張り付き登攀から自動的にマントルへ移行するウォールクライム物理を実装。',
      },
      {
        category: 'ui',
        text: '壁登り中の残スタミナゲージ HUD と 2 段構造のクライムタワーを練習場に追加。',
      },
    ],
  },
  {
    version: 'v1.7.0',
    date: '2026-12-28',
    title: 'ウォールバウンス（壁キック）＆スーパーグライド精度向上',
    summary:
      'ウォールバウンス物理と練習用壁を追加し、本家準拠の入力制限とセキュリティ強化を行いました。',
    categories: ['movement', 'fix'],
    items: [
      {
        category: 'movement',
        text: 'Apex 仕様のウォールバウンス物理および専用壁を設置し、スーパーグライドの入力判定をより本家準拠の精度へ調整。',
      },
      {
        category: 'fix',
        text: '1回の滞空中に複数回ウォールバウンスできてしまう挙動を修正し、着地まで1回のみ発動するよう厳密化。',
      },
      {
        category: 'fix',
        text: 'Firestore セキュリティルールを強化。',
      },
    ],
  },
  {
    version: 'v1.6.0',
    date: '2026-12-28',
    title: 'スーパーグライド物理＆ムーブメント練習場（MOVEMENT GYM）',
    summary:
      'マントル頂点でのスーパーグライド入力判定と専用練習マップを実装しました。',
    categories: ['movement', 'ui'],
    items: [
      {
        category: 'movement',
        text: 'マントル完了直前のジャンプ＋しゃがみ同時入力によるスーパーグライド加速物理を実装。',
      },
      {
        category: 'ui',
        text: 'タイミング可視化ゲージ・成功／早すぎ／遅すぎのミリ秒フィードバック・連続成功ストリーク計測、および専用マップ MOVEMENT GYM を追加。',
      },
    ],
  },
  {
    version: 'v1.5.0',
    date: '2026-12-28',
    title: 'タップストレイフ強化＆13アクション・キーコンフィグ',
    summary:
      'Source エンジン準拠のキャラコン物理とフルカスタマイズ可能なキー設定 UI を実装しました。',
    categories: ['movement', 'ui'],
    items: [
      {
        category: 'movement',
        text: 'エアストレイフ、バニーホップ、タップストレイフ物理を本格実装し、マウスホイール上（WheelUp）をデフォルト割り当てに設定。',
      },
      {
        category: 'ui',
        text: '13種類のアクションを自由に設定できるキーコンフィグ UI と、リアルタイム入力・移動速度表示 HUD を追加。',
      },
    ],
  },
  {
    version: 'v1.1.0',
    date: '2026-12-27',
    title: 'スライディング物理刷新＆主要10武器 S31 ステータス対応',
    summary:
      'しゃがみ・スライディングの機動性を Apex 本家準拠に刷新し、主要武器を最新シーズン仕様へ更新しました。',
    categories: ['movement', 'weapon'],
    items: [
      {
        category: 'movement',
        text: 'スライディング加速・減速・ジャンプキャンセルおよびエアストレイフの物理挙動を大幅にアップデート。',
      },
      {
        category: 'weapon',
        text: '主要10武器のダメージ・マガジンサイズ・リコイル特性を Season 31: Cipher 準拠へ更新。',
      },
    ],
  },
  {
    version: 'v1.0.0',
    date: '2026-12-27',
    title: 'APEX AIM LAB (MnK Edition) 初回リリース',
    summary:
      'キーマウ専用の 3D エイム＆リコイルスムージング訓練場を初回公開しました。',
    categories: ['ui', 'weapon'],
    items: [
      {
        category: 'weapon',
        text: '3D 射撃訓練場・各種エイムモード・リコイルスムージング判定・弾痕確認用のリコイル壁を実装。',
      },
      {
        category: 'ui',
        text: '感度（cm/360°換算）・クロスヘア設定・カスタム武器エディタ・Google サインインによる Firestore クラウド戦績保存に対応。',
      },
    ],
  },
];

export const LATEST_APP_VERSION = CHANGELOG_ENTRIES[0]?.version ?? 'v1.0.0';
