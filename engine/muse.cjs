// All Muse operations are internal. Keep login secrets and raw service records out of the UI.
const { randomUUID } = require('node:crypto'),
  { pipeline } = require('node:stream/promises'),
  fs = require('node:fs');

function explain(err) {
  const message = String(err.message || '');
  if (/decryptString|ciphertext/i.test(message))
    return Error(
      'Không giải mã được phiên Muse. Mở Creator trên đúng máy và tài khoản Windows đã dùng lần trước.',
    );
  if (/EACCES|EPERM|access is denied/i.test(message))
    return Error(
      'Không thể ghi dữ liệu ứng dụng. Kiểm tra quyền ghi vào thư mục dữ liệu Windows rồi thử lại.',
    );
  if (/ENOSPC/i.test(message)) return Error('Ổ đĩa không đủ chỗ để lưu phiên Muse.');
  if (/ERR_CONNECTION|ECONNREFUSED|ENOTFOUND|network|fetch failed/i.test(message))
    return Error('Muse chưa phản hồi. Kiểm tra Internet và bấm Thử lại.');
  if (/time.?out|timed out/i.test(message)) return Error('Muse đã hết thời gian chờ. Hãy thử lại.');
  return err;
}
class Muse {
  constructor(startRuntime) {
    this.startRuntime = startRuntime;
    this.logging = false;
  }
  async init() {
    if (!this.pending)
      this.pending = this.startRuntime().catch((e) => {
        this.pending = null;
        throw explain(e);
      });
    return this.pending;
  }
  async close() {
    const service = await this.pending?.catch(() => null);
    if (service) await service.close();
    this.pending = null;
  }
  async fetch(route, body, method = body ? 'POST' : 'GET') {
    if (
      !/^\/(admin\/(accounts(\/browser-login|\/[a-zA-Z\d_-]+(\/(quota|toggle|open-chrome))?)?|license\/status|media|generate(\/job\/[a-zA-Z\d_-]+)?)|v1\/media\/[a-zA-Z\d%_.~-]+)$/.test(
        route,
      )
    )
      throw Error('Thao tác không hỗ trợ.');
    const service = await this.init();
    return service.request(route, {
      method,
      credentials: 'include',
      redirect: 'error',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(
        /browser-login|open-chrome/.test(route)
          ? 280000
          : route.startsWith('/admin/') && method === 'GET'
            ? 15000
            : 125000,
      ),
    });
  }
  async json(route, body, method) {
    const r = await this.fetch(route, body, method).catch((e) => {
      throw explain(e);
    });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d || d.ok === false) {
      const e = explain(
        Error(
          r.status === 404 && route.includes('generate/job/')
            ? 'Mã tác vụ đã hết hiệu lực. Kiểm tra tệp gốc trong Thư viện trước khi tạo lại.'
            : r.status === 401
              ? 'Phiên nội bộ đã hết hạn. Hãy đóng và mở lại Creator.'
              : String(d?.error?.message || d?.error || d?.message || 'Muse phản hồi lỗi ' + r.status),
        ),
      );
      e.rejected = r.status >= 400 && r.status < 500;
      throw e;
    }
    return d;
  }
  async status() {
    const l = await this.json('/admin/license/status');
    const info = await this.json('/admin/accounts');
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
    if (!s.licensed) throw Error('Bản Muse chưa được cấp quyền trên máy này.');
    if (!s.accounts.some((a) => a.live && a.id === id))
      throw Error('Chọn một tài khoản đang hoạt động trong Tài khoản Muse.');
  }
  async account(action, id) {
    if (this.logging) throw Error('Đang có thao tác khác với tài khoản Muse.');
    this.logging = true;
    try {
      const s = await this.status();
      if (!s.licensed) throw Error('Bản Muse chưa được cấp quyền trên máy này.');
      if (action === 'login') {
        let number = 1;
        while (s.accounts.some((a) => a.name === 'Muse ' + number)) number++;
        await this.json('/admin/accounts/browser-login', {
          name: 'Muse ' + number,
          forceNewProfile: true,
          slotOffset: 0,
          timeoutSec: 240,
        });
      } else {
        if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id) || !s.accounts.some((a) => a.id === id))
          throw Error('Không tìm thấy tài khoản này.');
        const route = '/admin/accounts/' + id;
        if (action === 'remove') await this.json(route, undefined, 'DELETE');
        else if (['toggle', 'quota', 'open-chrome'].includes(action))
          await this.json(route + '/' + action, {});
        else throw Error('Thao tác không hỗ trợ.');
      }
    } finally {
      this.logging = false;
    }
    return this.status();
  }
  async assets() {
    return (await this.json('/admin/media')).media
      .filter((f) => /^[a-zA-Z0-9_.-]+\.(png|webp|jpeg|jpg|mp4|webm)$/i.test(f.name))
      .map((f) => ({ name: f.name, type: f.type, size: f.size, created: f.created_at }));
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
    if (!res.ok) throw Error('Không thể tải tệp từ thư viện Muse.');
    await pipeline(res.body, fs.createWriteStream(dest));
  }
}
module.exports = { Muse };
