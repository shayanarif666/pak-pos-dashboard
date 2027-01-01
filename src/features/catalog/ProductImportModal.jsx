import { currencySymbol, withSymbol } from "../../lib/currency.js"
import { useEffect, useMemo, useRef, useState } from "react"
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Upload, X } from "lucide-react"
import { Modal } from "../../ui/Modal.jsx"
import { Button } from "../../ui/Button.jsx"
import { Select } from "../../ui/Select.jsx"
import { PagedSelect } from "../../ui/PagedSelect.jsx"
import { Pill } from "../../ui/Pill.jsx"
import { Spinner } from "../../ui/Spinner.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { apiGet, apiPatch, apiPost, sessionStoreId } from "../../lib/http.js"
import { downloadTables } from "../../lib/exportFile.js"
import { SheetReadError, readSheetFile } from "../../lib/readSheet.js"
import {
  DEFAULT_CATEGORY,
  IMPORT_FIELDS,
  MAX_IMPORT_ROWS,
  NO_HEADER,
  autoMap,
  buildImportPlan,
  detectHeaderRow,
  fieldLabel,
  guessMap,
  loadImportContext,
  mappingProblems,
  reportTables,
  runImport,
  sheetHeaders,
  stockAt,
  stockLocationOf,
  templateTables,
} from "./productImport.js"

const MAX_FILE_MB = 15
const api = {
  get: (path) => apiGet(path, { auth: true }),
  post: (path, body) => apiPost(path, body, { auth: true }),
  patch: (path, body) => apiPatch(path, body, { auth: true }),
}
const STEPS = ["Upload", "Match columns", "Check", "Import"]
const RESULT = {
  ready: { tone: "emerald", label: "New" },
  update: { tone: "sky", label: "Update" },
  skipped: { tone: "zinc", label: "Skipped" },
  merged: { tone: "violet", label: "Merged" },
  error: { tone: "rose", label: "Error" },
}
const DONE_RESULT = { ...RESULT, ready: { tone: "emerald", label: "Imported" }, update: { tone: "sky", label: "Updated" }, error: { tone: "rose", label: "Not imported" } }

// The column → field matching is remembered per set of headers, so the same sheet next month needs none.
// (mapping2: the matches kept before "Shelf Location", "Tax Invoice No"… were left out are not used.)
const mappingKey = (headers) => `productImport.mapping2:${headers.map((header) => String(header).trim().toLowerCase()).join("|")}`
function savedMapping(headers) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(mappingKey(headers)) || "null")
    return Array.isArray(saved) && saved.length === headers.length ? saved : null
  } catch {
    return null
  }
}
function saveMapping(headers, mapping) {
  try {
    window.localStorage.setItem(mappingKey(headers), JSON.stringify(mapping))
  } catch {
    // Private window / storage off: only the convenience is lost.
  }
}

/** Column → field for a sheet: as matched last time, else by the column names, else (no names) by the values. */
function mappingFor(rows, headerRow, locations) {
  if (headerRow === NO_HEADER) return guessMap(rows)
  const head = sheetHeaders(rows, headerRow)
  return savedMapping(head) || autoMap(head, locations)
}

/**
 * Products → Import: an Excel / CSV of the shop's products with their opening stock. Upload, match the
 * sheet's columns to product fields (other columns are ignored), check every row's result, import in
 * batches, download a report. Built on POST / PATCH /products/bulk; see productImport.js.
 */
export function ProductImportModal({ open, onClose, onImported }) {
  const { toast } = useToast()
  const [step, setStep] = useState(0)
  const [context, setContext] = useState(null)
  const [contextError, setContextError] = useState("")
  const [file, setFile] = useState(null)
  const [book, setBook] = useState(null)
  const [reading, setReading] = useState(false)
  const [readError, setReadError] = useState("")
  const [sheetIndex, setSheetIndex] = useState(0)
  const [headerRow, setHeaderRow] = useState(0)
  const [mapping, setMapping] = useState([])
  const [options, setOptions] = useState({ existing: "skip", newCategories: "create", stockUnit: "unit", discountType: "percentage", stockLocationId: "" })
  const [filter, setFilter] = useState("all")
  const [progress, setProgress] = useState(null)
  const [result, setResult] = useState(null)
  const [finalPlan, setFinalPlan] = useState(null)
  const stopRef = useRef(false)
  const [stopping, setStopping] = useState(false)
  const running = step === 3 && !result

  // Fresh each time it opens: the store's products, categories and locations to check the sheet against.
  useEffect(() => {
    if (!open) return
    setStep(0)
    setFile(null)
    setBook(null)
    setReadError("")
    setResult(null)
    setFinalPlan(null)
    setProgress(null)
    setContext(null)
    setContextError("")
    loadImportContext(api)
      .then((data) => {
        setContext(data)
        const fallback = data.locations.find((location) => location.is_default && location.is_active !== false) || data.locations.find((location) => location.is_active !== false)
        setOptions((current) => ({ ...current, stockLocationId: fallback ? String(fallback.id) : "" }))
      })
      .catch((err) => setContextError(err.message || "Could not load your products"))
  }, [open])

  // Leaving the page mid-import would stop it half-way.
  useEffect(() => {
    if (!running) return undefined
    const warn = (event) => {
      event.preventDefault()
      event.returnValue = ""
    }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [running])

  const rows = useMemo(() => book?.sheets[sheetIndex]?.rows || [], [book, sheetIndex])
  const headers = useMemo(() => sheetHeaders(rows, headerRow), [rows, headerRow])
  const locations = context?.locations || []

  function applySheet(nextBook, index) {
    const sheetRows = nextBook.sheets[index]?.rows || []
    const header = detectHeaderRow(sheetRows)
    setSheetIndex(index)
    setHeaderRow(header)
    setMapping(mappingFor(sheetRows, header, context?.locations || []))
  }

  async function pickFile(picked) {
    if (!picked) return
    setReadError("")
    if (picked.size > MAX_FILE_MB * 1024 * 1024) {
      setReadError(`This file is ${(picked.size / 1024 / 1024).toFixed(1)} MB; the most is ${MAX_FILE_MB} MB. Delete the columns and sheets you do not need, or split it into two files.`)
      return
    }
    setReading(true)
    try {
      const next = await readSheetFile(picked)
      const index = Math.max(0, next.sheets.findIndex((sheet) => sheet.rows.some((row) => row.some((value) => String(value).trim()))))
      if (!next.sheets[index]?.rows.some((row) => row.some((value) => String(value).trim()))) throw new SheetReadError("This file is empty.")
      setFile(picked)
      setBook(next)
      applySheet(next, index)
      setStep(1)
    } catch (err) {
      setReadError(err instanceof SheetReadError ? err.message : `This file could not be read (${err.message}). Save it again as .xlsx or CSV UTF-8 and upload that.`)
    } finally {
      setReading(false)
    }
  }

  const problems = useMemo(() => mappingProblems(mapping), [mapping])
  const mapped = (key) => mapping.includes(key)
  const hasStock = mapped("stock") || mapping.some((key) => stockLocationOf(key))

  const plan = useMemo(() => {
    if (step !== 2 || !context) return null
    return buildImportPlan({ rows, headerRow, mapping, context, options: { ...options, defaultCategory: DEFAULT_CATEGORY } })
  }, [step, context, rows, headerRow, mapping, options])

  async function start() {
    if (!plan) return
    if (headerRow !== NO_HEADER) saveMapping(headers, mapping)
    stopRef.current = false
    setStopping(false)
    setFinalPlan(plan)
    setStep(3)
    setProgress({ done: 0, total: 1, label: "Starting" })
    try {
      const counts = await runImport(plan, api, { storeId: sessionStoreId(), onProgress: setProgress, shouldStop: () => stopRef.current })
      setResult(counts)
      if (counts.created || counts.updated || counts.variants) onImported?.()
      toast(counts.failed ? `Import finished: ${counts.failed} not imported — download the report` : "Import finished", counts.failed ? "error" : undefined)
    } catch (err) {
      setResult({ created: 0, variants: 0, updated: 0, failed: plan.creates.length + plan.patches.length, error: err.message })
    }
  }

  const close = () => {
    if (running) return
    onClose()
  }
  const download = (onlyFailed) =>
    downloadTables(reportTables({ headers, lines: (finalPlan || plan).lines, onlyFailed }), { name: onlyFailed ? "products-not-imported" : "product-import-report", format: "xlsx" })

  return (
    <Modal open={Boolean(open)} onClose={close} size="xl">
      <div className="flex max-h-[90vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_24px_48px_-12px_rgba(16,24,40,0.25)]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Import products</h2>
            <ol className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              {STEPS.map((label, index) => (
                <li key={label} className={`rounded-md px-2 py-1 font-medium ${index === step ? "bg-brand-700 text-white" : index < step ? "bg-brand-50 text-brand-800" : "bg-slate-100 text-slate-500"}`}>
                  {index + 1}. {label}
                </li>
              ))}
            </ol>
          </div>
          <button type="button" onClick={close} disabled={running} aria-label="Close" className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
          {contextError ? <Notice tone="rose">{contextError}. Close and open Import again.</Notice> : null}
          {step === 0 ? <UploadStep reading={reading} error={readError} onFile={pickFile} locations={locations} /> : null}
          {step === 1 && book ? (
            <MapStep
              book={book}
              file={file}
              sheetIndex={sheetIndex}
              onSheet={(index) => applySheet(book, index)}
              rows={rows}
              headers={headers}
              headerRow={headerRow}
              onHeaderRow={(index) => {
                setHeaderRow(index)
                setMapping(mappingFor(rows, index, locations))
              }}
              mapping={mapping}
              setMapping={setMapping}
              locations={locations}
              options={options}
              setOptions={setOptions}
              hasStock={hasStock}
              mapped={mapped}
              problems={problems}
            />
          ) : null}
          {step === 2 ? plan ? <PreviewStep plan={plan} filter={filter} setFilter={setFilter} options={options} /> : <Loading text="Loading your products to check the sheet against…" /> : null}
          {step === 3 ? <RunStep progress={progress} result={result} plan={finalPlan} filter={filter} setFilter={setFilter} /> : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-6 py-4">
          <div className="text-xs text-slate-500">
            {step === 1 && problems.length ? <span className="font-medium text-rose-700">{problems[0]}</span> : null}
            {step === 2 && plan ? `${plan.creates.length + plan.patches.length} to send · ${plan.totals.errors} with errors (left out)` : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {step === 1 ? (
              <>
                <Button variant="ghost" onClick={() => setStep(0)}>Choose another file</Button>
                <Button onClick={() => setStep(2)} disabled={problems.length > 0 || !context}>
                  {context ? "Check rows" : "Loading…"}
                </Button>
              </>
            ) : null}
            {step === 2 ? (
              <>
                <Button variant="ghost" onClick={() => setStep(1)}>Back</Button>
                {plan?.lines.length ? <Button variant="ghost" onClick={() => download(false)}><Download className="h-4 w-4" /> Check list</Button> : null}
                <Button onClick={start} disabled={!plan || !(plan.creates.length + plan.patches.length)}>
                  Import {plan ? importLabel(plan) : ""}
                </Button>
              </>
            ) : null}
            {running ? (
              <Button
                variant="danger"
                onClick={() => {
                  stopRef.current = true
                  setStopping(true)
                }}
                disabled={stopping}
              >
                {stopping ? "Stopping…" : "Stop after this batch"}
              </Button>
            ) : null}
            {step === 3 && result ? (
              <>
                <Button variant="ghost" onClick={() => download(false)}><Download className="h-4 w-4" /> Full report</Button>
                {finalPlan?.lines.some((line) => line.status === "error") ? (
                  <Button variant="ghost" onClick={() => download(true)}><Download className="h-4 w-4" /> Rows not imported</Button>
                ) : null}
                <Button variant="ghost" onClick={() => { setStep(0); setResult(null); setFinalPlan(null) }}>Import another file</Button>
                <Button onClick={onClose}>Done</Button>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </Modal>
  )
}

function importLabel(plan) {
  const parts = []
  if (plan.creates.length) parts.push(`${plan.creates.length} new`)
  const variantAdds = plan.patches.filter((item) => item.kind === "add-variants").reduce((sum, item) => sum + item.body.variants.length, 0)
  if (variantAdds) parts.push(`${variantAdds} new variant${variantAdds === 1 ? "" : "s"}`)
  if (plan.totals.updates) parts.push(`${plan.totals.updates} update${plan.totals.updates === 1 ? "" : "s"}`)
  return parts.join(" + ")
}

function Notice({ tone = "amber", children }) {
  const style = tone === "rose" ? "border-rose-200 bg-rose-50 text-rose-800" : tone === "sky" ? "border-sky-200 bg-sky-50 text-sky-900" : "border-amber-200 bg-amber-50 text-amber-900"
  return <div className={`mb-4 rounded-lg border px-4 py-3 text-sm ${style}`}>{children}</div>
}

function Loading({ text }) {
  return (
    <div className="flex items-center gap-3 py-10 text-sm text-slate-600">
      <Spinner size={20} /> {text}
    </div>
  )
}

// ---------------------------------------------------------------- 1. upload

function UploadStep({ reading, error, onFile, locations }) {
  const [over, setOver] = useState(false)
  const input = useRef(null)
  const defaultLocation = locations.find((location) => location.is_default)?.name || locations[0]?.name || ""
  return (
    <div className="space-y-5">
      {error ? <Notice tone="rose">{error}</Notice> : null}
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          onFile(event.dataTransfer.files?.[0])
        }}
        disabled={reading}
        className={`flex w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-12 text-center transition ${over ? "border-brand-600 bg-brand-50" : "border-slate-300 bg-slate-50 hover:border-brand-400"}`}
      >
        {reading ? <Spinner size={28} /> : <Upload className="h-8 w-8 text-brand-700" />}
        <span className="text-sm font-semibold text-slate-900">{reading ? "Reading the file…" : "Drop your Excel or CSV file here, or click to choose"}</span>
        <span className="text-xs text-slate-500">.xlsx or .csv · up to {MAX_IMPORT_ROWS.toLocaleString()} products and {MAX_FILE_MB} MB · the file is read in your browser</span>
      </button>
      <input
        ref={input}
        type="file"
        accept=".xlsx,.xlsm,.csv,.tsv,.txt,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        className="hidden"
        onChange={(event) => {
          onFile(event.target.files?.[0])
          event.target.value = ""
        }}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="text-sm font-semibold text-slate-900">Your own sheet works</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Only <b>product name</b> and <b>selling price</b> are needed.</li>
            <li>Your column names are fine (Item, Rate, MRP, Qty…): you match them in the next step.</li>
            <li>Columns we do not need (supplier, remarks…) are ignored.</li>
            <li>No barcode? One is made. No category? It goes to General.</li>
          </ul>
        </div>
        <div className="rounded-lg border border-slate-200 p-4">
          <p className="text-sm font-semibold text-slate-900">Starting fresh?</p>
          <p className="mt-2 text-sm text-slate-600">Download our template: the columns we read, with example rows (a single product, a product with variants, a carton, a weighed item) and how to fill each one.</p>
          <Button variant="soft" className="mt-3" onClick={() => downloadTables(templateTables(defaultLocation), { name: "product-import-template", format: "xlsx" })}>
            <FileSpreadsheet className="h-4 w-4" /> Download template
          </Button>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- 2. match columns

function MapStep({ book, file, sheetIndex, onSheet, rows, headers, headerRow, onHeaderRow, mapping, setMapping, locations, options, setOptions, hasStock, mapped, problems }) {
  const samples = (index) => {
    const out = []
    for (let r = headerRow + 1; r < rows.length && out.length < 3; r += 1) {
      const value = String(rows[r]?.[index] ?? "").trim()
      if (value) out.push(value)
    }
    return out
  }
  const fieldOptions = [
    ...IMPORT_FIELDS.map((field) => ({ value: field.key, label: `${field.label}${field.required ? " *" : ""}` })),
    ...(locations.length > 1 ? locations.map((location) => ({ value: stockAt(location.id), label: `Stock at ${location.name}` })) : []),
  ]
  const used = new Set(mapping.filter(Boolean))
  const set = (key, value) => setOptions((current) => ({ ...current, [key]: value }))
  const dataRows = Math.max(0, rows.length - headerRow - 1)
  return (
    <div className="space-y-5">
      {book.notes.map((note) => (
        <Notice key={note}>{note}</Notice>
      ))}
      {dataRows > MAX_IMPORT_ROWS ? <Notice>This sheet has {dataRows.toLocaleString()} rows: the first {MAX_IMPORT_ROWS.toLocaleString()} products are imported. Put the rest in a second file.</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <span className="block text-xs text-slate-500">File</span>
          <span className="font-medium text-slate-900">{file?.name}</span>
        </div>
        {book.sheets.length > 1 ? (
          <Select label="Sheet" value={sheetIndex} onChange={(event) => onSheet(Number(event.target.value))}>
            {book.sheets.map((sheet, index) => (
              <option key={index} value={index}>{sheet.name} ({sheet.rows.length} rows)</option>
            ))}
          </Select>
        ) : null}
        <Select label="Column names are in row" value={headerRow} onChange={(event) => onHeaderRow(Number(event.target.value))} hint={headerRow === NO_HEADER ? "Match each column by its first values below" : "The rows above it are skipped"}>
          <option value={NO_HEADER}>No column names: row 1 is a product</option>
          {rows.slice(0, 30).map((row, index) => (
            <option key={index} value={index}>
              Row {index + 1}: {row.filter((value) => String(value).trim()).slice(0, 4).join(" · ").slice(0, 60) || "(empty)"}
            </option>
          ))}
        </Select>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Column in your sheet</th>
              <th className="px-3 py-2.5">First values</th>
              <th className="w-64 px-3 py-2.5">Import as</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {headers.map((header, index) => {
              const values = samples(index)
              if (!String(header).trim() && !values.length) return null
              return (
                <tr key={index} className={mapping[index] ? "" : "bg-slate-50/50"}>
                  <td className="px-3 py-2 font-medium text-slate-900">{String(header).trim() || <span className="text-slate-400">Column {index + 1} (no name)</span>}</td>
                  <td className="max-w-64 truncate px-3 py-2 text-xs text-slate-500" title={values.join(" · ")}>{values.join(" · ") || "—"}</td>
                  <td className="px-3 py-1.5">
                    <Select
                      aria-label={`Import ${header} as`}
                      value={mapping[index] || ""}
                      onChange={(event) => setMapping((current) => current.map((value, i) => (i === index ? event.target.value : value)))}
                    >
                      <option value="">— Ignore this column —</option>
                      {fieldOptions.map((option) => (
                        <option key={option.value} value={option.value} disabled={used.has(option.value) && mapping[index] !== option.value}>
                          {option.label}
                        </option>
                      ))}
                    </Select>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {problems.length ? (
        <Notice tone="rose">
          {problems.map((problem) => (
            <p key={problem}>{problem}</p>
          ))}
        </Notice>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Products already in your store"
          value={options.existing}
          onChange={(event) => set("existing", event.target.value)}
          hint={options.existing === "update" ? "Price, cost, name, category… from the sheet; stock is not changed (use the Stock page)" : "Found by barcode, SKU, or name when there is no barcode"}
        >
          <option value="skip">Skip them (keep as they are)</option>
          <option value="update">Update them from the sheet</option>
        </Select>
        <Select label="Categories not in your store" value={options.newCategories} onChange={(event) => set("newCategories", event.target.value)} hint={`Rows with no category go to ${DEFAULT_CATEGORY}`}>
          <option value="create">Make them</option>
          <option value="default">Put those products in {DEFAULT_CATEGORY}</option>
        </Select>
        {hasStock ? (
          <PagedSelect
            label="Opening stock goes to"
            required
            value={options.stockLocationId}
            onChange={(next) => set("stockLocationId", next)}
            options={locations.map((location) => ({ value: String(location.id), label: `${location.name}${location.is_default ? " (default)" : ""}` }))}
            hint={mapped("location") ? "For rows with no Location; other rows use their own" : "The location this stock is at now"}
          />
        ) : null}
        {hasStock && (mapped("pack_size") || mapped("pack_price")) ? (
          <Select label="Stock of carton / pack products is counted in" value={options.stockUnit} onChange={(event) => set("stockUnit", event.target.value)} hint="e.g. 10 = 10 single items, or 10 full cartons">
            <option value="unit">Single items</option>
            <option value="pack">Full packs / cartons</option>
          </Select>
        ) : null}
        {mapped("discount") ? (
          <Select label="Discount column is" value={options.discountType} onChange={(event) => set("discountType", event.target.value)} hint={`A cell with % or ${currencySymbol()} is read as written`}>
            <option value="percentage">Percent (10 = 10% off)</option>
            <option value="fixed">Amount (10 = {withSymbol("10")} off)</option>
          </Select>
        ) : null}
      </div>
      {!hasStock ? <Notice tone="sky">No stock column is chosen: products are added with 0 stock. You can add stock later on the Stock page.</Notice> : null}
    </div>
  )
}

// ---------------------------------------------------------------- 3. check, 4. import

const FILTERS = [
  ["all", "All"],
  ["ready", "New"],
  ["update", "Updates"],
  ["skipped", "Skipped"],
  ["error", "Errors"],
  ["warning", "Warnings"],
]
const ROW_LIMIT = 300

function LinesTable({ lines, filter, setFilter, done = false }) {
  const counts = {
    all: lines.length,
    ready: lines.filter((line) => line.status === "ready").length,
    update: lines.filter((line) => line.status === "update").length,
    skipped: lines.filter((line) => line.status === "skipped" || line.status === "merged").length,
    error: lines.filter((line) => line.status === "error").length,
    warning: lines.filter((line) => line.status !== "error" && line.warnings.length).length,
  }
  const shown = lines.filter((line) =>
    filter === "all" ? true : filter === "warning" ? line.status !== "error" && line.warnings.length : filter === "skipped" ? line.status === "skipped" || line.status === "merged" : line.status === filter
  )
  const labels = done ? DONE_RESULT : RESULT
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.filter(([key]) => key === "all" || counts[key]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${filter === key ? "bg-slate-900 text-white dark:bg-brand-700" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
          >
            {label} {counts[key]}
          </button>
        ))}
      </div>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2.5">Row</th>
              <th className="px-3 py-2.5">Product</th>
              <th className="px-3 py-2.5 text-right">Price</th>
              <th className="px-3 py-2.5 text-right">Stock</th>
              <th className="px-3 py-2.5">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.slice(0, ROW_LIMIT).map((line) => {
              const stock = [...(line.stock?.values() || [])].reduce((sum, entry) => sum + entry.qty, 0)
              const label = labels[line.status] || RESULT.ready
              return (
                <tr key={line.rowNumber} className="align-top">
                  <td className="px-3 py-2 tabular-nums text-slate-500">{line.rowNumber}</td>
                  <td className="px-3 py-2">
                    <span className="font-medium text-slate-900">{line.title || <span className="text-slate-400">(no name)</span>}</span>
                    {line.variant ? <span className="text-slate-500"> — {line.variant}</span> : null}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{line.selling ?? (line.pack ? `${line.pack.price} / pack` : "—")}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{line.stock?.size ? stock : "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <Pill tone={label.tone}>{label.label}</Pill>
                        <span className={`text-xs ${line.status === "error" ? "text-rose-700" : "text-slate-600"}`}>{line.message}</span>
                      </span>
                      {line.status !== "error" && line.warnings.length ? (
                        <ul className="space-y-0.5 text-xs text-amber-800">
                          {line.warnings.map((warning) => (
                            <li key={warning} className="flex gap-1">
                              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {warning}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {shown.length > ROW_LIMIT ? <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">Showing the first {ROW_LIMIT} of {shown.length} rows — download the list to see them all.</p> : null}
        {!shown.length ? <p className="px-3 py-6 text-center text-sm text-slate-500">No rows here.</p> : null}
      </div>
    </div>
  )
}

function Stat({ label, value, tone = "text-slate-900" }) {
  return (
    <div className="rounded-lg border border-slate-200 px-3 py-2.5">
      <span className="block text-xs text-slate-500">{label}</span>
      <span className={`text-xl font-bold tabular-nums ${tone}`}>{value}</span>
    </div>
  )
}

function PreviewStep({ plan, filter, setFilter, options }) {
  const { totals } = plan
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="New products" value={totals.products} tone="text-emerald-700" />
        <Stat label="Variants in them" value={totals.variants} />
        <Stat label={options.existing === "update" ? "Updates" : "Already in store (skipped)"} value={options.existing === "update" ? totals.updates : totals.skipped} tone="text-sky-700" />
        <Stat label="Rows with errors" value={totals.errors} tone={totals.errors ? "text-rose-700" : "text-slate-900"} />
        <Stat label="Rows with warnings" value={totals.warnings} tone={totals.warnings ? "text-amber-700" : "text-slate-900"} />
      </div>
      {plan.newCategories.length ? (
        <Notice tone="sky">
          New categories that will be made: <b>{plan.newCategories.map((category) => category.name).join(", ")}</b>
        </Notice>
      ) : null}
      {totals.madeBarcodes ? <Notice tone="sky">{totals.madeBarcodes} product(s) have no barcode: a barcode is made for each (print labels from the product page).</Notice> : null}
      {totals.blankRows + totals.totalRows + totals.repeatedHeaders ? (
        <p className="text-xs text-slate-500">
          Left out: {[totals.blankRows && `${totals.blankRows} empty row(s)`, totals.totalRows && `${totals.totalRows} total row(s)`, totals.repeatedHeaders && `${totals.repeatedHeaders} repeated header row(s)`].filter(Boolean).join(", ")}.
        </p>
      ) : null}
      {totals.errors ? <Notice>Rows with errors are left out; the others are imported. After the import, download “Rows not imported”, fix them and upload that file.</Notice> : null}
      <LinesTable lines={plan.lines} filter={filter} setFilter={setFilter} />
    </div>
  )
}

function RunStep({ progress, result, plan, filter, setFilter }) {
  if (!result) {
    const percent = progress?.total ? Math.round((progress.done / progress.total) * 100) : 0
    return (
      <div className="space-y-4 py-6">
        <div className="flex items-center gap-3 text-sm text-slate-700">
          <Spinner size={20} /> {progress?.label || "Importing"}… {progress ? `${progress.done} of ${progress.total}` : ""}
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-xs text-slate-500">Keep this page open until it finishes. Stopping keeps what is already imported.</p>
      </div>
    )
  }
  return (
    <div className="space-y-4">
      {result.error ? <Notice tone="rose">The import stopped: {result.error}</Notice> : null}
      <div className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <CheckCircle2 className="h-5 w-5 text-emerald-600" /> Import finished
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Products added" value={result.created} tone="text-emerald-700" />
        <Stat label="Variants added" value={result.variants} />
        <Stat label="Products updated" value={result.updated} tone="text-sky-700" />
        <Stat label="Not imported" value={plan.lines.filter((line) => line.status === "error").length} tone={result.failed ? "text-rose-700" : "text-slate-900"} />
      </div>
      <LinesTable lines={plan.lines} filter={filter} setFilter={setFilter} done />
    </div>
  )
}
