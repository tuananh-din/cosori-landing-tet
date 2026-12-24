// Khung xem trước: vẽ bản nháp, bắt thao tác bấm chọn và sửa chữ ngay trên trang.
window.PREVIEW = true;
(function () {
  const $ = id => document.getElementById(id), A = () => parent.Admin;
  let editing = true, sec = null, path = null, live = null;
  const find = p => [...document.querySelectorAll('[data-f]')].find(e => e.dataset.f === p);
  const findSec = s => [...document.querySelectorAll('[data-s]')].find(e => e.dataset.s === s);

  const PV = window.PV = {
    render(c) {
      if (live) return;
      const g = document.querySelector('.tabs .on')?.dataset.g || '';
      const f = Render.fontLink(c); if ($('fonts').innerHTML !== f && PV.f !== f) { PV.f = f; $('fonts').innerHTML = f; }
      $('dyn').textContent = Render.css(c); $('root').innerHTML = Render.body(c, editing);
      window.Site.init(true);
      if (g) [...document.querySelectorAll('.tabs button')].find(b => b.dataset.g === g)?.click();
      PV.mark();
    },
    css(c) { $('dyn').textContent = Render.css(c); place(); },
    mode(on, c) { finish(); editing = on; document.body.classList.toggle('editing', on); PV.render(c); },
    select(s, p, scroll) {
      sec = s; path = p; PV.mark();
      const e = (p && find(p)) || (s && findSec(s));
      if (scroll && e) { const r = e.getBoundingClientRect(); if (r.top < 70 || r.bottom > innerHeight) window.scrollTo({ top: scrollY + r.top - (p ? innerHeight / 3 : 80), behavior: 'smooth' }); }
    },
    mark() {
      document.querySelectorAll('.pv-sec,.pv-sel').forEach(e => e.classList.remove('pv-sec', 'pv-sel'));
      if (editing && sec) findSec(sec)?.classList.add('pv-sec');
      if (editing && path) find(path)?.classList.add('pv-sel');
      place();
    }
  };
  function place() {
    const t = $('tools'), e = sec && sec[0] !== '@' && findSec(sec);
    t.hidden = !editing || !e; if (t.hidden) return;
    const r = e.getBoundingClientRect(); t.style.top = r.top + scrollY + 10 + 'px'; t.style.right = '10px';
    if (t.dataset.k !== sec + e.hasAttribute('data-hidden')) { t.dataset.k = sec + e.hasAttribute('data-hidden'); t.innerHTML = A().toolButtons(sec); }
  }
  addEventListener('resize', place); addEventListener('load', place, true);

  function start(e, p) {
    if (live === e || !A().isText(p) || e.closest('button,summary')) return;
    finish(); const raw = A().value(p) || '';
    if (/\n|\*\*|\]\(/.test(raw) || !e.textContent) e.textContent = raw;
    live = e; e.contentEditable = 'plaintext-only'; e.focus();
  }
  function finish() { if (!live) return; const e = live; live = null; e.removeAttribute('contenteditable'); e.blur(); A().redraw(); }
  document.addEventListener('input', e => { if (e.target === live) A().typed(live.dataset.f, live.innerText.replace(/\n$/, '')); });
  document.addEventListener('focusout', e => { if (e.target === live) setTimeout(finish); });
  document.addEventListener('keydown', e => {
    if (live && (e.key === 'Escape' || (e.key === 'Enter' && !A().isMulti(live.dataset.f)))) { e.preventDefault(); finish(); return; }
    if (!live) A().key(e);
  });
  window.addEventListener('click', e => {
    if (!editing) { if (e.target.closest('a[href^="http"]')) { /* mở tab mới như trang thật */ } return; }
    if (!e.isTrusted) return; // lần bấm do code tạo ra (giữ bộ lọc)
    if (live && live.contains(e.target)) { e.preventDefault(); return; }
    const tool = e.target.closest('#tools button');
    e.preventDefault(); e.stopImmediatePropagation();
    if (tool) return A().sectionAction(sec, tool.dataset.t);
    const tab = e.target.closest('.tabs button'); if (tab) tab.click();
    const f = e.target.closest('[data-f]'), s = e.target.closest('[data-s]'); if (!s) return;
    const p = f && s.contains(f) ? f.dataset.f : null;
    sec = s.dataset.s; path = p; A().select(sec, p, true); PV.mark();
    if (p) { const n = find(p); if (n) start(n, p); }
  }, true);
  window.addEventListener('dblclick', e => { const f = editing && e.target.closest('[data-f]'); if (f) A().openMedia(f.dataset.f); }, true);
  document.body.classList.add('editing');
  addEventListener('load', () => A().ready(PV));
})();
