/**
 * Admin entry point: session check → load the draft → wire the store, top bar, left rail, panels
 * and the live preview. Panels re-render only on structural changes (add/move/delete, undo…);
 * plain field edits just refresh the preview, so typing never loses focus.
 */
import { api } from './admin-api-client.mjs';
import { createContentStore } from './admin-content-store.mjs';
import { h, toast } from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';
import { focusFieldByPath } from './admin-form-registry.mjs';
import './admin-form-fields.mjs';
import './admin-form-media-field.mjs';
import './admin-form-list-field.mjs';
import { joinPath } from './admin-object-paths.mjs';
import { renderMediaView } from './admin-media-library.mjs';
import { openMediaPicker } from './admin-media-picker-dialog.mjs';
import { onNewLiveVersion, renderHistoryView } from './admin-panel-history.mjs';
import { renderProductsView, renderSettingsView } from './admin-panel-products-and-settings.mjs';
import { renderSectionEditor, renderSectionsList } from './admin-panel-sections.mjs';
import { createPreviewFrame } from './admin-preview-frame.mjs';
import { SECTION_TYPES } from './admin-schema-sections-index.mjs';
import { createTopbar } from './admin-topbar.mjs';
import { showLoginScreen } from './admin-login-screen.mjs';

const VIEWS = {
  sections: { label: 'Khối trang', icon: 'layers', render: renderSectionsList },
  products: { label: 'Sản phẩm', icon: 'box', render: renderProductsView },
  media: { label: 'Media', icon: 'image', render: renderMediaView },
  settings: { label: 'Cài đặt', icon: 'settings', render: renderSettingsView },
  history: { label: 'Lịch sử', icon: 'history', render: renderHistoryView },
};

const store = createContentStore(api);
const panel = document.getElementById('panel');
let view = { name: 'sections', sectionId: null };
let preview = null;
let topbar = null;
let started = false;

/** Shared context handed to every panel and field renderer. */
const ctx = {
  store,
  api,
  navigate,
  getView: () => view,
  focusPath: (path) => focusFieldByPath(panel, path),
  openMediaPicker: (opts) => openMediaPicker(ctx, opts),
  anchorExists: (id) => id === 'top' || store.content.sections.some((s) => s.id === id && SECTION_TYPES[s.type]?.anchor),
  refreshPanel: () => renderPanel({ keepScroll: true }),
};

function viewFromHash() {
  const [name, sectionId] = location.hash.slice(1).split('/'); // view names and ids are plain slugs
  if (name === 'section' && store.content.sections.some((s) => s.id === sectionId)) return { name, sectionId };
  return { name: Object.keys(VIEWS).includes(name) ? name : 'sections', sectionId: null };
}

function renderPanel({ keepScroll = false } = {}) {
  const top = keepScroll ? panel.scrollTop : 0;
  let node = view.name === 'section' ? renderSectionEditor(ctx, view.sectionId) : VIEWS[view.name].render(ctx);
  if (!node) {
    view = { name: 'sections', sectionId: null };
    node = renderSectionsList(ctx);
  }
  panel.replaceChildren(node);
  panel.scrollTop = top;
  const active = view.name === 'section' ? 'sections' : view.name;
  document.querySelectorAll('.rail-btn').forEach((button) => {
    if (button.dataset.view === active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  history.replaceState(null, '', `#${view.name}${view.sectionId ? `/${encodeURIComponent(view.sectionId)}` : ''}`);
}

function navigate(name, sectionId = null, { scrollPreview = true } = {}) {
  view = { name, sectionId };
  renderPanel();
  if (name === 'section' && scrollPreview) preview?.scrollToSection(sectionId);
}

/** Click-to-edit: open the panel that owns the clicked element and focus its field. */
function selectFromPreview({ scope, rel }) {
  let target;
  if (scope === '@site') target = { name: 'settings', sectionId: null, path: joinPath('site', rel) };
  else if (scope === '@products') target = { name: 'products', sectionId: null, path: joinPath('products', rel) };
  else {
    const index = store.content.sections.findIndex((s) => s.id === scope);
    if (index < 0) return;
    target = { name: 'section', sectionId: scope, path: rel ? `sections.${index}.data.${rel}` : '' };
  }
  topbar.setPreviewVisible(false); // phones: show the panel first, a hidden field cannot take focus
  if (view.name !== target.name || view.sectionId !== target.sectionId) navigate(target.name, target.sectionId, { scrollPreview: false });
  if (!target.path || !focusFieldByPath(panel, target.path)) panel.scrollTop = 0;
}

function blockedLink(href) {
  const external = /^https?:\/\//i.test(href);
  toast(`Khung xem trước không mở liên kết: ${href}`, 'info', external
    ? { action: { label: 'Mở ở tab mới', onClick: () => window.open(href, '_blank', 'noopener,noreferrer') } }
    : {});
}

/** Suggestions for link fields (<datalist>): every section anchor on the page. */
function updateAnchorList() {
  const ids = store.content.sections.filter((s) => SECTION_TYPES[s.type]?.anchor).map((s) => s.id);
  document.getElementById('cms-anchor-list').replaceChildren(...['top', ...ids].map((id) => h('option', { value: `#${id}` })));
}

function buildRail() {
  document.getElementById('rail').replaceChildren(...Object.entries(VIEWS).map(([name, v]) => h('button', {
    type: 'button', class: 'rail-btn', dataset: { view: name }, onClick: () => navigate(name),
  }, icon(v.icon), h('span', { text: v.label }))));
}

async function logout() {
  await api.logout().catch(() => {});
  location.reload();
}

function start(server) {
  store.load(server);
  buildRail();
  topbar = createTopbar(document.getElementById('topbar'), { store, onNavigate: (name) => navigate(name), onLogout: logout });
  preview = createPreviewFrame({
    stage: document.getElementById('preview-stage'),
    toolbar: document.getElementById('preview-toolbar'),
    store,
    onSelect: selectFromPreview,
    onBlockedLink: blockedLink,
  });
  const rerender = () => {
    renderPanel({ keepScroll: true });
    updateAnchorList();
  };
  store.on('structure', rerender);
  store.on('replace', rerender);
  onNewLiveVersion(store, () => { if (view.name === 'history') renderPanel({ keepScroll: true }); });
  panel.addEventListener('focusin', (event) => {
    const holder = event.target.closest('[data-path], [data-item-path]');
    const path = holder?.dataset.path || holder?.dataset.itemPath;
    if (path) preview.highlightPath(path);
  });
  view = viewFromHash();
  renderPanel();
  updateAnchorList();
  document.getElementById('boot')?.remove();
  document.getElementById('app').hidden = false;
  started = true;
}

/** Load the editor state, asking for the password again whenever the session is missing. */
async function loadEditorState() {
  for (;;) {
    try {
      return await api.getContent();
    } catch (err) {
      if (err.status !== 401) throw err;
      await showLoginScreen({ api });
    }
  }
}

async function boot() {
  try {
    const session = await api.session();
    if (!session.authenticated) await showLoginScreen({ api });
    start(await loadEditorState());
  } catch (err) {
    console.error('[admin]', err);
    const screen = document.getElementById('boot') || document.body.appendChild(h('div', { id: 'boot', class: 'boot-screen' }));
    screen.replaceChildren(
      h('p', { text: `Không tải được trang quản trị: ${err.message}` }),
      h('button', { type: 'button', class: 'btn btn-primary', onClick: () => location.reload() }, 'Thử lại'),
    );
  }
}

// Session expired mid-edit: ask for the password again, then save what is pending.
window.addEventListener('cms:unauthorized', async () => {
  await showLoginScreen({ api, expired: started });
  if (started && store.state.dirty) store.save().catch(() => {});
});

// A typed or bookmarked #hash (e.g. /admin/#settings) opens that panel.
window.addEventListener('hashchange', () => {
  if (!started) return;
  const { name, sectionId } = viewFromHash();
  navigate(name, sectionId);
});

// Close the "…" menus of section rows when clicking elsewhere or pressing Escape.
document.addEventListener('click', (event) => {
  document.querySelectorAll('details.row-menu[open]').forEach((menu) => { if (!menu.contains(event.target)) menu.open = false; });
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') document.querySelectorAll('details.row-menu[open]').forEach((menu) => { menu.open = false; });
});

boot();
