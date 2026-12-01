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
