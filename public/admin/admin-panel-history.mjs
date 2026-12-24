/** "Lịch sử" panel: published versions (restore into the draft) and discarding unpublished edits. */
import { confirmDialog, formatDateTime, h, panelHeader, toast, undoToast } from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';

/** Without an answer the text on the screen is kept and saved again (see replaceDraft in admin-draft-sync.mjs). */
const failure = (problem, err) => (err.status
  ? `${problem}: ${err.message}`
  : `${problem} vì mất kết nối. Đừng đóng trang: nội dung đang mở vẫn được giữ và sẽ tự lưu lại. Có mạng rồi hãy bấm lại.`);

async function restore(ctx, revision) {
  const ok = await confirmDialog({
    title: 'Khôi phục phiên bản này?',
    message: `Nội dung xuất bản lúc ${formatDateTime(revision.publishedAt)} sẽ được đưa vào bản nháp. Trang công khai chỉ đổi khi bạn bấm Xuất bản.`,
    confirmLabel: 'Đưa vào bản nháp',
  });
  if (!ok) return;
  try {
    await ctx.store.restore(revision.id);
    undoToast(ctx.store, 'Đã khôi phục vào bản nháp. Kiểm tra xem trước rồi bấm Xuất bản.', 'success');
  } catch (err) {
    toast(failure('Không khôi phục được', err), 'error', { timeout: 9000 });
  }
}

async function discard(ctx) {
  const ok = await confirmDialog({
    title: 'Bỏ mọi thay đổi chưa xuất bản?',
    message: 'Bản nháp sẽ quay về đúng nội dung đang hiển thị trên trang công khai. Bạn vẫn có thể hoàn tác ngay sau đó.',
    confirmLabel: 'Bỏ thay đổi',
    danger: true,
  });
  if (!ok) return;
  try {
    await ctx.store.discard();
    undoToast(ctx.store, 'Bản nháp đã quay về bản đang xuất bản.', 'success');
  } catch (err) {
    toast(failure('Không thực hiện được', err), 'error', { timeout: 9000 });
  }
}

function revisionRow(ctx, revision) {
  return h('li', { class: 'history-row' },
    h('div', {},
      h('strong', { text: formatDateTime(revision.publishedAt) }),
      revision.live ? h('span', { class: 'badge', text: 'Đang hiển thị' }) : null),
    h('button', { type: 'button', class: 'btn btn-small', onClick: () => restore(ctx, revision) }, icon('refresh'), 'Khôi phục'));
}

/** Calls `refresh` when another version went live, also if only a later save tells about it (publish without an answer). */
export function onNewLiveVersion(store, refresh) {
  let { rev } = store.state.published;
  store.on('status', ({ published }) => {
    if (published.rev === rev) return;
    rev = published.rev;
    refresh();
  });
}

export function renderHistoryView(ctx) {
  const { state } = ctx.store;
  const list = h('ul', { class: 'history-list' }, h('li', { class: 'muted', text: 'Đang tải lịch sử…' }));
  ctx.api.listRevisions()
    .then(({ revisions }) => list.replaceChildren(...(revisions.length
      ? revisions.map((r) => revisionRow(ctx, r))
      : [h('li', { class: 'muted', text: 'Chưa có phiên bản nào.' })])))
    .catch((err) => list.replaceChildren(h('li', { class: 'notice notice-error', text: err.message })));

  const pending = state.hasUnpublished || state.dirty;
  const live = state.published?.publishedAt ? `xuất bản lúc ${formatDateTime(state.published.publishedAt)}` : 'chưa xuất bản';
  return h('div', { class: 'panel-view' },
    panelHeader('Lịch sử xuất bản', 'Mỗi lần bấm Xuất bản sẽ lưu một phiên bản (giữ 30 bản gần nhất) để bạn quay lại khi cần.'),
    h('div', { class: 'history-status' },
      h('p', {}, 'Trang công khai: ', h('strong', { text: live })),
      pending
        ? h('div', { class: 'notice notice-warning' },
          h('p', { text: 'Bản nháp đang có thay đổi chưa xuất bản.' }),
          h('button', { type: 'button', class: 'btn btn-small btn-danger-outline', onClick: () => discard(ctx) }, 'Bỏ thay đổi chưa xuất bản'))
        : h('p', { class: 'muted', text: 'Bản nháp đang trùng với bản xuất bản.' })),
    list);
}
