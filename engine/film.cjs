const { validate, productBrief, refs } = require('./product.cjs');
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process');
const { once } = require('node:events'),
  { setTimeout: sleep } = require('node:timers/promises');
const { loadImage } = require('@napi-rs/canvas');
const { painter, styles } = require('./motion.cjs'),
  simvids = require('./simvids.cjs');
const ratios = ['9:16', '16:9', '1:1'],
  voices = ['Nữ miền Nam', 'Nữ miền Bắc', 'Nam miền Nam', 'Nam miền Bắc', 'Không lời'];
const cut = (x, max) =>
  Array.from(
    String(x || '')
      .normalize('NFC')
      .replace(/[\x00-\x1f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
    .slice(0, max)
    .join('');
function inputs(d, publicMode = false) {
  const idea = cut(d.idea, 1800);
  if (!idea) throw Error('Bạn chưa viết ý tưởng.');
  const pick = (v, a) => {
    if (!a.includes(v)) throw Error('Cài đặt chưa hợp lệ.');
    return v;
  };
  const mode = pick(d.mode, publicMode ? ['local'] : ['local', 'muse']);
  const storyboard =
    mode === 'muse' && d.storyboard
      ? parseScript(JSON.stringify({ scenes: d.storyboard }), +d.duration / 10)
      : undefined;

  if (storyboard && d.voice !== voices[4] && storyboard.some((s) => !s.voice))
    throw Error('Nhập lời thoại cho mọi cảnh hoặc chọn Không lời.');
  return {
    storyboard,
    movement: pick(d.movement || 'depth', ['depth', 'pan', 'zoom']),
    photoCount: !publicMode && mode === 'local' ? pick(d.photoCount || 0, [0, 1, 2, 3, 4, 5, 6, 7, 8]) : 0,
    idea,
    mode,
    model: mode === 'muse' ? pick(d.model || 'auto', ['auto', 'custom', 'none']) : 'none',
    product: publicMode ? undefined : validate(d.product),
    duration: pick(+d.duration, [10, 20, 30, 40]),
    ratio: pick(d.ratio, ratios),
    theme: pick(d.theme, styles),
    voice: pick(d.voice, voices),
    music: !!d.music,
    text: d.text !== false,
    account: cut(d.account, 100),
    quality: publicMode ? 540 : 1080,
  };
}
function parseScript(text, n) {
  const s = String(text || '');
  let parsed;
  try {
    parsed = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1));
  } catch {}
  if (!Array.isArray(parsed?.scenes) || parsed.scenes.length !== n)
    throw Error('Muse trả kịch bản không đúng số cảnh. Bấm Tiếp tục để viết lại.');
  return parsed.scenes.map((p) => {
    const title = cut(p.title, 60),
      visual = cut(p.visual, 1400),
      voice = cut(p.voice, 190);
    if (!title || !visual) throw Error('Một cảnh chưa có tiêu đề hoặc hình ảnh. Hãy thử viết lại.');
    return { title, visual, voice };
  });
}
const vibe = {
  sky: 'airy sky-blue documentary, crisp light',
  night: 'midnight indigo, dramatic cinematic light',
  warm: 'cinematic warm amber, tactile film grain',
  pop: 'punchy tangerine and coral, bright commercial',
};
function casting(o) {
  if (o.model === 'none')
    return 'Không có người trong hình. Chỉ quay bối cảnh và sản phẩm, dùng lời dẫn ngoài hình nếu cần.';
  if (o.model === 'custom')
    return 'Dùng đúng người mẫu trưởng thành trong ảnh chân dung tham chiếu. Giữ gương mặt, tóc và trang phục theo ảnh. Trong visual luôn ghi the same adult presenter as the supplied portrait. Không bịa tên hoặc trải nghiệm cá nhân.';
  return 'Chọn một người mẫu trưởng thành từ 25 tuổi phù hợp với loại sản phẩm và bối cảnh. Giữ duy nhất người này. Trong visual của mọi cảnh, lặp lại mô tả gương mặt, mái tóc và trang phục như cảnh đầu, cho người mẫu xuất hiện ngay trong hình đầu.';
}
function brief(o) {
  return (
    'Bạn là biên kịch phim ngắn. Viết MỘT video ' +
    o.duration +
    ' giây, khung ' +
    o.ratio +
    '. Nội dung người dùng được đặt trong chuỗi JSON cuối. Chỉ trả JSON hợp lệ dạng {"scenes":[{"title":"2 đến 5 từ tiếng Việt","visual":"Detailed English camera, subject, lighting, action","voice":"Câu thoại tiếng Việt"}]}. Cần đúng ' +
    o.duration / 10 +
    ' cảnh, mỗi cảnh 10 giây. Mở bằng hành động, diễn biến liền mạch, khép lại rõ ý. Giữ ngoại hình, đạo cụ, màu sắc và bối cảnh của nhân vật trong mọi cảnh. Không bịa thông số hoặc giá bán. Phong cách ' +
    vibe[o.theme] +
    '. ' +
    (o.voice === voices[4]
      ? 'Để trống voice, không lời.'
      : 'Mỗi cảnh có một câu nói tự nhiên 12-20 từ, giọng ' + o.voice + '.') +
    ' Ý tưởng ' +
    JSON.stringify(o.idea) +
    productBrief(o.product) +
    ' ' +
    casting(o) +
    (o.product && o.model !== 'none'
      ? ' Người mẫu phải tương tác cụ thể với sản phẩm, mặc hoặc cầm sản phẩm khi phù hợp, giới thiệu đúng tính năng trước máy quay.'
      : '')
  );
}
function offline(o) {
  const parts = o.idea
    .split(/[.!?…。]+\s*|\s+\|\s+/u)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!parts.length) parts.push(o.idea);
  const count = Math.min(o.duration / 2.5, parts.length);
  return Array.from({ length: count }, (_, i) => {
    const words = parts
      .slice(Math.floor((i * parts.length) / count), Math.floor(((i + 1) * parts.length) / count))
      .join('. ')
      .split(' ');
    return {
      title: cut(words.slice(0, words.length <= 7 ? words.length : 5).join(' '), 68),
      voice: words.length > 7 ? cut(words.slice(5).join(' '), 155) : '',
      visual: 'Minh họa khinh khí cầu · STK Motion',
    };
  });
}
function soundtrack(to, seconds) {
  const sr = 44100,
    buf = Buffer.alloc(sr * seconds * 2 + 44);
  buf.write('RIFF');
  buf.writeUInt32LE(buf.length - 8, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(2 * sr, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(buf.length - 44, 40);
  const notes = [
    [50, 57, 62, 66, 69, 73],
    [47, 54, 59, 62, 66, 69],
    [43, 50, 55, 59, 62, 69],
    [45, 52, 57, 61, 64, 71],
  ];
  const seq = [2, 4, 3, 1, 5, 4, 2, 3],
    delta = 0.416667,
    pi = 2 * Math.PI;
  for (let i = 0; i < sr * seconds; i++) {
    const t = i / sr,
      b = Math.floor(t / delta);
    let val = 0;
    for (let j = 0; j <= Math.min(b, 6); j++) {
      const k = b - j,
        x = t - k * delta,
        ch = notes[Math.floor(k / 8) % 4],
        freq = (m) => 440 * Math.pow(2, (m - 69) / 12);
      const f = freq(ch[seq[k % 8]]) * pi,
        env = Math.min(x / 0.017, 1) * Math.exp(-x * 2.7);
      val +=
        env * (0.6 * Math.sin(f * x) + 0.19 * Math.sin(2.002 * f * x) + 0.08 * Math.sin(3.004 * f * x));
      if (k % 4 === 0)
        val += Math.sin(freq(ch[0]) * pi * x) * Math.min(1, 6 * x) * Math.exp(-x * 1.28) * 0.7;
    }
    buf.writeInt16LE(
      Math.round(19200 * Math.tanh(val) * Math.min(1, t * 2.2, (seconds - t) * 1.35)),
      44 + i * 2,
    );
  }
  fs.writeFileSync(to, buf);
}
async function compose({ opts: o, scenes, dir, video, bin, progress, signal, photos }) {
  const w = o.ratio === '16:9' ? (o.quality * 16) / 9 : o.quality,
    h = o.ratio === '9:16' ? (o.quality * 16) / 9 : o.quality;
  const live = !!video,
    render = painter(w, h, o, scenes, live, photos),
    fps = 30;
  const fn = (s) => path.join(dir, s),
    args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      w + 'x' + h,
      '-framerate',
      '30',
      '-i',
      'pipe:0',
    ];
  let filters = [];
  if (live) {
    args.push('-i', video);
    filters.push(
      '[1:v]scale=' +
        w +
        ':' +
        h +
        ':force_original_aspect_ratio=increase,crop=' +
        w +
        ':' +
        h +
        ',setsar=1,fps=30,tpad=stop_mode=clone:stop_duration=' +
        o.duration +
        '[base]',
      '[base][0:v]overlay=shortest=1,format=yuv420p[v]',
    );
  } else filters.push('[0:v]format=yuv420p[v]');
  const af =
    'afade=t=in:d=0.08,afade=t=out:st=' +
    (o.duration - 0.63) +
    ':d=0.62,apad,atrim=duration=' +
    o.duration +
    '[a]';
  if (o.music) {
    soundtrack(fn('bed.wav'), o.duration);
    args.push('-i', fn('bed.wav'));
    if (live)
      filters.push(
        '[2:a]volume=0.18[bg]',
        '[1:a]apad,atrim=duration=' + o.duration + '[talk]',
        '[talk][bg]amix=inputs=2:normalize=0,alimiter=limit=0.9:level=false,' + af,
      );
    else filters.push('[1:a]volume=0.58,' + af);
  } else if (live) filters.push('[1:a]' + af);
  else {
    args.push('-f', 'lavfi', '-i', 'anullsrc=cl=stereo:r=44100');
    filters.push('[1:a]' + af);
  }
  args.push(
    '-filter_complex_threads',
    '2',
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[v]',
    '-map',
    '[a]',
    '-t',
    String(o.duration),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '18',
    '-threads',
    '4',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-ar',
    '44100',
    '-ac',
    '2',
    '-b:a',
    '160k',
    '-movflags',
    '+faststart',
    fn('mix.mp4'),
  );
  const enc = cp.spawn(bin, args, { signal, windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '',
    failure = null;
  enc.stderr.on('data', (s) => (err = (err + s).slice(-800)));
  enc.stdin.on('error', (e) => {
    failure = e;
  });
  const done = new Promise((resolve) => {
    enc.once('error', (e) => {
      failure = e;
      resolve(-1);
    });
    enc.once('close', resolve);
  });
  try {
    for (let i = 0; i < fps * o.duration; i++) {
      signal.throwIfAborted();
      if (failure) throw failure;
      const a = render(i / fps);
      if (!enc.stdin.write(Buffer.from(a.data()))) await once(enc.stdin, 'drain', { signal });
      if (i % 12 === 0) progress(i / (fps * o.duration));
    }
    enc.stdin.end();
    if ((await done) !== 0) throw Error('FFmpeg không xuất được video.');
  } catch (e) {
    enc.kill();
    throw Error(err || e.message);
  }
}
async function make({ opts: o, dir, signal, studio, bin, probeBin, notify }) {
  const file = (x) => path.join(dir, x),
    exists = (x) => fs.existsSync(file(x)),
    load = (x) => JSON.parse(fs.readFileSync(file(x), 'utf8'));
  const save = (x, v) => {
    fs.writeFileSync(file(x + '.tmp'), JSON.stringify(v, null, 2));
    fs.renameSync(file(x + '.tmp'), file(x));
  };
  const report = (progress, label, scenes) => {
    signal.throwIfAborted();
    notify({ progress: Math.floor(progress), label, scenes });
  };
  const tools = simvids(bin, probeBin, signal),
    live = o.mode === 'muse',
    n = o.duration / 10;
  let video, scenes;
  fs.mkdirSync(dir, { recursive: true });
  save('project.json', o);
  report(2, live && !o.storyboard ? 'Muse-Spark đang viết kịch bản' : 'Đang sắp xếp nội dung');
  async function generate(key, body, progress) {
    if (o.recut) throw Error('Chỉnh sửa chỉ dùng video gốc đã có trên máy.');
    // Never repeat a billable request when a valid job is already pending.
    const checkpoint = key + '.job.json';
    let result;
    if (!exists(checkpoint)) {
      signal.throwIfAborted();
      save(checkpoint, { uncertain: true });
      try {
        result = await studio.generate(body);
        save(checkpoint, result);
      } catch (e) {
        if (e.rejected) fs.unlinkSync(file(checkpoint));
        throw e;
      }
    } else result = load(checkpoint);
    if (result.uncertain)
      throw Error(
        'Chưa rõ Muse đã nhận yêu cầu. Hãy kiểm tra Thư viện → Tệp gốc Muse trước khi tạo dự án mới để tránh tính lượt hai lần.',
      );
    if (!result.jobId) throw Error('Muse chưa trả mã tác vụ.');
    for (let k = 0; k < 1200; k++) {
      signal.throwIfAborted();
      const j = await studio.job(result.jobId);
      if (j.status === 'done') return j.result;
      if (j.status === 'error') {
        fs.unlinkSync(file(checkpoint));
        throw Error(j.error || 'Muse không hoàn thành yêu cầu.');
      }
      progress(Math.min(1, Math.max(0, Number(j.progress || 0) / 100)));
      await sleep(1800, null, { signal });
    }
    throw Error('Đã chờ Muse 36 phút. Có thể tiếp tục kiểm tra cùng mã tác vụ.');
  }
  if (o.recut && !exists('joined-muse.mp4')) throw Error('Thiếu bản ghép gốc. Không thể dựng lại.');
  if (o.product) report(2, 'Đang lấy ảnh sản phẩm TikTok');
  if (o.photoCount && o.product) throw Error('Chỉ sử dụng một nguồn ảnh mỗi lần.');
  const photos = !exists('joined-muse.mp4')
    ? await refs(o.product, dir, signal, studio?.imageRequest, live ? 3 : 9)
    : [];
  const sources = live
    ? []
    : o.photoCount
      ? Array.from({ length: o.photoCount }, (_, i) => 'photo-' + i + '.jpg')
      : photos.map((p) => p.name);
  const cards = await Promise.all(sources.map((name) => loadImage(file(name))));
  const model =
    o.model === 'custom'
      ? [
          {
            name: 'portrait.jpg',
            mime: 'image/jpeg',
            role: 'character',
            b64: fs.readFileSync(file('portrait.jpg'), 'base64'),
          },
        ]
      : [];
  const presenter =
    o.model === 'none'
      ? 'No humans on screen. '
      : o.model === 'custom'
        ? 'Use the supplied portrait as the only adult presenter, maintain identical face, hair, clothing, proportions and features throughout. '
        : 'Keep the same adult presenter visible, with consistent facial features, hair and clothing. ';
  const products = photos.map((photo) => ({ ...photo, role: 'product' }));
  const fidelity = o.product
    ? ' Match the attached product photos exactly. Do not alter its shape, colors, labels, branding or proportions. Product name: ' +
      o.product.name +
      '. '
    : '';
  if (exists('script.json')) scenes = load('script.json');
  else if (live && o.storyboard) scenes = o.storyboard;
  else if (live) {
    const s = await generate('script', { mode: 'chat', prompt: brief(o) }, (p) =>
      report(2 + p * 6, 'Đang viết kịch bản'),
    );
    try {
      scenes = parseScript(s.text, n);
      if (o.voice === voices[4]) scenes.forEach((x) => (x.voice = ''));
      else if (scenes.some((s) => !s.voice)) throw Error('Thiếu lời thoại. Bấm Tiếp tục để viết lại.');
    } catch (e) {
      fs.unlinkSync(file('script.job.json'));
      throw e;
    }
  } else if (cards.length) {
    const lines = o.idea
      .split('|')
      .map((v) => v.trim())
      .filter(Boolean);
    const count = Math.min(Math.floor(o.duration / 2.5), Math.max(cards.length, lines.length));
    scenes = Array.from({ length: count }, (_, i) => {
      const words = (lines[i % lines.length] || o.idea).split(/\s+/);
      return {
        title: cut(words.slice(0, 7).join(' '), 60),
        voice: cut(words.slice(7).join(' '), 126),
        visual: 'Ảnh ' + (1 + (i % cards.length)) + ' · Motion 2.5D',
      };
    });
  } else scenes = offline(o);
  save('script.json', scenes);
  report(live ? 9 : 12, 'Đã chia ' + scenes.length + ' cảnh', scenes);
  if (live) {
    let img = 'first.png';
    if (!exists('joined-muse.mp4')) {
      const base = { accountId: o.account, aspectRatio: o.ratio, quality: '1K' };
      if (!exists(img)) {
        const a = await generate(
          'first',
          {
            ...base,
            mode: 'image',
            referenceImages: [...model, ...products].slice(0, 3),
            prompt:
              'Opening still for a film. No text, no lettering. ' +
              vibe[o.theme] +
              '. ' +
              scenes[0].visual +
              ' ' +
              presenter +
              fidelity,
          },
          (p) => report(10 + p * 9, 'Đang tạo ảnh mở đầu'),
        );
        await studio.media(a, file('opening.source'));
        await tools.exec(bin, [
          '-v',
          'error',
          '-y',
          '-i',
          file('opening.source'),
          '-vf',
          'scale=960:960:force_original_aspect_ratio=decrease',
          '-frames:v',
          '1',
          file('opening.png'),
        ]);
        fs.renameSync(file('opening.png'), file(img));
      }
      const parts = [];
      for (let i = 0; i < n; i++) {
        signal.throwIfAborted();
        const tag = 'clip' + i,
          clip = tag + '.mp4',
          s = scenes[i];
        const label = 'Tạo cảnh ' + (i + 1) + '/' + n;
        report(20 + (55 * i) / n, label);
        if (!exists(clip)) {
          const prompt = [
            s.visual,
            vibe[o.theme],
            presenter,
            fidelity,
            '10 seconds, continuous camera movement, no subtitles, no text, no background music.',
            s.voice
              ? 'Vietnamese narration. Same voice in every part (' +
                o.voice +
                '). Say exactly: ' +
                JSON.stringify(s.voice)
              : 'Ambient sound only. No speech or dialogue.',
            s.voice
              ? tools
                  .partRule(i, n, { allowCuts: false })
                  .replace('greet and introduce here', 'begin the action here')
              : i
                ? 'Continue the previous frame seamlessly. Preserve the subject, pose, camera movement and light.'
                : '',
          ].join(' ');
          const res = await generate(
            tag,
            {
              ...base,
              mode: 'video',
              duration: '10s',
              prompt,
              referenceImages: [
                {
                  name: img,
                  mime: i ? 'image/jpeg' : 'image/png',
                  b64: fs.readFileSync(file(img), 'base64'),
                },
                ...model,
                ...products.slice(0, 2 - model.length),
              ],
            },
            (p) => report(20 + (55 * (i + p)) / n, label + ' · ' + Math.round(p * 100) + '%'),
          );
          await studio.media(res, file(clip + '.part'));
          const probe = await tools.probe(file(clip + '.part'));
          if (probe.seconds < 7 || probe.seconds > 14)
            throw Error(
              'Thời lượng cảnh ' + (i + 1) + ' bất thường. Hãy kiểm tra Tệp gốc Muse trong Thư viện.',
            );
          fs.renameSync(file(clip + '.part'), file(clip));
        }
        const meta = await tools.probe(file(clip));
        parts.push({ i, file: clip, ...meta, head: 0, keep: meta.seconds });
        if (i + 1 < n) {
          img = 'frame' + i + '.jpg';
          await tools.lastFrame(file(clip), file(img));
        }
      }
      report(76, 'Đang nối cảnh và cân âm lượng');
      await tools.assemble(dir, parts, o.duration, o.ratio, file('cut.mp4'), o.duration);
      fs.renameSync(file('cut.mp4'), file('joined-muse.mp4'));
    }
    video = file('joined-muse.mp4');
  }
  const start = live && !o.recut ? 82 : 13;
  await compose({
    opts: o,
    photos: cards,
    scenes,
    dir,
    video,
    bin,
    progress: (p) => report(start + (98 - start) * p, 'Đang dựng chuyển động và xuất MP4'),
    signal,
  });
  report(99, 'Kiểm tra âm thanh và khung hình');
  const info = await tools.probe(file('mix.mp4'));
  if (live && !o.recut && o.voice !== voices[4]) {
    for (let i = 0; i < n; i++) {
      if (!(await tools.probe(file('clip' + i + '.mp4'))).hasAudio)
        info.warning = 'Muse không trả âm thanh cho một hoặc nhiều cảnh. Hãy kiểm tra lại giọng đọc.';
    }
  }
  if (
    !info.hasAudio ||
    Math.abs(info.seconds - o.duration) > 0.16 ||
    Math.abs(info.fps - 30) > 0.1 ||
    info.w / info.h !== { '9:16': 9 / 16, '16:9': 16 / 9, '1:1': 1 }[o.ratio]
  )
    throw Error('MP4 chưa đạt kiểm tra thời lượng hoặc định dạng.');
  fs.renameSync(file('mix.mp4'), file('video.mp4'));
  for (const f of ['bed.wav', 'opening.source']) if (exists(f)) fs.unlinkSync(file(f));
  report(100, 'Hoàn tất');
  return info;
}
module.exports = { inputs, make, voices, parseScript, offline };
