/*
 * Export to PDF: the same tables as the CSV / Excel export, as a landscape document — a title, each
 * table under its own heading, the header row repeated on every page, numbers to the right, page
 * numbers at the bottom. jsPDF loads only when a PDF is asked for (its own chunk).
 * jsPDF's built-in font covers Latin text only: other characters (Urdu…) print as "?".
 */

import { storeCurrency } from "./currency.js"

const NUMBER_RE = /^-?\d[\d,]*(\.\d+)?$/
// Characters the built-in font lacks, as their nearest plain ones.
const PLAIN = { "—": "-", "–": "-", "−": "-", "…": "...", "→": "->", "←": "<-", "₨": "Rs", "✓": "Yes", "✔": "Yes", "✗": "No", "•": "-", "“": '"', "”": '"', "‘": "'", "’": "'" }

function text(value) {
  if (value === null || value === undefined) return ""
  // A currency sign the font lacks (€, ₹): the currency's code instead.
  const { symbol, code } = storeCurrency()
  return (/[^\x20-\x7e\xa0-\xff]/.test(symbol) ? String(value).replaceAll(symbol, code) : String(value))
    .replace(/[—–−…→←₨✓✔✗•“”‘’]/g, (char) => PLAIN[char])
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, "?")
}

function columnsOf(rows) {
  const columns = []
  const seen = new Set()
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key)
        columns.push(key)
      }
    }
  }
  return columns
}

/** A column is numeric when every filled cell is a number. */
function numericColumns(columns, rows) {
  return columns.map((key) => {
    let filled = 0
    for (const row of rows) {
      const value = row[key]
      if (value === null || value === undefined || value === "") continue
      filled += 1
      if (typeof value !== "number" && !NUMBER_RE.test(String(value).trim())) return false
    }
    return filled > 0
  })
}

const stamp = (date) => {
  const pad = (n) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** tables ([{ title, rows }]) → a PDF Blob. title: the document's title (the export name). */
export async function tablesToPdf(tables, { title = "Export" } = {}) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")])
  const widest = Math.max(1, ...tables.map((table) => columnsOf(table.rows).length))
  // Wide exports get a bigger page and a smaller font; very wide ones carry on to the right on the next page.
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: widest > 10 ? "a3" : "a4", compress: true })
  const fontSize = widest > 20 ? 6.5 : widest > 12 ? 7 : 8
  const margin = 32
  const pageHeight = doc.internal.pageSize.getHeight()

  doc.setFont("helvetica", "bold")
  doc.setFontSize(15)
  doc.setTextColor(15, 23, 42)
  doc.text(text(title), margin, margin + 6)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(9)
  doc.setTextColor(100, 116, 139)
  doc.text(`Exported ${stamp(new Date())}`, margin, margin + 22)

  let y = margin + 40
  for (const table of tables) {
    const columns = columnsOf(table.rows)
    if (!columns.length) continue
    const numeric = numericColumns(columns, table.rows)
    // A table heading needs room for itself and a few rows; else it starts on a new page.
    if (y > pageHeight - margin - 60) {
      doc.addPage()
      y = margin
    }
    if (tables.length > 1 || table.title !== title) {
      doc.setFont("helvetica", "bold")
      doc.setFontSize(11)
      doc.setTextColor(15, 23, 42)
      doc.text(text(table.title || ""), margin, y)
      y += 8
    }
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin, top: margin, bottom: margin + 10 },
      head: [columns.map(text)],
      body: table.rows.map((row) => columns.map((key) => text(row[key]))),
      theme: "grid",
      styles: { font: "helvetica", fontSize, cellPadding: 3, overflow: "linebreak", lineColor: [226, 232, 240], lineWidth: 0.5, textColor: [30, 41, 59], valign: "top" },
      headStyles: { fillColor: [241, 245, 249], textColor: [51, 65, 85], fontStyle: "bold", lineColor: [203, 213, 225] },
      alternateRowStyles: { fillColor: [250, 250, 250] },
      columnStyles: Object.fromEntries(numeric.map((isNumber, index) => [index, isNumber ? { halign: "right" } : {}]).filter(([, style]) => style.halign)),
      // More columns than fit: the rest go on the next page, the first column repeated.
      horizontalPageBreak: columns.length > 16,
      horizontalPageBreakRepeat: 0,
      showHead: "everyPage",
    })
    y = doc.lastAutoTable.finalY + 22
  }

  // Page numbers (now that the count is known).
  const pages = doc.getNumberOfPages()
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.setTextColor(148, 163, 184)
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    const width = doc.internal.pageSize.getWidth()
    doc.text(`${text(title)} · Page ${page} of ${pages}`, width - margin, pageHeight - margin / 2, { align: "right" })
  }
  return doc.output("blob")
}
