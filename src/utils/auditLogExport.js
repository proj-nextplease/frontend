/**
 * Chuẩn bị dữ liệu "Ghi nhận hệ thống" để xuất Excel.
 *
 *   Tổng quan        - số liệu theo nhóm, loại hoạt động, người dùng, ngày + 4 biểu đồ
 *   Theo người dùng  - mỗi người một dòng: tổng, đăng nhập, hồ sơ/portfolio, lần đầu/cuối
 *   Ứng viên / Đối tác / Admin / Hệ thống
 *                    - gom theo từng người (hàng đậm), bấm dấu +/- bên trái để mở/thu gọn
 */
import { describeAuditLog } from './auditLogText.js';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const EXPORT_RANGES = [
  { key: '7', label: '7 ngày gần nhất', days: 7 },
  { key: '30', label: '30 ngày gần nhất', days: 30 },
  { key: '90', label: '90 ngày gần nhất', days: 90 },
  { key: 'ALL', label: 'Toàn bộ đang tải', days: null },
];

/* Cùng màu nhấn với từng nhóm trên tab Ghi nhận hệ thống. */
export const GROUPS = [
  { key: 'CANDIDATE', label: 'Ứng viên', color: '#16a34a' },
  { key: 'PARTNER', label: 'Đối tác', color: '#ff7a1a' },
  { key: 'ADMIN', label: 'Admin', color: '#dc2626' },
  { key: 'SYSTEM', label: 'Hệ thống', color: '#6b7280' },
];
const CHART_COLOR = '#0d9488';
const CHART_DATA_SHEET = 'so_lieu_bieu_do';

/** 'YYYY-MM-DD HH:mm:ss' giờ Việt Nam: đọc dễ và sắp xếp đúng trong Excel. */
export function vnDateTime(value) {
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return '';
  return new Date(t + VN_OFFSET_MS).toISOString().slice(0, 19).replace('T', ' ');
}

/** Cùng cách chia nhóm với các thẻ lọc trên trang. */
export function actorGroupKey(log) {
  const roles = (log?.actorRoles || '').toLowerCase();
  if (roles.includes('admin')) return 'ADMIN';
  if (roles.includes('employer') || roles.includes('organizer')) return 'PARTNER';
  if (roles.includes('candidate')) return 'CANDIDATE';
  return 'SYSTEM';
}

export function actorGroupLabel(log) {
  return GROUPS.find((g) => g.key === actorGroupKey(log)).label;
}

export function filterByRange(logs, days, now = Date.now()) {
  if (!days) return logs;
  const from = now - days * DAY_MS;
  return logs.filter((l) => {
    const t = new Date(l.createdAt).getTime();
    return !Number.isNaN(t) && t >= from;
  });
}

function actionKind(action) {
  if (action === 'user.logged_in' || action === 'user.logged_out') return 'login';
  if (/^(profile|portfolio)\./.test(action || '')) return 'profile';
  return 'other';
}

/** Gom log theo người: [{ key, name, email, group, logs (mới nhất trước) }]. */
export function groupByActor(logs) {
  const map = new Map();
  for (const log of logs) {
    const key = log.actorEmail || 'system';
    if (!map.has(key)) {
      map.set(key, {
        key,
        name: log.actorName || (log.actorEmail ? log.actorEmail.split('@')[0] : 'Hệ thống'),
        email: log.actorEmail || '',
        group: actorGroupKey(log),
        logs: [],
      });
    }
    map.get(key).logs.push(log);
  }
  const byTimeDesc = (a, b) => new Date(b.createdAt) - new Date(a.createdAt);
  return [...map.values()].map((a) => ({ ...a, logs: a.logs.slice().sort(byTimeDesc) }));
}

const header = (labels) => labels.map((v) => ({ v, s: 'header' }));

function overviewSheet(logs, actors, meta) {
  const rows = [];
  const charts = [];
  const push = (r) => { rows.push(r); return rows.length; }; // trả về số hàng (tính từ 1)

  push([{ v: 'Nhật ký hoạt động fonlio', s: 'title' }]);
  push([{ v: `Xuất lúc ${vnDateTime(meta.now)} · Nhóm: ${meta.scopeLabel} · Thời gian: ${meta.rangeLabel}`
    + ` · ${logs.length} hoạt động của ${actors.length} người`, s: 'muted' }]);
  push([]);

  // 1) Theo nhóm
  push(header(['Nhóm', 'Số người', 'Số hoạt động']));
  const groups = GROUPS.map((g) => ({
    ...g,
    people: actors.filter((a) => a.group === g.key).length,
    count: actors.filter((a) => a.group === g.key).reduce((n, a) => n + a.logs.length, 0),
  })).filter((g) => g.count > 0);
  groups.forEach((g) => push([g.label, g.people, g.count]));
  push([]);

  // 2) Theo loại hoạt động
  push(header(['Loại hoạt động', 'Số lần', 'Số người']));
  const kinds = new Map();
  for (const log of logs) {
    const title = describeAuditLog({ action: log.action }).title;
    const k = kinds.get(title) || { count: 0, people: new Set() };
    k.count += 1;
    k.people.add(log.actorEmail || 'system');
    kinds.set(title, k);
  }
  const kindRows = [...kinds.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0]))
    .map(([title, k]) => [title, k.count, k.people.size]);
  kindRows.forEach((r) => push(r));
  push([]);

  // 3) Top 10 người dùng
  push(header(['Người dùng hoạt động nhiều nhất', 'Số hoạt động', 'Nhóm']));
  const top = actors.slice().sort((a, b) => b.logs.length - a.logs.length || a.name.localeCompare(b.name)).slice(0, 10);
  top.forEach((a) => push([a.name, a.logs.length, GROUPS.find((g) => g.key === a.group).label]));
  push([]);

  // 4) Theo ngày (giờ VN), điền đủ các ngày trống
  push(header(['Ngày', 'Số hoạt động']));
  const perDay = new Map();
  for (const log of logs) {
    const d = vnDateTime(log.createdAt).slice(0, 10);
    if (d) perDay.set(d, (perDay.get(d) || 0) + 1);
  }
  const days = [...perDay.keys()].sort();
  const dayRows = [];
  if (days.length) {
    for (let t = Date.parse(`${days[0]}T00:00:00Z`); t <= Date.parse(`${days[days.length - 1]}T00:00:00Z`); t += DAY_MS) {
      const d = new Date(t).toISOString().slice(0, 10);
      dayRows.push([d, perDay.get(d) || 0]);
    }
  }
  dayRows.forEach((r) => push(r));

  // Biểu đồ đặt bên phải các bảng (từ cột E). Số liệu biểu đồ lấy từ sheet ẩn
  // CHART_DATA_SHEET (tên không dấu) vì Apple Numbers không đọc được vùng dữ liệu
  // trỏ tới sheet "Tổng quan". Các bảng bên trái vẫn là số liệu cho người xem.
  const series = [];
  const addSeries = (cats, vals) => {
    const col = series.length * 2;
    series.push({ col, cats, vals });
    return {
      catRange: [col, 2, cats.length + 1], valRange: [col + 1, 2, cats.length + 1],
      categories: cats, values: vals, sheet: CHART_DATA_SHEET,
    };
  };
  let at = 2;
  if (groups.length) {
    charts.push({
      type: 'pie', title: 'Hoạt động theo nhóm', colors: groups.map((g) => g.color),
      ...addSeries(groups.map((g) => g.label), groups.map((g) => g.count)),
      anchor: [4, at, 11, at + 15],
    });
    at += 17;
  }
  if (kindRows.length) {
    const top10 = kindRows.slice(0, 10);
    const h = Math.max(14, top10.length * 2 + 4);
    charts.push({
      type: 'bar', title: 'Loại hoạt động nhiều nhất', color: CHART_COLOR,
      ...addSeries(top10.map((r) => r[0]), top10.map((r) => r[1])),
      anchor: [4, at, 13, at + h],
    });
    at += h + 2;
  }
  if (top.length) {
    const h = Math.max(14, top.length * 2 + 4);
    charts.push({
      type: 'bar', title: 'Người dùng hoạt động nhiều nhất', color: CHART_COLOR,
      ...addSeries(top.map((a) => a.name), top.map((a) => a.logs.length)),
      anchor: [4, at, 13, at + h],
    });
    at += h + 2;
  }
  if (dayRows.length) {
    charts.push({
      type: 'column', title: 'Số hoạt động theo ngày', color: CHART_COLOR,
      ...addSeries(dayRows.map((r) => r[0]), dayRows.map((r) => r[1])),
      anchor: [4, at, 16, at + 18],
    });
  }

  // Sheet số liệu: mỗi biểu đồ 2 cột (nhãn, giá trị), hàng 1 là tiêu đề
  const data = [];
  const height = series.length ? Math.max(...series.map((x) => x.cats.length)) + 1 : 0;
  for (let r = 0; r < height; r += 1) {
    const row = new Array(series.length * 2).fill(null);
    for (const x of series) {
      row[x.col] = r === 0 ? 'label' : (x.cats[r - 1] ?? null);
      row[x.col + 1] = r === 0 ? 'value' : (x.vals[r - 1] ?? null);
    }
    data.push(row);
  }

  return {
    overview: {
      name: 'Tổng quan',
      columns: [{ width: 46 }, { width: 13 }, { width: 13 }, { width: 3 }],
      rows,
      charts,
    },
    chartData: {
      name: CHART_DATA_SHEET,
      columns: series.flatMap(() => [{ width: 30 }, { width: 10 }]),
      rows: data,
      hidden: true,
    },
  };
}

function byActorSheet(actors) {
  const order = (g) => GROUPS.findIndex((x) => x.key === g);
  const sorted = actors.slice().sort((a, b) => order(a.group) - order(b.group) || b.logs.length - a.logs.length || a.name.localeCompare(b.name));
  const rows = [header(['Nhóm', 'Người dùng', 'Email', 'Tổng hoạt động', 'Đăng nhập / đăng xuất', 'Hồ sơ & portfolio', 'Hoạt động khác', 'Lần đầu', 'Lần cuối'])];
  for (const a of sorted) {
    const count = (kind) => a.logs.filter((l) => actionKind(l.action) === kind).length;
    rows.push([
      GROUPS.find((g) => g.key === a.group).label, a.name, a.email, a.logs.length,
      count('login'), count('profile'), count('other'),
      vnDateTime(a.logs[a.logs.length - 1].createdAt), vnDateTime(a.logs[0].createdAt),
    ]);
  }
  return {
    name: 'Theo người dùng',
    columns: [{ width: 11 }, { width: 26 }, { width: 30 }, { width: 14 }, { width: 20 }, { width: 17 }, { width: 15 }, { width: 20 }, { width: 20 }],
    rows,
    freezeRows: 1,
    autoFilter: `A1:I${rows.length}`,
  };
}

function groupSheet(group, actors) {
  const rows = [header(['Người dùng', 'Email', 'Thời gian (giờ VN)', 'Hoạt động', 'Chi tiết', 'Mã hành động'])];
  const list = actors.filter((a) => a.group === group.key)
    .sort((a, b) => a.name.localeCompare(b.name, 'vi') || a.email.localeCompare(b.email));
  for (const a of list) {
    const latest = describeAuditLog(a.logs[0]).title;
    rows.push([
      { v: a.name, s: 'group' }, { v: a.email, s: 'group' }, { v: `${a.logs.length} hoạt động`, s: 'group' },
      { v: `Gần nhất: ${latest}`, s: 'group' }, { v: '', s: 'group' }, { v: '', s: 'group' },
    ]);
    for (const log of a.logs) {
      const d = describeAuditLog(log);
      rows.push({
        outline: 1,
        cells: ['', '', vnDateTime(log.createdAt), d.title, d.details.map((x) => `${x.label}: ${x.value}`).join('; '), log.action || ''],
      });
    }
  }
  return {
    name: group.label,
    columns: [{ width: 24 }, { width: 28 }, { width: 20 }, { width: 46 }, { width: 38 }, { width: 24 }],
    rows,
    freezeRows: 1,
    outline: true,
  };
}

/**
 * @param {object[]} logs các dòng audit đã lọc
 * @param {{ scopeLabel?: string, rangeLabel?: string, now?: number }} meta
 */
export function buildAuditSheets(logs, meta = {}) {
  const info = { scopeLabel: 'Tất cả', rangeLabel: 'Toàn bộ', now: Date.now(), ...meta };
  const actors = groupByActor(logs);
  const { overview, chartData } = overviewSheet(logs, actors, info);
  const sheets = [overview, byActorSheet(actors)];
  for (const g of GROUPS) {
    if (actors.some((a) => a.group === g.key)) sheets.push(groupSheet(g, actors));
  }
  // Sheet ẩn chứa số liệu cho biểu đồ, đặt cuối cùng
  if (chartData.rows.length) sheets.push(chartData);
  return sheets;
}

const SCOPE_SLUG = { ALL: 'tat-ca', ADMIN: 'admin', PARTNER: 'doi-tac', CANDIDATE: 'ung-vien', SYSTEM: 'he-thong' };

export function exportFileName(scopeKey, now = Date.now()) {
  const day = vnDateTime(now).slice(0, 10).replace(/-/g, '');
  return `fonlio-nhat-ky-${SCOPE_SLUG[scopeKey] || 'tat-ca'}-${day}.xlsx`;
}
