/**
 * Tạo file Excel (.xlsx) ngay trên trình duyệt, không cần thư viện.
 *
 * .xlsx là một file zip chứa các file XML. Ở đây dựng phần đủ dùng cho báo cáo:
 * chữ, số, vài kiểu ô (tiêu đề, đậm, hàng gom nhóm), cố định hàng đầu, bộ lọc,
 * gom/thu gọn hàng (outline) và biểu đồ gốc của Excel (tròn, thanh ngang, cột).
 * Nội dung được nén bằng CompressionStream có sẵn trong trình duyệt nên file
 * nhẹ; trình duyệt nào không có thì lưu không nén (vẫn mở được).
 *
 * Mô hình một sheet:
 *   {
 *     name, columns: [{ width }],
 *     rows: [ [cell, ...] | { cells: [cell, ...], outline: 1 } ],
 *     freezeRows?: number, autoFilter?: 'A1:G20', outline?: boolean, hidden?: boolean,
 *     charts?: [chart]
 *   }
 *   cell = chuỗi | số | null | { v, s: 'header' | 'title' | 'bold' | 'group' | 'muted' }
 *   chart = { type: 'pie' | 'bar' | 'column', title, catRange: [c, r1, r2], valRange: [c, r1, r2],
 *             categories: string[], values: number[], colors?: string[], color?: string,
 *             anchor: [col, row, toCol, toRow], sheet?: string }
 *           (cột/hàng tính từ 0 cho anchor, từ 1 cho range. `sheet`: sheet chứa số liệu nếu khác
 *            sheet đặt biểu đồ. Nên để số liệu ở sheet tên không dấu: Apple Numbers không đọc
 *            được vùng dữ liệu biểu đồ trỏ tới sheet có tên tiếng Việt có dấu.)
 */

const enc = new TextEncoder();

const STYLE = { header: 1, wrap: 2, title: 3, bold: 4, group: 5, muted: 6 };

function xmlEscape(value) {
  return String(value)
    // ký tự điều khiển làm Excel báo file hỏng
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** 0 -> A, 25 -> Z, 26 -> AA */
export function columnName(index) {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function cellXml(raw, ref, defaultStyle) {
  const isObj = raw !== null && typeof raw === 'object';
  const value = isObj ? raw.v : raw;
  const style = isObj && raw.s ? STYLE[raw.s] : defaultStyle;
  const s = style ? ` s="${style}"` : '';
  if (value === null || value === undefined || value === '') {
    return style && isObj ? `<c r="${ref}"${s}/>` : '';
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${ref}"${s}><v>${value}</v></c>`;
  }
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

function sheetXml(sheet, drawingRelId) {
  const cols = sheet.columns.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width || 14}" customWidth="1"/>`).join('');
  const body = sheet.rows.map((row, r) => {
    const cells = Array.isArray(row) ? row : row.cells;
    const outline = !Array.isArray(row) && row.outline ? ` outlineLevel="${row.outline}"` : '';
    const n = r + 1;
    return `<row r="${n}"${outline}>${cells.map((v, i) => cellXml(v, `${columnName(i)}${n}`, STYLE.wrap)).join('')}</row>`;
  }).join('');
  const freeze = sheet.freezeRows
    ? `<pane ySplit="${sheet.freezeRows}" topLeftCell="A${sheet.freezeRows + 1}" activePane="bottomLeft" state="frozen"/>`
    : '';
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + (sheet.outline ? '<sheetPr><outlinePr summaryBelow="0"/></sheetPr>' : '')
    + `<sheetViews><sheetView workbookViewId="0">${freeze}</sheetView></sheetViews>`
    + `<sheetFormatPr defaultRowHeight="15"${sheet.outline ? ' outlineLevelRow="1"' : ''}/>`
    + `<cols>${cols}</cols>`
    + `<sheetData>${body}</sheetData>`
    + (sheet.autoFilter ? `<autoFilter ref="${sheet.autoFilter}"/>` : '')
    + (drawingRelId ? `<drawing r:id="${drawingRelId}"/>` : '')
    + '</worksheet>';
}

/* ---------- biểu đồ ---------- */

const C_NS = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function absRange(sheetName, [col, r1, r2]) {
  const c = columnName(col);
  return `'${sheetName.replace(/'/g, "''")}'!$${c}$${r1}:$${c}$${r2}`;
}

function fill(hex) {
  return `<c:spPr><a:solidFill><a:srgbClr val="${hex.replace('#', '')}"/></a:solidFill></c:spPr>`;
}

function seriesXml(sheetName, chart) {
  const cats = chart.categories.map((v, i) => `<c:pt idx="${i}"><c:v>${xmlEscape(v)}</c:v></c:pt>`).join('');
  const vals = chart.values.map((v, i) => `<c:pt idx="${i}"><c:v>${v}</c:v></c:pt>`).join('');
  const points = (chart.colors || [])
    .map((hex, i) => `<c:dPt><c:idx val="${i}"/><c:bubble3D val="0"/>${fill(hex)}</c:dPt>`).join('');
  return '<c:ser><c:idx val="0"/><c:order val="0"/>'
    + (chart.color ? fill(chart.color) : '')
    + (chart.type === 'pie' ? points : '')
    + '<c:dLbls><c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/>'
    + `<c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>`
    + `<c:cat><c:strRef><c:f>${absRange(chart.sheet || sheetName, chart.catRange)}</c:f><c:strCache><c:ptCount val="${chart.categories.length}"/>${cats}</c:strCache></c:strRef></c:cat>`
    + `<c:val><c:numRef><c:f>${absRange(chart.sheet || sheetName, chart.valRange)}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="${chart.values.length}"/>${vals}</c:numCache></c:numRef></c:val>`
    + '</c:ser>';
}

function chartXml(sheetName, chart) {
  const title = '<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1200" b="1"/></a:pPr>'
    + `<a:r><a:rPr lang="vi-VN" sz="1200" b="1"/><a:t>${xmlEscape(chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>`;
  let plot;
  if (chart.type === 'pie') {
    plot = `<c:pieChart><c:varyColors val="1"/>${seriesXml(sheetName, chart)}<c:firstSliceAng val="0"/></c:pieChart>`;
  } else {
    const horizontal = chart.type === 'bar';
    plot = `<c:barChart><c:barDir val="${horizontal ? 'bar' : 'col'}"/><c:grouping val="clustered"/><c:varyColors val="0"/>`
      + seriesXml(sheetName, chart)
      + '<c:gapWidth val="60"/><c:axId val="101"/><c:axId val="102"/></c:barChart>'
      // thanh ngang: đảo trục để mục lớn nhất nằm trên cùng
      + `<c:catAx><c:axId val="101"/><c:scaling><c:orientation val="${horizontal ? 'maxMin' : 'minMax'}"/></c:scaling><c:delete val="0"/>`
      + `<c:axPos val="${horizontal ? 'l' : 'b'}"/><c:tickLblPos val="nextTo"/><c:crossAx val="102"/><c:crosses val="autoZero"/></c:catAx>`
      + `<c:valAx><c:axId val="102"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/>`
      + `<c:axPos val="${horizontal ? 't' : 'l'}"/><c:majorGridlines/><c:tickLblPos val="nextTo"/><c:crossAx val="101"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>`;
  }
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + `<c:chartSpace ${C_NS}><c:roundedCorners val="0"/><c:chart>${title}<c:autoTitleDeleted val="0"/>`
    + `<c:plotArea><c:layout/>${plot}</c:plotArea>`
    + (chart.type === 'pie' ? '<c:legend><c:legendPos val="r"/><c:overlay val="0"/></c:legend>' : '')
    + '<c:plotVisOnly val="1"/></c:chart></c:chartSpace>';
}

function drawingXml(charts) {
  const anchors = charts.map((chart, i) => {
    const [col, row, toCol, toRow] = chart.anchor;
    return '<xdr:twoCellAnchor>'
      + `<xdr:from><xdr:col>${col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>`
      + `<xdr:to><xdr:col>${toCol}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${toRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>`
      + `<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${i + 1}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>`
      + '<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>'
      + '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">'
      + `<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId${i + 1}"/>`
      + '</a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + anchors + '</xdr:wsDr>';
}

function rels(entries) {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + entries.map(([id, type, target]) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${target}"/>`).join('')
    + '</Relationships>';
}

function workbookFiles(sheets) {
  const files = [];
  const overrides = [];
  let drawingNo = 0;
  let chartNo = 0;

  sheets.forEach((sheet, i) => {
    const n = i + 1;
    overrides.push(`<Override PartName="/xl/worksheets/sheet${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`);
    const charts = sheet.charts || [];
    if (!charts.length) {
      files.push([`xl/worksheets/sheet${n}.xml`, sheetXml(sheet, null)]);
      return;
    }
    drawingNo += 1;
    files.push([`xl/worksheets/sheet${n}.xml`, sheetXml(sheet, 'rId1')]);
    files.push([`xl/worksheets/_rels/sheet${n}.xml.rels`, rels([['rId1', 'drawing', `../drawings/drawing${drawingNo}.xml`]])]);
    files.push([`xl/drawings/drawing${drawingNo}.xml`, drawingXml(charts)]);
    overrides.push(`<Override PartName="/xl/drawings/drawing${drawingNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
    const chartRels = [];
    charts.forEach((chart, k) => {
      chartNo += 1;
      files.push([`xl/charts/chart${chartNo}.xml`, chartXml(sheet.name, chart)]);
      overrides.push(`<Override PartName="/xl/charts/chart${chartNo}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);
      chartRels.push([`rId${k + 1}`, 'chart', `../charts/chart${chartNo}.xml`]);
    });
    files.push([`xl/drawings/_rels/drawing${drawingNo}.xml.rels`, rels(chartRels)]);
  });

  const sheetEntries = sheets.map((s, i) => `<sheet name="${xmlEscape(s.name.slice(0, 31))}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('');
  files.unshift(
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + overrides.join('')
      + '</Types>'],
    ['_rels/.rels', rels([['rId1', 'officeDocument', 'xl/workbook.xml']])],
    ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
      + `<sheets>${sheetEntries}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', rels([
      ...sheets.map((_, i) => [`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`]),
      [`rId${sheets.length + 1}`, 'styles', 'styles.xml'],
    ])],
    // 0 mặc định · 1 tiêu đề bảng · 2 chữ thường · 3 tiêu đề lớn · 4 đậm · 5 hàng gom nhóm · 6 chữ phụ
    ['xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
      + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<fonts count="4">'
      + '<font><sz val="11"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="11"/><name val="Calibri"/></font>'
      + '<font><b/><sz val="15"/><name val="Calibri"/></font>'
      + '<font><i/><sz val="10"/><color rgb="FF5B7772"/><name val="Calibri"/></font>'
      + '</fonts>'
      + '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFE6F4F1"/><bgColor indexed="64"/></patternFill></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FFF4F6F8"/><bgColor indexed="64"/></patternFill></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="7">'
      + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
      + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>'
      + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
      + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
      + '<xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
      + '<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
      + '</cellXfs>'
      + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
      + '</styleSheet>'],
  );
  return files;
}

/* ---------- zip ---------- */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function deflateRaw(bytes) {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

async function zip(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, text] of files) {
    const nameBytes = enc.encode(name);
    const data = enc.encode(text);
    const crc = crc32(data);
    const deflated = await deflateRaw(data);
    const method = deflated ? 8 : 0;
    const body = deflated || data;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // tên file UTF-8
    local.setUint16(8, method, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    parts.push(new Uint8Array(local.buffer), nameBytes, body);

    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(4, 20, true);
    cd.setUint16(6, 20, true);
    cd.setUint16(8, 0x0800, true);
    cd.setUint16(10, method, true);
    cd.setUint32(16, crc, true);
    cd.setUint32(20, body.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, nameBytes.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array(cd.buffer), nameBytes);

    offset += 30 + nameBytes.length + body.length;
  }
  const centralSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/** @returns {Promise<Blob>} */
export function buildXlsx(sheets) {
  return zip(workbookFiles(sheets));
}

/** Tải một Blob về máy với tên cho trước. */
export function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
