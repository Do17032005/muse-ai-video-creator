// Load only the supplied, licensed processing modules. Never start a second desktop or a vendor UI.
const { app, safeStorage, session } = require('electron');
const path = require('node:path');
const { createHash, randomBytes } = require('node:crypto');
const fs = require('node:fs');
const hash = '2eb4ba5e9755df3b31a8d991fad93bd034f3bd8b6d32b14ccab4ff08bb1d4e90';
async function startRuntime() {
  const archive = path.join(process.resourcesPath, 'MuseStudio.asar');
  const archiveFS = require('original-fs');
  if (!archiveFS.existsSync(archive))
    throw Error('Thiếu thành phần Muse. Hãy giải nén toàn bộ gói Windows trước khi chạy file .exe.');
  if (createHash('sha256').update(archiveFS.readFileSync(archive)).digest('hex') !== hash)
    throw Error('Thành phần Muse đã bị thay đổi. Hãy tải và giải nén lại bản đầy đủ.');
  if (!safeStorage.isEncryptionAvailable())
    throw Error(
      'Máy chưa cho phép mã hóa phiên Muse. Đăng nhập lại vào Windows rồi thử lại. Ứng dụng sẽ không lưu phiên dưới dạng văn bản.',
    );
  const root = path.join(archive, 'src');
  const { Store } = require(path.join(root, 'store.js'));
  const { createStandardAccess } = require(path.join(root, 'standard-access.cjs'));
  const { MuseServer } = require(path.join(root, 'server.js'));
  const dataDir = path.join(app.getPath('userData'), 'muse-data');
  fs.mkdirSync(dataDir, { recursive: true });
  const store = new Store(dataDir, {
    encrypt: (text) => safeStorage.encryptString(text).toString('base64'),
    decrypt: (text) => safeStorage.decryptString(Buffer.from(text, 'base64')),
  });
  const license = createStandardAccess();
  await license.refresh();
  // Private, ephemeral loopback session. The renderer receives neither the port nor the random key.
  const adminToken = randomBytes(32).toString('hex');
  const service = new MuseServer({
    rootDir: archive,
    dataDir,
    store,
    license,
    port: 0,
    adminToken,
    managedDataDirectories: [dataDir],
  });
  const client = session.fromPartition('muse-local-' + randomBytes(14).toString('hex'), { cache: false });
  let origin;
  const close = async () => {
    const result = await service.engine.shutdown?.();
    if (result?.ok === false) throw Error('Chưa đóng được phiên trình duyệt của Muse. Vui lòng thử lại.');
    await client.closeAllConnections();
    await service.stop();
    await client.clearStorageData();
  };
  try {
    origin = await service.start();
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw Error('Địa chỉ Muse nội bộ không hợp lệ.');
    await client.cookies.set({
      url: origin,
      name: 'muse_admin',
      value: adminToken,
      httpOnly: true,
      sameSite: 'strict',
      path: '/',
    });
    return {
      close,
      mediaDir: store.mediaDir,
      request: (route, options) => client.fetch(origin + route, options),
    };
  } catch (err) {
    await close().catch(() => {});
    throw err;
  }
}
module.exports = { startRuntime };
