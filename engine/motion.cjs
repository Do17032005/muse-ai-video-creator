// Adaptive 2.5D layout for the supplied STK easing functions, palette and fonts.
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const path = require('node:path'),
  fs = require('node:fs');
const { easeExpoOut, easeInOut, easeBackOut, clamp01, presets } = require('./stk.cjs');
const fonts = path.resolve(__dirname, '../fonts');
for (const f of fs.readdirSync(fonts))
  if (f.endsWith('.ttf'))
    GlobalFonts.registerFromPath(path.join(fonts, f), 'Viet' + f.split('-')[1].slice(0, -4));
const themes = {
  sky: [
    '#537ccb',
    '#98d9f3',
    '#ffebcf',
    '#e89e84',
    '#8cadc6',
    '#5c90ad',
    '#376981',
    '#204158',
    '#102a40',
    '#fff4d5',
    '#e85636',
  ],
  night: [
    '#0d1246',
    '#3c3693',
    '#bb78cc',
    '#ff9e8d',
    '#84599f',
    '#5b458e',
    '#393767',
    '#23204b',
    '#0e1134',
    '#faeddb',
    '#ffbc56',
  ],
  warm: [
    '#233b56',
    '#b56759',
    '#ffaf66',
    '#ffda89',
    '#cf7744',
    '#a94e37',
    '#783534',
    '#412738',
    '#1b1c30',
    '#fff2b8',
    '#e34c2c',
  ],
  pop: [
    '#48409d',
    '#ed6984',
    '#ffb477',
    '#ffe6ad',
    '#d5716f',
    '#a4476b',
    '#6b3a61',
    '#46214f',
    '#210f36',
    '#fff1aa',
    '#fd5723',
  ],
};
const styles = Object.keys(themes);
const pal = (k) => Object.values(presets)[styles.indexOf(k)];
const tau = Math.PI * 2,
  sin = Math.sin,
  cos = Math.cos;
function rng(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function landscape(ctx, W, H, k, ts) {
  const f = themes[k],
    u = Math.min(W, H),
    sky = ctx.createLinearGradient(0, 0, 0, H * 0.7);
  [0, 0.38, 0.72, 1].forEach((v, i) => sky.addColorStop(v, f[i]));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  let random = rng(647);
  function disc(x, y, r, col) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.fill();
  }
  function poly(points, col) {
    ctx.beginPath();
    for (let p of points) ctx.lineTo(...p);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
  }
  for (let i = 0; i < 120; i++) {
    let x = random() * W,
      y = random() * 0.45 * H;
    ctx.globalAlpha = (0.3 + 0.25 * cos(ts * 1.7 + i)) * (k === 'night' ? 1 : 0.55);
    disc(x, y, (random() + 0.4) * 0.002 * u, 'white');
  }
  ctx.globalAlpha = 1;
  let xSun = W * 0.62 + u * 0.042 * sin(ts * 0.24),
    ySun = 0.432 * H + 0.025 * u * cos(ts * 0.23),
    r = u * 0.149;
  const glow = ctx.createRadialGradient(xSun, ySun, r, xSun, ySun, r * 2.3);
  glow.addColorStop(0, '#ffeb9a95');
  glow.addColorStop(1, '#ffda8b00');
  disc(xSun, ySun, 2.3 * r, glow);
  disc(xSun, ySun, r, f[9]);
  for (let i = 0; i < 34; i++) {
    const x = (((random() * 1.8 + ts * 0.006 * (1 + (i % 3))) % 1.8) - 0.5) * W,
      y = (0.24 + 0.27 * random()) * H;
    const a = random() * u * 0.29,
      b = u * (0.0012 + 0.004 * random());
    ctx.globalAlpha = 0.18 * random() + 0.1;
    ctx.fillStyle = f[9];
    ctx.beginPath();
    ctx.ellipse(x, y, a, b, -0.07, 0, tau);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Independent ridgelines, air perspective, changing flight paths and near trees.
  const ridge = (x, l) =>
    H * (0.514 + l * 0.082) +
    u *
      (0.055 * sin(8 * x + l * 2.1) +
        0.034 * sin(16 * x + 2.4 * l) +
        0.017 * sin(33 * x + l) +
        0.006 * sin(94 * x + 4 * l) +
        0.003 * sin(205 * x + l * 2) -
        Math.pow(x - 0.52, 2) * (0.43 + l * 0.046));
  for (let l = 0; l < 5; l++) {
    let pts = [[0, H]],
      dx = ts * 0.0018 * Math.pow(1.66, l);
    for (let i = 0; i <= 270; i++) pts.push([(W * i) / 270, ridge(i / 270 + dx, l)]);
    pts.push([W, H]);
    poly(pts, f[4 + l]);
    if (l > 1)
      for (let i = 0; i < 130; i++) {
        const q = (random() - dx + 10) % 1,
          x = q * W,
          y = ridge(q + dx, l) + u * 0.02,
          h = (0.016 + 0.077 * (l - 1) * random()) * u;
        for (let j = 0; j < 3; j++)
          poly(
            [
              [x, y - h * (1 - j * 0.2)],
              [x - h * (0.12 + j * 0.045), y - h * (0.43 - j * 0.22)],
              [x + h * (0.12 + j * 0.045), y - h * (0.43 - j * 0.22)],
            ],
            f[4 + l],
          );
      }
  }
  function balloon(x, y, s, b) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.rotate(0.035 * sin(ts * 1.8 + b));
    ctx.fillStyle = f[8];
    ctx.fillRect(-0.104, 1.09, 0.208, 0.148);
    ctx.lineWidth = 0.014;
    ctx.strokeStyle = f[8];
    ctx.beginPath();
    ctx.moveTo(-0.18, 0.83);
    ctx.lineTo(-0.08, 1.13);
    ctx.lineTo(0.08, 1.13);
    ctx.lineTo(0.18, 0.83);
    ctx.stroke();
    for (let j of [1, 0.75, 0.43]) {
      ctx.beginPath();
      ctx.moveTo(0, -0.76);
      ctx.bezierCurveTo(j * 1.03, -0.76, j * 0.88, 0.29, 0.16 * j, 0.885);
      ctx.lineTo(-0.16 * j, 0.885);
      ctx.bezierCurveTo(-0.88 * j, 0.29, -1.03 * j, -0.76, 0, -0.76);
      ctx.fillStyle = j === 0.75 ? f[9] : f[10];
      ctx.fill();
    }
    const shade = ctx.createLinearGradient(-0.77, -0.28, 0.74, 0.17);
    shade.addColorStop(0, '#180d37a0');
    shade.addColorStop(0.72, '#28012f00');
    shade.addColorStop(1, '#fff4a346');
    ctx.scale(1 / 0.43, 1);
    ctx.beginPath();
    ctx.moveTo(0, -0.76);
    ctx.bezierCurveTo(0.443, -0.76, 0.378, 0.29, 0.069, 0.885);
    ctx.lineTo(-0.069, 0.885);
    ctx.bezierCurveTo(-0.378, 0.29, -0.443, -0.76, 0, -0.76);
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.restore();
  }
  balloon(W * 0.785 + u * 0.048 * sin(0.18 * ts + 1), H * 0.329 - u * 0.03 * sin(0.4 * ts), u * 0.045, 1);
  balloon(W * 0.28 + u * 0.07 * sin(0.2 * ts), H * 0.305 + u * 0.05 * cos(0.38 * ts), u * 0.116, 0);
  for (let i = 0; i < 7; i++) {
    const x = W * (0.38 + i * 0.041) + u * 0.12 * sin(0.19 * ts),
      y = H * 0.385 + u * (sin(i * 4) * 0.035 + 0.034 * sin(ts * 0.71 + i)),
      w = u * (0.012 + (i % 3) * 0.005);
    ctx.beginPath();
    ctx.moveTo(x - w, y + w * 0.42 * sin(4 * ts + i));
    ctx.quadraticCurveTo(x - w * 0.5, y - w * 0.46, x, y + w * 0.24);
    ctx.quadraticCurveTo(x + w * 0.35, y - w * 0.42, x + w, y + w * 0.43 * sin(4 * ts + i));
    ctx.lineWidth = 0.0028 * u;
    ctx.strokeStyle = f[8];
    ctx.stroke();
  }
  const shadow = ctx.createLinearGradient(0, H * 0.52, 0, H);
  shadow.addColorStop(0, '#0e0e2500');
  shadow.addColorStop(1, '#090c21b5');
  ctx.fillStyle = shadow;
  ctx.fillRect(0, H * 0.52, W, 0.48 * H);
}
function textLines(c, str, width, size, font, cap) {
  let rows = [];
  for (; size >= 12; size -= 1) {
    c.font = size + 'px Viet' + font;
    rows = [];
    let ln = '';
    for (const w of str.split(/\s+/)) {
      const cur = (ln + ' ' + w).trim();
      if (ln && c.measureText(cur).width > width) {
        rows.push(ln);
        ln = w;
      } else ln = cur;
    }
    if (ln) rows.push(ln);
    if (rows.length <= cap) break;
  }
  if (rows.length > cap) {
    rows = rows.slice(0, cap);
    rows[cap - 1] += '…';
  }
  return { rows, size };
}
// Photo cards move independently of the light, background, typography and foreground elements.
function photoScene(c, w, h, k, t, z, span, idx, photos, move) {
  const u = Math.min(w, h),
    f = themes[k],
    im = photos[idx % photos.length];
  const fraction = z / span,
    drift = Math.sin(t * 0.63),
    side = idx % 2 ? -1 : 1;
  const enter = easeExpoOut(z / 0.72),
    leave = easeInOut((z - span + 0.4) / 0.4);
  const bg = c.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, f[0]);
  bg.addColorStop(0.45, f[7]);
  bg.addColorStop(1, f[8]);
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  const x = w * (0.45 + drift * 0.15),
    y = h * 0.26;
  const shine = c.createRadialGradient(x, y, 0, x, y, u * 0.8);
  shine.addColorStop(0, f[2] + '92');
  shine.addColorStop(1, f[2] + '00');
  c.fillStyle = shine;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h * 0.335);
  c.rotate(0.12 * drift);
  for (let j = 0; j < 4; j++) {
    c.beginPath();
    c.ellipse(0, 0, u * (0.46 + j * 0.069), u * (0.16 + j * 0.038), -0.22, 0, tau);
    c.strokeStyle = '#ffffff24';
    c.lineWidth = u * 0.002;
    c.stroke();
  }
  c.restore();
  function dots(front) {
    for (let i = 0; i < 10; i++) {
      const p = i * 0.716,
        a = (i * 0.618 + (front ? 0.044 : 0.012) * t) % 1,
        radius = u * (front ? 0.008 : 0.003) * (1 + Math.sin(p) + 0.7);
      c.beginPath();
      c.arc(w * a, h * (0.4 + 0.33 * Math.sin(p + 1 + t * 0.2)), radius, 0, tau);
      c.fillStyle = front ? f[9] + '83' : '#ffffff60';
      c.fill();
    }
  }
  dots(false);
  c.save();
  const maxW = w * 0.78,
    maxH = h * 0.454,
    scale = Math.min(maxW / im.width, maxH / im.height);
  const iw = im.width * scale,
    ih = im.height * scale,
    pad = u * 0.009;
  const dx =
    side *
    ((1 - enter) * 0.62 -
      leave * 0.6 +
      (move === 'pan' ? (fraction - 0.5) * 0.16 : move === 'depth' ? 0.024 * drift : 0));
  c.translate(w * 0.5 + dx * u, h * 0.341 + (move === 'depth' ? u * 0.014 * Math.cos(t * 1.6) : 0));
  if (move === 'depth') c.rotate(side * ((1 - enter) * -0.21 + (0.5 - fraction) * 0.091));
  const zoom = (move === 'zoom' ? 0.89 + 0.2 * fraction : 0.97 + 0.045 * fraction) * (0.86 + 0.14 * enter);
  c.scale(zoom, zoom);
  c.globalAlpha = clamp01(enter - leave);
  function card(dx, dy, margin, fill) {
    c.beginPath();
    c.roundRect(dx - iw / 2 - margin, dy - ih / 2 - margin, iw + margin * 2, ih + margin * 2, u * 0.034);
    c.fillStyle = fill;
    c.fill();
  }
  if (move === 'depth') {
    c.save();
    c.rotate(0.105 * side);
    card(-u * 0.03 * side, u * 0.02, pad, f[2] + 'a8');
    c.restore();
    c.save();
    c.rotate(-0.088 * side);
    card(u * 0.024 * side, u * 0.012, pad, f[9] + 'b2');
    c.restore();
  }
  card(0, 0, pad, '#fff');
  card(0, 0, 0, '#fff');
  c.clip();
  c.drawImage(im, -iw / 2, -ih / 2, iw, ih);
  c.restore();
  dots(true);
}
function painter(w, h, opts, scenes, live = false, photos = []) {
  const canvas = createCanvas(w, h),
    c = canvas.getContext('2d'),
    u = Math.min(w, h),
    k = opts.theme,
    theme = pal(k);
  const draw = (t) => {
    c.clearRect(0, 0, w, h);
    c.save();
    const span = opts.duration / scenes.length,
      idx = Math.min(scenes.length - 1, Math.floor(t / span)),
      part = scenes[idx],
      z = t - idx * span;
    if (photos.length) photoScene(c, w, h, k, t, z, span, idx, photos, opts.movement);
    else if (!live) landscape(c, w, h, k, t);
    if ((live || photos.length) && !opts.text) {
      c.restore();
      return canvas;
    }
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (!live || z < Math.min(span * 0.5, 3.35)) {
      const intro = easeExpoOut(z / 0.68),
        out = easeInOut((z - (live ? Math.min(span * 0.5, 3.35) : span) + 0.38) / 0.36);
      c.save();
      c.globalAlpha = clamp01(0.17 + intro - out);
      c.translate(w * 0.5 + (out * 0.32 - (1 - intro) * 0.46) * u, h * (live ? 0.21 : 0.672));
      c.rotate((1 - intro) * -0.1);
      const scale = 0.89 + 0.11 * easeBackOut(z / 0.74);
      c.scale(scale, scale);
      const { rows, size } = textLines(c, part.title, w * 0.83, u * (w > h ? 0.091 : 0.087), 'Black', 3);
      const lh = size * 1.17;
      c.shadowColor = '#090c2177';
      c.shadowBlur = u * 0.022;
      c.shadowOffsetY = 3;
      rows.forEach((r, i) => {
        c.fillStyle = '#fffefa';
        c.fillText(r, 0, (i - (rows.length - 1) / 2) * lh, w * 0.86);
      });
      c.shadowBlur = 0;
      c.shadowOffsetY = 0;
      c.fillStyle = theme.accentLight;
      c.fillRect(-u * 0.066 * intro, (-lh * rows.length) / 2 - u * 0.036, u * 0.132 * intro, u * 0.0085);
      c.restore();
    }
    if (opts.text || !live) {
      const groups = part.voice.split(/\s+/g).filter(Boolean),
        n = Math.max(1, Math.ceil(groups.length / 9)),
        chunk = Math.ceil(groups.length / n),
        si = Math.min(n - 1, Math.floor((z / span) * n)),
        sub = groups.slice(si * chunk, (si + 1) * chunk).join(' ');
      if (sub) {
        const { rows, size } = textLines(c, sub, w * 0.755, u * (w > h ? 0.048 : 0.043), 'SemiBold', 3);
        const a = z - (si * span) / n;
        c.save();
        c.translate(w * 0.5, h * (w > h ? 0.827 : 0.825) + u * 0.056 * (1 - easeExpoOut(a / 0.42)));
        c.globalAlpha = clamp01(a * 7) * clamp01((span - z) * 6);
        if (live) {
          const wid = Math.min(w * 0.78, Math.max(...rows.map((r) => c.measureText(r).width))) + u * 0.067,
            hei = rows.length * size * 1.42 + u * 0.031;
          c.fillStyle = '#090d20ca';
          c.beginPath();
          c.roundRect(-wid / 2, -hei / 2, wid, hei, u * 0.026);
          c.fill();
        }
        rows.forEach((r, i) => {
          c.fillStyle = '#fffefa';
          c.fillText(r, 0, (i - (rows.length - 1) / 2) * size * 1.38, w * 0.76);
        });
        c.restore();
      }
    }
    if (!live) {
      c.fillStyle = '#ffffffcc';
      c.font = u * 0.027 + 'px VietBold';
      c.fillText(
        String(idx + 1).padStart(2, '0') + '   /   ' + String(scenes.length).padStart(2, '0'),
        w / 2,
        h * (photos.length ? 0.057 : 0.106),
      );
      const r = 0.048 * u;
      c.fillStyle = '#ffffff33';
      c.fillRect(w / 2 - r, h * 0.925, 2 * r, u * 0.004);
      c.fillStyle = '#fff';
      c.fillRect(w / 2 - r, h * 0.925, (2 * r * t) / opts.duration, u * 0.004);
    }
    c.restore();
    return canvas;
  };
  return draw;
}
module.exports = { painter, landscape, styles, pal };
