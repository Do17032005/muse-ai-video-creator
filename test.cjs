const fs = require('node:fs'),
  os = require('node:os'),
  cp = require('node:child_process'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { Jobs } = require('./engine/jobs.cjs'),
  { inputs, parseScript } = require('./engine/film.cjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'creator-test-'));
const opts = {
  mode: 'muse',
  idea: 'Một sáng nhiều nắng',
  duration: 20,
  theme: 'night',
  voice: 'Nữ miền Nam',
  text: true,
  music: true,
  ratio: '9:16',
  account: 'fixture',
  model: 'custom',
  product: {
    id: '1111111111111111111',
    images: ['https://p16-oec-sg.ibyteimg.com/fixture.jpg'],
    name: 'Sản phẩm kiểm thử',
  },
};
const cmd = (args) => cp.execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);
async function test() {
  console.log('Test fixtures', root);
  assert.throws(() => inputs(opts, true));
  assert.throws(() => inputs({ ...opts, ratio: 'xyz' }));
  assert.throws(() => parseScript('{}', 2));
  const clip = path.join(root, 'source.mp4'),
    picture = path.join(root, 'cover.png');
  cmd([
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=270x480:rate=25',
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=442',
    '-t',
    '10',
    '-c:v',
    'libx264',
    '-threads',
    '2',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    clip,
  ]);
  cmd(['-i', clip, '-frames:v', '1', picture]);
  const portrait = path.join(root, 'portrait.jpg');
  cmd(['-i', clip, '-frames:v', '1', portrait]);
  opts.modelImage = fs.readFileSync(portrait, 'base64');
  const map = {},
    requests = [];
  let simulateError = true;
  const studio = {
    imageRequest: async () =>
      new Response(fs.readFileSync(picture), { headers: { 'Content-Type': 'image/png' } }),
    async ready(id) {
      assert.equal(id, 'fixture');
    },
    async generate(body) {
      requests.push(body);
      const jobId = 'job' + requests.length;
      map[jobId] = body;
      return { jobId };
    },
    async job(id) {
      const b = map[id];
      if (b.mode === 'chat')
        return {
          status: 'done',
          result: {
            text: JSON.stringify({
              scenes: [
                { title: 'Nắng sớm', visual: 'Sunrise in the garden', voice: 'Hôm nay có nắng.' },
                { title: 'Trong khu vườn', visual: 'Leaf in sunlight', voice: 'Chạm nhẹ lên cánh hoa.' },
              ],
            }),
          },
        };
      if (requests.length === 4 && simulateError) {
        simulateError = false;
        throw Error('Tạm mất kết nối');
      }
      return { status: 'done', result: { file: b.mode === 'video' ? clip : picture } };
    },
    async media(a, dest) {
      fs.copyFileSync(a.file, dest);
    },
  };
  const conf = { root, studio, url: (id) => id };
  let j = new Jobs(conf);
  const { id } = await j.start(opts);
  await j.task;
  assert.equal(j.view(j.list.get(id)).error, 'Tạm mất kết nối');
  assert.equal(requests.length, 4);
  assert(requests[0].prompt.includes('Sản phẩm kiểm thử'));
  assert.equal(requests[1].referenceImages.length, 2);
  assert.equal(requests[2].referenceImages.length, 3);
  assert.equal(requests[3].referenceImages[1].b64, opts.modelImage);
  assert(!JSON.stringify(j.all()).includes(opts.modelImage));
  assert.equal(requests[3].referenceImages[0].name, 'frame0.jpg');
  j = new Jobs(conf);
  await j.start(null, id);
  await j.task;
  const result = j.list.get(id);
  console.log(result.status, result.error, result.meta);
  assert.equal(result.status, 'done');
  assert.equal(requests.length, 4);
  const q = await j.start({ ...opts, mode: 'local', duration: 10, ratio: '1:1' });
  j.cancel(q.id);
  await j.task;
  assert.equal(j.list.get(q.id).status, 'paused');
  console.log('OK. Resumed without duplicate calls, validated end frame, MP4 and abort.');
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
