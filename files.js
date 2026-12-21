// PDF i Excel fets a mà, sense llibreries.
const W1252 = { '€': 0x80, '–': 0x96, '—': 0x97, '’': 0x92, '‘': 0x91, '…': 0x85, '−': 0x2d, '\u202f': 0x20, '\u00a0': 0x20 };
const enc = s => [...String(s)].map(c => { const k = W1252[c] ?? c.codePointAt(0); return String.fromCharCode(k < 256 ? k : 63); }).join('');
const pdfText = s => enc(s).replace(/[\\()]/g, '\\$&');
let measure; const width = (s, size, bold) => { measure ??= typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null; if (!measure) return s.length * size * .5; measure.font = `${bold ? 'bold ' : ''}100px Helvetica, Arial, sans-serif`; return measure.measureText(s).width * size / 100; };
/** blocks: {h1}|{h2}|{p}|{table:[[...]], head:true, w:[fraccions], right:[índexs]} */
export function makePdf(blocks) {
  const PW = 595, PH = 842, M = 48, pages = []; let ops, y;
  const page = () => { ops = []; pages.push(ops); y = PH - M; }; page();
  const need = h => { if (y - h < M) page(); };
  const text = (x, s, size, bold, gray = 0) => ops.push(`BT ${gray} g /F${bold ? 2 : 1} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${pdfText(s)}) Tj ET`);
  const fit = (s, size, bold, max) => { s = String(s); if (width(s, size, bold) <= max) return s; while (s.length > 1 && width(s + '…', size, bold) > max) s = s.slice(0, -1); return s + '…'; };
  for (const b of blocks) {
    if (b.h1) { need(40); y -= 22; text(M, b.h1, 20, true); y -= 10; }
    else if (b.h2) { need(60); y -= 28; text(M, b.h2, 13, true); y -= 6; }
    else if (b.p) { let line = ''; const put = () => { need(16); y -= 14; text(M, line, 10, false, .3); }; for (const w of b.p.split(' ')) { if (width(line + ' ' + w, 10) > PW - 2 * M) { put(); line = w; } else line = line ? line + ' ' + w : w; } put(); }
    else if (b.table) b.table.forEach((r, i) => {
      need(18); y -= 16; const head = b.head && i === 0, bold = head || (b.total && i === b.table.length - 1); let x = M;
      r.forEach((c, k) => { const w = b.w[k] * (PW - 2 * M), s = fit(c, 9, bold, w - 6); text(b.right?.includes(k) ? x + w - 3 - width(s, 9, bold) : x, s, 9, bold, head ? .35 : 0); x += w; });
      ops.push(`.85 G .5 w ${M} ${(y - 4.5).toFixed(1)} m ${PW - M} ${(y - 4.5).toFixed(1)} l S`);
    });
  }
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'];
  pages.forEach((o, i) => { const s = o.join('\n'); objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`); });
  let out = '%PDF-1.4\n'; const off = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
  return Uint8Array.from(out, c => c.charCodeAt(0));
}

const CRC = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c; } return t; })();
const crc = b => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) {
  const te = new TextEncoder(), parts = [], dir = []; let off = 0;
  const head = (sig, n) => { const v = new DataView(new ArrayBuffer(n)); v.setUint32(0, sig, true); return v; };
  for (const [name, body] of files) {
    const nb = te.encode(name), b = te.encode(body), c = crc(b), l = head(0x04034b50, 30);
    l.setUint16(4, 20, true); l.setUint16(6, 0x800, true); l.setUint16(12, 0x21, true); l.setUint32(14, c, true); l.setUint32(18, b.length, true); l.setUint32(22, b.length, true); l.setUint16(26, nb.length, true);
    const d = head(0x02014b50, 46); d.setUint16(4, 20, true); d.setUint16(6, 20, true); d.setUint16(8, 0x800, true); d.setUint16(14, 0x21, true); d.setUint32(16, c, true); d.setUint32(20, b.length, true); d.setUint32(24, b.length, true); d.setUint16(28, nb.length, true); d.setUint32(42, off, true);
    parts.push(new Uint8Array(l.buffer), nb, b); dir.push(new Uint8Array(d.buffer), nb); off += 30 + nb.length + b.length;
  }
  const size = dir.reduce((a, x) => a + x.length, 0), e = head(0x06054b50, 22); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  const all = [...parts, ...dir, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, x) => a + x.length, 0)); let p = 0; for (const x of all) { out.set(x, p); p += x.length; } return out;
}
const xml = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const colName = i => (i > 25 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);
/** sheets: [{name, rows}]; les dates {d:'AAAA-MM-DD'} surten com a data d'Excel. */
export function makeXlsx(sheets) {
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', cell = (v, r, c, h) => {
    const ref = `r="${colName(c)}${r + 1}"`; if (v == null || v === '') return '';
    if (v.d) return `<c ${ref} s="1"><v>${Date.parse(v.d) / 864e5 + 25569}</v></c>`;
    return typeof v === 'number' && isFinite(v) ? `<c ${ref}><v>${v}</v></c>` : `<c ${ref} t="inlineStr"${h ? ' s="2"' : ''}><is><t xml:space="preserve">${xml(v)}</t></is></c>`; };
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${NS}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${NS}officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${NS}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${NS}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${X}<styleSheet xmlns="${NS}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf numFmtId="14" applyNumberFormat="1" xfId="0"/><xf fontId="1" applyFont="1" xfId="0"/></cellXfs></styleSheet>`],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, `${X}<worksheet xmlns="${NS}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${s.rows[0].map((_, c) => `<col min="${c + 1}" max="${c + 1}" width="${Math.min(44, Math.max(11, ...s.rows.slice(0, 60).map(r => String(r[c]?.d || r[c] || '').length + 2)))}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => cell(v, y, x, y === 0)).join('')}</row>`).join('')}</sheetData></worksheet>`])
  ]);
}
export function download(bytes, name, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
