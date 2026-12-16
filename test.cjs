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
async function accountTests() {
  const { Muse } = require('./engine/muse.cjs');
  let attempts = 0,
    stopped = false;
  let profiles = [];
  const ops = [];
  const mock = async () => {
    if (++attempts === 1) throw Error('Offline');
    return {
      close: async () => {
        stopped = true;
      },
      request: async (route, options) => {
        const json = (d) => new Response(JSON.stringify(d));
        if (route === '/admin/license/status') return json({ valid: true });
        if (route === '/admin/accounts') return json({ accounts: profiles });
        if (route === '/admin/media')
          return json({ media: [{ name: 'example.mp4', type: 'video' }, { name: '../private.txt' }] });
        ops.push([route, options.method]);
        if (route === '/admin/accounts/browser-login')
          profiles = [
            { name: 'Demo', id: 'demo_1', status: 'live', use_count: 5, privateField: 'redact-me' },
          ];
        if (route.endsWith('/quota')) profiles[0].quota = { used_percent: '23%' };
        if (route.endsWith('/toggle')) profiles[0].status = 'disabled';
        if (options.method === 'DELETE') profiles = [];
        return json({ ok: true });
      },
    };
  };
  const muse = new Muse(mock);
  await assert.rejects(muse.status(), /Offline/);
  await Promise.all([muse.status(), muse.status()]);
  assert.equal(attempts, 2);
  const account = muse.account('login');
  await assert.rejects(muse.account('login'));
  const result = await account;
  assert.equal(result.accounts[0].live, true);
  assert(!JSON.stringify(result).includes('redact-me'));
  assert.equal((await muse.account('quota', 'demo_1')).accounts[0].quota, '23%');
  assert.equal((await muse.assets()).length, 1);
  await assert.rejects(muse.account('remove', '../wrong'));
  await assert.rejects(muse.fetch('/admin/settings'));
  await muse.ready('demo_1');
  await muse.account('open-chrome', 'demo_1');
  await muse.account('toggle', 'demo_1');
  await assert.rejects(muse.ready('demo_1'));
  assert.equal((await muse.account('remove', 'demo_1')).accounts.length, 0);
  assert.equal(ops.length, 5);
  assert.equal(ops.at(-1)[1], 'DELETE');
  await muse.close();
  assert(stopped);
  console.log(
    'Account fixtures: retry, safe fields, duplicate login, quota, sign-in, disable and removal passed.',
  );
}

async function test() {
  await accountTests();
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
  const noMuse = new Jobs({ root, url: (id) => id });
  const copy = await noMuse.remix({
    id,
    captions: [
      { title: 'Chữ mới', voice: 'Lời của cảnh đầu' },
      { title: 'Cảnh sau', voice: '' },
    ],
    music: false,
    text: true,
    theme: 'night',
  });
  await noMuse.task;
  const edited = noMuse.list.get(copy.id);
  assert.equal(edited.status, 'done', edited.error);
  assert.equal(edited.scenes[0].title, 'Chữ mới');
  assert.equal(edited.scenes[0].voice, 'Lời của cảnh đầu');
  assert.equal(edited.opts.music, false);
  assert.notEqual(edited.id, id);
  assert.equal(noMuse.list.get(id).scenes[0].title, 'Nắng sớm');
  assert.equal(requests.length, 4);
  console.log('Local re-edit passed without a Muse account, keeping the original.');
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
