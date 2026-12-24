/**
 * "Khối trang" panel: section list (drag to reorder, show/hide, add/duplicate/delete custom
 * blocks, rename anchors) and the per-section editor generated from the section schemas.
 */
import {
  confirmDialog, h, iconButton, panelHeader, promptDialog, toast, undoToast, uniqueSlug,
} from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';
import { renderFields } from './admin-form-registry.mjs';
import { collectStrings, rewriteStrings } from './admin-object-paths.mjs';
import { makeSortable } from './admin-sortable.mjs';
import { SECTION_TYPES, sectionTitle } from './admin-schema-sections-index.mjs';

const SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
const typeOf = (section) => SECTION_TYPES[section.type] || { label: section.type, icon: 'layers', fields: [] };
const isPinned = (section) => Boolean(typeOf(section).pinned);
const takenIds = (content) => new Set(['top', ...content.sections.map((s) => s.id)]);
const linksTo = (content, id) => collectStrings(content).filter((v) => v === `#${id}`).length;

function toggleVisibility(ctx, id) {
  const index = ctx.store.content.sections.findIndex((s) => s.id === id);
  if (index >= 0) ctx.store.set(`sections.${index}.enabled`, ctx.store.content.sections[index].enabled === false, { structural: true });
}

/** Reorder the movable sections only; header stays first and footer last. */
function moveSection(ctx, from, to) {
  ctx.store.mutate((content) => {
    const movable = content.sections.filter((s) => !isPinned(s));
    movable.splice(to, 0, movable.splice(from, 1)[0]);
    const top = content.sections.filter((s) => typeOf(s).pinned === 'top');
    const bottom = content.sections.filter((s) => typeOf(s).pinned === 'bottom');
    content.sections = [...top, ...movable, ...bottom];
  }, { path: 'sections' });
}

async function renameAnchor(ctx, section) {
  const old = section.id;
  const taken = takenIds(ctx.store.content);
  taken.delete(old);
  const next = await promptDialog({
    title: 'Đổi id (anchor) của khối',
    label: 'Id dùng cho liên kết dạng #id',
    value: old,
    hint: 'Chỉ dùng chữ thường không dấu, số và dấu gạch ngang. Mọi liên kết đang trỏ tới id cũ sẽ tự cập nhật.',
    validate: (v) => (!SLUG.test(v) ? 'Id chưa hợp lệ (ví dụ: uu-dai-tet).' : taken.has(v) ? 'Id này đã được dùng.' : ''),
  });
  if (!next || next === old) return;
  const view = ctx.getView();
  const editorOpen = view.name === 'section' && view.sectionId === old;
  ctx.store.mutate((content) => {
    content.sections.find((s) => s.id === old).id = next;
    rewriteStrings(content, (v) => (v === `#${old}` ? `#${next}` : v));
  }, { path: 'sections' });
  if (editorOpen) ctx.navigate('section', next, { scrollPreview: false });
  toast(`Đã đổi #${old} thành #${next}.`, 'success');
}

function addBlock(ctx) {
  const id = uniqueSlug('khoi-noi-dung', takenIds(ctx.store.content));
  ctx.store.mutate((content) => {
    const footerIndex = content.sections.findIndex((s) => typeOf(s).pinned === 'bottom');
    const block = { id, type: 'block', enabled: true, data: SECTION_TYPES.block.newData() };
    content.sections.splice(footerIndex < 0 ? content.sections.length : footerIndex, 0, block);
  }, { path: 'sections' });
  ctx.navigate('section', id);
  toast('Đã thêm khối mới phía trên chân trang. Kéo trong danh sách để đổi vị trí.', 'success');
}

function duplicateBlock(ctx, section) {
  const id = uniqueSlug(`${section.id}-ban-sao`, takenIds(ctx.store.content));
  ctx.store.mutate((content) => {
    const index = content.sections.findIndex((s) => s.id === section.id);
    content.sections.splice(index + 1, 0, { ...structuredClone(content.sections[index]), id });
  }, { path: 'sections' });
  toast(`Đã nhân bản thành khối #${id}.`, 'success');
}

async function deleteBlock(ctx, section) {
  const links = linksTo(ctx.store.content, section.id);
  const ok = await confirmDialog({
    title: `Xóa khối "${sectionTitle(section)}"?`,
    message: `${links ? `Có ${links} liên kết đang trỏ tới #${section.id} sẽ không còn tác dụng. ` : ''}Bạn có thể hoàn tác ngay sau khi xóa.`,
    confirmLabel: 'Xóa khối',
    danger: true,
  });
  if (!ok) return;
  ctx.store.mutate((content) => { content.sections = content.sections.filter((s) => s.id !== section.id); }, { path: 'sections' });
  ctx.navigate('sections');
  undoToast(ctx.store, 'Đã xóa khối.');
}

function rowMenu(ctx, section, index, count) {
  const type = typeOf(section);
  const item = (label, iconName, run, danger = false) => h('button', {
    type: 'button',
    class: danger ? 'menu-item danger' : 'menu-item',
    onClick: (event) => { event.currentTarget.closest('details').open = false; run(); },
  }, icon(iconName), label);
  const items = [
    !type.pinned && index > 0 ? item('Chuyển lên', 'up', () => moveSection(ctx, index, index - 1)) : null,
    !type.pinned && index < count - 1 ? item('Chuyển xuống', 'down', () => moveSection(ctx, index, index + 1)) : null,
    type.anchor ? item('Đổi id (anchor)', 'hash', () => renameAnchor(ctx, section)) : null,
    type.custom ? item('Nhân bản khối', 'copy', () => duplicateBlock(ctx, section)) : null,
    type.custom ? item('Xóa khối', 'trash', () => deleteBlock(ctx, section), true) : null,
  ].filter(Boolean);
  if (!items.length) return null;
  return h('details', { class: 'row-menu' }, h('summary', { title: 'Tùy chọn khác', 'aria-label': 'Tùy chọn khác' }, icon('more')), h('div', { class: 'menu-pop' }, items));
}

function sectionRow(ctx, section, { index = 0, count = 1, movable = false } = {}) {
  const type = typeOf(section);
  const hidden = section.enabled === false;
  const classes = ['section-row', movable ? 'sortable-item' : 'is-pinned', hidden ? 'is-hidden' : ''].filter(Boolean).join(' ');
  return h('div', { class: classes, 'data-section-id': section.id },
    movable
      ? h('span', { class: 'drag-handle', title: 'Kéo để đổi thứ tự' }, icon('drag'))
      : h('span', { class: 'pin-slot', title: type.pinned === 'top' ? 'Luôn ở đầu trang' : 'Luôn ở cuối trang' }, icon('pin')),
    h('button', { type: 'button', class: 'section-open', onClick: () => ctx.navigate('section', section.id) },
      h('span', { class: 'section-name', text: sectionTitle(section) }),
      h('span', { class: 'section-meta', text: `${type.label}${type.anchor ? ` · #${section.id}` : ''}${hidden ? ' · đang ẩn' : ''}` })),
    iconButton(hidden ? 'eyeOff' : 'eye', hidden ? 'Hiện khối trên trang' : 'Ẩn khối khỏi trang', () => toggleVisibility(ctx, section.id), { variant: hidden ? 'muted' : '' }),
    rowMenu(ctx, section, index, count));
}

export function renderSectionsList(ctx) {
  const { sections } = ctx.store.content;
  const movable = sections.filter((s) => !isPinned(s));
  const list = h('div', { class: 'section-list' }, movable.map((s, i) => sectionRow(ctx, s, { index: i, count: movable.length, movable: true })));
  makeSortable(list, { onMove: (from, to) => moveSection(ctx, from, to) });
  return h('div', { class: 'panel-view' },
    panelHeader('Khối trang', 'Bấm vào khối để sửa, hoặc bấm thẳng vào chữ/ảnh trong khung xem trước. Kéo ⋮⋮ để đổi thứ tự, bấm con mắt để ẩn/hiện.'),
    sections.filter((s) => typeOf(s).pinned === 'top').map((s) => sectionRow(ctx, s)),
    list,
    sections.filter((s) => typeOf(s).pinned === 'bottom').map((s) => sectionRow(ctx, s)),
    h('button', { type: 'button', class: 'btn btn-add-block', onClick: () => addBlock(ctx) }, icon('plus'), 'Thêm khối nội dung'));
}

export function renderSectionEditor(ctx, sectionId) {
  const index = ctx.store.content.sections.findIndex((s) => s.id === sectionId);
  const section = ctx.store.content.sections[index];
  if (!section || !SECTION_TYPES[section.type]) return null;
  const type = typeOf(section);
  const hidden = section.enabled === false;
  const heading = h('h2', { text: sectionTitle(section) });
  const fields = h('div', { class: 'fields' }, renderFields(type.fields, `sections.${index}.data`, ctx));
  // Typing does not redraw the panel, so the heading follows the title field on its own.
  fields.addEventListener('input', () => { heading.textContent = sectionTitle(ctx.store.content.sections[index]); });
  return h('div', { class: 'panel-view' },
    h('button', { type: 'button', class: 'crumb', onClick: () => ctx.navigate('sections') }, icon('back'), 'Khối trang'),
    h('div', { class: 'editor-title' },
      h('div', {},
        heading,
        h('p', { class: 'panel-desc' }, type.label, type.anchor
          ? h('button', { type: 'button', class: 'link-btn', title: 'Đổi id (anchor)', onClick: () => renameAnchor(ctx, section) }, ` · #${section.id}`)
          : null)),
      h('label', { class: 'toggle-row compact', title: 'Ẩn/hiện khối trên trang' },
        h('input', { type: 'checkbox', class: 'switch', checked: !hidden, onChange: () => toggleVisibility(ctx, section.id) }),
        h('span', { text: hidden ? 'Đang ẩn' : 'Đang hiện' }))),
    hidden ? h('p', { class: 'notice notice-warning', text: 'Khối này đang ẩn: khách truy cập sẽ không thấy (menu cũng tự bỏ liên kết tới khối).' }) : null,
    fields);
}
