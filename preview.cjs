// Only offline Motion projects may run in this preview. No Muse login, secrets or desktop actions.
const fs = require('node:fs'),
  http = require('node:http'),
  path = require('node:path'),
  crypto = require('node:crypto');
const { Jobs, clean } = require('./engine/jobs.cjs');
const root = process.env.PREVIEW_DATA || path.join(__dirname, '../preview-data');
const archive =
  process.env.WINDOWS_ZIP || path.resolve(__dirname, '../dist/Muse-AI-Video-Creator-Win-x64.zip');
const session = new Map();
const base = path.join(__dirname, 'web');
const fileTypes = {
  '.js': 'text/javascript',
  '.html': 'text/html; charset=utf-8',
  '.ttf': 'font/ttf',
  '.css': 'text/css',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.zip': 'application/zip',
  '.txt': 'text/plain',
};
function sendFile(q, r, file) {
  if (!fs.existsSync(file)) {
    r.writeHead(404);
    return r.end('Chưa có tệp.');
  }
  const size = fs.statSync(file).size;
  const m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range || '');
  const start = m ? +m[1] : 0,
    end = m && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  if (start > end) {
    r.writeHead(416);
    return r.end();
  }
  r.setHeader('Content-Type', fileTypes[path.extname(file)] || 'application/octet-stream');
  r.setHeader('Content-Length', end - start + 1);
  r.setHeader('Accept-Ranges', 'bytes');
  if (m) r.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  r.writeHead(m ? 206 : 200);
  if (q.method === 'HEAD') return r.end();
  const stream = fs.createReadStream(file, { start, end });
  r.on('close', () => stream.destroy());
  stream.on('error', () => r.destroy());
  stream.pipe(r);
}
function api(q, r) {
  let sid = q.headers.cookie?.match(/(?:^|; *)creator_session=([0-9a-f]{40})(?:;|$)/)?.[1];
  if (!sid) {
    sid = crypto.randomBytes(20).toString('hex');
    r.setHeader('Set-Cookie', 'creator_session=' + sid + '; HttpOnly; SameSite=Lax; Path=/');
  }
  if (!session.has(sid))
    session.set(
      sid,
      new Jobs({ cloud: true, root: path.join(root, sid), url: (id) => '/video/' + id + '.mp4' }),
    );
  return session.get(sid);
}
const server = http.createServer(async (q, r) => {
  const url = q.url.split('?')[0];
  r.setHeader('X-Content-Type-Options', 'nosniff');
  r.setHeader('Cache-Control', 'no-store');
  const json = (d) => {
    r.setHeader('Content-Type', 'application/json');
    r.end(JSON.stringify(d));
  };
  try {
    if (url === '/source') {
      r.setHeader('Content-Disposition', 'attachment; filename="Muse-Creator-source.zip"');
      return sendFile(q, r, path.join(path.dirname(archive), 'Muse-Creator-source.zip'));
    }
    if (url === '/favicon.ico') {
      r.writeHead(204);
      return r.end();
    }
    if (url === '/windows') {
      r.setHeader(
        'Content-Disposition',
        'attachment; filename="Muse-AI-Video-Creator-3in1-v1.1.0-Win-x64.zip"',
      );
      return sendFile(q, r, archive);
    }
    if (url === '/') {
      api(q, r);
      return sendFile(q, r, path.join(base, 'index.html'));
    }
    if (/^\/[\w-]+\.(?:js|css|jpg|mp4|txt)$/.test(url))
      return sendFile(q, r, path.join(base, url.slice(1)));
    if (/^\/fonts\/BeVietnamPro-[a-zA-Z]+\.ttf$/.test(url))
      return sendFile(q, r, path.join(__dirname, url.slice(1)));
    const video = url.match(/^\/video\/([\da-f]{20})\.mp4$/);
    if (video) {
      const jobs = api(q, r);
      if (jobs.list.get(video[1])?.status === 'done')
        return sendFile(q, r, jobs.path(video[1], 'video.mp4'));
    }
    if (q.method === 'POST' && url.startsWith('/api/') && q.headers['x-creator'] === '1') {
      let raw = '';
      q.setEncoding('utf8');
      for await (const chunk of q) {
        raw += chunk;
        if (raw.length > 12000) throw Error('Nội dung quá dài.');
      }
      const { arg } = JSON.parse(raw),
        jobs = api(q, r);
      if (url === '/api/list') return json({ value: jobs.all() });
      if (url === '/api/cancel') return json({ value: jobs.cancel(arg) });
      if (url === '/api/start' || url === '/api/resume') {
        if ([...session.values()].filter((j) => j.current).length >= 2)
          throw Error('Đang dựng video. Thử lại sau giây lát.');
        if (jobs.list.size >= 40 && url === '/api/start') throw Error('Đã đạt giới hạn 40 bản thử.');
        return json({ value: url === '/api/start' ? await jobs.start(arg) : await jobs.start(null, arg) });
      }
    }
    r.writeHead(404);
    r.end('Không tìm thấy');
  } catch (e) {
    json({ error: clean(e) });
  }
});
server.listen(Number(process.env.PORT) || 3000, process.env.BIND || '127.0.0.1', () =>
  console.log('Muse preview', server.address().port),
);
