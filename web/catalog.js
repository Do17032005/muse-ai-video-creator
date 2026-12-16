'use strict';
// Read TikTok's exported OOXML files in the local renderer. ZIP contents are never extracted to disk.
const Catalog = (() => {
  const decode = (b) => new TextDecoder('utf-8', { fatal: true }).decode(b);
  const xml = (bytes) => {
    const s = decode(bytes);
    if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw Error('XML chứa khai báo không được hỗ trợ.');
    const d = new DOMParser().parseFromString(s, 'application/xml');
    if (d.querySelector('parsererror')) throw Error('Không đọc được XML của bảng tính.');
    return d;
  };
  function zip(bytes, limits) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length),
      u16 = (p) => view.getUint16(p, true),
      u32 = (p) => view.getUint32(p, true);
    let end = bytes.length - 22;
    while (end >= 0 && end > bytes.length - 65560 && u32(end) !== 0x06054b50) end--;
    if (end < 0 || u32(end) !== 0x06054b50 || u16(end + 10) > 7000)
      throw Error('ZIP không hợp lệ hoặc quá nhiều tệp.');
    const result = new Map();
    for (let i = 0, q = u32(end + 16); i < u16(end + 10); i++) {
      if (u32(q) !== 0x02014b50) throw Error('Không đọc được danh mục ZIP.');
      const method = u16(q + 10),
        n = u16(q + 28),
        key = decode(bytes.subarray(q + 46, q + 46 + n)).replaceAll('\\', '/'),
        offset = u32(q + 42),
        len = u32(q + 20),
        size = u32(q + 24);
      result.set(key, async () => {
        if (size > 32000000 || (limits.left -= size) < 0 || u32(offset) !== 0x04034b50)
          throw Error('Dữ liệu giải nén quá lớn hoặc bị lỗi.');
        const start = offset + 30 + u16(offset + 26) + u16(offset + 28),
          body = bytes.subarray(start, start + len);
        if (!method && len === size) return body;
        if (method !== 8) throw Error('Cần file ZIP hoặc XLSX chưa mã hóa.');
        const reader = new Blob([body])
          .stream()
          .pipeThrough(new DecompressionStream('deflate-raw'))
          .getReader();
        const out = new Uint8Array(size);
        let p = 0;
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          if (p + value.length > size) {
            await reader.cancel();
            throw Error('Sai kích thước tệp ZIP.');
          }
          out.set(value, p);
          p += value.length;
        }
        if (p !== size) throw Error('ZIP thiếu dữ liệu.');
        return out;
      });
      q += 46 + n + u16(q + 30) + u16(q + 32);
    }
    return result;
  }
  function text(s) {
    return String(s || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;|&#160;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function allowed(v) {
    try {
      let u = new URL(v);
      return (
        u.protocol === 'https:' &&
        !u.port &&
        !u.username &&
        !u.password &&
        /^p[0-9]+-oec-[a-z0-9-]+\.ibyteimg\.com$/i.test(u.hostname)
      );
    } catch {
      return false;
    }
  }
  async function parse(f) {
    if (f.size > 40000000) throw Error('Chọn ZIP hoặc XLSX dưới 40 MB.');
    const limits = { left: 150000000 },
      root = zip(new Uint8Array(await f.arrayBuffer()), limits);
    const workbooks = root.has('xl/workbook.xml')
      ? [async () => root]
      : [...root]
          .filter(([k]) => /\.xlsx$/i.test(k) && !k.includes('~$') && !k.startsWith('__MACOSX'))
          .map(
            ([, read]) =>
              async () =>
                zip(await read(), limits),
          );
    if (!workbooks.length || workbooks.length > 150)
      throw Error('Chọn tệp .xlsx hoặc .zip chứa tối đa 150 bảng TikTok Shop.');
    const byId = new Map();
    let matched = 0;
    for (const open of workbooks) {
      const x = await open();
      if (!x.has('xl/workbook.xml')) continue;
      const wb = xml(await x.get('xl/workbook.xml')()),
        sheet = [...wb.getElementsByTagName('sheet')].find((s) => s.getAttribute('name') === 'Template');
      if (!sheet) continue;
      const rels = xml(await x.get('xl/_rels/workbook.xml.rels')());
      const target =
        [...rels.getElementsByTagName('Relationship')]
          .find((r) => r.getAttribute('Id') === sheet.getAttribute('r:id'))
          ?.getAttribute('Target') || 'worksheets/sheet1.xml';
      const entry = x.get(target.startsWith('/') ? target.slice(1) : 'xl/' + target);
      if (!entry) continue;
      const table = xml(await entry()),
        strings = [];
      if (x.has('xl/sharedStrings.xml'))
        for (const si of xml(await x.get('xl/sharedStrings.xml')()).getElementsByTagName('si'))
          strings.push(si.textContent);
      const rows = Array.from(table.getElementsByTagName('row'));
      function cells(row) {
        const value = {};
        for (const c of row.getElementsByTagName('c')) {
          const col = c.getAttribute('r')?.replace(/[0-9]/g, '');
          if (!col || c.getElementsByTagName('f').length) continue;
          const v =
            c.getElementsByTagName('v')[0]?.textContent ||
            c.getElementsByTagName('is')[0]?.textContent ||
            '';
          value[col] = String(c.getAttribute('t') === 's' ? strings[Number(v)] || '' : v).trim();
        }
        return value;
      }
      const keys = cells(rows[0]),
        labels = rows[2] ? cells(rows[2]) : {};
      if (!Object.values(keys).includes('product_id')) continue;
      matched++;
      for (const row of rows.slice(1)) {
        const c = cells(row),
          values = Object.fromEntries(Object.entries(c).map(([k, v]) => [keys[k], v]));
        const id = values.product_id;
        if (!/^\d{8,30}$/.test(id)) continue;
        let prod = byId.get(id);
        if (!prod) {
          prod = {
            id,
            name: '',
            description: '',
            brand: '',
            category: '',
            images: [],
            skus: [],
            attributes: [],
          };
          byId.set(id, prod);
        }
        prod.name ||= text(values.product_name).slice(0, 300);
        prod.description ||= text(values.product_description).slice(0, 3500);
        prod.brand ||= text(values.brand).replace(/\s*\(\d+\)$/, '');
        prod.category ||= text(values.category).replace(/\s*\(\d+\)$/, '');
        for (const field of ['main_image', ...Array.from({ length: 8 }, (_, i) => 'image_' + (i + 2))]) {
          const u = values[field];
          if (u && allowed(u) && !prod.images.includes(u)) prod.images.push(u);
        }
        if (values.sku_id && !prod.skus.some((s) => s.id === values.sku_id))
          prod.skus.push({
            id: values.sku_id,
            variant: text(values.variation_value),
            price: values.price || '',
          });
        for (const [col, key] of Object.entries(keys)) {
          if (!key.startsWith('product_property/') || !c[col] || !labels[col]) continue;
          const attr = labels[col] + ' — ' + text(c[col]);
          if (!prod.attributes.includes(attr)) prod.attributes.push(attr);
        }
      }
    }
    const items = [...byId.values()].filter((x) => x.name);
    if (!items.length)
      throw Error(
        'Không có ID hợp lệ. Hãy dùng mẫu Tất cả thông tin của TikTok Seller Center, chưa chỉnh sửa bằng Excel.',
      );
    return {
      items,
      count: items.length,
      books: matched,
      skus: items.reduce((n, p) => n + p.skus.length, 0),
    };
  }
  function product(catalog, id) {
    let p = catalog?.items.find((x) => x.id === id),
      sku = null;
    if (!p) {
      p = catalog?.items.find((x) => x.skus.some((s) => s.id === id));
      sku = p?.skus.find((s) => s.id === id);
    }
    if (!p) return null;
    const skus = sku ? [sku] : p.skus;
    const numbers = skus.map((s) => Number(s.price)).filter((x) => x > 0 && Number.isFinite(x)),
      price = [...new Set(numbers)].sort((a, b) => a - b);
    const vnd = (n) => n.toLocaleString('vi-VN') + ' ₫';
    return {
      ...p,
      selected: sku?.id || '',
      price: price.length ? vnd(price[0]) + (price.length > 1 ? ' – ' + vnd(price.at(-1)) : '') : '',
      variants: skus
        .map((x) => x.variant)
        .filter(Boolean)
        .slice(0, 20)
        .join(', '),
    };
  }
  // Electron persists this only on the local machine. The hosted preview keeps it in memory.
  async function store(value) {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('muse-seller-catalog', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('catalog');
      request.onerror = () => reject(Error('Không mở được danh mục trên máy.'));
      request.onsuccess = () => {
        const db = request.result,
          tx = db.transaction('catalog', value === undefined ? 'readonly' : 'readwrite'),
          s = tx.objectStore('catalog');
        const op =
          value === undefined
            ? s.get('current')
            : value === null
              ? s.delete('current')
              : s.put(value, 'current');
        tx.oncomplete = () => {
          db.close();
          resolve(op.result);
        };
        tx.onabort = () => reject(Error('Không lưu được danh mục.'));
      };
    });
  }
  return { parse, product, store };
})();
