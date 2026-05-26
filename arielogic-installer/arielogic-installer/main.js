const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs   = require('fs');
const os   = require('os');

let installerWin = null;
let appWin       = null;

// ── パス定義 ──────────────────────────────────────────────────────────────

const defaultInstallPath = path.join(
  os.homedir(),
  process.platform === 'win32'  ? path.join('AppData', 'Local', 'Programs') :
  process.platform === 'darwin' ? 'Applications' : path.join('.local', 'share'),
  'Arielogic Dashboard'
);

// インストール済み情報を保存する場所（userData = ユーザーAppData/Roaming/...）
const installedFlagPath = path.join(app.getPath('userData'), 'installed.json');

// ── インストール済み判定 ───────────────────────────────────────────────────

function getInstallInfo() {
  try {
    if (fs.existsSync(installedFlagPath)) {
      return JSON.parse(fs.readFileSync(installedFlagPath, 'utf8'));
    }
  } catch (_) {}
  return null;
}

// ── ウィンドウ作成 ────────────────────────────────────────────────────────

function createInstallerWindow() {
  installerWin = new BrowserWindow({
    width: 560,
    height: 620,
    resizable: false,
    frame: false,
    backgroundColor: '#0c0d13',
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });
  installerWin.loadFile('installer.html');
  installerWin.on('closed', () => { installerWin = null; });
}

function createAppWindow(installPath) {
  // インストール先の app.html を開く
  const appHtmlPath = installPath
    ? path.join(installPath, 'arielogic-dashboard.html')
    : path.join(__dirname, 'app.html');

  appWin = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 800,
    minHeight: 540,
    frame: false,
    backgroundColor: '#0c0d13',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    },
    show: false
  });

  appWin.loadFile(appHtmlPath);
  appWin.once('ready-to-show', () => appWin.show());
  appWin.on('closed', () => { appWin = null; });
}

// ── 起動ロジック ──────────────────────────────────────────────────────────

app.whenReady().then(() => {
  const info = getInstallInfo();
  if (info && fs.existsSync(path.join(info.installPath, 'arielogic-dashboard.html'))) {
    // インストール済み → app.htmlを最新版で強制上書きしてから起動
    try {
      fs.copyFileSync(path.join(__dirname, 'app.html'), path.join(info.installPath, 'arielogic-dashboard.html'));
    } catch(_) {}
    createAppWindow(info.installPath);
  } else {
    // 未インストール → インストーラーを表示
    createInstallerWindow();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    const info = getInstallInfo();
    if (info && fs.existsSync(path.join(info.installPath, 'arielogic-dashboard.html'))) {
      createAppWindow(info.installPath);
    } else {
      createInstallerWindow();
    }
  }
});

// ── IPC ───────────────────────────────────────────────────────────────────

ipcMain.handle('get-default-path', () => defaultInstallPath);

ipcMain.handle('get-platform', () => process.platform);

ipcMain.handle('select-folder', async () => {
  const result = await dialog.showOpenDialog(installerWin, {
    title: 'インストール先フォルダーを選択',
    defaultPath: defaultInstallPath,
    properties: ['openDirectory', 'createDirectory']
  });
  return (!result.canceled && result.filePaths.length > 0) ? result.filePaths[0] : null;
});

ipcMain.handle('install', async (event, installPath) => {
  try {
    // 1. インストールディレクトリを作成
    fs.mkdirSync(installPath, { recursive: true });

    // 2. app.html をコピー
    const src  = path.join(__dirname, 'app.html');
    const dest = path.join(installPath, 'arielogic-dashboard.html');
    fs.copyFileSync(src, dest);

    // 3. インストール情報を userData に保存（起動時の判定に使用）
    const info = {
      version: '1.0.0',
      installedAt: new Date().toISOString(),
      installPath
    };
    fs.mkdirSync(path.dirname(installedFlagPath), { recursive: true });
    fs.writeFileSync(installedFlagPath, JSON.stringify(info, null, 2));

    // 4. Windows: アンインストール情報をレジストリへ登録
    if (process.platform === 'win32') {
      await registerWindowsUninstall(installPath);
    }

    return { success: true, dest };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('launch-app', (event, installPath) => {
  if (installerWin) installerWin.close();
  createAppWindow(installPath);
});

ipcMain.handle('open-folder', (event, folderPath) => {
  shell.openPath(folderPath);
});

ipcMain.handle('quit', () => app.quit());

// ── Windows レジストリ登録 ────────────────────────────────────────────────
// electron-builder の NSIS がビルド時に自動登録するが、
// 開発実行時・ポータブル版向けにも手動で登録できるようにしておく

async function registerWindowsUninstall(installPath) {
  try {
    const { execFile } = require('child_process');
    const util = require('util');
    const execAsync = util.promisify(execFile);

    const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ArielogicDashboard';
    const exePath = process.execPath; // Electronの実行ファイル

    const entries = [
      ['DisplayName',          'REG_SZ',    'Arielogic Dashboard'],
      ['DisplayVersion',       'REG_SZ',    '1.0.0'],
      ['Publisher',            'REG_SZ',    'Arielogic'],
      ['InstallLocation',      'REG_SZ',    installPath],
      ['UninstallString',      'REG_SZ',    `"${exePath}" --uninstall`],
      ['DisplayIcon',          'REG_SZ',    exePath],
      ['NoModify',             'REG_DWORD', '1'],
      ['NoRepair',             'REG_DWORD', '1'],
      ['EstimatedSize',        'REG_DWORD', '1200'],
    ];

    for (const [name, type, value] of entries) {
      await execAsync('reg', ['add', key, '/v', name, '/t', type, '/d', value, '/f']);
    }
  } catch (e) {
    console.warn('Registry write skipped:', e.message);
  }
}

// ── アンインストール処理 ───────────────────────────────────────────────────

if (process.argv.includes('--uninstall')) {
  app.whenReady().then(async () => {
    const info = getInstallInfo();
    if (info) {
      try {
        fs.rmSync(info.installPath, { recursive: true, force: true });
        fs.rmSync(installedFlagPath, { force: true });
        if (process.platform === 'win32') {
          const { execFile } = require('child_process');
          execFile('reg', [
            'delete',
            'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\ArielogicDashboard',
            '/f'
          ]);
        }
      } catch (_) {}
    }
    app.quit();
  });
}
