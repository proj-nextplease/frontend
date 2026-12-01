import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { buildXlsx, columnName, crc32 } from '../src/utils/xlsxWriter.js';
import { actorGroupLabel, buildAuditSheets, exportFileName, filterByRange, groupByActor, vnDateTime } from '../src/utils/auditLogExport.js';

/** Đọc lại file zip vừa tạo: { tên file: nội dung chữ }. */
export function unzip(buf) {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const out = {};
  let p = 0;
  while (view.getUint32(p, true) === 0x04034b50) {
    const method = view.getUint16(p + 8, true);
    const crc = view.getUint32(p + 14, true);
    const size = view.getUint32(p + 18, true);
    const nameLen = view.getUint16(p + 26, true);
    const name = new TextDecoder().decode(buf.subarray(p + 30, p + 30 + nameLen));
    const body = buf.subarray(p + 30 + nameLen, p + 30 + nameLen + size);
    const data = method === 8 ? inflateRawSync(body) : body;
    assert.equal(crc32(data), crc, `CRC sai ở ${name}`);
    out[name] = new TextDecoder().decode(data);
    p += 30 + nameLen + size;
  }
  return out;
}

const sample = [
  { action: 'profile.skills_updated', createdAt: '2026-11-25T10:04:29Z', actorEmail: 'a@x.com', actorName: 'An', actorRoles: 'candidate', metadata: { added: ['Figma'], total: 3 } },
  { action: 'user.logged_in', createdAt: '2026-11-25T09:00:00Z', actorEmail: 'a@x.com', actorName: 'An', actorRoles: 'candidate', metadata: { ip_address: '1.2.3.4' } },
  { action: 'user.logged_in', createdAt: '2026-11-20T09:00:00Z', actorEmail: 'b@x.com', actorName: 'Bình <CLB & Co>', actorRoles: 'employer', metadata: {} },
];

test('xlsx: cột, ngày giờ VN, nhóm, tên file, gom theo người', () => {
  assert.equal(columnName(0), 'A');
  assert.equal(columnName(26), 'AA');
  assert.equal(vnDateTime('2026-11-25T17:30:00Z'), '2026-11-26 00:30:00');
  assert.equal(actorGroupLabel({ actorRoles: 'admin, candidate' }), 'Admin');
  assert.equal(actorGroupLabel({ actorRoles: 'none' }), 'Hệ thống');
  assert.equal(exportFileName('CANDIDATE', Date.parse('2026-12-01T10:00:00Z')), 'fonlio-nhat-ky-ung-vien-20261201.xlsx');
  assert.equal(filterByRange(sample, 3, Date.parse('2026-11-26T00:00:00Z')).length, 2);
  const actors = groupByActor(sample);
  assert.equal(actors.length, 2);
  assert.equal(actors[0].logs.length, 2);
});

test('xlsx: sheet theo nhóm, gom theo người, có biểu đồ', async () => {
  const sheets = buildAuditSheets(sample, { scopeLabel: 'Tất cả', rangeLabel: '30 ngày', now: Date.parse('2026-12-01T00:00:00Z') });
  assert.deepEqual(sheets.map((s) => s.name), ['Tổng quan', 'Theo người dùng', 'Ứng viên', 'Đối tác', 'so_lieu_bieu_do']);

  const files = unzip(new Uint8Array(await (await buildXlsx(sheets)).arrayBuffer()));
  assert.match(files['xl/workbook.xml'], /name="Theo người dùng"/);
  // Tổng quan có 4 biểu đồ: tròn theo nhóm, 2 thanh ngang, cột theo ngày
  assert.ok(files['xl/charts/chart1.xml'].includes('<c:pieChart>'));
  assert.ok(files['xl/charts/chart2.xml'].includes('<c:barDir val="bar"/>'));
  assert.ok(files['xl/charts/chart4.xml'].includes('<c:barDir val="col"/>'));
  // số liệu biểu đồ trỏ tới sheet ẩn tên không dấu (Numbers không đọc được tên có dấu)
  assert.match(files['xl/charts/chart1.xml'], /'so_lieu_bieu_do'!\$A\$2:\$A\$3/);
  assert.match(files['xl/workbook.xml'], /name="so_lieu_bieu_do" sheetId="5" state="hidden"/);
  assert.match(files['[Content_Types].xml'], /chart4\.xml/);
  assert.match(files['xl/worksheets/sheet1.xml'], /<drawing r:id="rId1"\/>/);
  // Sheet Ứng viên: hàng của An rồi 2 hàng con thu gọn được
  const s3 = files['xl/worksheets/sheet3.xml'];
  assert.match(s3, /An<\/t>.*2 hoạt động/);
  assert.equal((s3.match(/outlineLevel="1"/g) || []).length, 2);
  assert.match(s3, /Cập nhật năng lực: thêm “Figma”/);
  assert.match(files['xl/worksheets/sheet4.xml'], /Bình &lt;CLB &amp; Co&gt;/);
});

test('xlsx: 3000 dòng vẫn nhẹ (dưới 300 KB)', async () => {
  const many = Array.from({ length: 3000 }, (_, i) => ({
    ...sample[i % 3],
    actorEmail: `user${i % 250}@gmail.com`,
    createdAt: new Date(Date.parse('2026-09-01T00:00:00Z') + i * 3600 * 1000).toISOString(),
  }));
  const blob = await buildXlsx(buildAuditSheets(many));
  assert.ok(blob.size < 300 * 1024, `file nặng ${blob.size} byte`);
  console.log(`3000 dòng -> ${(blob.size / 1024).toFixed(1)} KB`);
});
