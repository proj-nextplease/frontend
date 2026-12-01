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
