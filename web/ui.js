'use strict';
const $ = (id) => document.getElementById(id),
  icon = (n) => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + '</svg>',
  esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
    );
document.querySelectorAll('[data-i]').forEach((n) => (n.outerHTML = icon(n.dataset.i)));
const pc = !!window.creatorDesktop,
  movie = $('movie'),
  popup = $('popup');
let mode = pc ? 'muse' : 'local',
  duration = pc ? 30 : 10,
  ratio = '9:16',
  theme = 'warm',
  status = { accounts: [] },
  chosen = '',
  active = null,
  selected = null,
  list = [],
  login = false,
  timer,
  waiting = false;
const themes = { sky: 'Trong trẻo', night: 'Huyền ảo', warm: 'Điện ảnh', pop: 'Rực rỡ' };
const tips = [
  'Chạm bình minh | Qua những tầng mây | Một chuyến đi, ngàn ký ức',
  'Ngày mới ở Đà Lạt. Làn sương trôi qua đồi thông. Hít một hơi thật sâu.',
  'Chậm lại một chút. Để nghe gió đi qua những tán cây. Để thấy nắng trên vai.',
];
const liveIdeas = [
  'Một buổi sáng ở Đà Lạt. Theo chân người bán cà phê đẩy xe qua màn sương, pha ly đầu tiên khi nắng chiếu qua đồi thông.',
  'Từ quả cà phê chín đỏ trên cây đến một ly cà phê phin trên ban công. Kể bằng góc nhìn cận cảnh với giọng điệu ấm áp.',
  'Kể câu chuyện một người thợ gốm biến nắm đất thành chiếc ly nhỏ. Kết thúc bằng tách trà nóng cạnh khung cửa sổ.',
];
let idx = 0;
function toast(s) {
  clearTimeout(timer);
  $('toast').textContent = s;
  $('toast').hidden = false;
  timer = setTimeout(() => ($('toast').hidden = true), 6500);
}
async function call(action, arg) {
  const result = pc
    ? await window.creatorDesktop.call(action, arg)
    : await fetch('/api/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Creator': '1' },
        body: JSON.stringify({ arg }),
      }).then((r) => r.json());
  if (result.error) throw Error(result.error);
  return result.value;
}
function showModal(title, html) {
  $('modalTitle').textContent = title;
  $('modal').innerHTML = html;
  if (!popup.open) popup.showModal();
}
$('exit').onclick = () => popup.close();
function help() {
  showModal(
    'Bắt đầu cùng Muse',
    '<p><b>1. Dùng tài khoản Muse</b><br>Trên Windows, giải nén cả bộ, chạy Muse AI Video Creator.exe và mở Tài khoản Muse. Kết nối bản Studio đi kèm, sau đó đăng nhập ở cửa sổ Chrome.</p><p><b>2. Tạo video AI</b><br>Viết ý tưởng, chọn khung hình và giọng nói. Muse tạo kịch bản, một ảnh mở đầu rồi từng đoạn 10 giây. Hãy để Studio và Chrome mở đến khi hoàn tất.</p><p><b>3. Theo dõi và lưu</b><br>Mở Thư viện để xem tiến độ, lưu MP4 hoặc tiếp tục dự án. Âm thoại do Muse tạo. Chữ trên hình lấy từ kịch bản, có thể lệch với lời đọc.</p><p><b>Motion mẫu</b> dùng cảnh minh họa cố định, nhạc và chữ bạn nhập. Dùng dấu | để chia nội dung. Không dùng lượt Muse.</p>' +
      (pc
        ? ''
        : '<a class="download" href="/windows">' + icon('MonitorDown') + 'Tải bản Windows 64-bit</a>'),
  );
}
$('help').onclick = help;
let catalog = null,
  product = null,
  model = 'auto',
  modelImage = '',
  modelRequest = 0;
function setModel(next) {
  model = next;
  for (const b of $('people').children) {
    const yes = b.dataset.role === next;
    b.classList.toggle('selected', yes);
    b.setAttribute('aria-pressed', String(yes));
  }
  $('portrait').hidden = next !== 'custom';
  $('portraitView').hidden = $('removePerson').hidden = !modelImage;
  $('personHint').textContent =
    next === 'auto'
      ? 'Muse chọn người mẫu trưởng thành, trang phục và cách trình diễn theo sản phẩm hoặc ý tưởng.'
      : next === 'none'
        ? 'Tập trung vào sản phẩm hoặc bối cảnh, không có người xuất hiện.'
        : 'Chọn ảnh rõ mặt của người trưởng thành đã đồng ý cho bạn dùng ảnh. Ảnh chỉ gửi đến Muse khi bạn xác nhận tạo video trên Windows.';
  if (!pc)
    $('personHint').textContent =
      'Chỉ chế độ Muse AI trên Windows dùng người mẫu. Ảnh thử được giữ trong trình duyệt.';
  labels();
}
for (const b of $('people').children) b.onclick = () => setModel(b.dataset.role);
$('choosePerson').onclick = () => $('person').click();
$('removePerson').onclick = () => {
  modelRequest++;
  modelImage = '';
  $('portraitView').removeAttribute('src');
  setModel(model);
};
$('person').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  e.target.value = '';
  const n = ++modelRequest;
  try {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 12 * 1024 * 1024)
      throw Error('Chọn ảnh PNG, JPG hoặc WebP dưới 12 MB.');
    const im = await createImageBitmap(f, { imageOrientation: 'from-image' });
    const scale = Math.min(1, 960 / Math.max(im.width, im.height));
    const can = document.createElement('canvas');
    can.width = Math.max(1, Math.round(im.width * scale));
    can.height = Math.max(1, Math.round(im.height * scale));
    const c = can.getContext('2d');
    c.fillStyle = 'white';
    c.fillRect(0, 0, can.width, can.height);
    c.drawImage(im, 0, 0, can.width, can.height);
    im.close();
    if (n !== modelRequest) return;
    const data = can.toDataURL('image/jpeg', 0.91);
    modelImage = data.split(',')[1];
    $('portraitView').src = data;
    setModel('custom');
  } catch (err) {
    toast(err.message);
  }
};
setModel('auto');

function productView(url) {
  const featured =
    !!url && (!selected || (selected.status === 'done' && selected.opts.product?.id !== product?.id));
  $('featured').hidden = !featured;
  movie.hidden = featured;
  if (featured) {
    movie.pause();
    $('featured').src = url;
    $('player').hidden = true;
    $('playBig').hidden = true;
    $('previewLabel').textContent = 'Ảnh sản phẩm';
    $('spec').textContent = 'TikTok Shop';
    $('tools').hidden = true;
  } else if (!selected) {
    $('player').hidden = false;
    $('previewLabel').textContent = 'Xem trước';
    $('spec').textContent = 'Video mẫu · 9:16';
    controls();
  }
}
function inspectItem() {
  const id = $('productId').value.trim();
  $('clearId').hidden = !id;
  $('clearCatalog').hidden = !catalog;
  $('countCatalog').textContent = catalog
    ? catalog.count + ' sản phẩm · ' + catalog.skus + ' SKU · ' + catalog.books + ' bảng'
    : 'Tùy chọn · File được đọc ngay trên máy';
  product = id ? Catalog.product(catalog, id) : null;
  $('item').hidden = !id;
  $('ideaLabel').textContent = product && pc ? 'Yêu cầu thêm (tùy chọn)' : 'Ý tưởng video';
  if (product) {
    const p = product;
    $('item').innerHTML =
      '<strong>' +
      esc(p.name) +
      '</strong><p>' +
      esc([p.price, p.brand, p.category].filter(Boolean).join(' · ')) +
      '</p><div class="pics"></div><p id="picsHint"></p><details><summary>Thông tin sản phẩm</summary><p>' +
      esc([p.variants, ...p.attributes, p.description].filter(Boolean).join(' · ')) +
      '</p></details>' +
      (pc
        ? ''
        : '<p class="warn">Đã tra trên máy. Hãy dùng bản Windows để tạo video sản phẩm với Muse AI.</p>');
    let success = 0,
      done = 0;
    productView(p.images[0]);
    const text = () => {
      const note = $('picsHint');
      if (!note || p !== product) return;
      note.textContent = !p.images.length
        ? 'Thiếu đường dẫn ảnh TikTok hợp lệ.'
        : done === p.images.length && !success
          ? 'Không tải được ảnh. Hãy cập nhật file TikTok.'
          : success +
            ' / ' +
            p.images.length +
            ' ảnh đã tải' +
            (p.selected ? ' · Đã chọn SKU ' + p.selected : '');
    };
    text();
    for (const url of p.images.slice(0, 9)) {
      const im = document.createElement('img');
      im.referrerPolicy = 'no-referrer';
      im.alt = p.name;
      im.onclick = () => productView(url);
      im.onload = () => {
        success++;
        done++;
        if (p === product && success === 1 && !p.images.includes($('featured').src)) productView(url);
        text();
      };
      im.onerror = () => {
        done++;
        im.hidden = true;
        if (p === product && $('featured').src === url)
          productView(
            p.images.find((x) =>
              [...$('item').querySelectorAll('img')].some((e) => !e.hidden && e.src === x),
            ),
          );
        text();
      };
      im.src = url;
      $('item').querySelector('.pics').appendChild(im);
    }
    if (pc) {
      modeSelect('muse');
      $('idea').placeholder = 'Để trống để Muse tự viết kịch bản giới thiệu sản phẩm.';
    }
  } else {
    productView(null);
    $('item').textContent = catalog
      ? 'Không tìm thấy ID này trong danh mục.'
      : 'Hãy nhập tệp ZIP hoặc XLSX từ TikTok Seller Center trước.';
    if (pc) $('idea').placeholder = 'Mô tả chủ đề, nhân vật và câu chuyện bạn muốn kể…';
  }
  labels();
}
$('productId').oninput = inspectItem;
$('productId').onkeydown = (e) => {
  if (e.key === 'Enter' && product && pc) $('go').click();
};
$('pick').onclick = () => $('sheet').click();
$('sheet').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  $('pick').disabled = true;
  $('countCatalog').textContent = 'Đang đọc danh mục…';
  try {
    const incoming = await Catalog.parse(f);
    if (pc) await Catalog.store(incoming);
    catalog = incoming;
    toast('Đã đọc ' + incoming.count + ' sản phẩm. Hãy nhập ID để chọn.');
  } catch (err) {
    toast(err.message || 'Không thể đọc file TikTok.');
  } finally {
    e.target.value = '';
    $('pick').disabled = false;
    inspectItem();
  }
};
$('clearId').onclick = () => {
  $('productId').value = '';
  inspectItem();
};
$('clearCatalog').onclick = async () => {
  if (pc) await Catalog.store(null);
  catalog = null;
  $('clearId').click();
};
if (pc)
  Catalog.store()
    .then((v) => {
      if (v && !catalog) {
        catalog = v;
        inspectItem();
      }
    })
    .catch((e) => toast(e.message));

function tagAccount() {
  if (!pc) return;
  let a = status.accounts.find((x) => x.live && x.id === chosen) || status.accounts.find((x) => x.live);
  chosen = a?.id || '';
  $('account').innerHTML =
    icon('CircleUserRound') +
    (login ? 'Đang đăng nhập…' : a ? 'Muse · ' + esc(a.name.slice(0, 18)) : 'Tài khoản Muse');
  $('account').classList.toggle('online', !!a);
  labels();
}
async function checkAccount() {
  if (pc) {
    status = await call('status');
    tagAccount();
  }
}
function accountDialog(error = '') {
  const a = status.accounts.find((x) => x.id === chosen),
    acc = status.accounts;
  const list = acc.length
    ? '<div class="row"><label for="acclist">Tài khoản video</label><select id="acclist">' +
      acc
        .map(
          (x) =>
            '<option value="' +
            esc(x.id) +
            '" ' +
            (x.id === chosen ? 'selected' : '') +
            ' ' +
            (x.live ? '' : 'disabled') +
            '>' +
            esc(x.name) +
            ' · ' +
            (x.live ? 'Hoạt động' : 'Cần kiểm tra') +
            '</option>',
        )
        .join('') +
      '</select></div>'
    : '';
  showModal(
    'Tài khoản Muse',
    '<p>' +
      (status.online
        ? 'Đã kết nối Muse Studio 1.2.0 trên máy.'
        : 'Kết nối Muse Studio 1.2.0 đi kèm để quản lý tài khoản. Bạn chỉ cần tài khoản Muse AI và Google Chrome.') +
      '</p>' +
      list +
      (a
        ? '<p>Số lần dùng ghi nhận trong Studio · ' +
          esc(a.uses) +
          '<br>Hạn mức đã dùng · ' +
          (a.quota == null ? 'Chưa kiểm tra' : esc(String(a.quota).replace(/%$/, '')) + '%') +
          '</p><button id="quota" class="outline">' +
          icon('RefreshCw') +
          'Kiểm tra hạn mức</button>'
        : '') +
      (error ? '<p role="alert" style="color:#ffb3ad">' + esc(error) + '</p>' : '') +
      (!status.online
        ? '<button class="primary" id="connect">Kết nối Muse Studio</button>'
        : '<button id="sign" class="primary" ' +
          (login ? 'disabled' : '') +
          '>' +
          icon('LogIn') +
          (login ? 'Chờ đăng nhập trong Chrome…' : a ? 'Thêm tài khoản' : 'Đăng nhập Muse') +
          '</button><div class="row"><button class="link" id="manage">Mở Muse Studio ' +
          icon('ArrowUpRight') +
          '</button><button class="link" id="sync">' +
          icon('RefreshCw') +
          'Cập nhật</button></div>') +
      '<p>Nhập mã và mật khẩu trực tiếp trên trang Muse trong Chrome. Để xóa tài khoản đã lưu, dùng mục Nick Muse.ai trong Muse Studio.</p>',
  );
  if ($('acclist'))
    $('acclist').onchange = (e) => {
      chosen = e.target.value;
      tagAccount();
      accountDialog();
    };
  for (const [b, act] of Object.entries({
    connect: 'connect',
    sign: 'login',
    quota: 'quota',
    sync: 'status',
    manage: 'studio',
  })) {
    if (!$(b)) continue;
    $(b).onclick = async () => {
      $(b).disabled = true;
      if (act === 'login') {
        login = true;
        tagAccount();
        accountDialog();
      }
      let err = '';
      try {
        const result = await call(act, chosen);
        if (act !== 'studio') status = result;
        if (act === 'login') chosen = status.accounts.filter((a) => a.live).at(-1)?.id || chosen;
      } catch (e) {
        err = e.message;
      } finally {
        login = false;
        tagAccount();
        if (popup.open && $('modalTitle').textContent === 'Tài khoản Muse') accountDialog(err);
        else if (err) toast(err);
      }
    };
  }
}
$('account').onclick = async () => {
  try {
    await checkAccount();
    accountDialog();
  } catch (e) {
    accountDialog(e.message);
  }
};
function modeSelect(v) {
  if (!pc && v === 'muse') {
    help();
    return;
  }
  if (pc && product && v === 'local') {
    toast('Hãy bỏ chọn sản phẩm để dựng Motion mẫu.');
    return;
  }
  mode = v;
  $('talent').hidden = pc && v === 'local';
  $('live').classList.toggle('selected', v === 'muse');
  $('local').classList.toggle('selected', v === 'local');
  $('voiceRow').hidden = $('subRow').hidden = mode === 'local';
  $('ideaNote').textContent =
    mode === 'muse' ? 'Muse tự viết lời thoại và chia cảnh' : 'Dùng dấu | để tách cảnh';
  $('idea').placeholder =
    mode === 'muse'
      ? 'Mô tả chủ đề, nhân vật và câu chuyện bạn muốn kể…'
      : 'Nhập nội dung để hiện trên cảnh khinh khí cầu…';
  labels();
}
function labels() {
  $('hint').textContent =
    mode === 'muse'
      ? 'Muse sẽ tạo kịch bản, 1 ảnh và ' +
        duration / 10 +
        ' đoạn video. Tác vụ có thể dùng lượt trong tài khoản của bạn.'
      : 'Dùng cảnh khinh khí cầu có sẵn và chữ của bạn, không tạo hình hay giọng nói bằng AI.';
  $('go').innerHTML =
    icon('Sparkles') +
    (active
      ? 'Đang tạo video…'
      : mode === 'local'
        ? 'Dựng video mẫu'
        : chosen
          ? 'Tạo video với Muse'
          : 'Kết nối Muse để tạo video');
  if ((product || model === 'custom') && !pc && !active)
    $('go').innerHTML = icon('MonitorDown') + 'Dùng Muse trên Windows';
  if (product && pc && chosen && !active) $('go').innerHTML = icon('Sparkles') + 'Tạo video sản phẩm';
  $('go').disabled = !!active || waiting;
}
function buttons() {
  const group = (id, values, value, update, render) => {
    $(id).innerHTML = values
      .map(
        (v) =>
          '<button type="button" aria-pressed="' +
          (v === value) +
          '" class="' +
          (id === 'themes' ? 'theme ' : '') +
          (v === value ? 'selected' : '') +
          '">' +
          render(v) +
          '</button>',
      )
      .join('');
    Array.from($(id).children).forEach(
      (b, i) =>
        (b.onclick = () => {
          update(values[i]);
          buttons();
          labels();
        }),
    );
  };
  group(
    'themes',
    Object.keys(themes),
    theme,
    (v) => {
      theme = v;
      if (!selected) poster();
    },
    (k) => '<img alt="" src="thumb-' + k + '.jpg"><b>' + icon('Check') + '</b>' + themes[k],
  );
  group(
    'ratios',
    ['9:16', '16:9', '1:1'],
    ratio,
    (v) => (ratio = v),
    (r) =>
      '<span class="rect" style="width:' +
      (r === '9:16' ? 10 : 15) +
      'px;height:' +
      (r === '16:9' ? 10 : 15) +
      'px"></span>' +
      r,
  );
  group(
    'durations',
    [10, 20, 30, 40],
    duration,
    (v) => (duration = v),
    (s) => s + 's',
  );
}
function demo() {
  return theme === 'warm' ? 'demo.mp4' : 'demo-' + theme + '.mp4';
}
function poster() {
  $('stage').style.setProperty('--back', 'url(' + theme + '.jpg)');
  movie.poster = theme + '.jpg';
  if (!selected) {
    movie.pause();
    movie.src = demo();
  }
}
function count() {
  $('counter').textContent = $('idea').value.length + ' / 1800';
}
$('idea').oninput = count;
$('suggest').onclick = () => {
  $('idea').value = (mode === 'muse' ? liveIdeas : tips)[idx++ % 3];
  count();
  $('idea').focus();
};
$('live').onclick = () => modeSelect('muse');
$('local').onclick = () => modeSelect('local');
const format = (t) => '0:' + String(Math.floor(t || 0)).padStart(2, '0');
function controls() {
  $('playBig').hidden = !movie.paused || !$('busy').hidden || movie.hidden;
  $('play').innerHTML = icon(movie.paused ? 'Play' : 'Pause');
  $('audio').innerHTML = icon(movie.muted ? 'VolumeX' : 'Volume2');
  $('clock').textContent = format(movie.currentTime);
  $('length').textContent = format(movie.duration || 10);
  const p = movie.currentTime / (movie.duration || 10);
  $('seek').value = p * 1000;
  $('seek').style.setProperty('--pos', p * 100 + '%');
}
['play', 'pause', 'timeupdate', 'loadedmetadata', 'volumechange', 'ended'].forEach((ev) =>
  movie.addEventListener(ev, controls),
);
$('play').onclick =
  $('playBig').onclick =
  movie.onclick =
    () =>
      movie.paused
        ? movie.play().catch(() => toast('Không phát được video này. Hãy lưu MP4 để xem.'))
        : movie.pause();
$('seek').oninput = (e) => (movie.currentTime = ((movie.duration || 10) * e.target.value) / 1000);
$('audio').onclick = () => (movie.muted = !movie.muted);
$('full').onclick = () => {
  if (movie.requestFullscreen) movie.requestFullscreen();
  else movie.webkitEnterFullscreen?.();
};
function tab(name) {
  movie.pause();
  $('library').hidden = name !== 'library';
  $('editor').hidden = name !== 'editor';
  $('libTab').classList.toggle('current', name === 'library');
  $('createTab').classList.toggle('current', name === 'editor');
}
function story(j) {
  $('story').hidden = !j?.scenes?.length;
  if ($('story').hidden) return;
  const n = j.scenes.length;
  $('story').innerHTML =
    (j.meta?.warning ? '<p>' + esc(j.meta.warning) + '</p>' : '') +
    '<h2>Kịch bản · ' +
    n +
    ' cảnh</h2>' +
    j.scenes
      .map(
        (s, i) =>
          '<div><small>' +
          format((i * j.opts.duration) / n) +
          ' → ' +
          format(((i + 1) * j.opts.duration) / n) +
          '</small><span><b>' +
          esc(s.title) +
          '</b><p>' +
          esc(s.voice) +
          '</p></span></div>',
      )
      .join('');
}
function show(j, restore = false) {
  const changed = selected?.id !== j?.id || selected?.status !== j?.status;
  selected = j;
  if (j && restore) {
    const o = j.opts;
    $('removePerson').click();
    setModel(o.mode === 'muse' ? o.model || 'auto' : 'auto');
    if (o.model === 'custom' && pc)
      call('portrait', j.id)
        .then((img) => {
          if (selected?.id === j.id && img && !modelImage) {
            modelImage = img;
            $('portraitView').src = 'data:image/jpeg;base64,' + img;
            setModel(model);
          }
        })
        .catch(() => {});
    $('productId').value = o.product?.selected || o.product?.id || '';
    inspectItem();
    theme = o.theme;
    duration = o.duration;
    ratio = o.ratio;
    $('voice').value = o.voice;
    $('music').checked = o.music;
    $('text').checked = o.text;
    $('idea').value = o.idea;
    count();
    modeSelect(o.mode);
    buttons();
  }
  if (changed || restore) {
    productView(null);
    movie.pause();
    poster();
    movie.src = j?.src || demo();
    if (j?.src) movie.removeAttribute('poster');
    $('previewLabel').textContent = j ? 'Video của bạn' : 'Xem trước';
    $('spec').textContent = j
      ? j.opts.ratio + ' · ' + j.opts.duration + 's · ' + (j.opts.mode === 'local' ? 'Motion' : 'Muse')
      : 'Video mẫu · 9:16';
  }
  const busy = j && j.status !== 'done';
  $('busy').hidden = !busy;
  $('player').hidden = !!busy;
  $('tools').hidden = !j || !!busy;
  if (busy) {
    $('status').textContent = j.label;
    $('pc').textContent = j.progress + '%';
    $('pc').parentElement.style.setProperty('--done', j.progress + '%');
    $('runNote').textContent =
      j.error ||
      (j.status === 'active'
        ? 'Bạn có thể theo dõi dự án này trong Thư viện.'
        : 'Cảnh đã hoàn tất được giữ lại. Tác vụ đã gửi có thể vẫn chạy trên Muse.');
    $('stop').textContent = j.status === 'active' ? 'Dừng trên máy' : 'Tiếp tục';
    $('stop').onclick = async () => {
      try {
        if (j.status === 'active') {
          await call('cancel', j.id);
          toast('Đã yêu cầu dừng. Muse có thể vẫn tính lượt đã gửi.');
        } else if (j.opts.mode === 'muse' && !chosen) accountDialog();
        else if (j.opts.mode === 'muse') confirmRun(j.opts, j.id);
        else await startJob(null, j.id);
        await refresh();
      } catch (e) {
        toast(e.message);
      }
    };
  } else if (j) {
    $('tools').innerHTML = pc
      ? '<button id="open" class="outline">' +
        icon('FolderOpen') +
        'Mở thư mục</button><button id="save" class="download">' +
        icon('Download') +
        'Lưu MP4</button>'
      : '<a class="download" href="' +
        esc(j.src) +
        '" download="Muse-' +
        j.id +
        '.mp4">' +
        icon('Download') +
        'Tải MP4</a>';
    if (pc) {
      $('open').onclick = () => call('folder', j.id).catch((e) => toast(e.message));
      $('save').onclick = () =>
        call('save', j.id)
          .then((ok) => ok && toast('Đã lưu video.'))
          .catch((e) => toast(e.message));
    }
  }
  controls();
  story(j);
  labels();
}
function library() {
  $('projects').innerHTML = list.length
    ? list
        .map(
          (j) =>
            '<button class="project panel" data-id="' +
            j.id +
            '">' +
            (j.src
              ? '<video preload="metadata" muted src="' + esc(j.src) + '#t=1.2"></video>'
              : '<img alt="" src="thumb-' + j.opts.theme + '.jpg">') +
            '<b>' +
            esc(j.opts.idea) +
            '</b><small>' +
            j.opts.ratio +
            ' · ' +
            j.opts.duration +
            's · ' +
            esc(j.label) +
            (j.status === 'active' ? ' ' + j.progress + '%' : '') +
            '</small></button>',
        )
        .join('')
    : '<div class="panel" id="empty">' +
      icon('Film') +
      '<p>Video đầu tiên của bạn sẽ xuất hiện ở đây.</p><button id="first" class="outline">Tạo video mới</button></div>';
  if ($('first')) $('first').onclick = newProject;
  document.querySelectorAll('.project').forEach(
    (b) =>
      (b.onclick = () => {
        tab('editor');
        show(
          list.find((j) => j.id === b.dataset.id),
          true,
        );
      }),
  );
}
async function refresh(boot = false) {
  list = await call('list');
  active = list.find((j) => j.status === 'active') || null;
  const sel = list.find((j) => j.id === selected?.id);
  if (sel && selected.status !== 'done') show(sel);
  else if (boot && active) show(active, true);
  if (!$('library').hidden) library();
  labels();
}
async function startJob(o, id) {
  if (waiting || active) return;
  waiting = true;
  labels();
  try {
    const j = await call(id ? 'resume' : 'start', id || o);
    active = j;
    show(j, !!id);
    if (innerWidth < 881) $('stage').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (e) {
    toast(e.message);
  } finally {
    waiting = false;
    labels();
  }
}
function confirmRun(o, id) {
  const a = status.accounts.find((a) => a.id === o.account);
  showModal(
    id ? 'Tiếp tục sản xuất' : 'Xác nhận dùng Muse',
    '<p><b>' +
      esc(a?.name || 'Muse') +
      ' · ' +
      o.duration +
      ' giây · ' +
      o.ratio +
      '</b></p>' +
      (o.model === 'custom'
        ? '<p>Ảnh mẫu riêng được lưu trong thư mục dự án và gửi đến Muse. Khi tiếp tục, bạn xác nhận người mẫu trưởng thành cho phép sử dụng ảnh.</p>'
        : o.model === 'auto'
          ? '<p>Muse sẽ tự chọn người mẫu trưởng thành.</p>'
          : '') +
      (o.product
        ? '<p>' +
          esc(o.product.name) +
          '<br>Thông tin và tối đa ba ảnh tham chiếu của sản phẩm này sẽ được gửi đến Muse.</p>'
        : '') +
      '<p>' +
      (id
        ? 'Ứng dụng dùng lại các cảnh đã có. Nếu một tác vụ đã báo lỗi, gửi lại có thể dùng thêm lượt.'
        : 'Muse sẽ nhận ý tưởng và tạo một kịch bản, một ảnh đầu cùng ' +
          o.duration / 10 +
          ' đoạn video. Tài khoản có thể bị trừ lượt theo gói của Muse.') +
      '</p><button class="primary" id="confirm">' +
      icon('Sparkles') +
      (id ? 'Tiếp tục' : 'Bắt đầu tạo') +
      '</button>',
  );
  $('confirm').onclick = () => {
    popup.close();
    startJob(o, id);
  };
}
$('go').onclick = async () => {
  if ($('productId').value.trim() && !product) {
    toast('Hãy kiểm tra ID sản phẩm hoặc bỏ chọn ID.');
    return;
  }
  if ((product || model === 'custom') && !pc) {
    help();
    return;
  }
  if (product && !product.images.length) {
    toast('Sản phẩm thiếu ảnh. Bạn cần cập nhật file.');
    return;
  }
  if (mode === 'muse' && model === 'custom' && !modelImage) {
    toast('Hãy chọn ảnh người mẫu.');
    $('choosePerson').focus();
    return;
  }
  if (mode === 'muse' && !chosen) {
    $('account').click();
    return;
  }
  const idea = $('idea').value.trim() || (product ? 'Giới thiệu sản phẩm ' + product.name : '');
  if (!idea) {
    $('idea').focus();
    toast('Hãy nhập ý tưởng hoặc dùng Gợi ý cho tôi.');
    return;
  }
  const o = {
    idea,
    model: mode === 'muse' ? model : 'none',
    modelImage: mode === 'muse' && model === 'custom' ? modelImage : undefined,
    product: product || undefined,
    theme,
    mode,
    account: mode === 'muse' ? chosen : '',
    duration,
    ratio,
    music: $('music').checked,
    voice: $('voice').value,
    text: $('text').checked,
  };
  if (mode === 'muse') confirmRun(o);
  else await startJob(o);
};
function newProject() {
  tab('editor');
  if (active) {
    show(active, true);
    return;
  }
  selected = null;
  $('removePerson').click();
  setModel('auto');
  $('clearId').click();
  $('idea').value = '';
  count();
  show(null, true);
}
$('new').onclick = newProject;
$('createTab').onclick = () => tab('editor');
$('brand').onclick = (e) => {
  e.preventDefault();
  tab('editor');
};
$('libTab').onclick = () => {
  tab('library');
  library();
  refresh().catch((e) => toast(e.message));
};
$('account').hidden = !pc;
$('win').hidden = pc;
$('source').hidden = pc;
$('edition').textContent = pc ? 'Windows · v1.0.0' : 'Bản xem thử · 540p';
$('libraryNote').textContent = pc
  ? 'Các dự án được lưu trên máy trong Videos / Muse Creator.'
  : 'Các video thử được lưu tạm trong phiên trình duyệt này.';
if (!pc) {
  $('tagline').textContent = 'Thử dựng Motion tại đây. Đăng nhập Muse AI trên bản Windows.';
  $('idea').value = tips[0];
  idx = 1;
}
modeSelect(mode);
buttons();
count();
controls();
refresh(true).catch((e) => toast(e.message));
checkAccount().catch(() => {});
setInterval(() => {
  if (active && !waiting) refresh().catch(() => {});
}, 1200);
setInterval(() => {
  if (pc && !login && status.online) checkAccount().catch(() => {});
}, 18000);
