// Port to a running licensed Muse Studio UI. All requests stay in the Studio window's own session.
// No password, cookie, token or full account records are passed back to the Creator UI.
const { randomUUID } = require('node:crypto'),
  { pipeline } = require('node:stream/promises'),
  fs = require('node:fs');
const { setTimeout: sleep } = require('node:timers/promises');
class Muse {
  constructor({ launch, window }) {
    this.window = window;
    this.launch = launch;
    this.logging = false;
  }
  async getWindow() {
    let w = this.window();
    if (!w) {
      await this.launch();
      for (let i = 0; i < 180 && !w; i++) {
        await sleep(250);
        w = this.window();
      }
    }
    if (!w) throw Error('Chưa mở được Muse Studio. Hãy kiểm tra cửa sổ kích hoạt.');
    return w;
  }
  async fetch(route, body) {
    const w = this.window();
    if (!w) throw Error('Mở Muse Studio để kết nối.');
    const origin = w.webContents.getURL();
    if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(origin)) throw Error('Địa chỉ Muse Studio không hợp lệ.');
    if (
      !/^\/(admin\/(accounts(\/browser-login|\/[a-zA-Z\d_-]+\/quota)?|license\/status|generate(\/job\/[a-zA-Z\d_-]+)?)|v1\/media\/[a-zA-Z\d%_.~-]+)$/.test(
        route,
      )
    )
      throw Error('Thao tác không hỗ trợ.');
    return w.webContents.session.fetch(new URL(route, origin).href, {
      method: body ? 'POST' : 'GET',
      credentials: 'include',
      redirect: 'error',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(route.endsWith('browser-login') ? 280000 : 125000),
    });
  }
  async json(route, body) {
    const r = await this.fetch(route, body);
    const d = await r.json().catch(() => null);
    if (!r.ok || !d || d.ok === false) {
      const e = new Error(
        r.status === 404 && route.includes('generate/job/')
          ? 'Muse Studio không còn mã tác vụ. Kiểm tra Thư viện Media của Muse trước khi tạo dự án mới.'
          : r.status === 401
            ? 'Phiên Muse Studio chưa sẵn sàng. Hãy mở cửa sổ Muse Studio.'
            : String(d?.error?.message || d?.error || d?.message || 'Muse Studio phản hồi lỗi ' + r.status),
      );
      e.rejected = r.status >= 400 && r.status < 500;
      throw e;
    }
    return d;
  }
  async status() {
    if (!this.window()) return { online: false, accounts: [], logging: this.logging };
    const l = await this.json('/admin/license/status'),
      info = await this.json('/admin/accounts');
    const accounts = info.accounts.map((x) => ({
      id: x.id,
      name: x.name || 'Muse',
      status: x.status,
      live: ['active', 'live'].includes(x.status),
      quota: x.quota?.used_percent ?? null,
      uses: x.use_count || 0,
    }));
    return { online: true, licensed: !!l.valid, accounts, logging: this.logging };
  }
  async ready(id) {
    const s = await this.status();
    if (!s.online) throw Error('Hãy kết nối Muse trước.');
    if (!s.licensed) throw Error('Hãy kiểm tra kích hoạt trong Muse Studio.');
    if (!s.accounts.some((a) => a.live && (!id || a.id === id)))
      throw Error('Cần đăng nhập tài khoản Muse đang hoạt động.');
  }
  async login() {
    if (this.logging) throw Error('Đang chờ đăng nhập trong Chrome.');
    this.logging = true;
    try {
      const w = await this.getWindow();
      const l = await this.json('/admin/license/status');
      if (!l.valid) {
        w.show();
        w.focus();
        throw Error('Hãy hoàn tất kích hoạt ở cửa sổ Muse Studio.');
      }
      await this.json('/admin/accounts/browser-login', {
        name: 'Muse ' + new Date().toLocaleDateString('vi-VN'),
        forceNewProfile: true,
        slotOffset: 0,
        timeoutSec: 240,
      });
    } finally {
      this.logging = false;
    }
    return this.status();
  }
  async quota(id) {
    if (!(await this.status()).accounts.some((x) => x.id === id)) throw Error('Chưa chọn tài khoản.');
    await this.json('/admin/accounts/' + encodeURIComponent(id) + '/quota', {});
    return this.status();
  }
  async generate(body) {
    const j = await this.json('/admin/generate', { ...body, async: true, rowId: randomUUID() });
    return { jobId: j.jobId };
  }
  job(id) {
    return this.json('/admin/generate/job/' + encodeURIComponent(id));
  }
  async media(result, dest) {
    const name = result.filename;
    if (!name || /[\\/]/.test(name) || !/\.(png|webp|jpeg|jpg|mp4|mov|webm)$/i.test(name))
      throw Error('Muse chưa trả tệp hình ảnh hoặc video hợp lệ.');
    const res = await this.fetch('/v1/media/' + encodeURIComponent(name));
    if (!res.ok) throw Error('Không thể tải tệp từ thư viện Muse Studio.');
    await pipeline(res.body, fs.createWriteStream(dest));
  }
}
module.exports = { Muse };
