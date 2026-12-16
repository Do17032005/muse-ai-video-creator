const { make, inputs } = require('./engine/film.cjs');
const { styles } = require('./engine/motion.cjs');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
(async () => {
  for (const theme of styles) {
    const o = inputs(
      {
        mode: 'local',
        theme,
        idea: 'Chạm bình minh | Qua những tầng mây | Một chuyến đi, ngàn ký ức',
        ratio: '9:16',
        duration: 10,
        music: true,
        text: true,
        voice: 'Nữ miền Nam',
      },
      true,
    );
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'creator-sample-'));
    await make({
      opts: o,
      dir,
      signal: new AbortController().signal,
      bin: 'ffmpeg',
      probeBin: 'ffprobe',
      notify: () => {},
    });
    fs.copyFileSync(
      path.join(dir, 'video.mp4'),
      path.join(__dirname, 'web', theme === 'warm' ? 'demo.mp4' : 'demo-' + theme + '.mp4'),
    );
    console.log('OK', theme);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
