// Trang quản trị. Mọi ô nhập được sinh ra từ schema.js; mọi thay đổi đi qua edit() để có hoàn tác và tự lưu nháp.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const I = {
    page: 'M4 5h16M4 12h16M4 19h10', food: 'M4 13h16a8 8 0 0 1-16 0ZM8 9c0-2 2-2 2-4M13 9c0-2 2-2 2-4', box: 'M4 8l8-4 8 4v8l-8 4-8-4V8Zm0 0 8 4 8-4M12 12v8', image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', brush: 'M14 4l6 6-8 8H6v-6l8-8ZM4 21h16',
    gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4', check: 'M5 13l4 4L19 7', clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z', off: 'M3 3l18 18M10 6c7-1.500 12 6 12 6a18 18 0 0 1-3 3.500M6 7.500C3.500 9.300 2 12 2 12s4 7 10 7c1.500 0 2.800-.4 4-1',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', plus: 'M12 5v14M5 12h14', undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', desk: 'M3 4h18v12H3zM8 20h8M12 16v4', tab: 'M6 3h12v18H6zM11 18h2', phone: 'M8 3h8v18H8zM11 18h2', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', left: 'M15 5l-7 7 7 7', open: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6', x: 'M6 6l12 12M18 6 6 18'
  };
  const ico = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${I[n]}"/></svg>`;
  function h(tag, p = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(p)) if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e[k] = v; else if (k in e && k !== 'list') e[k] = v; else if (v != null && v !== false) e.setAttribute(k, v);
    e.append(...kids.flat().filter(x => x != null && x !== false)); return e;
  }
  const ib = (icon, title, onclick, x = {}) => h('button', { type: 'button', className: 'i', title, ariaLabel: title, html: ico(icon), onclick: e => { e.preventDefault(); e.stopPropagation(); onclick(e); }, ...x });
  const btn = (label, onclick, cls = '', icon) => h('button', { type: 'button', className: 'b ' + cls, onclick, html: icon ? ico(icon) : '' }, label);
  const uid = () => 'x' + Math.random().toString(36).slice(2, 9), clone = v => JSON.parse(JSON.stringify(v)), kb = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB';
  const when = t => new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });

  let c, rev, liveAt, dirty = false, unsaved = false, saving = null, view = 'page', sec = null, path = null, PV = null, device = 'desk', editMode = true, media = [], undo = [], redo = [], lastKey = '', lastT = 0, timer, drawT;
  const open = new Set(['el']);

  // ---------- API ----------
  async function api(m, p, body) {
    const r = await fetch('/api/' + p, { method: m, headers: body instanceof Blob ? { 'Content-Type': 'application/octet-stream' } : body ? { 'Content-Type': 'application/json' } : {}, body: body instanceof Blob ? body : body && JSON.stringify(body) });
    const v = await r.json().catch(() => ({ error: 'Lỗi kết nối' }));
    if (r.status === 401 && !/^(login|setup)/.test(p)) { login(); }
    if (!r.ok) throw Object.assign(Error(v.error), { status: r.status });
    return v;
  }
  function toast(msg, bad, act, fn) { const t = h('div', { className: 'toast' + (bad ? ' bad' : '') }, msg, act && h('button', { onclick: () => { t.remove(); fn(); } }, act)); $('#toasts').append(t); setTimeout(() => t.remove(), act ? 9000 : 3500); }

  // ---------- Đọc/ghi theo đường dẫn, ví dụ sections/hero/title ----------
  function walk(p) { let o = c, k = p.split('/'); for (const s of k.slice(0, -1)) { o = Array.isArray(o) ? o.find(x => x.id === s) : o?.[s]; if (!o) return null; } return [o, k.at(-1)]; }
  const get = p => { const w = walk(p); return w?.[0][w[1]]; };
  function fieldOf(p) {
    const k = p.split('/'); let f, rest;
    if (k[0] === 'sections') { const s = c.sections.find(s => s.id === k[1]); f = s && SCHEMA.types[s.type]?.f; rest = k.slice(2); }
    else if (SCHEMA.lists[k[0]]) { f = SCHEMA.lists[k[0]].f; rest = k.slice(2); }
    else { f = SCHEMA.roots[k[0]]?.f; rest = k.slice(1); }
    let x; while (f && rest.length) { x = f.find(y => y.k === rest[0]); f = x?.f; rest = rest.slice(x?.t === 'list' ? 2 : 1); }
    return x;
  }
  function edit(key, fn) { // key giống nhau và liên tiếp thì gộp thành một bước hoàn tác
    if (key !== lastKey || Date.now() - lastT > 1500) { undo.push(JSON.stringify(c)); if (undo.length > 60) undo.shift(); redo = []; }
    lastKey = key; lastT = Date.now(); fn(); changed();
  }
  function changed() { dirty = unsaved = true; draw(); state(); clearTimeout(timer); timer = setTimeout(save, 1200); }
  function draw() { clearTimeout(drawT); drawT = setTimeout(() => PV?.render(c), 60); }
  function travel(from, to) { if (!from.length) return; to.push(JSON.stringify(c)); c = JSON.parse(from.pop()); lastKey = ''; if (sec && sec[0] !== '@' && !c.sections.some(s => s.id === sec)) sec = path = null; changed(); panel(); }
  async function save(force) {
    clearTimeout(timer); if (saving) { await saving; if (!unsaved) return true; }
    unsaved = false;
    saving = (async () => {
      try { const r = await api('PUT', 'draft', { rev, content: c, force: force === true }); rev = r.rev; return true; }
      catch (e) { unsaved = true; fail(e, save); return false; }
    })();
    state(); const ok = await saving; saving = null; state(ok ? '' : 'Chưa lưu được'); return ok;
  }
  function fail(e, retry) {
    if (e.status === 409) return modal('Bản nháp đã thay đổi ở nơi khác', 'Ai đó, hoặc một tab khác, vừa lưu bản nháp. Chọn bản bạn muốn giữ.', [['Tải bản mới nhất', () => load(), ''], ['Giữ bản của tôi', () => retry(true), 'pri']]);
    if (e.status !== 401) toast(e.message, true, 'Thử lại', retry);
  }
  function state(t) {
    const s = $('.state'); if (!s) return;
    s.textContent = t || (saving ? 'Đang lưu nháp' : unsaved ? 'Có thay đổi' : dirty ? 'Đã lưu nháp, chưa đăng' : 'Đã đăng ' + when(liveAt)); s.classList.toggle('bad', !!t);
    $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length; $('#pub').disabled = !dirty;
    const n = checks().filter(x => x[0] !== 'tip').length, b = $('.rail [data-v=check] i'); if (b) { b.textContent = n; b.hidden = !n; }
  }
  addEventListener('beforeunload', e => { if (unsaved) e.preventDefault(); });

  // ---------- Cửa sổ ----------
  function modal(title, text, acts, extra, big) {
    const back = document.activeElement, close = () => { $('#modal').replaceChildren(); back?.focus?.(); };
    const d = h('div', { className: 'dlg' + (big ? ' big' : ''), role: 'dialog', ariaModal: 'true', ariaLabel: title }, h('h2', {}, title), text && h('p', {}, text), extra, acts && h('div', { className: 'acts' }, acts.map(([l, fn, cls]) => btn(l, () => { close(); fn?.(); }, cls))));
    $('#modal').replaceChildren(d); $('#modal').onclick = e => { if (e.target.id === 'modal') close(); }; ($('.acts .pri,.acts .b', d) || $('button', d))?.focus(); return close;
  }
  function login() {
    if (!$('#login').hidden) return;
    api('GET', 'me').then(me => {
      const pw = h('input', { type: 'password', autocomplete: me.setup ? 'new-password' : 'current-password', id: 'pw', required: true }), err = h('div', { className: 'err', role: 'alert' });
      const blocked = me.setup && !me.canSetup;
      $('#login').replaceChildren(h('form', { className: 'dlg', style: 'width:min(100%,400px)', onsubmit: async e => {
        e.preventDefault(); try { await api('POST', me.setup ? 'setup' : 'login', { password: pw.value }); $('#login').hidden = true; if (c) { if (unsaved) save(); } else load(); } catch (x) { err.textContent = x.message; pw.select(); }
      } }, h('h2', {}, me.setup ? 'Tạo mật khẩu quản trị' : 'Đăng nhập quản trị'), h('p', {}, blocked ? 'Hãy tạo mật khẩu trên máy đang chạy server, hoặc đặt biến môi trường ADMIN_PASSWORD rồi khởi động lại.' : me.setup ? 'Lần đầu mở trang. Đặt mật khẩu từ 10 ký tự và lưu lại, trang không có chức năng gửi lại mật khẩu.' : 'Landing Tết nhẹ việc bếp'), !blocked && [h('label', { className: 'lab', htmlFor: 'pw' }, 'Mật khẩu'), pw, err, h('button', { className: 'b pri', style: 'width:100%;justify-content:center;height:42px' }, me.setup ? 'Tạo và vào trang' : 'Đăng nhập')]));
      $('#login').hidden = false; pw.focus();
    });
  }

  // ---------- Ô nhập ----------
  const opts = o => typeof o === 'function' ? o(c) : o;
  function field(f, base, get0, set0) {
    const p = base + f.k, val = get0 ? get0(f.k) : get(p), id = 'f-' + p.replace(/\W/g, '-');
    const set = v => edit(p, () => { if (set0) set0(f.k, v); else { const [o, k] = walk(p); o[k] = v; } });
    const lab = h('label', { htmlFor: id }, f.l), wrap = h('div', { className: 'f', 'data-p': p });
    if (f.t === 'list') return listField(f, p);
    if (f.t === 'toggle') { wrap.append(h('label', { className: 'sw' }, h('input', { type: 'checkbox', id, checked: !!val, onchange: e => { set(e.target.checked); } }), f.l)); }
    else if (f.t === 'area' || f.t === 'text' || f.t === 'link') {
      const cnt = f.max && h('span', { className: 'cnt' }), n = () => { if (cnt) { cnt.textContent = `${i.value.length}/${f.max}`; cnt.classList.toggle('over', i.value.length > f.max); } };
      const i = h(f.t === 'area' ? 'textarea' : 'input', { id, value: val ?? '', placeholder: f.p || '', oninput: () => { set(i.value.trim() === '' ? '' : f.t === 'link' ? i.value.trim() : i.value); n(); title(i); } }); if (f.t !== 'area') i.type = 'text'; if (f.t === 'link') i.setAttribute('list', 'anchors');
      if (cnt) lab.append(cnt); n(); wrap.append(lab, i);
      if (f.t === 'link') { const w = h('div', { className: 'h', style: 'color:#b3200c' }), t = () => w.textContent = i.value && !Render.safeUrl(i.value) ? 'Link cần bắt đầu bằng https://, tel:, mailto: hoặc #' : ''; i.addEventListener('input', t); t(); wrap.append(w); }
    }
    else if (f.t === 'num') wrap.append(lab, h('input', { type: 'number', id, min: f.min, max: f.max, value: val ?? '', oninput: e => set(e.target.value === '' ? '' : +e.target.value) }));
    else if (f.t === 'date') wrap.append(lab, h('input', { type: 'datetime-local', id, value: val ?? '', oninput: e => set(e.target.value) }));
    else if (f.t === 'select') { const s = h('select', { id, onchange: () => set(s.value) }, opts(f.o).map(([v, l]) => h('option', { value: v }, l))); s.value = val ?? ''; wrap.append(lab, s); }
    else if (f.t === 'multi') wrap.append(h('div', { className: 'lab' }, f.l), opts(f.o).filter(o => o[0]).map(([v, l]) => h('label', { style: 'display:flex;gap:8px;font-weight:400' }, h('input', { type: 'checkbox', checked: (val || []).includes(v), onchange: e => set(e.target.checked ? [...(get(p) || []), v] : (get(p) || []).filter(x => x !== v)) }), l)));
    else if (f.t === 'color') {
      const hex = /^#[0-9a-f]{6}$/i, t = h('input', { type: 'text', id, value: val || '', placeholder: 'Mặc định', maxLength: 7, oninput: () => { if (!t.value || hex.test(t.value)) { set(t.value); if (t.value) k.value = t.value; } } }), k = h('input', { type: 'color', value: hex.test(val) ? val : '#ffffff', ariaLabel: 'Chọn ' + f.l, oninput: () => { t.value = k.value; set(k.value); } });
      wrap.append(lab, h('div', { className: 'colr' }, k, t));
    }
    else if (f.t === 'img' || f.t === 'video') {
      const pick = () => pickMedia(f.t === 'video', u => { set(u); panel(); });
      wrap.append(h('div', { className: 'lab' }, f.l), h('div', { className: 'thumb' }, val ? h(f.t === 'video' ? 'video' : 'img', { className: 'pic', src: srcOf(val), alt: '', muted: true, preload: 'metadata' }) : h('div', { className: 'pic', html: ico('image') }), h('div', {}, h('small', { title: val || '' }, val ? val.split('/').pop() : 'Chưa chọn'), h('button', { type: 'button', className: 'b', onclick: pick }, val ? 'Đổi' : 'Chọn'), val && h('button', { type: 'button', className: 'b', onclick: () => { set(''); panel(); } }, 'Gỡ'))));
    }
    if (f.h) wrap.append(h('div', { className: 'h' }, f.h)); return wrap;
  }
  const srcOf = u => /^https?:/i.test(u) ? u : '/' + u.replace(/^\//, '');
  function title(i) { const it = i.closest('details.item'), p = i.closest('.f')?.dataset.p; if (it && p === it.dataset.id + '/' + it.dataset.t) $('summary .nm', it).textContent = i.value || '(Chưa đặt tên)'; }
  function two(fs, make) { const o = []; let g; for (const f of fs) { const small = ['color', 'num', 'select'].includes(f.t); if (small) { if (!g) o.push(g = h('div', { className: 'two' })); g.append(make(f)); } else { g = null; o.push(make(f)); } } return o; }

  function move(arr, from, to) { arr.splice(to, 0, arr.splice(from, 1)[0]); }
  function drag(el, handle, key, i, drop) { // kéo thả bằng tay nắm
    handle.onpointerdown = () => el.draggable = true; el.ondragend = () => { el.draggable = false; document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); };
    el.ondragstart = e => { e.stopPropagation(); e.dataTransfer.effectAllowed = 'move'; drag.now = { key, i }; e.dataTransfer.setData('text/plain', key); };
    el.ondragover = e => { if (drag.now?.key === key) { e.preventDefault(); e.stopPropagation(); el.classList.add('drop'); } }; el.ondragleave = () => el.classList.remove('drop');
    el.ondrop = e => { if (drag.now?.key !== key) return; e.preventDefault(); e.stopPropagation(); const a = drag.now.i; drag.now = null; if (a !== i) drop(a, a < i ? i - 1 : i); };
  }
  function dropStyles(p) { for (const k of Object.keys(c.styles)) if (k.startsWith(p + '/')) delete c.styles[k]; }
  function copyStyles(a, b) { for (const [k, v] of Object.entries(c.styles)) if (k.startsWith(a + '/')) c.styles[b + k.slice(a.length)] = clone(v); }
  function listField(f, p) {
    const arr = get(p) || [], re = fn => { edit(uid(), fn); panel(); };
    const box = h('div', { className: 'f', 'data-p': p }, h('div', { className: 'lab' }, `${f.l} (${arr.length})`));
    arr.forEach((x, i) => {
      const id = p + '/' + x.id, grip = h('span', { className: 'grip', title: 'Kéo để đổi thứ tự', html: ico('grip') });
      const d = h('details', { className: 'item', 'data-id': id, 'data-t': f.title, open: open.has(id), ontoggle: () => { if (d.open) { open.add(id); fill(); } else open.delete(id); } },
        h('summary', {}, grip, f.thumb && x[f.thumb] && h('img', { className: 'mini', src: srcOf(x[f.thumb]), alt: '' }), h('span', { className: 'nm' }, x[f.title] || '(Chưa đặt tên)'),
          ib('up', 'Lên', () => re(() => move(arr, i, i - 1)), { disabled: !i }), ib('down', 'Xuống', () => re(() => move(arr, i, i + 1)), { disabled: i === arr.length - 1 }),
          ib('copy', 'Nhân bản', () => re(() => { const n = { ...clone(x), id: uid() }; arr.splice(i + 1, 0, n); copyStyles(id, p + '/' + n.id); })), ib('trash', 'Xóa', () => remove(f, p, arr, i, id))), h('div'));
      const fill = () => { const b = d.lastChild; if (!b.firstChild) b.append(...two(f.f, g => field(g, id + '/'))); };
      if (d.open) fill(); drag(d, grip, p, i, (a, b) => re(() => move(arr, a, b))); box.append(d);
    });
    box.append(btn('Thêm', () => { const n = { id: uid(), ...f.make(c) }; open.add(p + '/' + n.id); if (!get(p)) { const [o, k] = walk(p); o[k] = []; } re(() => get(p).push(n)); }, '', 'plus')); return box;
  }
  function remove(f, p, arr, i, id) {
    const x = arr[i], uses = p === 'products' ? c.recipes.filter(r => r.product === x.id).length : p === 'recipeGroups' ? c.recipes.filter(r => r.group === x.id).length : 0;
    const go = () => { edit(uid(), () => { arr.splice(i, 1); dropStyles(id); }); panel(); toast(`Đã xóa ${x[f.title] || 'mục'}`, false, 'Hoàn tác', () => travel(undo, redo)); };
    uses ? modal(`Xóa ${x[f.title]}?`, `${uses} món đang gắn với mục này. Các món vẫn còn nhưng sẽ mất liên kết.`, [['Giữ lại', null], ['Xóa', go, 'pri']]) : go();
  }

  // ---------- Khối trên trang ----------
  function sectionAction(id, a) {
    const i = c.sections.findIndex(s => s.id === id), s = c.sections[i]; if (!s) return;
    if (a === 'add') return addSection(i + 1);
    if (a === 'up' && !i || a === 'down' && i === c.sections.length - 1) return;
    edit(uid(), () => {
      if (a === 'up') move(c.sections, i, i - 1); if (a === 'down') move(c.sections, i, i + 1); if (a === 'hide') s.hidden = !s.hidden;
      if (a === 'copy') { const n = { ...clone(s), id: uid(), name: s.name + ' (bản sao)', anchor: s.anchor ? s.anchor + '-2' : '' }; c.sections.splice(i + 1, 0, n); copyStyles('sections/' + id, 'sections/' + n.id); sec = n.id; path = null; }
      if (a === 'del') { c.sections.splice(i, 1); dropStyles('sections/' + id); sec = path = null; }
    });
    if (a === 'del') toast('Đã xóa khối ' + s.name, false, 'Hoàn tác', () => travel(undo, redo));
    panel(); setTimeout(() => PV?.select(sec, path, true), 120);
  }
  function addSection(at) {
    const close = modal('Thêm khối', '', null, h('div', {}, Object.entries(SCHEMA.types).filter(([, t]) => t.make).map(([type, t]) => h('button', { className: 'blk', onclick: () => {
      close(); const n = { id: uid(), type, name: t.l, anchor: '', hidden: false, style: {}, ...t.make(c) }; edit(uid(), () => c.sections.splice(at, 0, n)); view = 'page'; sec = n.id; path = null; shell(); setTimeout(() => PV?.select(sec, null, true), 120);
    } }, h('b', {}, t.l), h('span', {}, t.d))), h('div', { className: 'acts' }, btn('Đóng', () => close()))));
  }
  const toolButtons = id => { const s = c.sections.find(s => s.id === id); return [['up', 'up', 'Lên'], ['down', 'down', 'Xuống'], ['copy', 'copy', 'Nhân bản'], ['hide', s?.hidden ? 'eye' : 'off', s?.hidden ? 'Hiện khối' : 'Ẩn khối'], ['add', 'plus', 'Thêm khối bên dưới'], ['del', 'trash', 'Xóa khối']].map(([t, i, l]) => `<button data-t="${t}" title="${l}" aria-label="${l}">${ico(i)}</button>`).join(''); };

  // ---------- Media ----------
  async function shrink(f) { // ảnh lớn được thu về tối đa 2000px, WebP, để trang tải nhanh
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size < 3e5) return f;
    try { const b = await createImageBitmap(f), s = Math.min(1, 2000 / Math.max(b.width, b.height)), k = h('canvas', { width: Math.round(b.width * s), height: Math.round(b.height * s) }); k.getContext('2d').drawImage(b, 0, 0, k.width, k.height); const o = await new Promise(r => k.toBlob(r, 'image/webp', .85)); return o && o.type === 'image/webp' && o.size < f.size ? new File([o], f.name.replace(/\.\w+$/, '') + '.webp', { type: o.type }) : f; } catch { return f; }
  }
  async function send(files) { const out = []; for (const f of files) try { const s = await shrink(f), r = await api('POST', 'upload?name=' + encodeURIComponent(s.name), s); out.push(r); toast(`Đã tải ${f.name}${s !== f ? `, giảm từ ${kb(f.size)} còn ${kb(s.size)}` : ''}`); } catch (e) { toast(f.name + ': ' + e.message, true); } media = await api('GET', 'media'); return out; }
  function dropzone(done) {
    const i = h('input', { type: 'file', multiple: true, accept: 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm', hidden: true, onchange: async () => done(await send([...i.files])) });
    const z = h('label', { className: 'dz', tabIndex: 0, onkeydown: e => { if (e.key === 'Enter') i.click(); }, ondragover: e => { e.preventDefault(); z.classList.add('over'); }, ondragleave: () => z.classList.remove('over'), ondrop: async e => { e.preventDefault(); z.classList.remove('over'); done(await send([...e.dataTransfer.files])); } }, 'Kéo file vào đây hoặc bấm để chọn', h('br'), h('small', {}, 'Ảnh tối đa 15 MB, video tối đa 200 MB'), i); return z;
  }
  const mediaCard = (m, tag, x) => h(tag, { className: 'm', title: m.name, ...x }, h(m.video ? 'video' : 'img', { src: '/' + m.url, alt: m.name, loading: 'lazy', preload: 'metadata', muted: true }), h('div', {}, h('b', {}, m.name), kb(m.size) + (m.used ? ' · đang dùng' : '')));
  async function pickMedia(video, cb) {
    try { media = await api('GET', 'media'); } catch (e) { return toast(e.message, true); }
    const grid = h('div', { className: 'mgrid' }), fill = () => grid.replaceChildren(...media.filter(m => m.video === video).map(m => mediaCard(m, 'button', { type: 'button', onclick: () => { close(); cb(m.url); } })));
    const close = modal(video ? 'Chọn video' : 'Chọn ảnh', '', [['Đóng', null]], h('div', { style: 'display:contents' }, dropzone(up => { const u = up.find(m => m.video === video); if (u) { close(); cb(u.url); } else fill(); }), grid), true); fill();
  }

  // ---------- Kiểm tra trước khi đăng ----------
  function checks() {
    const o = [], add = (lv, t, d, go) => o.push([lv, t, d, go]), s = c.site, vis = c.sections.filter(x => !x.hidden), anchors = new Set(vis.map(x => x.anchor).filter(Boolean).concat('top'));
    const each = (v, p, fn) => { if (Array.isArray(v)) v.forEach(x => each(x, p + '/' + (x?.id ?? ''), fn)); else if (v && typeof v === 'object') for (const k in v) each(v[k], p + '/' + k, fn); else fn(v, p, p.split('/').pop()); };
    const roots = [...vis.map(x => [x, 'sections/' + x.id]), ...['header', 'footer', 'recipes', 'products'].map(k => [c[k], k]), ...['contact', 'notice', 'sticky'].filter(k => c[k].on).map(k => [c[k], k])];
    const utm = [];
    for (const [v, p0] of roots) each(v, p0, (v, p, k) => {
      if (typeof v !== 'string') return; const go = () => jump(p);
      if (/href$/i.test(k)) {
        if (k === 'buyHref' && !v) return;
        if (!Render.safeUrl(v) || v === '#') add('err', 'Link trống hoặc sai', p, go);
        else if (v[0] === '#' && !anchors.has(v.slice(1))) add('err', `Link ${v} không dẫn tới khối nào`, 'Khối có thể đã bị ẩn, xóa hoặc đổi mã neo', go);
        else if (!s.utmOn && /(cosori\.com\.vn|shopee\.vn)/.test(v) && !/utm_/.test(v)) utm.push(p);
      } else if (/minh họa|chưa được xác nhận/i.test(v)) add('warn', 'Còn chữ của bản nháp', `“${v.length > 70 ? v.slice(0, 70) + '…' : v}”`, go);
      if (k === 'imageAlt' && !v) add('tip', 'Ảnh chưa có mô tả', 'Giúp SEO và người dùng trình đọc màn hình', go);
    });
    if (s.noindex) add('warn', 'Google đang bị chặn', 'Tắt “Chặn Google tìm thấy trang” khi ra mắt', () => go('settings'));
    if (!s.description) add('warn', 'Chưa có mô tả trang', 'Đoạn này hiện dưới tiêu đề trên Google', () => go('settings'));
    if (!s.ga4 && !s.gtm) add('warn', 'Chưa gắn đo lường', 'Trang đã sẵn các sự kiện bấm nút và xem video, chỉ thiếu mã GA4 hoặc GTM', () => go('settings'));
    if (utm.length) add('warn', `${utm.length} link chưa có UTM`, 'Bật “Tự gắn UTM” để biết khối nào mang khách về', () => go('settings'));
    const shown = c.recipes.filter(r => !r.hidden), thin = shown.filter(r => !r.ingredients || !r.steps).length;
    for (const x of [...c.header.menu.map(m => [m.label, 'header/menu/' + m.id + '/label']), ...vis.filter(x => x.type === 'recipes').map(x => [x.title, `sections/${x.id}/title`])]) { const n = /(\d+)\s*món/i.exec(x[0] || ''); if (n && +n[1] !== shown.length) add('warn', `Ghi ${n[1]} món nhưng đang hiện ${shown.length}`, x[0], () => jump(x[1])); }
    if (thin) add('tip', `${thin} công thức chưa có nguyên liệu và các bước`, 'Khách bấm “Xem công thức” hiện chỉ thấy một mẹo ngắn', () => go('recipes'));
    for (const x of vis) if (x.type === 'countdown' && !(Date.parse(x.end + ':00+07:00') > Date.now())) add('err', 'Đồng hồ đếm ngược chưa đặt giờ hoặc đã hết hạn', x.name, () => jump(`sections/${x.id}/end`));
    if (!c.sticky.on) add('tip', 'Chưa bật nút mua cố định trên điện thoại', 'Giữ nút mua luôn trong tầm tay khi khách cuộn trang', () => { sec = '@sticky'; path = null; go('page', 1); });
    if (!c.products.some(p => p.buyHref)) add('tip', 'Thẻ sản phẩm chưa có link mua', 'Khách phải qua trang sản phẩm rồi mới mua được', () => go('products'));
    if (!vis.some(x => x.type === 'faq')) add('tip', 'Chưa có câu hỏi thường gặp', 'Bảo hành, giao hàng, đổi trả là những băn khoăn dễ làm khách dừng lại', () => addSection(c.sections.length));
    const big = media.filter(m => !m.video && m.used && m.size > 5e5); if (big.length) add('tip', `${big.length} ảnh nặng hơn 500 KB`, big.map(m => m.name).join(', '), () => go('media'));
    const rank = { err: 0, warn: 1, tip: 2 }; return o.sort((a, b) => rank[a[0]] - rank[b[0]]);
  }

  // ---------- Bảng bên trái ----------
  const VIEWS = [['page', 'page', 'Trang'], ['recipes', 'food', 'Công thức'], ['products', 'box', 'Sản phẩm'], ['media', 'image', 'Media'], ['theme', 'brush', 'Giao diện'], ['settings', 'gear', 'Cài đặt'], ['check', 'check', 'Kiểm tra'], ['history', 'clock', 'Lịch sử']];
  function go(v, keep) { view = v; if (!keep) sec = path = null; shell(); }
  function jump(p) {
    const k = p.split('/'), s = k[0] === 'sections' ? k[1] : SCHEMA.roots[k[0]]?.sec || c.sections.find(x => x.type === k[0])?.id;
    select(s, p); PV?.select(s, p, true);
  }
  function select(s, p, fromPreview) {
    const r = p?.split('/')[0]; sec = s; path = p;
    view = SCHEMA.lists[r] ? r : 'page';
    if (p) { const k = p.split('/'); for (let i = 2; i < k.length; i++) open.add(k.slice(0, i).join('/')); }
    rail(); panel(); const f = p && document.querySelector(`.panel [data-p="${CSS.escape(p)}"]`);
    if (f) { f.classList.add('hit'); f.scrollIntoView({ block: 'center' }); if (!fromPreview) $('input,textarea', f)?.focus({ preventScroll: true }); }
  }
  function elementBox() {
    if (!path) return null; const f = fieldOf(path); if (!f || !['text', 'area'].includes(f.t)) return null; const p = path;
    const d = h('details', { className: 'box', open: open.has('el'), ontoggle: () => d.open ? open.add('el') : open.delete('el') }, h('summary', {}, 'Kiểu chữ: ' + f.l), h('div', {},
      two(SCHEMA.element, g => field(g, 'style:' + p + '/', k => c.styles[p]?.[k], (k, v) => { const y = c.styles[p] = { ...c.styles[p] }; if (v === '' || v === false) delete y[k]; else y[k] = v; if (!Object.keys(y).length) delete c.styles[p]; })),
      btn('Về mặc định', () => { edit(uid(), () => delete c.styles[p]); panel(); }))); return d;
  }
  const P = {
    page() {
      if (!sec) return [h('h2', {}, 'Các khối trên trang'), h('p', { className: 'lead' }, 'Bấm vào chữ hoặc ảnh ở khung bên phải để sửa ngay. Kéo khối để đổi thứ tự.'),
        fixed('notice'), fixed('header'),
        c.sections.map((s, i) => { const grip = h('span', { className: 'grip', html: ico('grip'), title: 'Kéo để đổi thứ tự' }), r = h('div', { className: 'row' + (s.hidden ? ' off' : '') }, grip, h('button', { className: 'nm', onclick: () => { select(s.id, null); PV?.select(s.id, null, true); } }, s.name, h('small', {}, s.hidden ? 'Đang ẩn' : s.anchor ? '#' + s.anchor : SCHEMA.types[s.type]?.l)), ib(s.hidden ? 'eye' : 'off', s.hidden ? 'Hiện' : 'Ẩn', () => sectionAction(s.id, 'hide')), ib('up', 'Lên', () => { sectionAction(s.id, 'up'); }, { disabled: !i }), ib('down', 'Xuống', () => sectionAction(s.id, 'down'), { disabled: i === c.sections.length - 1 })); drag(r, grip, 'sections', i, (a, b) => { edit(uid(), () => move(c.sections, a, b)); panel(); }); return r; }),
        fixed('footer'), fixed('contact'), fixed('sticky'), btn('Thêm khối', () => addSection(c.sections.length), 'pri', 'plus')];
      const back = h('button', { className: 'back', html: ico('left'), onclick: () => { sec = path = null; panel(); PV?.select(null, null); } }, 'Tất cả khối');
      if (sec[0] === '@') { const k = sec.slice(1), r = SCHEMA.roots[k]; return [back, h('h2', {}, r.l), h('br'), elementBox(), r.f.map(f => field(f, k + '/'))]; }
      const s = c.sections.find(s => s.id === sec); if (!s) { sec = null; return P.page(); } const t = SCHEMA.types[s.type], b = `sections/${s.id}/`;
      return [back, h('h2', {}, s.name), s.name !== t.l && h('p', { className: 'lead' }, t.l), elementBox(), t.go && h('div', { className: 'f' }, btn(t.go === 'recipes' ? 'Sửa danh sách món' : 'Sửa danh sách sản phẩm', () => go(t.go))), t.f.map(f => field(f, b)),
        fold('st' + s.id, 'Nền, khoảng cách, hiển thị', () => two(SCHEMA.style, g => field(g, b + 'style/', k => s.style?.[k], (k, v) => { s.style = { ...s.style, [k]: v }; if (v === '') delete s.style[k]; }))),
        fold('ad' + s.id, 'Nâng cao', () => [field({ k: 'name', l: 'Tên khối trong admin', t: 'text' }, b), field({ k: 'anchor', l: 'Mã neo', t: 'text', h: 'Để menu và nút dẫn tới khối này. Ví dụ: uu-dai dùng với link #uu-dai. Chỉ dùng chữ không dấu, số và gạch nối.' }, b, null, (k, v) => { s.anchor = v.toLowerCase().replace(/[^a-z0-9-]/g, ''); }), field({ k: 'hidden', l: 'Ẩn khối này', t: 'toggle' }, b), h('button', { className: 'b red', html: ico('trash'), onclick: () => sectionAction(s.id, 'del') }, 'Xóa khối')])];
    },
    recipes: () => [h('h2', {}, 'Công thức'), h('p', { className: 'lead' }, 'Thứ tự ở đây là thứ tự hiện trên trang.'), elementBox(), field(SCHEMA.lists.recipes, ''), h('h3', {}, 'Nhóm lọc'), field(SCHEMA.lists.recipeGroups, '')],
    products: () => [h('h2', {}, 'Sản phẩm'), h('p', { className: 'lead' }, 'Dùng chung cho thẻ sản phẩm, công thức, video và chân trang. Sửa một lần, đổi mọi nơi.'), elementBox(), field(SCHEMA.lists.products, '')],
    media() {
      const g = h('div', { className: 'mgrid' }), fill = () => g.replaceChildren(...media.map(m => { const d = mediaCard(m, 'div'); if (m.own && !m.used) d.append(ib('trash', 'Xóa ' + m.name, () => modal('Xóa file này?', `${m.name} sẽ bị xóa hẳn, không hoàn tác được. Bản cũ trong Lịch sử có dùng file này sẽ bị thiếu.`, [['Giữ lại', null], ['Xóa hẳn', async () => { try { await api('DELETE', 'media/' + m.name); media = media.filter(x => x !== m); fill(); } catch (e) { toast(e.message, true); } }, 'pri']]))); return d; }));
      fill(); api('GET', 'media').then(m => { media = m; fill(); }).catch(() => { }); return [h('h2', {}, 'Thư viện media'), h('p', { className: 'lead' }, 'Ảnh lớn được tự nén khi tải lên.'), dropzone(fill), g];
    },
    theme: () => [h('h2', {}, 'Giao diện chung'), h('p', { className: 'lead' }, 'Áp dụng cho toàn trang. Muốn đổi riêng một chỗ, bấm vào chỗ đó trong khung xem trước.'), two(SCHEMA.theme, f => field(f, 'theme/'))],
    settings: () => [h('h2', {}, 'Cài đặt'), h('h3', {}, 'Google và chia sẻ link'), SCHEMA.seo.map(f => field(f, 'site/')), h('h3', {}, 'Đo lường'), SCHEMA.track.map(f => field(f, 'site/')), h('h3', {}, 'UTM'), SCHEMA.utm.map(f => field(f, 'site/')),
      h('h3', {}, 'Xuất web tĩnh'), h('p', { className: 'lead' }, 'Tạo thư mục xuat-web gồm HTML, CSS, JS và ảnh của bản đang đăng, để đưa lên hosting bất kỳ.'), btn('Xuất ra thư mục', async () => { try { const r = await api('POST', 'export'); modal(r.missing.length ? 'Đã xuất, còn thiếu file' : 'Đã xuất web', r.missing.length ? 'Chưa có trên máy: ' + r.missing.join(', ') : `${r.files} file nằm trong thư mục xuat-web, cạnh file Mo-Admin.command.`, [['Đóng', null, 'pri']]); } catch (e) { toast(e.message, true); } }),
      h('h3', {}, 'Tài khoản'), pwForm(), h('br'), btn('Đăng xuất', async () => { if (unsaved && !await save()) return; await api('POST', 'logout'); location.reload(); })],
    check() { const l = checks(), T = { err: 'Lỗi', warn: 'Nên sửa', tip: 'Gợi ý' }; return [h('h2', {}, 'Kiểm tra trước khi đăng'), h('p', { className: 'lead' }, l.length ? 'Bấm vào từng dòng để tới đúng chỗ cần sửa.' : 'Không còn mục nào cần xử lý.'), l.map(([k, t, d, fn]) => h('button', { className: 'chk ' + k, onclick: fn }, h('span', {}, T[k]), h('div', {}, h('b', {}, t), h('small', {}, d))))]; },
    history() {
      const box = h('div', {}, 'Đang tải'); const restore = id => async () => { try { const r = await api('GET', 'history/' + id); edit(uid(), () => c = r.content); sec = path = null; toast('Đã nạp vào bản nháp. Xem lại rồi bấm Đăng'); } catch (e) { toast(e.message, true); } };
      api('GET', 'history').then(r => box.replaceChildren(...[['live', r.live, 'Đang đăng'], ...r.items.map(t => [t, t, 'Bản cũ'])].map(([id, t, l]) => h('div', { className: 'row' }, h('span', { className: 'nm' }, when(t), h('small', {}, l)), btn('Khôi phục', restore(id)))))).catch(() => { });
      return [h('h2', {}, 'Lịch sử'), h('p', { className: 'lead' }, 'Mỗi lần đăng, bản trước đó được giữ lại, tối đa 30 bản. Khôi phục chỉ thay bản nháp, chưa đổi trang thật.'), box];
    }
  };
  function fixed(k) { const r = SCHEMA.roots[k], off = c[k].on === false; return h('div', { className: 'row fix' + (off ? ' off' : '') }, h('button', { className: 'nm', onclick: () => { select(r.sec, null); PV?.select(r.sec, null, true); } }, r.l, h('small', {}, off ? 'Đang tắt' : 'Vị trí cố định'))); }
  function fold(id, l, make) { const d = h('details', { className: 'fold', open: open.has(id), ontoggle: () => { d.open ? open.add(id) : open.delete(id); } }, h('summary', {}, l), h('div', {}, make())); return d; }
  function pwForm() { const a = h('input', { type: 'password', id: 'pw-old', autocomplete: 'current-password' }), b = h('input', { type: 'password', id: 'pw-new', autocomplete: 'new-password' }); return h('form', { onsubmit: async e => { e.preventDefault(); try { await api('POST', 'password', { old: a.value, password: b.value }); a.value = b.value = ''; toast('Đã đổi mật khẩu'); } catch (x) { toast(x.message, true); } } }, h('div', { className: 'f' }, h('label', { htmlFor: 'pw-old' }, 'Mật khẩu hiện tại'), a), h('div', { className: 'f' }, h('label', { htmlFor: 'pw-new' }, 'Mật khẩu mới (từ 10 ký tự)'), b), h('button', { className: 'b' }, 'Đổi mật khẩu')); }
  let shown = '';
  function panel() { const e = $('.panel'); if (!e) return; const k = view + sec, y = k === shown ? e.scrollTop : 0; shown = k; e.replaceChildren(...[P[view]()].flat(9).filter(Boolean)); e.scrollTop = y; $('#anchors').replaceChildren(...c.sections.filter(s => s.anchor).map(s => h('option', { value: '#' + s.anchor }, s.name))); }
  function rail() { document.querySelectorAll('.rail button').forEach(b => { b.classList.toggle('on', b.dataset.v === view); }); }
  function shell() { rail(); panel(); state(); }

  // ---------- Khung chính ----------
  function fit() { const s = $('.stage'), f = $('iframe', s), w = s.clientWidth, hh = s.clientHeight, W = { desk: Math.max(1280, w), tab: 768, phone: 390 }[device], k = Math.min(1, w / W); Object.assign(f.style, { width: W + 'px', height: hh / k + 'px', transform: `scale(${k})`, left: (w - W * k) / 2 + 'px' }); }
  function build() {
    const dev = [['desk', 'Máy tính'], ['tab', 'Máy tính bảng'], ['phone', 'Điện thoại']].map(([d, l]) => h('button', { className: 'b ico' + (d === device ? ' on' : ''), title: l, ariaLabel: l, html: ico(d), onclick: e => { device = d; dev.forEach(b => b.classList.toggle('on', b === e.currentTarget)); fit(); } }));
    const mode = btn('Xem như khách', () => { editMode = !editMode; mode.lastChild.textContent = editMode ? 'Xem như khách' : 'Quay lại sửa'; mode.classList.toggle('on', !editMode); PV.mode(editMode, c); }, 'hide-m', 'eye');
    const see = btn('Xem', () => { const on = $('#app').classList.toggle('see'); see.textContent = on ? 'Sửa' : 'Xem'; fit(); }, 'tabsm');
    $('#app').replaceChildren(
      h('div', { className: 'top' }, h('b', {}, 'Tết nhẹ việc bếp'), h('span', { className: 'state', role: 'status' }), h('span', { className: 'grow' }), see, h('div', { className: 'seg' }, h('button', { id: 'undo', className: 'b ico', title: 'Hoàn tác (Ctrl/⌘ Z)', ariaLabel: 'Hoàn tác', html: ico('undo'), onclick: () => travel(undo, redo) }), h('button', { id: 'redo', className: 'b ico', title: 'Làm lại (Ctrl/⌘ Shift Z)', ariaLabel: 'Làm lại', html: ico('redo'), onclick: () => travel(redo, undo) })), h('div', { className: 'seg dev' }, dev), mode, h('a', { className: 'b hide-m', href: '/', target: '_blank', html: ico('open') + 'Trang thật' }), h('button', { id: 'pub', className: 'b pri', onclick: publish }, 'Đăng')),
      h('nav', { className: 'rail', ariaLabel: 'Mục quản trị' }, VIEWS.map(([v, i, l]) => h('button', { 'data-v': v, html: ico(i) + l + (v === 'check' ? '<i hidden></i>' : ''), onclick: () => { $('#app').classList.remove('see'); see.textContent = 'Xem'; go(v); PV?.select(null, null); } }))),
      h('div', { className: 'panel' }), h('div', { className: 'stage' }, h('iframe', { src: '/preview', title: 'Xem trước trang' })));
    new ResizeObserver(fit).observe($('.stage')); shell();
  }
  function publish() {
    const l = checks(), e = l.filter(x => x[0] === 'err').length, w = l.filter(x => x[0] === 'warn').length;
    const run = async force => { clearTimeout(timer); if (saving) await saving; $('#pub').disabled = true; const sent = JSON.stringify(c); try { const r = await api('POST', 'publish', { rev, content: c, force: force === true }); rev = r.rev; liveAt = r.liveAt; if (JSON.stringify(c) === sent) { dirty = unsaved = false; clearTimeout(timer); } toast('Đã đăng'); if (view === 'history') panel(); } catch (x) { fail(x, run); } state(); };
    modal('Đăng thay đổi lên trang?', e || w ? `Còn ${[e && e + ' lỗi', w && w + ' mục nên sửa'].filter(Boolean).join(' và ')}. Bạn vẫn có thể đăng.` : 'Khách truy cập sẽ thấy bản mới ngay.', [['Để sau', null], ...(e || w ? [['Xem các mục', () => go('check')]] : []), ['Đăng', () => run(), 'pri']]);
  }
  function key(e) {
    if (!(e.ctrlKey || e.metaKey)) return; const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); save(); }
    if (k === 'z' && !/INPUT|TEXTAREA/.test(e.target.tagName)) { e.preventDefault(); e.shiftKey ? travel(redo, undo) : travel(undo, redo); }
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && $('#modal').firstChild) $('#modal').replaceChildren(); else key(e); });

  // Cầu nối cho khung xem trước
  window.Admin = {
    ready(pv) { PV = pv; PV.mode(editMode, c); if (sec) PV.select(sec, path); }, select, sectionAction, toolButtons, key, value: get, redraw: draw,
    isText: p => ['text', 'area'].includes(fieldOf(p)?.t), isMulti: p => fieldOf(p)?.t === 'area',
    typed(p, v) { edit(p, () => { const [o, k] = walk(p); o[k] = v; }); const i = document.querySelector(`.panel [data-p="${CSS.escape(p)}"]`), t = i && $('input,textarea', i); if (t) { t.value = v; title(t); } },
    openMedia(p) { const f = fieldOf(p); if (f && ['img', 'video'].includes(f.t)) pickMedia(f.t === 'video', u => { edit(uid(), () => { const [o, k] = walk(p); o[k] = u; }); panel(); }); }
  };
  async function load() {
    const d = await api('GET', 'draft'); c = d.content; c.styles ||= {}; rev = d.rev; liveAt = d.liveAt; dirty = d.dirty; unsaved = false; undo = []; redo = [];
    media = await api('GET', 'media').catch(() => []); build();
  }
  api('GET', 'me').then(m => m.ok ? load() : login()).catch(() => { document.body.textContent = 'Không kết nối được server. Hãy mở lại Mo-Admin.command.'; });
})();
