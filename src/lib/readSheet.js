/*
 * Reads a spreadsheet file in the browser: .xlsx (Excel 2007+) or .csv / .tsv / .txt.
 * Returns { sheets: [{ name, rows: string[][] }], notes: string[] } — every cell as text, as Excel
 * holds it (a formula gives its last value, a merged area repeats its top-left value).
 * No library: an .xlsx is a zip of XML parts, unzipped with the browser's DecompressionStream.
 */

export class SheetReadError extends Error {}

const MAX_ROWS = 50000
const MAX_COLUMNS = 300

export async function readSheetFile(file) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const name = String(file.name || "").toLowerCase()
  // An old .xls (or a password-protected .xlsx) is an OLE compound file.
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0) {
    throw new SheetReadError(
      "This is an old Excel file (.xls) or a password-protected one. Open it in Excel, remove any password, and save it as Excel Workbook (.xlsx) or CSV UTF-8, then upload that file."
    )
  }
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    if (name.endsWith(".ods")) throw new SheetReadError("OpenDocument (.ods) files are not supported. Save it as .xlsx or CSV and upload that.")
    if (name.endsWith(".xlsb")) throw new SheetReadError("Excel Binary (.xlsb) files are not supported. Save it as .xlsx or CSV and upload that.")
    return readXlsx(bytes)
  }
  if (name.endsWith(".xlsx") || name.endsWith(".xlsm")) throw new SheetReadError("This file is not a valid Excel file. It may be damaged; open and save it again in Excel.")
  return readCsv(bytes)
}

// ---------------------------------------------------------------- zip

async function inflateRaw(data) {
  if (typeof DecompressionStream === "undefined") {
    throw new SheetReadError("This browser cannot open .xlsx files. Use a current Chrome, Edge, Firefox or Safari, or upload the sheet as CSV.")
  }
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** name → () => Promise<Uint8Array>, from the zip's central directory. */
function zipEntries(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let end = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i
      break
    }
  }
  if (end < 0) throw new SheetReadError("This file is not a valid Excel file. It may be damaged; open and save it again in Excel.")
  const count = view.getUint16(end + 10, true)
  let at = view.getUint32(end + 16, true)
  const decoder = new TextDecoder()
  const entries = new Map()
  for (let n = 0; n < count && at + 46 <= bytes.length; n += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) break
    const method = view.getUint16(at + 10, true)
    const size = view.getUint32(at + 20, true)
    const nameLength = view.getUint16(at + 28, true)
    const extraLength = view.getUint16(at + 30, true)
    const commentLength = view.getUint16(at + 32, true)
    const local = view.getUint32(at + 42, true)
    const entryName = decoder.decode(bytes.subarray(at + 46, at + 46 + nameLength))
    entries.set(entryName.replace(/^\/+/, ""), async () => {
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const data = bytes.subarray(start, start + size)
      if (method === 0) return data
      if (method === 8) return inflateRaw(data)
      throw new SheetReadError("This Excel file uses a compression this page cannot read. Save it again in Excel and upload it.")
    })
    at += 46 + nameLength + extraLength + commentLength
  }
  return entries
}

// ---------------------------------------------------------------- xlsx

const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
function decodeXml(text) {
  return String(text)
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (whole, code) => {
      if (code[0] === "#") {
        const point = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
        return Number.isFinite(point) ? String.fromCodePoint(point) : whole
      }
      return ENTITY[code.toLowerCase()] ?? whole
    })
    // Excel writes some control characters as _x000D_.
    .replace(/_x([0-9a-f]{4})_/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
}

const attr = (tag, key) => {
  const match = new RegExp(`\\b${key}="([^"]*)"`).exec(tag)
  return match ? decodeXml(match[1]) : null
}

/** The text of an <si> / <is>: its <t> runs, without the phonetic (<rPh>) ones. */
function richText(xml) {
  const plain = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "")
  let text = ""
  for (const match of plain.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>|<t\b[^>]*\/>/g)) text += decodeXml(match[1] ?? "")
  return text
}

/** "AB12" → { col: 27, row: 11 } (0-based). */
function cellRef(ref) {
  const match = /^([A-Z]+)(\d+)$/i.exec(ref || "")
  if (!match) return null
  let col = 0
  for (const letter of match[1].toUpperCase()) col = col * 26 + (letter.charCodeAt(0) - 64)
  return { col: col - 1, row: Number(match[2]) - 1 }
}

/** A number cell as Excel holds it: 8964000123456, 12.5 (no 1.25E+1, no 0.30000000000000004). */
export function numberText(raw) {
  const text = String(raw).trim()
  if (!/[eE]/.test(text) && !/\.\d{12,}/.test(text)) return text
  const value = Number(text)
  if (!Number.isFinite(value)) return text
  if (Number.isInteger(value) && Math.abs(value) < Number.MAX_SAFE_INTEGER) return value.toFixed(0)
  return String(Number.parseFloat(value.toPrecision(15)))
}

function parseSheet(xml, shared) {
  const rows = []
  let width = 0
  const sheetData = /<sheetData\b[^>]*>([\s\S]*?)<\/sheetData>/.exec(xml)?.[1] || ""
  let nextRow = 0
  for (const rowMatch of sheetData.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const rowNumber = Number(attr(rowMatch[1], "r"))
    const r = Number.isInteger(rowNumber) && rowNumber > 0 ? rowNumber - 1 : nextRow
    nextRow = r + 1
    if (r >= MAX_ROWS) break
    const cells = []
    let nextCol = 0
    for (const cellMatch of (rowMatch[2] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const head = cellMatch[1]
      const body = cellMatch[2] || ""
      const ref = cellRef(attr(head, "r"))
      const c = ref ? ref.col : nextCol
      nextCol = c + 1
      if (c >= MAX_COLUMNS) continue
      const type = attr(head, "t")
      const raw = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1]
      let value = ""
      if (type === "s") value = shared[Number(raw)] ?? ""
      else if (type === "inlineStr") value = richText(/<is>([\s\S]*?)<\/is>/.exec(body)?.[1] || "")
      else if (type === "str") value = raw == null ? "" : decodeXml(raw)
      else if (type === "b") value = raw === "1" ? "TRUE" : raw == null ? "" : "FALSE"
      else if (type === "e") value = "" // #N/A, #REF!… — an Excel error is no value
      else value = raw == null ? "" : numberText(decodeXml(raw))
      cells[c] = value
    }
    rows[r] = cells
    width = Math.max(width, cells.length)
  }
  // A merged area (a category written once over several rows): every cell takes the top-left value.
  const merges = /<mergeCells\b[^>]*>([\s\S]*?)<\/mergeCells>/.exec(xml)?.[1] || ""
  for (const merge of merges.matchAll(/<mergeCell\b[^>]*\bref="([^"]+)"/g)) {
    const [from, to] = merge[1].split(":").map(cellRef)
    if (!from || !to) continue
    const value = rows[from.row]?.[from.col] ?? ""
    if (value === "") continue
    for (let r = from.row; r <= Math.min(to.row, MAX_ROWS - 1); r += 1) {
      rows[r] = rows[r] || []
      for (let c = from.col; c <= Math.min(to.col, MAX_COLUMNS - 1); c += 1) if (!rows[r][c]) rows[r][c] = value
    }
  }
  return fill(rows, width)
}

/** Sparse rows → full rows of text ("" for a blank cell). */
function fill(rows, width) {
  const out = []
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r] || []
    const full = new Array(width)
    for (let c = 0; c < width; c += 1) full[c] = row[c] == null ? "" : String(row[c])
    out.push(full)
  }
  return out
}

async function readXlsx(bytes) {
  const entries = zipEntries(bytes)
  const read = async (path) => {
    const get = entries.get(path)
    return get ? new TextDecoder().decode(await get()) : null
  }
  const workbook = await read("xl/workbook.xml")
  if (!workbook) throw new SheetReadError("This zip file is not an Excel workbook. Save the sheet as .xlsx or CSV and upload that.")
  const rels = (await read("xl/_rels/workbook.xml.rels")) || ""
  const targets = new Map()
  for (const match of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const target = attr(match[0], "Target") || ""
    targets.set(attr(match[0], "Id"), target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`)
  }
  const sharedXml = (await read("xl/sharedStrings.xml")) || ""
  const shared = [...sharedXml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g)].map((match) => richText(match[1] || ""))
  const sheets = []
  const hidden = []
  for (const match of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const tag = match[0]
    const path = targets.get(attr(tag, "r:id"))
    const xml = path ? await read(path) : null
    if (xml == null) continue
    const sheet = { name: attr(tag, "name") || `Sheet ${sheets.length + 1}`, rows: parseSheet(xml, shared) }
    if (/hidden/i.test(attr(tag, "state") || "")) hidden.push(sheet)
    else sheets.push(sheet)
  }
  const list = sheets.length ? sheets : hidden
  if (!list.length) throw new SheetReadError("No sheet was found in this workbook.")
  return { sheets: list, notes: sheets.length && hidden.length ? [`${hidden.length} hidden sheet(s) were left out.`] : [] }
}

// ---------------------------------------------------------------- csv

function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(bytes.subarray(2)), notes: [] }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(bytes.subarray(2)), notes: [] }
  const start = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(start)), notes: [] }
  } catch {
    // Saved as plain "CSV (Comma delimited)": the Windows code page, not UTF-8.
    return {
      text: new TextDecoder("windows-1252").decode(bytes),
      notes: ["This CSV is not saved as UTF-8: Urdu or other non-English text may look wrong. In Excel use Save As → \"CSV UTF-8\" to keep it."],
    }
  }
}

/** , ; or tab: the one found most often (outside quotes) in the first lines. */
function delimiterOf(text) {
  const sample = text.slice(0, 20000)
  let best = ","
  let bestCount = -1
  for (const delimiter of [",", ";", "\t", "|"]) {
    let count = 0
    let quoted = false
    for (const char of sample) {
      if (char === '"') quoted = !quoted
      else if (!quoted && char === delimiter) count += 1
    }
    if (count > bestCount) {
      best = delimiter
      bestCount = count
    }
  }
  return best
}

export function parseCsvText(text, delimiter = delimiterOf(text)) {
  const rows = []
  let row = []
  let cell = ""
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else quoted = false
      } else cell += char
    } else if (char === '"' && cell === "") quoted = true
    else if (char === delimiter) {
      row.push(cell)
      cell = ""
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1
      row.push(cell)
      rows.push(row)
      row = []
      cell = ""
      if (rows.length >= MAX_ROWS) break
    } else cell += char
  }
  if (cell !== "" || row.length) {
    row.push(cell)
    rows.push(row)
  }
  const width = Math.min(MAX_COLUMNS, Math.max(0, ...rows.map((line) => line.length)))
  return fill(rows.map((line) => line.slice(0, width)), width)
}

function readCsv(bytes) {
  const { text, notes } = decodeText(bytes)
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008]/.test(text.slice(0, 4000))) {
    throw new SheetReadError("This file is not a spreadsheet. Upload an Excel (.xlsx) or CSV file.")
  }
  return { sheets: [{ name: "CSV", rows: parseCsvText(text) }], notes }
}
