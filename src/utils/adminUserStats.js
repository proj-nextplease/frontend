/**
 * Số liệu cho các biểu đồ ở tab "Quản lý người dùng" của admin.
 * Tính hoàn toàn từ danh sách /admin/dashboard/users đã tải, không gọi thêm API.
 * Ngày được quy về giờ Việt Nam (UTC+7).
 */

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** 'YYYY-MM-DD' theo giờ Việt Nam; null nếu không đọc được. */
export function vnDate(value) {
  if (!value) return null;
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return null;
  return new Date(t + VN_OFFSET_MS).toISOString().slice(0, 10);
}

export function isDeleted(u) {
  return (u?.userStatus || '').toUpperCase() === 'DELETED' || Boolean(u?.deletedAt);
}

/** Cửa sổ tính "đang hoạt động": có mở dashboard trong số ngày này, kể cả hôm nay. */
export const ACTIVE_WINDOW_DAYS = 7;

/** Số ngày từ lần hoạt động gần nhất (lastActiveDate 'YYYY-MM-DD') đến hôm nay theo giờ VN; null nếu chưa có. */
export function daysSinceActive(u, now = Date.now()) {
  if (!u?.lastActiveDate) return null;
  const today = vnDate(now);
  if (!today) return null;
  return Math.round((Date.parse(today) - Date.parse(u.lastActiveDate)) / DAY_MS);
}

export function isRecentlyActive(u, now = Date.now()) {
  const d = daysSinceActive(u, now);
  return d !== null && d < ACTIVE_WINDOW_DAYS;
}

/**
 * Nhãn trạng thái trên thẻ/bảng/chi tiết người dùng.
 * Trước đây mọi tài khoản chưa bị khoá đều hiện "Đang hoạt động"; giờ chỉ hiện khi có
 * hoạt động thật trong ACTIVE_WINDOW_DAYS ngày (profiles.last_active_date).
 */
export function userStatusInfo(u, { short = false, now = Date.now() } = {}) {
  const roles = (u?.roles || '').toLowerCase();
  if (roles.includes('employer') || roles.includes('organizer')) {
    const comp = (u?.companyStatus || '').toUpperCase();
    if (comp === 'PENDING') return { text: short ? 'Chờ duyệt' : 'Chờ duyệt đối tác', color: '#f59e0b' };
    if (comp === 'REJECTED') return { text: 'Bị từ chối', color: '#dc2626' };
    if (comp !== 'APPROVED') return { text: short ? 'Chưa đối tác' : 'Chưa đăng ký đối tác', color: '#7a7a7a' };
    return { text: 'Đối tác đã duyệt', color: '#16a34a' };
  }
  const st = (u?.userStatus || '').toUpperCase();
  if (st === 'FROZEN') return { text: 'Tạm khóa', color: '#f59e0b' };
  if (st === 'BANNED') return { text: 'Bị khóa', color: '#dc2626' };
  const days = daysSinceActive(u, now);
  if (days === null) return { text: 'Chưa ghi nhận hoạt động', color: '#7a7a7a' };
  if (days <= 0) return { text: 'Hoạt động hôm nay', color: '#16a34a' };
  if (days < ACTIVE_WINDOW_DAYS) return { text: `Hoạt động ${days} ngày trước`, color: '#16a34a' };
  const [y, m, d] = u.lastActiveDate.split('-');
  return { text: `Hoạt động gần nhất ${d}/${m}/${y}`, color: '#7a7a7a' };
}

/** Một nhóm chính cho mỗi tài khoản, ưu tiên admin > tổ chức > ứng viên. */
export function userGroup(u) {
  const roles = (u?.roles || '').toLowerCase();
  if (roles.includes('admin')) return 'ADMIN';
  if (roles.includes('employer') || roles.includes('organizer') || Number(u?.companyCount) > 0) {
    return (u?.companyType || '').toUpperCase() === 'CLUB' ? 'CLUB' : 'BUSINESS';
  }
  if (roles.includes('candidate')) return 'CANDIDATE';
  return 'OTHER';
}

/** Số đăng ký mới mỗi ngày trong `days` ngày gần nhất, kể cả hôm nay. */
export function dailySignups(users, days, now = Date.now()) {
  const counts = new Map();
  for (const u of users) {
    const d = vnDate(u.createdAt);
    if (d) counts.set(d, (counts.get(d) || 0) + 1);
  }
  const out = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = vnDate(now - i * DAY_MS);
    out.push({ date: d, count: counts.get(d) || 0 });
  }
  return out;
}

/** Ngày mặc định bắt đầu biểu đồ đăng ký: 01/10 của năm hiện tại (trước tháng 10 thì lấy năm trước). */
export function defaultSignupFrom(now = Date.now()) {
  const [y, m] = vnDate(now).split('-').map(Number);
  return `${m >= 10 ? y : y - 1}-10-01`;
}

/**
 * Số đăng ký mỗi ngày từ `from` tới `to` (chuỗi 'YYYY-MM-DD', tính cả hai đầu).
 * Ngày đảo ngược thì tự đổi chỗ; khoảng quá dài bị cắt còn 731 ngày gần `to` nhất.
 */
export function signupsInRange(users, from, to) {
  let a = Date.parse(`${from}T00:00:00Z`);
  let b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return [];
  if (a > b) [a, b] = [b, a];
  a = Math.max(a, b - 730 * DAY_MS);
  const counts = new Map();
  for (const u of users) {
    const d = vnDate(u.createdAt);
    if (d) counts.set(d, (counts.get(d) || 0) + 1);
  }
  const out = [];
  for (let t = a; t <= b; t += DAY_MS) {
    const d = new Date(t).toISOString().slice(0, 10);
    out.push({ date: d, count: counts.get(d) || 0 });
  }
  return out;
}

/** Số đăng ký mỗi tháng trong `months` tháng gần nhất: [{ month: 'YYYY-MM', count }]. */
export function monthlySignups(users, months, now = Date.now()) {
  const counts = new Map();
  for (const u of users) {
    const d = vnDate(u.createdAt);
    if (d) counts.set(d.slice(0, 7), (counts.get(d.slice(0, 7)) || 0) + 1);
  }
  const [y, m] = vnDate(now).split('-').map(Number);
  const out = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const idx = y * 12 + (m - 1) - i;
    const key = `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
    out.push({ month: key, count: counts.get(key) || 0 });
  }
  return out;
}

/** Đếm theo một khoá bất kỳ, lớn trước: [{ key, count }]. */
export function countBy(users, keyFn) {
  const counts = new Map();
  for (const u of users) {
    const k = keyFn(u);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || String(a.key).localeCompare(String(b.key)));
}

/* ---- Lịch sử chỉ số (GET /admin/dashboard/metrics-history) ---- */

export const HISTORY_METRICS = [
  { key: 'onboarded', label: 'Hoàn tất hồ sơ', unit: 'ứng viên đã hoàn tất hồ sơ', color: '#0066cc' },
  { key: 'exported', label: 'Xuất portfolio', unit: 'ứng viên đã xuất portfolio', color: '#5e5ce6' },
  { key: 'active7d', label: `Hoạt động ${ACTIVE_WINDOW_DAYS} ngày`, unit: `ứng viên hoạt động trong ${ACTIVE_WINDOW_DAYS} ngày`, color: '#16a34a' },
  { key: 'candidates', label: 'Ứng viên', unit: 'ứng viên', color: '#475569' },
];

/** Các dòng trong khoảng [from, to] ('YYYY-MM-DD'), cũ đến mới. */
export function historyInRange(rows, from, to) {
  return (rows || []).filter((r) => (!from || r.date >= from) && (!to || r.date <= to));
}

/** Điểm cho biểu đồ: bỏ ngày chưa có số của chỉ số này (null), không vẽ thành 0. */
export function historyPoints(rows, key) {
  return rows.filter((r) => r[key] !== null && r[key] !== undefined).map((r) => ({ date: r.date, count: r[key] }));
}

/** Ngày đầu tiên có số chụp thật (không phải ước tính); null nếu chưa có. */
export function firstCapturedDate(rows) {
  const r = (rows || []).find((x) => !x.isEstimate);
  return r ? r.date : null;
}

/** Chênh lệch với ngày liền trước trong danh sách; null nếu một trong hai không có số. */
export function historyDelta(rows, index, key) {
  if (index <= 0) return null;
  const cur = rows[index][key];
  const prev = rows[index - 1][key];
  if (cur === null || cur === undefined || prev === null || prev === undefined) return null;
  return cur - prev;
}

/** CSV (có BOM để Excel đọc đúng tiếng Việt). */
export function historyCsv(rows) {
  const head = ['Ngày', 'Ứng viên', 'Hoàn tất hồ sơ', 'Đã xuất portfolio', `Hoạt động ${ACTIVE_WINDOW_DAYS} ngày`, 'Loại số liệu'];
  const cell = (v) => (v === null || v === undefined ? '' : String(v));
  const lines = rows.map((r) => [r.date, cell(r.candidates), cell(r.onboarded), cell(r.exported), cell(r.active7d),
    r.isEstimate ? 'Ước tính' : 'Chụp hằng ngày'].join(','));
  return '\uFEFF' + [head.join(','), ...lines].join('\r\n');
}
