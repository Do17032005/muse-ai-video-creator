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
popup.addEventListener('close', () => popup.querySelector('video')?.pause());
function help() {
  showModal(
    'Bắt đầu cùng Muse',
    '<p><b>1. Dùng tài khoản Muse</b><br>Trên Windows, giải nén cả bộ, chạy Muse AI Video Creator.exe và mở Tài khoản Muse. Bấm Đăng nhập Muse rồi xác thực trên trang Muse trong Chrome hoặc Edge.</p><p><b>2. Tạo video AI</b><br>Viết ý tưởng, chọn khung hình và giọng nói. Muse tạo kịch bản, một ảnh mở đầu rồi từng đoạn 10 giây. Giữ Creator và phiên trình duyệt của Muse mở đến khi hoàn tất.</p><p><b>3. Theo dõi và lưu</b><br>Mở Thư viện để xem tiến độ, lưu MP4 hoặc tiếp tục dự án. Âm thoại do Muse tạo. Chữ trên hình lấy từ kịch bản, có thể lệch với lời đọc.</p><p><b>Motion 2.5D</b> dựng ảnh riêng hoặc ảnh sản phẩm trên Windows. Khi không có ảnh, Creator dùng cảnh khinh khí cầu. Dùng dấu | để chia nội dung. Không dùng lượt Muse.</p>' +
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
async function jpeg(f, size) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || f.size > 12 * 1024 * 1024)
    throw Error('Chọn ảnh PNG, JPG hoặc WebP dưới 12 MB.');
  const im = await createImageBitmap(f, { imageOrientation: 'from-image' });
  const scale = Math.min(1, size / Math.max(im.width, im.height));
  const can = document.createElement('canvas');
  can.width = Math.max(1, Math.round(im.width * scale));
  can.height = Math.max(1, Math.round(im.height * scale));
  const c = can.getContext('2d');
  c.fillStyle = 'white';
  c.fillRect(0, 0, can.width, can.height);
  c.drawImage(im, 0, 0, can.width, can.height);
  im.close();
  return can.toDataURL('image/jpeg', 0.91);
}
$('person').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  e.target.value = '';
  const n = ++modelRequest;
  try {
    const data = await jpeg(f, 960);
    if (n !== modelRequest) return;
    modelImage = data.split(',')[1];
    $('portraitView').src = data;
    setModel('custom');
  } catch (err) {
    toast(err.message);
  }
};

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
      modeSelect(mode);
    }
  } else {
    productView(null);
    $('item').textContent = catalog
      ? 'Không tìm thấy ID này trong danh mục.'
      : 'Hãy nhập tệp ZIP hoặc XLSX từ TikTok Seller Center trước.';
    if (pc) modeSelect(mode);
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

let accountBusy = '',
  accountError = '',
  accountNotice = '',
  syncNumber = 0;
function selectAccount(id) {
  chosen = id;
  try {
    localStorage.setItem('muse-video-account', chosen);
  } catch {}
}
function tagAccount() {
  const which =
    status.accounts.find((x) => x.live && x.id === chosen) || status.accounts.find((x) => x.live);
  if (status.online) selectAccount(which?.id || '');
  else chosen = '';
  if (pc) {
    $('account').innerHTML =
      icon(which ? 'CircleUserRound' : 'LogIn') +
      (login ? 'Chờ xác thực…' : which ? esc(which.name.slice(0, 17)) : 'Đăng nhập Muse');
    $('account').classList.toggle('online', !!which);
  }
  labels();
  drawAccounts();
}
function drawAccounts() {
  $('winAccounts').hidden = !pc;
  $('webAccounts').hidden = pc;
  if (!pc) return;
  const waitingFor = accountBusy || status.logging;
  const locked = waitingFor || active;
  const selected = status.accounts.find((x) => x.id === chosen);
  const blocked = status.online && !status.licensed;
  $('sessionState').textContent = login
    ? 'Đang chờ xác thực'
    : !status.online
      ? accountError
        ? 'Chưa sẵn sàng'
        : 'Đang khởi động Muse…'
      : blocked
        ? 'Chưa có quyền truy cập'
        : selected
          ? 'Đã đăng nhập'
          : status.accounts.length
            ? 'Chưa có tài khoản hoạt động'
            : 'Đăng nhập để tạo video AI';
  $('sessionInfo').textContent = login
    ? 'Đăng nhập trên trang Muse trong vòng 4 phút. Nếu chưa thấy cửa sổ Chrome hoặc Edge, nhấn Alt+Tab để tìm. Creator sẽ tự cập nhật.'
    : blocked
      ? 'Hãy kiểm tra quyền sử dụng Muse trên máy này.'
      : selected
        ? 'Ảnh và video mới sẽ dùng tài khoản ' + selected.name + '.'
        : 'Bạn chỉ cần tài khoản Muse AI. Nhập mật khẩu hoặc mã xác nhận trực tiếp trên trang Muse trong Chrome hoặc Edge.';
  $('sign').disabled = !!locked || blocked;
  $('sign').innerHTML =
    icon(login ? 'Clock3' : status.accounts.length ? 'Plus' : 'LogIn') +
    (login ? 'Chờ xác thực…' : status.accounts.length ? 'Thêm tài khoản' : 'Đăng nhập Muse');
  $('toCreate').hidden = !selected;
  $('sync').disabled = !!waitingFor;
  $('sync').innerHTML = icon('RefreshCw') + (accountError ? 'Thử lại' : 'Làm mới');
  const note =
    accountError || accountNotice || (active ? 'Bạn có thể quản lý tài khoản sau khi dự án hoàn tất.' : '');
  $('accountMessage').hidden = !note;
  $('accountMessage').textContent = note;
  $('accountMessage').classList.toggle('warn', !!accountError);
  $('accountCount').textContent = status.accounts.length;
  $('profiles').innerHTML =
    status.accounts
      .map((a, i) => {
        const on = chosen === a.id;
        const disabled = a.status === 'disabled';
        const quota = a.quota == null ? NaN : parseFloat(a.quota);
        const button = (k, label, ico, off = false) =>
          '<button class="outline ' +
          k +
          '" data-task="' +
          k +
          '" data-index="' +
          i +
          '" ' +
          (locked || off ? 'disabled' : '') +
          '>' +
          icon(ico) +
          label +
          '</button>';
        return (
          '<article class="panel profile"><div class="profileTop"><span class="avatar">' +
          icon('UserRound') +
          '</span><div><h2>' +
          esc(a.name) +
          '</h2><p>' +
          (disabled ? 'Đã tạm ngưng' : a.live ? 'Đang hoạt động' : 'Cần đăng nhập lại') +
          ' · ' +
          esc(a.uses) +
          ' lần dùng</p></div>' +
          (on ? '<span class="picked">' + icon('Check') + 'Dùng cho video</span>' : '') +
          '</div><div class="quotaLabel"><span>Hạn mức đã dùng</span><b>' +
          (Number.isFinite(quota) ? esc(quota) + '%' : 'Chưa cập nhật') +
          '</b></div>' +
          (Number.isFinite(quota)
            ? '<progress max="100" value="' + Math.max(0, Math.min(quota, 100)) + '"></progress>'
            : '') +
          '<div class="accountActions">' +
          (a.live && !on ? button('use', 'Dùng cho video', 'Check') : '') +
          button('quota', 'Hạn mức', 'RefreshCw', disabled) +
          button('reconnect', 'Đăng nhập lại', 'LogIn', disabled) +
          button('toggle', disabled ? 'Bật lại' : 'Tạm ngưng', disabled ? 'Play' : 'Pause') +
          button('remove', 'Gỡ', 'Trash2') +
          '</div></article>'
        );
      })
      .join('') || '<p class="panel emptyAccounts">Chưa có tài khoản nào trên máy này.</p>';
}
async function checkAccount() {
  if (!pc || accountBusy) return;
  const revision = ++syncNumber;
  try {
    const next = await call('status');
    if (revision !== syncNumber) return;
    status = next;
    if (!chosen)
      try {
        chosen = localStorage.getItem('muse-video-account') || '';
      } catch {}
    accountError = '';
  } catch (e) {
    if (revision !== syncNumber) return;
    status = { online: false, accounts: [] };
    accountError = e.message;
  }
  tagAccount();
}
async function manageAccount(action, id) {
  if (!pc || accountBusy) return;
  if (action === 'use') {
    selectAccount(id);
    tagAccount();
    toast('Đã chọn tài khoản tạo video.');
    return;
  }
  ++syncNumber;
  accountBusy = action;
  accountError = accountNotice = '';
  login = action === 'login' || action === 'reconnect';
  const oldIds = new Set(status.accounts.map((x) => x.id));
  if (!login) accountNotice = 'Đang cập nhật…';
  tagAccount();
  try {
    status = await call(action, id);
    if (login && !status.accounts.some((a) => a.live))
      throw Error(
        'Muse chưa xác nhận phiên hoạt động. Hãy kiểm tra lại cửa sổ trình duyệt và thử đăng nhập lại.',
      );
    if (login)
      chosen = status.accounts.find((x) => x.live && (x.id === id || !oldIds.has(x.id)))?.id || chosen;
    accountNotice = {
      login: 'Đã cập nhật phiên Muse.',
      reconnect: 'Đã cập nhật phiên Muse.',
      remove: 'Đã gỡ khỏi danh sách trên máy.',
      quota: 'Đã kiểm tra hạn mức.',
      toggle: 'Đã cập nhật trạng thái.',
      status: 'Đã làm mới danh sách.',
    }[action];
  } catch (e) {
    accountError = e.message;
    accountNotice = '';
    try {
      status = await call('status');
    } catch {
      status = { online: false, accounts: [] };
    }
  } finally {
    login = false;
    accountBusy = '';
    tagAccount();
    if ($('accounts').hidden) toast(accountError || accountNotice);
  }
}
function accountDialog() {
  tab('accounts');
  drawAccounts();
}
$('accountsTab').onclick = accountDialog;
$('account').onclick = () => {
  accountDialog();
  if (
    !chosen &&
    !status.accounts.length &&
    !active &&
    !accountBusy &&
    !accountError &&
    (!status.online || status.licensed)
  )
    manageAccount('login');
};
$('sync').onclick = () => manageAccount('status');
$('sign').onclick = () => manageAccount('login');
$('toCreate').onclick = () => {
  tab('editor');
  modeSelect('muse');
};
$('profiles').onclick = (e) => {
  const b = e.target.closest('[data-task]');
  if (!b || b.disabled) return;
  const a = status.accounts[+b.dataset.index],
    task = b.dataset.task;
  if (!a) return;
  if (task === 'remove') {
    showModal(
      'Gỡ tài khoản khỏi Creator?',
      '<p>Gỡ ' +
        esc(a.name) +
        ' khỏi danh sách trên máy này. Tài khoản tại Muse và các video đã dựng vẫn còn. Thao tác này không đăng xuất mọi phiên trình duyệt.</p><button id="removeConfirm" class="primary">Gỡ khỏi Creator</button>',
    );
    $('removeConfirm').onclick = () => {
      popup.close();
      manageAccount(task, a.id);
    };
  } else manageAccount(task, a.id);
};
$('originals').hidden = !pc;
$('originals').onclick = async () => {
  $('originals').disabled = true;
  try {
    const files = await call('assets');
    showModal(
      'Tệp gốc từ Muse',
      files.length
        ? '<div id="originalList">' +
            files
              .map(
                (f, i) =>
                  '<button data-file="' +
                  i +
                  '">' +
                  icon(f.type === 'video' ? 'Film' : 'Image') +
                  '<span>' +
                  esc(f.name) +
                  '<small>' +
                  esc(new Date(f.created * 1000).toLocaleString('vi-VN')) +
                  ' · ' +
                  (f.size / 1048576).toFixed(1) +
                  ' MB</small></span>' +
                  icon('Eye') +
                  '</button>',
              )
              .join('') +
            '</div>'
        : '<p>Ảnh và video gốc của các lần tạo bằng Muse sẽ xuất hiện ở đây.</p>',
    );
    if ($('originalList'))
      $('originalList').onclick = async (e) => {
        const b = e.target.closest('[data-file]');
        if (!b) return;
        b.disabled = true;
        try {
          const file = files[+b.dataset.file],
            url = await call('previewAsset', file.name);
          if (!popup.open || !b.isConnected) return;
          const src = esc(url);
          showModal(
            'Xem tệp gốc',
            (file.type === 'video'
              ? '<video class="originalPreview" controls src="' + src + '"></video>'
              : '<img class="originalPreview" alt="Ảnh gốc từ Muse" src="' + src + '">') +
              '<div class="row"><button class="link" id="backFiles">' +
              icon('ArrowLeft') +
              'Danh sách</button><button class="outline" id="saveOriginal">' +
              icon('Download') +
              'Lưu tệp</button></div>',
          );
          $('backFiles').onclick = () => $('originals').click();
          $('saveOriginal').onclick = async () => {
            try {
              if (await call('saveAsset', file.name)) {
                popup.close();
                toast('Đã lưu tệp.');
              }
            } catch (err) {
              popup.close();
              toast(err.message);
            }
          };
        } catch (err) {
          popup.close();
          toast(err.message);
        } finally {
          b.disabled = false;
        }
      };
  } catch (e) {
    toast(e.message);
  } finally {
    $('originals').disabled = false;
  }
};
let photoList = [],
  photoVersion = 0,
  photoBusy = false;
function photoPanel() {
  const local = mode === 'local' && pc;
  $('photoBox').hidden = !local;
  $('photoPick').hidden = !!product;
  $('photosHint').textContent = product
    ? 'Dùng ảnh sản phẩm từ danh mục. Bỏ chọn ID nếu muốn dùng ảnh khác.'
    : photoList.length
      ? photoList.length + ' ảnh · Bấm vào ảnh để bỏ khỏi video.'
      : 'Thêm tối đa 8 ảnh hoặc nhập ID sản phẩm. Để trống để dùng cảnh khinh khí cầu.';
  $('frames').innerHTML = product
    ? ''
    : photoList
        .map(
          (b, i) =>
            '<button title="Bỏ ảnh ' +
            (i + 1) +
            '" aria-label="Bỏ ảnh ' +
            (i + 1) +
            '"><img alt="" src="data:image/jpeg;base64,' +
            b +
            '">' +
            icon('X') +
            '</button>',
        )
        .join('');
  Array.from($('frames').children).forEach(
    (b, i) =>
      (b.onclick = () => {
        photoList.splice(i, 1);
        photoPanel();
        labels();
      }),
  );
  $('moveRow').hidden = !product && !photoList.length;
  $('subRow').hidden = mode === 'local' && !(pc && (photoList.length || product));
}
$('photoPick').onclick = () => $('photoFiles').click();
$('photoFiles').onchange = async (e) => {
  const files = Array.from(e.target.files);
  e.target.value = '';
  if (photoList.length + files.length > 8) {
    toast('Bạn có thể chọn tối đa 8 ảnh.');
    return;
  }
  const rev = ++photoVersion;
  photoBusy = true;
  $('photoPick').disabled = true;
  labels();
  try {
    for (const f of files) {
      const data = await jpeg(f, 1280);
      if (rev !== photoVersion) return;
      photoList.push(data.split(',')[1]);
    }
  } catch (e) {
    toast(e.message);
  } finally {
    photoBusy = false;
    $('photoPick').disabled = false;
    photoPanel();
    labels();
  }
};
function showSceneEditor() {
  const on = pc && mode === 'muse';
  $('scriptMode').hidden = !on;
  $('sceneEditor').hidden = !on || !$('manual').checked;
  for (let i = 0; i < 4; i++) {
    const row = $('sceneEditor').children[i];
    row.hidden = i >= duration / 10;
    row.querySelector('.speech').hidden = $('voice').value === 'Không lời';
  }
}
for (let i = 0; i < 4; i++) {
  const el = document.createElement('fieldset');
  el.innerHTML =
    '<legend>Cảnh ' +
    (i + 1) +
    ' · ' +
    i * 10 +
    '–' +
    (i + 1) * 10 +
    ' giây</legend><label>Tiêu đề<input maxlength="60" class="sceneTitle" placeholder="Tiêu đề ngắn"></label><label>Hình ảnh và hành động<textarea maxlength="1400" class="visual" placeholder="Mô tả bối cảnh, hành động và góc quay"></textarea></label><label class="speech">Lời thoại<textarea maxlength="190" class="lines" placeholder="Một câu khoảng 12–20 từ"></textarea></label>';
  $('sceneEditor').append(el);
}
function storyFields(scenes = []) {
  $('manual').checked = !!scenes.length;
  Array.from($('sceneEditor').children).forEach((el, i) => {
    el.querySelector('.sceneTitle').value = scenes[i]?.title || '';
    el.querySelector('.visual').value = scenes[i]?.visual || '';
    el.querySelector('.lines').value = scenes[i]?.voice || '';
  });
  showSceneEditor();
}
function currentScript() {
  if (mode !== 'muse' || !$('manual').checked) return;
  return Array.from($('sceneEditor').children)
    .slice(0, duration / 10)
    .map((el) => ({
      title: el.querySelector('.sceneTitle').value.trim(),
      visual: el.querySelector('.visual').value.trim(),
      voice: $('voice').value === 'Không lời' ? '' : el.querySelector('.lines').value.trim(),
    }));
}
$('manual').onchange = () => {
  showSceneEditor();
  labels();
};
$('voice').onchange = showSceneEditor;
function modeSelect(v) {
  if (!pc && v === 'muse') {
    help();
    return;
  }
  mode = v;
  $('talent').hidden = pc && v === 'local';
  $('live').classList.toggle('selected', v === 'muse');
  $('local').classList.toggle('selected', v === 'local');
  $('voiceRow').hidden = v === 'local';
  $('ideaNote').textContent =
    mode === 'muse' ? 'Muse tự viết lời thoại và chia cảnh' : 'Dùng dấu | để tách cảnh';
  $('idea').placeholder =
    v === 'muse'
      ? product
        ? 'Để trống để Muse tự viết kịch bản giới thiệu sản phẩm.'
        : 'Mô tả chủ đề, nhân vật và câu chuyện bạn muốn kể…'
      : pc
        ? 'Nội dung trên ảnh, ngăn cách bằng dấu |'
        : 'Nhập nội dung để hiện trên cảnh khinh khí cầu…';
  photoPanel();
  showSceneEditor();
  labels();
}
function labels() {
  $('hint').textContent =
    mode === 'muse'
      ? ($('manual').checked ? 'Dùng kịch bản của bạn, tạo 1 ảnh và ' : 'Muse sẽ tạo kịch bản, 1 ảnh và ') +
        duration / 10 +
        ' đoạn video. Tác vụ có thể dùng lượt trong tài khoản của bạn.'
      : pc && (product || photoList.length)
        ? 'Dựng chuyển động từ ảnh trên máy, không dùng lượt Muse hoặc tạo giọng nói.'
        : 'Dùng cảnh khinh khí cầu có sẵn và chữ của bạn, không tạo hình hay giọng nói bằng AI.';
  if (mode === 'muse')
    $('ideaNote').textContent = $('manual').checked
      ? 'Dùng kịch bản từng cảnh bên dưới'
      : 'Muse tự viết lời thoại và chia cảnh';
  $('go').innerHTML =
    icon('Sparkles') +
    (active
      ? 'Đang tạo video…'
      : mode === 'local'
        ? pc && (product || photoList.length)
          ? 'Dựng video từ ảnh'
          : 'Dựng video mẫu'
        : chosen
          ? 'Tạo video với Muse'
          : 'Đăng nhập Muse để tạo video');
  if ((product || model === 'custom') && !pc && !active)
    $('go').innerHTML = icon('MonitorDown') + 'Dùng Muse trên Windows';
  if (product && pc && mode === 'muse' && chosen && !active)
    $('go').innerHTML = icon('Sparkles') + 'Tạo video sản phẩm';
  $('go').disabled = !!active || waiting || photoBusy;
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
    (v) => {
      duration = v;
      showSceneEditor();
    },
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
  $('accounts').hidden = name !== 'accounts';
  $('accountsTab').classList.toggle('current', name === 'accounts');
  if (!pc && (location.hash === '#accounts' || name === 'accounts'))
    history.replaceState(null, '', name === 'accounts' ? '#accounts' : location.pathname);
  window.scrollTo(0, 0);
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
    $('movement').value = o.movement || 'depth';
    storyFields(o.recut ? undefined : o.storyboard);
    photoList = [];
    const v = ++photoVersion;
    if (o.photoCount && pc)
      call('photos', j.id)
        .then((photos) => {
          if (v === photoVersion) {
            photoList = photos;
            photoPanel();
            labels();
          }
        })
        .catch((e) => toast(e.message));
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
        } else if (j.opts.recut) await startJob(null, j.id);
        else if (j.opts.mode === 'muse' && !chosen) accountDialog();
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
      if (j.opts.mode === 'muse') {
        $('tools').insertAdjacentHTML(
          'afterbegin',
          '<button id="recut" class="outline">' + icon('SlidersHorizontal') + 'Chữ & nhạc</button>',
        );
        $('recut').onclick = () => editMix(j);
      }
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
function editMix(j) {
  if (active || waiting) {
    toast('Chờ dự án đang dựng hoàn tất.');
    return;
  }
  const editor = j.scenes
    .map(
      (s, i) =>
        '<fieldset><legend>Cảnh ' +
        (i + 1) +
        '</legend><label>Tiêu đề<input maxlength="60" value="' +
        esc(s.title) +
        '"></label><label>Phụ đề<textarea maxlength="190">' +
        esc(s.voice) +
        '</textarea></label></fieldset>',
    )
    .join('');
  showModal(
    'Chỉnh chữ và nhạc',
    '<p>Giữ nguyên cảnh và giọng nói. Xuất một bản mới trên máy, không dùng lượt Muse.</p><div class="row"><label for="mixMusic">Nhạc nền</label><input type="checkbox" id="mixMusic" ' +
      (j.opts.music ? 'checked' : '') +
      '></div><div class="row"><label for="mixText">Tiêu đề và phụ đề</label><input type="checkbox" id="mixText" ' +
      (j.opts.text ? 'checked' : '') +
      '></div><div id="mixFields">' +
      editor +
      '</div><button class="primary" id="exportMix">' +
      icon('Film') +
      'Xuất bản sao MP4</button>',
  );
  $('mixText').onchange = () => ($('mixFields').hidden = !$('mixText').checked);
  $('mixText').onchange();
  $('exportMix').onclick = () => {
    const captions = Array.from($('mixFields').children).map((el, i) => ({
      title: el.querySelector('input').value.trim() || j.scenes[i].title,
      voice: el.querySelector('textarea').value.trim(),
    }));
    const spec = {
      id: j.id,
      captions,
      music: $('mixMusic').checked,
      text: $('mixText').checked,
      theme: j.opts.theme,
    };
    popup.close();
    startJob(spec, null, true);
  };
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
  if (!$('accounts').hidden) drawAccounts();
}
async function startJob(o, id, recut = false) {
  if (waiting || active) return;
  waiting = true;
  labels();
  try {
    const j = await call(id ? 'resume' : recut ? 'remix' : 'start', id || o);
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
        : (o.storyboard
            ? 'Muse dùng kịch bản của bạn để tạo ảnh đầu cùng '
            : 'Muse sẽ nhận ý tưởng và tạo một kịch bản, một ảnh đầu cùng ') +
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
    accountDialog();
    return;
  }
  const storyboard = currentScript();
  if (storyboard?.some((s) => !s.title || !s.visual || ($('voice').value !== 'Không lời' && !s.voice))) {
    toast('Nhập đầy đủ tiêu đề, hình ảnh và lời thoại cho từng cảnh.');
    $('sceneEditor').scrollIntoView({ block: 'center' });
    return;
  }
  const photos = mode === 'local' && !product && pc ? photoList : undefined;
  const idea =
    $('idea').value.trim() ||
    (product
      ? mode === 'muse'
        ? 'Giới thiệu sản phẩm ' + product.name
        : [product.name, product.brand, product.price, 'Xem chi tiết sản phẩm'].filter(Boolean).join(' | ')
      : storyboard?.[0].title || '');
  if (!idea) {
    $('idea').focus();
    toast('Hãy nhập ý tưởng hoặc dùng Gợi ý cho tôi.');
    return;
  }
  const o = {
    storyboard,
    photos,
    photoCount: photos?.length || 0,
    movement: $('movement').value,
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
  photoList = [];
  photoVersion++;
  storyFields();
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
$('edition').textContent = pc ? 'Windows · v1.1.0' : 'Bản xem thử · 540p';
$('libraryNote').textContent = pc
  ? 'Các dự án được lưu trên máy trong Videos / Muse Creator.'
  : 'Các video thử được lưu tạm trong phiên trình duyệt này.';
if (!pc) {
  $('tagline').textContent = 'Bản xem thử · Dựng Motion tại đây. Đăng nhập Muse AI trên Windows.';
  $('idea').value = tips[0];
  idx = 1;
}
setModel('auto');
modeSelect(mode);
buttons();
count();
controls();
refresh(true).catch((e) => toast(e.message));
drawAccounts();
if (location.hash === '#accounts') accountDialog();
checkAccount().catch((e) => toast(e.message));
setInterval(() => {
  if (active && !waiting) refresh().catch(() => {});
}, 1200);
setInterval(() => {
  if (pc && !accountBusy && !accountError && status.online) checkAccount().catch(() => {});
}, 18000);
