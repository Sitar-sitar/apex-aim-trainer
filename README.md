# APEX AIM LAB // MnK Aim Trainer

キーボード＆マウス（MnK）操作に特化した、Apex Legends 向け 3D WebGL エイム練習アプリです。

## 主な機能

- **APEX準拠の感度・FOV設定**
  - Source Engine 基準 (`m_yaw = 0.022`) によるゲーム内感度入力＆ `cm / 360°` 自動計算
  - 4:3 基準 FOV（70〜110）→ 3D 垂直 FOV への正確変換、ADS倍率（ホールド／トグル）
  - Pointer Lock API (`unadjustedMovement: true`) による低遅延な視点操作
- **更新・拡張可能なデータ駆動の武器システム**
  - デフォルト武器は [`src/data/weapons.json`](src/data/weapons.json) の JSON データとして定義（コード変更なしで新武器追加・シーズン調整が可能）
  - アプリ内の **武器エディタ** からダメージ・RPM・マガジン・ADS倍率・リコイルパターン (`{ dx, dy }[]`)・リコイルスムージング閾値をライブ編集／新規作成／JSONインポート＆エクスポート／クラウド同期可能
  - 初期収録: **V-99 SMG**（R-99 / CAR 系）、**R-301C AR**（R-301 / フラットライン 系）、**W-45 Revolver**（ウィングマン 系）、**PK-11 Shotgun**（ピースキーパー 系・ADSチョーク対応）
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
| 移動（レレレ撃ち） | `W` `A` `S` `D` |
| 射撃 / ADS | `左クリック` / `右クリック` |
| しゃがみ / ジャンプ | `Ctrl` または `C` / `Space` |
| リロード / 武器切替 | `R` / `1`〜`9` またはホイール |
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
