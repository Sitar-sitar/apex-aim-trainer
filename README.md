# APEX AIM LAB // MnK Aim Trainer

キーボード＆マウス（MnK）操作に特化した、Apex Legends 向け 3D WebGL エイム練習アプリです。

## 主な機能

- **APEX準拠の感度・FOV・キャラコン操作**
  - Source Engine 基準 (`m_yaw = 0.022`) によるゲーム内感度入力＆ `cm / 360°` 自動計算
  - 4:3 基準 FOV（70〜110）→ 3D 垂直 FOV への正確変換、ADS倍率（ホールド／トグル）
  - **しゃがみ＆ストレイフ完全対応**: 即応の屈伸レレレ、スライディング＆スライドジャンプ、しゃがみ時の腰撃ち集弾向上、高速AD切り返し、Source系エアストレイフ＆空中ラーチ、リアルタイムWASD/しゃがみHUDインジケーター、しゃがみキー選択（`C` / `Left Shift` / `Left Ctrl`）、フルスクリーン起動対応
- **シーズン最新性能＆更新可能な武器データ構造 (`Season 31: Cipher / 2026-12-09`)**
  - デフォルト武器カタログは [`src/data/weapons.json`](src/data/weapons.json) として分離（シーズン毎のバランス変更もJSON更新のみで反映可能）
  - アプリ内の **武器エディタ** からダメージ・RPM・マガジン・バースト・チャージ加速・リコイルパターン (`{ dx, dy }[]`)・スムージング閾値を編集／新規作成／JSON入出力／クラウド同期可能
  - 収録10武器: **R-99 SMG**, **C.A.R. SMG**, **Volt SMG**, **R-301 Carbine**, **VK-47 Flatline**, **Nemesis Burst AR**（4点連続バースト＆エネルギーチャージ加速再現）, **Hemlok Burst AR**（3点バースト）, **Wingman**, **Peacekeeper**（星型11ペレット＋ADSチョーク）, **Mastiff Shotgun**（横一列8ペレット）
- **5つのトレーニングモード**
  1. 近距離レレレ・トラッキング (`CLOSE STRAFE`)
  2. 中距離トラッキング＆リコイル (`MID TRACKING`)
  3. フリック＆ターゲット切替 (`TARGET SWITCH`)
  4. 空中・立体トラッキング (`AERIAL ARC`)
  5. フリー射撃訓練場 (`FIRING RANGE` — 弾痕確認用のリコイルウォール付き)
- **クラウド戦績＆設定同期**
  - ログイン不要ですぐに練習開始可能
  - 保存時のみ Google サインインすることで、スコア履歴・成長グラフ・感度／クロスヘア設定・カスタム武器データをクラウドに保存

## キーマウ操作

| 操作 | キー / マウス |
| :--- | :--- |
| 移動（ストレイフ／エアストレイフ） | `W` `A` `S` `D` |
| しゃがみ / スライディング | `C` / `Left Shift` / `Left Ctrl`（設定で切替可） |
| ジャンプ / スライドジャンプ | `Space` |
| 射撃 / ADS | `左クリック` / `右クリック` |
| リロード / 武器切替 | `R` / `1`〜`0` またはホイール |
| リコイル壁クリア（射撃場） | `G` |
| 一時停止・設定 | `Esc` |

## ローカル開発

```bash
npm install
# クラウド戦績・設定同期を使う場合はテンプレートをコピーして自身のFirebase設定を記入
cp firebase-applet-config.example.json firebase-applet-config.json
npm run build
npm start
```
