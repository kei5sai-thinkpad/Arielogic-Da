# Arielogic Dashboard — Electron インストーラー

## 📁 ファイル構成

```
arielogic-installer/
├── main.js          # Electron メインプロセス（起動判定・インストール・レジストリ登録）
├── installer.html   # インストーラー UI（5ステップウィザード）
├── app.html         # インストールされるアプリ本体
├── package.json     # npm / electron-builder 設定
└── README.md
```

## 🚀 セットアップ

### 必要環境
- Node.js 18 以上 — https://nodejs.org

```bash
npm install
npm start   # 開発確認
```

## 📦 Windows EXE のビルド

**Windows PC 上で実行してください。**

```bash
npm run build:win
# → dist/ArielogicDashboard-Setup-1.0.0.exe が生成される
```

このEXEを配布すれば：
- インストール先フォルダを選択可能
- デスクトップ・スタートメニューにショートカット作成
- Windowsの「アプリと機能」（設定→アプリ）に登録
- アンインストールも「アプリと機能」から可能

## 🔁 起動の仕組み（インストール済み判定）

| 状態 | 起動時の挙動 |
|---|---|
| 未インストール | インストーラー画面を表示 |
| インストール済み | アプリを直接起動（インストーラーをスキップ） |

インストール情報は `%APPDATA%\Arielogic Dashboard\installed.json` に保存されます。

## 🗑 アンインストール

Windowsの「設定 → アプリ → Arielogic Dashboard → アンインストール」から実行できます。

## 🎨 アイコン設定（任意）

```
build/
├── icon.ico    # Windows用（256×256推奨）
└── icon.png    # 汎用
```
