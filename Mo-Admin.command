#!/bin/bash
# Bấm đúp để mở trang quản trị. Giữ cửa sổ này mở khi đang dùng; nhấn Ctrl+C để tắt.
cd "$(dirname "$0")" || exit 1
export NVM_DIR="$HOME/.nvm"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
if ! command -v node >/dev/null; then echo "Máy chưa có Node.js. Cài bản 22 trở lên tại https://nodejs.org rồi mở lại file này."; read -r; exit 1; fi

# Lấy địa chỉ từ chính cài đặt của máy chủ, để khi đổi PORT trong .env file này vẫn mở đúng.
# Không dùng "localhost": tên đó có thể dẫn sang một chương trình khác cũng đang dùng cổng này.
site=$(node --input-type=module -e "import { config } from './server/config.mjs'; console.log('http://' + (config.host === '0.0.0.0' ? '127.0.0.1' : config.host) + ':' + config.port)")
running() { [ "$(curl -s --noproxy '*' -m 2 "$site/healthz")" = '{"ok":true}' ]; }

if running; then open "$site/admin/"; exit 0; fi # đang chạy sẵn ở cửa sổ khác: chỉ mở lại trình duyệt

(for _ in {1..20}; do sleep 0.5; if running; then open "$site/admin/"; break; fi; done) &
node server.mjs || {
  if running; then echo "Không sao: đó chính là trang quản trị, đang chạy ở một cửa sổ khác. Bạn không cần làm gì thêm."; fi
  read -r -p "Nhấn Enter để đóng."
}
