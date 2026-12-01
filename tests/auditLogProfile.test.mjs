import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAuditLog } from '../src/utils/auditLogText.js';

test('nhật ký hồ sơ: các hành động mới có câu tiếng Việt', () => {
  assert.equal(describeAuditLog({ action: 'profile.created' }).title, 'Tạo hồ sơ cá nhân');
  assert.equal(
    describeAuditLog({ action: 'profile.skills_updated', metadata: { added: ['Figma', 'Canva'], removed: ['Word'], total: 4 } }).title,
    'Cập nhật năng lực: thêm “Figma”, “Canva”; bỏ “Word”',
  );
  assert.equal(
    describeAuditLog({ action: 'profile.skills_updated', metadata: { added: ['A', 'B', 'C', 'D', 'E'] } }).title,
    'Cập nhật năng lực: thêm “A”, “B”, “C” và 2 mục khác',
  );
  assert.equal(
    describeAuditLog({ action: 'profile.experience_added', metadata: '{"title":"Trưởng ban","organization":"CLB F-Code"}' }).title,
    'Thêm dự án / kinh nghiệm “Trưởng ban · CLB F-Code”',
  );
  assert.equal(describeAuditLog({ action: 'profile.completed' }).title, 'Hoàn thiện portfolio');
  const pub = describeAuditLog({ action: 'portfolio.published', metadata: { first_export: true, fee_np: 0, public_url: '/p/phat' } });
  assert.equal(pub.title, 'Xuất bản portfolio lần đầu');
  assert.ok(pub.details.some((d) => d.value === '/p/phat'));
});
