/**
 * Ghi nhận hành vi trên web cho tab "GA4" của admin (tự ghi nhận, không dùng Google).
 *
 * Sự kiện: page_view, user_engagement (thời gian trang ở tiền cảnh, ms), scroll (25/50/75/90%),
 * click, file_download, video_start, video_complete. Gom theo lô và gửi bằng sendBeacon
 * tới POST /analytics/events. Không gửi tên, email hay id tài khoản: chỉ một mã trình duyệt
 * ngẫu nhiên (đếm người dùng) và mã phiên (hết hạn sau 30 phút không hoạt động, như GA4).
 *
 * Không ghi nhận: trang admin, tài khoản admin, và máy dev (localhost) vì backend local
 * dùng chung DB production. Bật ở local bằng VITE_ANALYTICS_DEV=true.
 */
import { getCurrentRoles, isAdmin } from './authRoles.js';
import { cleanLabel, downloadName, newScrollSteps, randomId, resolveSession } from '../utils/analyticsHelpers.js';

const API_BASE_URL = import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:8080/api/v1';
const ENDPOINT = `${API_BASE_URL}/analytics/events`;
const CLIENT_KEY = 'fonlio:analytics_client';
const SESSION_KEY = 'fonlio:analytics_session';
const ADMIN_PREFIX = '/nextplease-admin-portal';
const FLUSH_INTERVAL_MS = 10000;
const MAX_QUEUE = 20;

const state = {
  started: false,
  enabled: false,
  adminUser: false,
  queue: [],
  path: null,
  visibleSince: null,
  engagedMs: 0,
  scrollSent: new Set(),
  videosStarted: new WeakSet(),
};

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function clientId() {
  const s = storage();
  let id = s?.getItem(CLIENT_KEY);
  if (!id) {
    id = randomId();
    s?.setItem(CLIENT_KEY, id);
  }
  return id;
}

function sessionId() {
  const s = storage();
  let stored = null;
  try {
    stored = JSON.parse(s?.getItem(SESSION_KEY) || 'null');
  } catch {
    stored = null;
  }
  const next = resolveSession(stored, Date.now());
  s?.setItem(SESSION_KEY, JSON.stringify(next));
  return next.id;
}

function blocked() {
  return !state.enabled || state.adminUser || window.location.pathname.startsWith(ADMIN_PREFIX);
}

function push(name, extra = {}) {
  if (blocked()) return;
  state.queue.push({ name, path: extra.path || window.location.pathname, value: extra.value, label: extra.label });
  if (state.queue.length >= MAX_QUEUE) flush();
}

export function flush() {
  if (!state.queue.length) return;
  const events = state.queue.splice(0, state.queue.length);
  const body = JSON.stringify({ clientId: clientId(), sessionId: sessionId(), events });
  try {
    const blob = new Blob([body], { type: 'text/plain;charset=UTF-8' });
    if (navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, blob)) return;
  } catch {
    // thử fetch bên dưới
  }
  fetch(ENDPOINT, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain;charset=UTF-8' } })
    .catch(() => {});
}

/** Gọi thủ công cho hành động không phải thẻ <a>/<button>, ví dụ xuất portfolio. */
export function trackEvent(name, label, value) {
  push(name, { label: label ? cleanLabel(label, 120) : undefined, value });
}

function pauseEngagement() {
  if (state.visibleSince != null) {
    state.engagedMs += Date.now() - state.visibleSince;
    state.visibleSince = null;
  }
}

function endEngagement() {
  pauseEngagement();
  const ms = Math.round(state.engagedMs);
  if (state.path && ms >= 1000) push('user_engagement', { path: state.path, value: ms });
  state.engagedMs = 0;
}

/** Gọi mỗi khi đường dẫn đổi (từ AnalyticsTracker). */
export function trackPageView(pathname) {
  if (!state.started) return;
  if (pathname === state.path) return;
  endEngagement();
  state.path = pathname;
  state.scrollSent = new Set();
  state.visibleSince = document.visibilityState === 'visible' ? Date.now() : null;
  refreshAdminFlag();
  push('page_view', { path: pathname });
}

function refreshAdminFlag() {
  getCurrentRoles()
    .then((roles) => { state.adminUser = isAdmin(roles || []); })
    .catch(() => {});
}

function onScroll() {
  const doc = document.documentElement;
  const scrollable = doc.scrollHeight - window.innerHeight;
  if (scrollable <= 0) return;
  const percent = ((window.scrollY + window.innerHeight) / doc.scrollHeight) * 100;
  for (const step of newScrollSteps(percent, state.scrollSent)) {
    state.scrollSent.add(step);
    push('scroll', { value: step });
  }
}

function onClick(e) {
  const el = e.target instanceof Element ? e.target.closest('a, button, [role="button"], [data-track]') : null;
  if (!el || el.closest('[data-track-ignore]')) return;
  if (el.tagName === 'A') {
    const href = el.getAttribute('href') || '';
    const file = downloadName(href, el.getAttribute('download'));
    if (file) {
      push('file_download', { label: cleanLabel(file, 120) });
      return;
    }
    if (href.startsWith('/p/')) {
      push('click', { label: 'Link portfolio công khai' });
      return;
    }
  }
  const label = el.getAttribute('data-track') || el.getAttribute('aria-label') || el.textContent;
  const text = cleanLabel(label);
  if (text) push('click', { label: text });
}

function videoLabel(video) {
  const named = video.getAttribute('data-track') || video.getAttribute('title') || video.getAttribute('aria-label');
  if (named) return cleanLabel(named, 120);
  const src = video.currentSrc || video.getAttribute('src') || '';
  return cleanLabel(downloadName(src) || src.split('/').pop() || 'video', 120);
}

function onPlay(e) {
  const v = e.target;
  if (!(v instanceof HTMLVideoElement) || state.videosStarted.has(v)) return;
  state.videosStarted.add(v);
  push('video_start', { label: videoLabel(v) });
}

function onEnded(e) {
  const v = e.target;
  if (!(v instanceof HTMLVideoElement)) return;
  push('video_complete', { label: videoLabel(v) });
}

function onVisibility() {
  if (document.visibilityState === 'hidden') {
    endEngagement();
    flush();
  } else if (state.visibleSince == null) {
    state.visibleSince = Date.now();
  }
}

/** Khởi động một lần khi app chạy. */
export function initAnalytics() {
  if (state.started || typeof window === 'undefined') return;
  state.started = true;
  const host = window.location.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  state.enabled = !isLocal || import.meta.env?.VITE_ANALYTICS_DEV === 'true';
  if (!state.enabled) return;

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; onScroll(); });
  }, { passive: true });
  document.addEventListener('click', onClick, true);
  document.addEventListener('play', onPlay, true);
  document.addEventListener('ended', onEnded, true);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', () => { endEngagement(); flush(); });
  setInterval(flush, FLUSH_INTERVAL_MS);
}
