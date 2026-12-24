/**
 * Password login screen. Also shown as an overlay when the session expires mid-edit: the editor
 * state stays in memory, so nothing typed is lost. Concurrent callers share one prompt.
 */
import { h } from './admin-dom-helpers.mjs';
import { icon } from './admin-icons.mjs';

let pending = null;

export function showLoginScreen({ api, expired = false }) {
  if (pending) return pending;
  pending = new Promise((resolve) => {
    const root = document.getElementById('login');
    const input = h('input', { id: 'login-password', type: 'password', autocomplete: 'current-password', required: true });
    const reveal = h('button', {
      type: 'button', class: 'icon-btn', 'aria-label': 'Hiện mật khẩu', title: 'Hiện/ẩn mật khẩu',
      onClick: () => {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        reveal.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
        reveal.replaceChildren(icon(show ? 'eyeOff' : 'eye'));
        input.focus();
      },
    }, icon('eye'));
    const error = h('p', { class: 'login-error', role: 'alert', hidden: true });
    const submit = h('button', { type: 'submit', class: 'btn btn-primary btn-block' }, 'Đăng nhập');

    const form = h('form', {
      class: 'login-card',
      onSubmit: async (event) => {
        event.preventDefault();
        submit.disabled = true;
        error.hidden = true;
        try {
          await api.login(input.value);
          root.hidden = true;
          root.replaceChildren();
          pending = null;
          resolve();
        } catch (err) {
          error.textContent = err.status === 401 ? 'Mật khẩu chưa đúng. Vui lòng thử lại.' : err.message;
          error.hidden = false;
          input.select();
        } finally {
          submit.disabled = false;
        }
      },
    },
    h('div', { class: 'login-brand' }, h('span', { class: 'brand-mark', text: 'COSORI' }), h('span', { text: 'Quản trị landing page' })),
    h('h1', { text: expired ? 'Phiên đăng nhập đã hết hạn' : 'Đăng nhập' }),
    expired ? h('p', { class: 'notice notice-warning', text: 'Đăng nhập lại để tiếp tục. Những gì bạn đang sửa vẫn được giữ nguyên.' }) : null,
    h('label', { class: 'field-label', for: 'login-password' }, 'Mật khẩu quản trị'),
    h('div', { class: 'password-row' }, input, reveal),
    error,
    submit,
    h('p', { class: 'field-help', text: 'Mật khẩu được đặt trong biến ADMIN_PASSWORD của file .env trên máy chủ.' }));

    root.replaceChildren(form);
    root.hidden = false;
    document.getElementById('boot')?.remove();
    input.focus();
  });
  return pending;
}
