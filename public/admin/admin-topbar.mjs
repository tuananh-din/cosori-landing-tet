/**
 * Top bar: save status, undo/redo, view the live page, save draft, publish (after the pre-publish
 * checklist) and logout. Also owns keyboard shortcuts, conflict resolution and the leave guard.
 */
import { cancelDialogs, h, iconButton, modal, toast } from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';
import { confirmPublish } from './admin-publish-checklist.mjs';

function clock(iso) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' }).format(date);
}

function statusInfo(s) {
  if (s.replacing) return ['pending', 'Đang đổi sang phiên bản khác…'];
  switch (s.status) {
    case 'dirty': return ['pending', 'Có thay đổi chưa lưu…'];
    case 'saving': return ['pending', 'Đang lưu nháp…'];
    case 'publishing': return ['pending', 'Đang xuất bản…'];
    case 'published': return ['ok', `Đã xuất bản lúc ${clock(s.published?.publishedAt)}`];
    case 'error': return ['error', 'Chưa lưu được'];
    case 'conflict': return ['error', 'Xung đột phiên bản'];
    default: return s.hasUnpublished
      ? ['draft', `Đã lưu nháp ${clock(s.updatedAt)} · chưa xuất bản`]
      : ['ok', 'Trùng với trang đang hiển thị'];
  }
}

export function createTopbar(root, { store, onNavigate, onLogout }) {
  const statusText = h('span', { class: 'status-text' });
  const statusAction = h('button', { type: 'button', class: 'status-action', hidden: true });
  const status = h('div', { class: 'status-pill', role: 'status' }, h('span', { class: 'status-dot', 'aria-hidden': 'true' }), statusText, statusAction);
  const undo = iconButton('undo', 'Hoàn tác (⌘/Ctrl + Z)', () => store.undo(), { variant: 'dark' });
  const redo = iconButton('redo', 'Làm lại (⌘/Ctrl + Shift + Z)', () => store.redo(), { variant: 'dark' });
  const save = h('button', { type: 'button', class: 'btn btn-dark hide-phone', title: 'Lưu nháp (⌘/Ctrl + S)', onClick: () => saveNow() }, 'Lưu nháp');
  const publish = h('button', { type: 'button', class: 'btn btn-primary', onClick: () => publishNow() }, 'Xuất bản');
  const previewLabel = h('span', { text: 'Xem trước' });
  const previewToggle = h('button', {
    type: 'button', class: 'btn btn-dark only-narrow', 'aria-pressed': 'false', onClick: () => setPreviewVisible(!document.body.classList.contains('show-preview')),
  }, icon('eye'), previewLabel);
  let conflictOpen = false;
  let lastError = '';
  let lastStatus = '';

  function setPreviewVisible(on) {
    document.body.classList.toggle('show-preview', on);
    previewToggle.setAttribute('aria-pressed', String(on));
    previewLabel.textContent = on ? 'Chỉnh sửa' : 'Xem trước';
  }

  async function saveNow() {
    if (store.state.status === 'conflict') return resolveConflict(); // nothing is saved before that choice
    try {
      await store.save();
      if (!store.state.dirty) toast('Đã lưu bản nháp.', 'success', { timeout: 2500 });
    } catch (err) {
      if (![401, 409].includes(err.status)) toast(`Chưa lưu được: ${err.message}`, 'error');
    }
  }

  const publishDone = () => toast('Đã xuất bản! Trang công khai đã được cập nhật.', 'success', {
    timeout: 8000, action: { label: 'Xem trang', onClick: () => window.open('/', '_blank', 'noopener') },
  });
  let publishError = null; // message about the last attempt, closed by the next one
  let publishUnclear = false; // the answer to the last publish got lost
  /** The next save also tells whether the text on the screen is live, so the owner need not guess. */
  function clearUpLostPublish({ status: now, hasUnpublished }) {
    if (!publishUnclear || now !== 'saved') return;
    publishUnclear = false;
    publishError?.dismiss();
    if (!hasUnpublished) publishDone();
    else publishError = toast('Trang công khai đang khác với nội dung bạn thấy ở đây. Muốn đưa nội dung này lên thì bấm Xuất bản lần nữa.', 'error', { timeout: 0 });
  }
  async function publishNow() {
    const choice = await confirmPublish(store.content);
    if (choice !== 'publish') {
      if (choice) onNavigate(choice);
      return;
    }
    publishError?.dismiss();
    publishUnclear = false;
    try {
      await store.publish();
      publishDone();
    } catch (err) {
      // The first two have no timeout: they must still be there once the login or the network is back.
      if (err.status === 401) publishError = toast('Chưa xuất bản: phiên đăng nhập đã hết hạn. Đăng nhập lại rồi bấm Xuất bản lần nữa.', 'error', { timeout: 0 });
      else if (!err.status) {
        publishUnclear = true;
        publishError = toast('Mất kết nối khi đang xuất bản nên chưa rõ trang đã được cập nhật chưa. Đừng đóng trang: có mạng lại sẽ tự kiểm tra và báo cho bạn.', 'error', { timeout: 0 });
      }
      else if (err.status !== 409) publishError = toast(`Chưa xuất bản được: ${err.message}`, 'error', { timeout: 9000 });
    }
  }

  async function resolveConflict() {
    if (conflictOpen || store.state.replacing) return;
    conflictOpen = true;
    cancelDialogs(); // "publish this?" or "which image?" was about the version on the screen, which may be replaced now
    const choice = await modal({
      title: 'Bản nháp vừa được sửa ở nơi khác',
      body: h('div', {},
        h('p', { text: 'Có thể trang quản trị đang mở ở một tab hoặc máy khác. Bạn muốn giữ bản nào?' }),
        h('ul', { class: 'plain-list' },
          h('li', {}, h('strong', { text: 'Giữ bản của tôi: ' }), 'ghi đè bản nháp trên máy chủ bằng nội dung bạn đang thấy.'),
          h('li', {}, h('strong', { text: 'Tải bản mới nhất: ' }), 'bỏ các thay đổi chưa lưu ở tab này.'))),
      buttons: [{ label: 'Tải bản mới nhất', value: 'reload' }, { label: 'Giữ bản của tôi', value: 'keep', variant: 'primary' }],
    });
    conflictOpen = false;
    try {
      if (choice === 'reload') {
        await store.reload();
        toast('Đã tải bản nháp mới nhất.', 'success');
      } else if (choice === 'keep') {
        await store.forceOverwrite();
        toast('Đã lưu bản của bạn lên máy chủ.', 'success');
      }
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function update() {
    const s = store.state;
    const [tone, text] = statusInfo(s);
    status.dataset.tone = tone;
    statusText.textContent = text;
    status.title = s.error || '';
    const action = s.replacing ? '' : s.status === 'error' ? 'Thử lại' : s.status === 'conflict' ? 'Xử lý' : '';
    statusAction.hidden = !action;
    statusAction.textContent = action;
    undo.disabled = !store.canUndo();
    redo.disabled = !store.canRedo();
    const busy = s.publishing || s.replacing;
    save.disabled = busy || ['saving', 'conflict'].includes(s.status) || !s.dirty;
    const nothingNew = !s.dirty && !s.hasUnpublished;
    publish.disabled = busy || s.status === 'conflict' || nothingNew;
    publish.textContent = s.publishing ? 'Đang xuất bản…' : nothingNew ? 'Đã xuất bản' : 'Xuất bản';
    document.title = `${s.dirty ? '• ' : ''}Quản trị landing page · COSORI`;
    // One message per problem, not one per automatic retry: it may come again only after something was saved.
    if (s.status === 'error' && s.error && s.error !== lastError) toast(`Chưa lưu được bản nháp: ${s.error}`, 'error', { timeout: 8000 });
    if (s.status === 'error') lastError = s.error;
    else if (s.status === 'saved' || s.status === 'published') lastError = '';
    // Open the conflict dialog once when it happens; afterwards the "Xử lý" button reopens it.
    if (s.status === 'conflict' && lastStatus !== 'conflict') resolveConflict();
    lastStatus = s.status;
    clearUpLostPublish(s);
  }

  statusAction.addEventListener('click', saveNow);
  store.on('status', update);
  store.on('content', update);

  document.addEventListener('keydown', (event) => {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
    const key = event.key.toLowerCase();
    if (key === 's') {
      event.preventDefault();
      saveNow();
      return;
    }
    const typing = event.target.matches?.('textarea, input:not([type]), input[type=text], input[type=number], input[type=password]');
    if (typing || document.querySelector('dialog[open]')) return;
    if (key === 'z' || key === 'y') {
      event.preventDefault();
      if (key === 'y' || event.shiftKey) store.redo();
      else store.undo();
    }
  });
  window.addEventListener('beforeunload', (event) => {
    if (!store.state.dirty && !store.state.publishing) return;
    event.preventDefault();
    event.returnValue = '';
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && store.state.dirty) store.save().catch(() => {});
  });

  root.replaceChildren(
    h('div', { class: 'brand' }, h('span', { class: 'brand-mark', text: 'COSORI' }), h('span', { class: 'brand-name', text: 'Landing Tết' })),
    status,
    h('span', { class: 'toolbar-spacer' }),
    h('div', { class: 'topbar-group' }, undo, redo),
    h('a', { class: 'btn btn-dark hide-narrow', href: '/', target: '_blank', rel: 'noopener', title: 'Mở trang công khai (bản đã xuất bản) ở tab mới' }, icon('external'), 'Xem trang'),
    previewToggle,
    save,
    publish,
    iconButton('logout', 'Đăng xuất', async () => {
      if (store.state.dirty) await store.save().catch(() => {});
      await onLogout();
    }, { variant: 'dark' }),
  );
  update();
  return { update, setPreviewVisible };
}
