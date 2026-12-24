/** Server-side gates for content: sound structure before it is stored, a page that renders before it goes live. */
import { HttpError } from './http-helpers.mjs';
import { findContentProblem } from '../public/shared/landing-content-rules.mjs';
import { renderLandingDocument } from '../public/shared/landing-page-renderer.mjs';

export function validateContent(content) {
  const problem = findContentProblem(content);
  if (problem) throw new HttpError(422, `Nội dung không hợp lệ: ${problem}`);
  return true;
}

/** Refuse (HTTP 422) content that would lose a visible section, or the whole page, for visitors. */
export function assertRenders(content) {
  try {
    renderLandingDocument(content, { strict: true });
  } catch (err) {
    console.error('[content] Không dựng được trang:', err);
    throw new HttpError(422, err.sectionId
      ? `khối "${err.sectionId}" có dữ liệu hỏng nên không hiển thị được. Hãy sửa hoặc ẩn khối này.`
      : 'trang không hiển thị được với nội dung này. Hãy khôi phục một phiên bản trong tab Lịch sử.');
  }
}
