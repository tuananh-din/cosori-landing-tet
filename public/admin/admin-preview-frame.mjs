/**
 * Live preview frame: loads preview.html, streams the draft into it (throttled), switches device
 * widths (scaled to fit the stage), toggles click-to-edit and relays preview events to the app.
 */
import { h } from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';

const DEVICES = [
  { id: 'desktop', label: 'Máy tính (1280px)', width: 1280 },
  { id: 'tablet', label: 'Máy tính bảng (768px)', width: 768 },
  { id: 'mobile', label: 'Điện thoại (390px)', width: 390 },
];
const RENDER_DELAY = 80;

/** Content path ("sections.3.data.title") → the data-edit scope/rel used in the preview markup. */
export function editTargetForPath(content, path) {
  const [root, ...rest] = String(path || '').split('.');
  if (root === 'site') return { scope: '@site', rel: rest.join('.') };
  if (root === 'products') return { scope: '@products', rel: rest.join('.') };
  if (root !== 'sections') return null;
  const section = content?.sections?.[Number(rest[0])];
  if (!section) return null;
  return { scope: section.id, rel: rest[1] === 'data' ? rest.slice(2).join('.') : '' };
}

export function createPreviewFrame({ stage, toolbar, store, onSelect, onBlockedLink }) {
  const iframe = h('iframe', { class: 'preview-iframe', title: 'Xem trước landing page', src: 'preview.html' });
  const frame = h('div', { class: 'preview-frame' }, iframe);
  const zoom = h('span', { class: 'preview-zoom', title: 'Tỉ lệ thu nhỏ để vừa khung' });
  // First visit on a phone: a 1280px page shrunk to 25% is unreadable, so start with the mobile size.
  const firstDevice = matchMedia('(max-width: 860px)').matches ? 'mobile' : 'desktop';
  let device = DEVICES.find((d) => d.id === (localStorage.getItem('cms-device') || firstDevice)) || DEVICES[0];
  let selectMode = localStorage.getItem('cms-select-mode') !== 'off';
  let ready = false;
  let timer = null;

  const post = (type, payload = {}) => {
    if (ready) iframe.contentWindow?.postMessage({ type, ...payload }, location.origin);
  };
  const flush = () => {
    timer = null;
    post('cms:render', { content: store.content });
  };
  function render(immediate = false) {
    if (immediate) {
      clearTimeout(timer);
      flush();
    } else if (!timer) {
      timer = setTimeout(flush, RENDER_DELAY);
    }
  }

  function layout() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    const framed = device.id !== 'desktop';
    const gap = framed ? 32 : 0;
    const target = framed ? device.width : Math.max(device.width, Math.floor(width));
    const scale = Math.min(1, (width - gap) / target);
    const boxHeight = height - gap;
    Object.assign(iframe.style, { width: `${target}px`, height: `${boxHeight / scale}px`, transform: scale < 1 ? `scale(${scale})` : '' });
    Object.assign(frame.style, { width: `${target * scale}px`, height: `${boxHeight}px` });
    frame.classList.toggle('is-framed', framed);
    zoom.textContent = scale < 0.995 ? `${Math.round(scale * 100)}%` : '';
  }

  const deviceButtons = DEVICES.map((d) => h('button', {
    type: 'button', class: 'icon-btn', title: d.label, 'aria-label': d.label, 'aria-pressed': String(d === device),
    onClick: () => {
      device = d;
      localStorage.setItem('cms-device', d.id);
      deviceButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(DEVICES[i] === d)));
      layout();
    },
  }, icon(d.id)));

  const selectButton = h('button', {
    type: 'button', class: 'btn btn-small btn-toggle', 'aria-pressed': String(selectMode),
    title: 'Bật: bấm vào chữ/ảnh trên trang để mở ô sửa. Tắt: dùng thử trang như khách (lọc món, mở hộp thoại…).',
    onClick: () => {
      selectMode = !selectMode;
      localStorage.setItem('cms-select-mode', selectMode ? 'on' : 'off');
      selectButton.setAttribute('aria-pressed', String(selectMode));
      post('cms:select-mode', { enabled: selectMode });
    },
  }, icon('pointer'), 'Bấm để sửa');

  const reload = h('button', {
    type: 'button', class: 'icon-btn', title: 'Tải lại khung xem trước', 'aria-label': 'Tải lại khung xem trước',
    onClick: () => {
      ready = false;
      iframe.contentWindow?.location.reload();
    },
  }, icon('refresh'));

  toolbar.replaceChildren(
    h('div', { class: 'device-switch', role: 'group', 'aria-label': 'Kích thước màn hình xem trước' }, deviceButtons),
    zoom,
    h('span', { class: 'toolbar-spacer' }),
    selectButton,
    reload,
  );
  stage.replaceChildren(frame);
  new ResizeObserver(layout).observe(stage);
  layout();

  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin || event.source !== iframe.contentWindow) return;
    const msg = event.data || {};
    if (msg.type === 'cms:preview-ready') {
      ready = true;
      post('cms:select-mode', { enabled: selectMode });
      render(true);
    } else if (msg.type === 'cms:select') {
      onSelect?.({ scope: String(msg.scope || ''), rel: String(msg.rel || '') });
    } else if (msg.type === 'cms:blocked-link') {
      onBlockedLink?.(String(msg.href || ''));
    }
  });
  store.on('content', () => render());

  /** Flush a pending render first, so scroll/highlight target the up-to-date page. */
  const postAfterRender = (type, payload) => {
    if (timer) render(true);
    post(type, payload);
  };

  return {
    render,
    highlightPath(path) {
      const target = editTargetForPath(store.content, path);
      if (target) postAfterRender('cms:highlight', target);
    },
    scrollToSection: (sectionId) => postAfterRender('cms:scroll-to', { sectionId }),
  };
}
