// Makes ZIP, Excel and CSV files with nothing but Node.
import { crc32, deflateRawSync } from 'node:zlib'

export interface File { name: string; data: Buffer }
export function zip(files: File[], at = new Date()): Buffer {
  const time = (at.getUTCHours() << 11) | (at.getUTCMinutes() << 5) | (at.getUTCSeconds() >> 1), day = ((at.getUTCFullYear() - 1980) << 9) | ((at.getUTCMonth() + 1) << 5) | at.getUTCDate()
  const body: Buffer[] = [], index: Buffer[] = []
  let offset = 0
  for (const f of files) {
    const name = Buffer.from(f.name), packed = deflateRawSync(f.data), same = Buffer.alloc(26)
    // Version, UTF-8 names, deflate, time, day, checksum, sizes, name length.
    same.writeUInt16LE(20, 0); same.writeUInt16LE(0x800, 2); same.writeUInt16LE(8, 4); same.writeUInt16LE(time, 6); same.writeUInt16LE(day, 8)
    same.writeUInt32LE(crc32(f.data), 10); same.writeUInt32LE(packed.length, 14); same.writeUInt32LE(f.data.length, 18); same.writeUInt16LE(name.length, 22)
    body.push(Buffer.from('PK\x03\x04', 'latin1'), same, name, packed)
    const tail = Buffer.alloc(14); tail.writeUInt32LE(offset, 10)
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), same, tail, name)
    offset += 30 + name.length + packed.length
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(22)
  end.write('PK\x05\x06', 'latin1'); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...body, dir, end])
}

export type Cell = string | number | null | undefined
export interface Sheet { name: string; head: string[]; rows: Cell[][] }
/** A cell that begins like a formula could run in a spreadsheet program, so it gets a quote mark in front. */
const cell = (v: Cell) => { let s = v === null || v === undefined ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s }
/** Starts with a byte mark, so Excel reads Hindi correctly. */
export const csv = (s: Pick<Sheet, 'head' | 'rows'>) => Buffer.from('\ufeff' + [s.head, ...s.rows].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n')

const xml = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const letter = (n: number): string => (n >= 26 ? letter(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26)
/** Text is stored as text, so nothing in it can run as a formula. */
export function xlsx(sheets: Sheet[], at = new Date()): Buffer {
  const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006'
  const sheet = (s: Sheet) => {
    const wide = s.head.map((h, i) => Math.min(60, Math.max(h.length, ...s.rows.slice(0, 200).map(r => String(r[i] ?? '').split('\n')[0].length)) + 3))
    const row = (r: Cell[], y: number) => `<row r="${y}">${r.map((v, x) => v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? `<c r="${letter(x)}${y}" s="0"><v>${v}</v></c>` : `<c r="${letter(x)}${y}" s="${y === 1 ? 1 : 0}" t="inlineStr"><is><t xml:space="preserve">${xml(v.slice(0, 32_000))}</t></is></c>`).join('')}</row>`
    const area = `A1:${letter(s.head.length - 1)}${s.rows.length + 1}`
    return `${H}<worksheet xmlns="${M}"><dimension ref="${area}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${wide.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${[s.head, ...s.rows].map((r, i) => row(r, i + 1)).join('')}</sheetData><autoFilter ref="${area}"/></worksheet>`
  }
  const f = (name: string, s: string): File => ({ name, data: Buffer.from(s) })
  return zip([
    f('[Content_Types].xml', `${H}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    f('_rels/.rels', `${H}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    f('xl/workbook.xml', `${H}<workbook xmlns="${M}" xmlns:r="${R}"><sheets>${sheets.map((s, i) => `<sheet name="${xml(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    f('xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${P}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`),
    f('xl/styles.xml', `${H}<styleSheet xmlns="${M}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE4F5CC"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`),
    ...sheets.map((s, i) => f(`xl/worksheets/sheet${i + 1}.xml`, sheet(s))),
  ], at)
}
