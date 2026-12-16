const { inputs, make } = require('./film.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto');
const clean = (e) =>
  String(e.message || 'Lỗi không xác định')
    .replace(/https?:\/\/\S+/gi, '[địa chỉ]')
    .replace(/(bearer|token|cookie|key)\s*[:= ]\s*[^\s,]+/gi, '[ẩn]')
    .slice(0, 280);
class Jobs {
  constructor({ root, cloud = false, bin = 'ffmpeg', probeBin = 'ffprobe', studio, url }) {
    Object.assign(this, { root, cloud, bin, probeBin, studio, url });
    this.list = new Map();
    this.current = null;
    fs.mkdirSync(root, { recursive: true });
    for (const id of fs.readdirSync(root)) {
      if (!/^[a-f\d]{20}$/.test(id)) continue;
      try {
        const data = JSON.parse(fs.readFileSync(this.path(id, 'state.json'), 'utf8'));
        if (data.id !== id) continue;
        if (data.status === 'active') {
          data.status = 'paused';
          data.label = 'Phiên trước đã đóng';
        }
        if (fs.existsSync(this.path(id, 'video.mp4'))) {
          data.status = 'done';
          data.progress = 100;
          data.label = 'Hoàn tất';
        }
        this.list.set(id, data);
      } catch {}
    }
  }
  path(id, name = '') {
    if (!/^[a-f\d]{20}$/.test(id)) throw Error('Mã dự án không hợp lệ');
    return path.join(this.root, id, name);
  }
  save(j) {
    const file = this.path(j.id, 'state.json');
    fs.writeFileSync(file + '.tmp', JSON.stringify(j));
    fs.renameSync(file + '.tmp', file);
  }
  view(j) {
    if (!j) throw Error('Không tìm thấy dự án');
    return { ...j, src: j.status === 'done' ? this.url(j.id) : null };
  }
  all() {
    return [...this.list.values()]
      .sort((a, b) => b.created - a.created)
      .slice(0, 100)
      .map((j) => this.view(j));
  }
  async remix({ id, captions, music, text, theme }) {
    const source = this.list.get(id);
    if (
      this.cloud ||
      source?.status !== 'done' ||
      source.opts.mode !== 'muse' ||
      !Array.isArray(captions) ||
      captions.length !== source.scenes.length
    )
      throw Error('Không có video Muse để sửa.');
    const storyboard = source.scenes.map((s, i) => ({
      visual: s.visual,
      title: captions[i].title,
      voice: captions[i].voice,
    }));
    const options = {
      ...source.opts,
      model: 'none',
      account: '',
      product: undefined,
      storyboard,
      voice: 'Không lời',
      music,
      text,
      theme,
      idea: 'Bản chỉnh sửa · ' + source.opts.idea,
    };
    return this.start(options, null, id);
  }
  async start(data, oldId, sourceId) {
    if (this.current) throw Error('Đang xử lý một dự án. Hãy chờ hoặc dừng dự án đó.');
    const old = oldId ? this.list.get(oldId) : null;
    if (oldId && (!old || old.status === 'done')) throw Error('Không thể tiếp tục dự án này.');
    const opts = inputs(old ? old.opts : data, this.cloud);
    const recut = sourceId || old?.opts.recut;
    if (recut) {
      if (this.cloud || opts.mode !== 'muse' || !opts.storyboard)
        throw Error('Dự án chỉnh sửa không hợp lệ.');
      opts.recut = recut;
    }
    const id = oldId || crypto.randomBytes(10).toString('hex'),
      dir = this.path(id);
    const a = new AbortController();
    this.current = { a, id };
    try {
      if (opts.mode === 'muse' && !recut) await this.studio.ready(opts.account);
      if (recut && !fs.existsSync(this.path(oldId || recut, 'joined-muse.mp4')))
        throw Error('Thiếu bản ghép gốc. Không thể chỉnh sửa. Chưa dùng lượt Muse.');
      if (
        opts.model === 'custom' &&
        !old &&
        (!data.modelImage ||
          data.modelImage.length > 2500000 ||
          !/^\/9j\/[A-Za-z0-9+/=]+$/.test(data.modelImage))
      )
        throw Error('Chọn lại ảnh người mẫu JPG, PNG hoặc WebP.');
      if (
        opts.photoCount &&
        !old &&
        (!Array.isArray(data.photos) ||
          data.photos.length !== opts.photoCount ||
          opts.product ||
          data.photos.some(
            (b) => typeof b !== 'string' || b.length > 3000000 || !/^\/9j\/[A-Za-z0-9+/=]+$/.test(b),
          ))
      )
        throw Error('Chọn lại ảnh làm video.');
      fs.mkdirSync(dir, { recursive: true });
      if (sourceId)
        await fs.promises.copyFile(
          this.path(sourceId, 'joined-muse.mp4'),
          this.path(id, 'joined-muse.mp4'),
          fs.constants.COPYFILE_FICLONE,
        );
      if (opts.photoCount && !old)
        data.photos.forEach((b, i) =>
          fs.writeFileSync(this.path(id, 'photo-' + i + '.jpg'), Buffer.from(b, 'base64')),
        );
      if (opts.model === 'custom' && !old)
        fs.writeFileSync(this.path(id, 'portrait.jpg'), Buffer.from(data.modelImage, 'base64'));

      const j = old || { id, opts, created: Date.now(), scenes: [] };
      Object.assign(j, { status: 'active', progress: 0, label: 'Đang khởi tạo', error: '' });
      this.list.set(id, j);
      this.save(j);
      this.task = make({
        opts,
        dir,
        signal: a.signal,
        bin: this.bin,
        probeBin: this.probeBin,
        studio: this.studio,
        notify: ({ progress, label, scenes }) => {
          if (progress === j.progress && label === j.label && !scenes) return;
          Object.assign(j, { progress, label });
          if (scenes) j.scenes = scenes;
          this.save(j);
        },
      })
        .then((meta) => {
          Object.assign(j, { status: 'done', meta, progress: 100, label: 'Hoàn tất' });
        })
        .catch((e) => {
          const stop = a.signal.aborted;
          Object.assign(j, {
            status: stop ? 'paused' : 'error',
            label: stop ? 'Đã dừng trên máy' : 'Chưa hoàn thành',
            error: stop ? '' : clean(e),
          });
        })
        .finally(() => {
          this.current = null;
          this.save(j);
        });
      return this.view(j);
    } catch (e) {
      this.current = null;
      throw e;
    }
  }
  cancel(id) {
    if (this.current?.id === id) this.current.a.abort();
    return true;
  }
}
module.exports = { Jobs, clean };
