/** Hàm thuần cho bộ ghi nhận hành vi (src/lib/analytics.js), tách riêng để test bằng Node. */

export const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
export const SCROLL_STEPS = [25, 50, 75, 90];
const FILE_EXT = /\.(pdf|docx?|xlsx?|pptx?|csv|zip|rar|png|jpe?g|webp|mp4|mov)$/i;

export function randomId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Phiên mới khi chưa có hoặc đã quá 30 phút không hoạt động. */
export function resolveSession(stored, now) {
  if (stored && stored.id && typeof stored.last === 'number' && now - stored.last < SESSION_TIMEOUT_MS) {
    return { id: stored.id, last: now };
  }
  return { id: randomId(), last: now };
}

/** Các mốc cuộn mới đạt được, chưa gửi trong lượt xem trang này. */
export function newScrollSteps(percent, alreadySent) {
  return SCROLL_STEPS.filter((s) => percent >= s && !alreadySent.has(s));
}

/** Tên file từ thuộc tính download hoặc đường dẫn; null nếu không phải tải file. */
export function downloadName(href, downloadAttr) {
  if (downloadAttr) return downloadAttr;
  if (!href) return null;
  let path = href;
  try {
    path = new URL(href, 'https://fonlio.online').pathname;
  } catch {
    // giữ nguyên
  }
  if (!FILE_EXT.test(path)) return null;
  const last = path.split('/').filter(Boolean).pop() || path;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
}

export function cleanLabel(text, max = 60) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}
