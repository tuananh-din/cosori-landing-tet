// Hành vi của trang công khai. Dùng ủy quyền sự kiện nên khung xem trước có thể vẽ lại mà không cần gắn lại nút.
(function () {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const track = (event, data = {}) => (window.dataLayer = window.dataLayer || []).push({ event, ...data });
  let stop = [], stopped = calm;

  function show(id) {
    const t = $$('template[data-dlg]').find(t => t.dataset.dlg === id), d = $('dialog');
    if (!t || !d) return;
    $$('.film').forEach(f => f.pause());
    $('.inside', d).replaceChildren(t.content.cloneNode(true));
    if (!d.open) d.showModal();
    d.scrollTop = 0;
    const v = $('video', d);
    if (v) { v.muted = true; v.play().catch(() => { }); track('video_play_sec03', { video: v.dataset.name }); }
  }
  function filter(sec, g, p) {
    let n = 0;
    $$('.food article', sec).forEach(a => { const ok = (!g || a.dataset.g === g) && (!p || a.dataset.p === p); a.hidden = !ok; n += ok; });
    $$('.tabs button', sec).forEach(b => { const on = b.dataset.g === g; b.classList.toggle('on', on); b.ariaPressed = on; });
    $('.device', sec).value = p; $('.count', sec).textContent = n + ' món'; $('.none', sec).hidden = n > 0;
  }
  const current = sec => $('.tabs .on', sec)?.dataset.g || '';
  function controls(f) {
    const r = f.parentNode, p = $('[data-act=play]', r);
    p.textContent = f.paused ? '▶' : 'Ⅱ'; p.ariaLabel = f.paused ? 'Phát video' : 'Tạm dừng';
    $('[data-act=mute]', r).textContent = f.muted ? 'Bật tiếng' : 'Tắt tiếng';
  }

  const acts = {
    menu: () => $('nav').classList.toggle('open'),
    close: () => $('dialog').close(),
    dlg: b => show(b.dataset.id),
    group: b => { const s = b.closest('section'); filter(s, b.dataset.g, $('.device', s).value); },
    reset: b => filter(b.closest('section'), '', ''),
    recipes: b => { $('dialog').close(); const s = $('.recipes'); if (s) filter(s, b.dataset.g, ''); },
    play: b => { const f = $('.film', b.closest('.cinema')); stopped = !f.paused; stopped ? f.pause() : f.play().catch(() => { }); },
    mute: b => { const f = $('.film', b.closest('.cinema')); f.muted = !f.muted; controls(f); },
    story: b => {
      const s = b.closest('section');
      $$('.stories button', s).forEach(x => x.ariaPressed = x === b);
      $$('.pov', s).forEach(x => x.hidden = x.dataset.pov !== b.dataset.id);
      show('story-' + b.dataset.id);
    }
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act]?.(b);
    if (e.target.closest('nav a')) $('nav').classList.remove('open');
    const a = e.target.closest('a,button'); if (!a) return;
    const sec = a.closest('[data-s]')?.dataset.s || 'dialog';
    if (/(^|\.)shopee\.vn$/.test(a.hostname || '')) track('outbound_click', { link_url: a.href, placement: sec });
    else if (a.closest('.hero')) track('hero_cta_click', { target: a.hash });
    else if (a.closest('.products')) track('compare_cta_click', { target: a.href || a.dataset.id });
  });
  document.addEventListener('change', e => { if (e.target.matches('.device')) { const s = e.target.closest('section'); filter(s, current(s), e.target.value); } });

  function init(still) {
    stop.forEach(f => f()); stop = [];
    $('dialog').addEventListener('close', () => $('dialog .inside').replaceChildren());
    $$('.film').forEach(f => {
      f.muted = true; let first = true;
      f.onplay = () => { controls(f); if (first) { first = false; track('video_play_sec03', { video: 'Tổng hợp' }); } };
      f.onpause = () => controls(f);
      if (still) return;
      const o = new IntersectionObserver(([e]) => { e.intersectionRatio >= .25 && !stopped && !$('dialog').open ? f.play().catch(() => { }) : f.pause(); }, { threshold: [0, .25] });
      o.observe(f); stop.push(() => o.disconnect());
    });
    if (!still) {
      const o = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); o.unobserve(e.target); } }));
      $$('.intro h2,.values').forEach(x => o.observe(x)); stop.push(() => o.disconnect());
    }
    $$('.countdown').forEach(c => {
      const v0 = c.dataset.end, end = Date.parse(v0.length === 16 ? v0 + ':00+07:00' : v0); // giờ Việt Nam
      if (isNaN(end)) return;
      const tick = () => {
        let s = Math.max(0, Math.floor((end - Date.now()) / 1e3));
        if (!s && !still) { c.hidden = true; return; }
        const v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
        $$('.clock b', c).forEach((b, i) => b.textContent = String(v[i]).padStart(2, '0'));
      };
      tick(); const t = setInterval(tick, 1000); stop.push(() => clearInterval(t));
    });
    if (!still && !calm && matchMedia('(hover:hover) and (pointer:fine)').matches) $$('.magnet').forEach(m => {
      m.onpointermove = e => { const r = m.getBoundingClientRect(); m.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .05}px,${(e.clientY - r.top - r.height / 2) * .12}px)`; };
      m.onpointerleave = () => m.style.transform = '';
    });
  }
  window.Site = { init };
  if (!window.PREVIEW) init();
})();
