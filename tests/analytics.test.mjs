// Hàm thuần của bộ ghi nhận hành vi (tab GA4 của admin).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSession, newScrollSteps, downloadName, cleanLabel, SESSION_TIMEOUT_MS } from '../src/utils/analyticsHelpers.js';

test('Phiên: giữ nguyên trong 30 phút, quá 30 phút không hoạt động thì tạo phiên mới', () => {
  const now = 1_000_000_000;
  const kept = resolveSession({ id: 'phien-cu-123', last: now - 60_000 }, now);
  assert.equal(kept.id, 'phien-cu-123');
  assert.equal(kept.last, now);
  const renewed = resolveSession({ id: 'phien-cu-123', last: now - SESSION_TIMEOUT_MS }, now);
  assert.notEqual(renewed.id, 'phien-cu-123');
  assert.ok(resolveSession(null, now).id.length >= 8);
});

test('Cuộn trang: chỉ trả mốc mới đạt và chưa gửi', () => {
  assert.deepEqual(newScrollSteps(10, new Set()), []);
  assert.deepEqual(newScrollSteps(80, new Set([25])), [50, 75]);
  assert.deepEqual(newScrollSteps(100, new Set([25, 50, 75, 90])), []);
});

test('Tải file: nhận theo thuộc tính download hoặc đuôi file', () => {
  assert.equal(downloadName('/x', 'ho-so.pdf'), 'ho-so.pdf');
  assert.equal(downloadName('https://cdn.example/files/Ho%20so.pdf?v=2'), 'Ho so.pdf');
  assert.equal(downloadName('/jobs/abc'), null);
  assert.equal(downloadName(''), null);
});

test('Nhãn: gộp khoảng trắng và cắt ngắn', () => {
  assert.equal(cleanLabel('  Đăng \n  ký  '), 'Đăng ký');
  assert.equal(cleanLabel('a'.repeat(80)).length, 60);
});
