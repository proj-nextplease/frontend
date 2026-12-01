// Số liệu biểu đồ ở tab Quản lý người dùng.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vnDate, userGroup, dailySignups, monthlySignups, countBy } from '../src/utils/adminUserStats.js';

const NOW = Date.parse('2026-12-01T05:00:00Z'); // 12:00 giờ VN

test('Ngày tính theo giờ Việt Nam', () => {
  assert.equal(vnDate('2026-11-30T18:30:00Z'), '2026-12-01');
  assert.equal(vnDate(null), null);
  assert.equal(vnDate('khong-phai-ngay'), null);
});

test('Nhóm tài khoản: admin > tổ chức (CLB/SME) > ứng viên', () => {
  assert.equal(userGroup({ roles: 'admin, candidate' }), 'ADMIN');
  assert.equal(userGroup({ roles: 'organizer', companyType: 'CLUB' }), 'CLUB');
  assert.equal(userGroup({ roles: 'employer_free', companyType: 'SME' }), 'BUSINESS');
  assert.equal(userGroup({ roles: 'candidate' }), 'CANDIDATE');
  assert.equal(userGroup({ roles: 'none' }), 'OTHER');
});

test('Đăng ký theo ngày và theo tháng có đủ các mốc, kể cả mốc bằng 0', () => {
  const users = [{ createdAt: '2026-12-01T01:00:00Z' }, { createdAt: '2026-11-30T20:00:00Z' }, { createdAt: '2026-10-05T01:00:00Z' }];
  const daily = dailySignups(users, 3, NOW);
  assert.deepEqual(daily.map((d) => d.date), ['2026-11-29', '2026-11-30', '2026-12-01']);
  assert.deepEqual(daily.map((d) => d.count), [0, 0, 2]);
  const monthly = monthlySignups(users, 3, NOW);
  assert.deepEqual(monthly, [{ month: '2026-10', count: 1 }, { month: '2026-11', count: 0 }, { month: '2026-12', count: 2 }]);
});

test('Đếm theo khoá, lớn trước', () => {
  assert.deepEqual(countBy([{ a: 'x' }, { a: 'y' }, { a: 'y' }], (u) => u.a), [{ key: 'y', count: 2 }, { key: 'x', count: 1 }]);
});
