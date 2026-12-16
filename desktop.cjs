const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('node:path'),
  fs = require('node:fs'),
  crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { Jobs, clean } = require('./engine/jobs.cjs'),
  { Muse } = require('./engine/muse.cjs');
const home = path.join(__dirname, 'web', 'index.html');
let main,
  studioWindow,
  launching = false,
  closing = false,
  jobs;
app.setName('Muse AI Video Creator');
const base = path.join(app.getPath('videos'), 'Muse Creator');
const binary = (name) => (app.isPackaged ? path.join(process.resourcesPath, 'bin', name + '.exe') : name);
const studio = new Muse({
  window: () =>
    studioWindow &&
    !studioWindow.isDestroyed() &&
    /^http:\/\/127\.0\.0\.1:\d+\/$/.test(studioWindow.webContents.getURL())
      ? studioWindow
      : null,
  launch: async () => {
    if (launching) return;
    const asar = path.join(process.resourcesPath, 'MuseStudio.asar');
    if (!require('original-fs').existsSync(asar))
      throw Error('Thiếu Muse Studio 1.2.0 trong thư mục resources.');
    const hash = crypto
      .createHash('sha256')
      .update(require('original-fs').readFileSync(asar))
      .digest('hex');
    if (hash !== '2eb4ba5e9755df3b31a8d991fad93bd034f3bd8b6d32b14ccab4ff08bb1d4e90')
      throw Error('Gói Muse Studio đã khác bản đi kèm. Hãy giải nén lại.');
    const q = await dialog.showMessageBox(main, {
      type: 'question',
      buttons: ['Mở Muse Studio', 'Để sau'],
      defaultId: 0,
      cancelId: 1,
      title: 'Kết nối Muse Studio',
      message: 'Mở Muse Studio 1.2.0 đi kèm?',
      detail:
        'Đây là ứng dụng bên thứ ba từ bộ công cụ của bạn. Chỉ mở nếu tin cậy nguồn cài đặt. Đóng các bản Muse Studio đang chạy trước khi kết nối. Đăng nhập trên trang Muse trong Chrome. Phiên và tài khoản do Muse Studio quản lý trên máy này.',
    });
    if (q.response !== 0) throw Error('Chưa kết nối Muse Studio.');
    launching = true;
    const hook = (_, w) => {
      if (w === main) return;
      studioWindow = w;

      app.off('browser-window-created', hook);
      w.once('closed', () => {
        studioWindow = null;
      });
    };
    app.on('browser-window-created', hook);
    try {
      require(path.join(asar, 'desktop', 'main.js'));
    } catch (e) {
      app.off('browser-window-created', hook);
      launching = false;
      throw Error('Không khởi động được Muse Studio. ' + e.message);
    }
  },
});
function start() {
  jobs = new Jobs({
    root: base,
    studio,
    bin: binary('ffmpeg'),
    probeBin: binary('ffprobe'),
    url: (id) => pathToFileURL(path.join(base, id, 'video.mp4')).href,
  });
  main = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 980,
    minHeight: 720,
    show: false,
    backgroundColor: '#101014',
    autoHideMenuBar: true,
    title: 'Muse AI Video Creator',
    webPreferences: {
      contextIsolation: true,
      webSecurity: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.cjs'),
    },
  });
  main.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  main.webContents.on('will-navigate', (event) => event.preventDefault());
  main.webContents.session.setPermissionRequestHandler((_, __, cb) => cb(false));
  main.on('close', (e) => {
    if (!closing && jobs.current) {
      e.preventDefault();
      if (
        dialog.showMessageBoxSync(main, {
          type: 'warning',
          buttons: ['Quay lại', 'Dừng và đóng'],
          cancelId: 0,
          message: 'Quá trình dựng đang chạy. Muse có thể tiếp tục tính lượt đã gửi.',
        }) === 1
      ) {
        closing = true;
        jobs.cancel(jobs.current.id);
        app.quit();
      }
    } else if (!closing && launching) {
      e.preventDefault();
      closing = true;
      app.quit();
      setTimeout(() => {
        closing = false;
      }, 800);
    }
  });
  main.once('ready-to-show', () => main.show());
  const operations = {
    list: () => jobs.all(),
    start: (d) => jobs.start(d),
    resume: (id) => jobs.start(null, id),
    cancel: (id) => jobs.cancel(id),
    status: () => studio.status(),
    login: () => studio.login(),
    quota: (id) => studio.quota(id),
    connect: async () => {
      const w = await studio.getWindow();
      const s = await studio.status();
      if (s.licensed) {
        main.show();
        main.focus();
      } else {
        w.show();
        w.focus();
      }
      return s;
    },
    studio: async () => {
      const w = await studio.getWindow();
      w.show();
      w.focus();
      return true;
    },
    portrait: (id) =>
      jobs.list.get(id)?.opts.model === 'custom'
        ? fs.readFileSync(jobs.path(id, 'portrait.jpg'), 'base64')
        : null,
    folder: (id) => {
      if (!jobs.list.has(id)) throw Error('Không tìm thấy dự án.');
      return shell.openPath(jobs.path(id));
    },
    save: async (id) => {
      if (jobs.list.get(id)?.status !== 'done') throw Error('Video chưa hoàn tất.');
      const r = await dialog.showSaveDialog(main, {
        title: 'Lưu video',
        defaultPath: 'Muse-' + id + '.mp4',
        filters: [{ name: 'Video MP4', extensions: ['mp4'] }],
      });
      if (!r.canceled) {
        await fs.promises.copyFile(jobs.path(id, 'video.mp4'), r.filePath);
        return true;
      }
      return false;
    },
  };
  ipcMain.handle('muse-creator', async (e, key, arg) => {
    if (
      e.sender !== main.webContents ||
      e.senderFrame !== main.webContents.mainFrame ||
      !Object.hasOwn(operations, key)
    )
      return { error: 'Thao tác không hợp lệ' };
    try {
      return { value: await operations[key](arg) };
    } catch (err) {
      return { error: clean(err) };
    }
  });
  main.loadFile(home);
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (main) {
      main.restore();
      main.focus();
    }
  });
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      dialog.showErrorBox('Muse AI Video Creator', e.message);
      app.quit();
    });
  app.on('window-all-closed', () => {
    if (!launching) app.quit();
  });
}
