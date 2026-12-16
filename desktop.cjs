const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const path = require('node:path'),
  fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { Jobs, clean } = require('./engine/jobs.cjs'),
  { Muse } = require('./engine/muse.cjs');
const home = path.join(__dirname, 'web', 'index.html');
let main,
  closing = false,
  jobs;
app.setName('Muse AI Video Creator');
const base = path.join(app.getPath('videos'), 'Muse Creator');
const binary = (name) => (app.isPackaged ? path.join(process.resourcesPath, 'bin', name + '.exe') : name);
const { startRuntime } = require('./engine/runtime.cjs');
const studio = new Muse(startRuntime);
let quitting = false;
async function quit() {
  if (quitting) return;
  quitting = true;
  try {
    await studio.close();
    closing = true;
    app.quit();
  } catch (e) {
    quitting = false;
    dialog.showErrorBox('Muse AI Video Creator', clean(e));
  }
}
async function account(action, id) {
  if (jobs.current) throw Error('Vui lòng đợi dự án hoàn tất trước khi quản lý tài khoản.');
  if (process.platform === 'win32' && ['login', 'open-chrome'].includes(action)) {
    const paths = [
      process.env.CHROME_BIN,
      ...['C:\\Program Files', 'C:\\Program Files (x86)', process.env.LOCALAPPDATA]
        .filter(Boolean)
        .map((d) => path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe')),
      ...['C:\\Program Files', 'C:\\Program Files (x86)'].map((d) =>
        path.join(d, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      ),
    ];
    if (!paths.some((p) => p && fs.existsSync(p)))
      throw Error(
        'Không tìm thấy trình duyệt hỗ trợ Muse trên máy. Hãy cài Google Chrome, mở lại Creator rồi bấm Đăng nhập Muse.',
      );
  }
  return studio.account(action, id);
}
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
    if (closing) return;
    e.preventDefault();
    if (quitting) return;
    if (
      (jobs.current || studio.logging) &&
      dialog.showMessageBoxSync(main, {
        type: 'warning',
        buttons: ['Quay lại', 'Dừng và đóng'],
        defaultId: 0,
        cancelId: 0,
        message: jobs.current
          ? 'Quá trình dựng đang chạy. Muse có thể tiếp tục tính lượt đã gửi.'
          : 'Thao tác tài khoản đang chạy. Bạn muốn đóng ứng dụng?',
      }) !== 1
    )
      return;
    if (jobs.current) jobs.cancel(jobs.current.id);
    quit();
  });
  main.once('ready-to-show', () => main.show());
  const operations = {
    list: () => jobs.all(),
    start: (d) => jobs.start(d),
    remix: (d) => jobs.remix(d),
    resume: (id) => jobs.start(null, id),
    cancel: (id) => jobs.cancel(id),
    status: () => studio.status(),
    login: () => account('login'),
    quota: (id) => account('quota', id),
    toggle: (id) => account('toggle', id),
    reconnect: (id) => account('open-chrome', id),
    remove: (id) => account('remove', id),
    assets: () => studio.assets(),
    previewAsset: async (name) => {
      const file = (await studio.assets()).find((f) => f.name === name);
      if (!file) throw Error('Tệp này không còn trong thư viện Muse.');
      const dir = await fs.promises.realpath((await studio.init()).mediaDir);
      const full = await fs.promises.realpath(path.join(dir, file.name));
      if (path.dirname(full) !== dir) throw Error('Tệp nằm ngoài thư viện.');
      return pathToFileURL(full).href;
    },
    saveAsset: async (name) => {
      const file = (await studio.assets()).find((f) => f.name === name);
      if (!file) throw Error('Tệp này không còn trong thư viện Muse.');
      const r = await dialog.showSaveDialog(main, { title: 'Lưu tệp gốc', defaultPath: file.name });
      if (r.canceled) return false;
      await studio.media({ filename: name }, r.filePath);
      return true;
    },
    photos: (id) =>
      Array.from({ length: Math.min(8, jobs.list.get(id)?.opts.photoCount || 0) }, (_, i) =>
        fs.readFileSync(jobs.path(id, 'photo-' + i + '.jpg'), 'base64'),
      ),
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
      if (quitting) throw Error('Đang đóng ứng dụng.');
      if (studio.logging && ['start', 'resume'].includes(key))
        throw Error('Hãy chờ thao tác tài khoản hoàn tất.');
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
    app.quit();
  });
}
