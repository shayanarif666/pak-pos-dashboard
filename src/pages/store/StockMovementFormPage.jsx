import { useEffect, useMemo, useRef, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { useQueries } from "@tanstack/react-query"
import { ArrowLeft, ClipboardCheck, CopyPlus, PackageMinus, PackagePlus, Trash2, Truck, Undo2 } from "lucide-react"
import { useAuth } from "../../auth/AuthContext.jsx"
import { resolveDashboardLocation } from "../../features/catalog/dashboardLocation.js"
import { useLocationsQuery } from "../../features/catalog/catalogQuery.jsx"
import { ProductSearch, Thumb } from "../../features/catalog/ProductSearch.jsx"
import { useCreateStockMovementsBulk, useSuppliersQuery } from "../../features/inventory/inventoryQuery.js"
import { LOSS_REASONS, MOVEMENT_KINDS, lineItem, lineResult, stockNow, targetsOf } from "../../features/inventory/movementLines.js"
import { useStaffQuery } from "../../features/operations/operationsQuery.js"
import { apiGet, withQuery } from "../../lib/http.js"
import { useRefreshAll } from "../store2/common.jsx"
import { Button } from "../../ui/Button.jsx"
import { Input } from "../../ui/Input.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { Select } from "../../ui/Select.jsx"
import { PageLoader } from "../../ui/Spinner.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { unitShort, withUnit } from "../../ui/units.js"

/*
 * New stock movement (/movements/new). One entry = one thing that happened at one branch:
 *   1. what happened (sets the type and the reason), 2. its details once, 3. the products, a line each.
 * Saved with POST /stock-movements/bulk, one item per line. Lines the API refuses stay in the form with
 * their message; the saved ones leave it, so nothing is saved twice.
 */

const KIND_ICONS = { receive: PackagePlus, loss: PackageMinus, supplier_return: Truck, customer_return: Undo2, count: ClipboardCheck }

let nextKey = 1
const newLine = (productId, variantId) => ({ key: nextKey++, productId, variantId, packs: "", loose: "", expiry_date: "", lot_id: "", base: null })
const sameTarget = (a, b) => a.productId === b.productId && a.variantId === b.variantId
const signed = (value) => (value > 0 ? `+${value}` : String(value).replace("-", "−"))

function Step({ number, title, hint, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.08)] sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white" aria-hidden="true">{number}</span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-6 text-slate-950">{title}</h2>
          {hint ? <p className="text-sm text-slate-600">{hint}</p> : null}
        </div>
      </div>
      {children}
    </section>
  )
}

/** A cell of a line: its label shows only when the lines are cards (small screens). */
function Cell({ label, children, className = "" }) {
  return (
    <div className={className}>
      <span className="mb-1 block text-xs font-semibold text-slate-600 xl:hidden">{label}</span>
      {children}
    </div>
  )
}

const cellInput = "h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 outline-none disabled:opacity-60"

/** The columns of the lines for a kind of entry (the grid from xl up). */
const columnsOf = (kind) =>
  ["minmax(11rem,1fr)", "8rem", "6.5rem", "7rem", ...(kind.mode === "in" ? ["10rem"] : kind.mode === "out" ? ["12rem"] : []), "7rem", kind.mode === "count" ? "2.75rem" : "5.5rem"].join(" ")

function MovementLine({ line, kind, target, title, now, after, result, error, notSold, onChange, onRemove, onRepeat }) {
  const name = target.label ? `${title} · ${target.label}` : title
  const short = unitShort(target.unit)
  const withLoose = !target.packSize || target.sellLoose
  const shown = kind.mode === "count" && line.base ? line.base : now
  const count = kind.mode === "count"
  // The first number typed in a count keeps the stock it was counted against.
  const type = (field) => (event) => {
    const next = { ...line, [field]: event.target.value }
    onChange({ [field]: event.target.value, base: next.packs === "" && next.loose === "" ? null : line.base || now })
  }
  const number = (field, label, props) => (
    <input id={`${field}-${line.key}`} type="number" min="0" inputMode="decimal" placeholder="0" aria-label={`${label}: ${name}`} disabled={notSold} value={line[field]} onChange={type(field)} className={cellInput} {...props} />
  )
  return (
    <div className="px-3 py-4 sm:px-4 xl:py-3">
      <div className="grid grid-cols-2 items-end gap-3 xl:items-center xl:[grid-template-columns:var(--cols)]">
        <div className="col-span-2 flex min-w-0 items-center gap-3 xl:col-span-1">
          <Thumb src={target.image} title={name} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900" title={name}>{name}</p>
            <p className="truncate text-xs text-slate-500">
              {target.sku}
              {target.packSize ? ` · pack of ${withUnit(target.packSize, target.unit)}` : ""}
            </p>
          </div>
        </div>
        <Cell label={count ? "In the system" : "In stock now"} className="col-span-2 xl:col-span-1">
          <p className="text-sm tabular-nums text-slate-900">{withUnit(shown.qty, target.unit)}</p>
          {target.packSize ? <p className="text-xs tabular-nums text-slate-500">{shown.packs} packs + {shown.loose}</p> : null}
        </Cell>
        {target.packSize ? <Cell label={count ? "Packs on the shelf" : "Packs"}>{number("packs", "Packs", { step: "1", inputMode: "numeric" })}</Cell> : <span className="hidden text-center text-slate-400 xl:block" aria-hidden="true">—</span>}
        {withLoose ? (
          <Cell label={target.packSize ? `Loose (${short})` : `Quantity (${short})`}>{number("loose", target.packSize ? "Loose units" : "Quantity", { step: "any" })}</Cell>
        ) : (
          <span className="hidden text-center text-slate-400 xl:block" aria-hidden="true">—</span>
        )}
        {kind.mode === "in" ? (
          <Cell label="Expiry (optional)">
            <input type="date" aria-label={`Expiry: ${name}`} disabled={notSold} value={line.expiry_date} onChange={(event) => onChange({ expiry_date: event.target.value })} className={cellInput} />
          </Cell>
        ) : null}
        {kind.mode === "out" ? (
          <Cell label="Take from" className="col-span-2 xl:col-span-1">
            <select aria-label={`Take from: ${name}`} disabled={notSold || !now.lots.length} value={line.lot_id} onChange={(event) => onChange({ lot_id: event.target.value })} className={cellInput}>
              <option value="">Soonest expiry first</option>
              {now.lots.map((lot, index) => (
                <option key={lot.id} value={lot.id}>
                  #{index + 1} · {Number(lot.qty)} left · {lot.expiry_date ? `exp. ${lot.expiry_date}` : "no expiry"}
                </option>
              ))}
            </select>
          </Cell>
        ) : null}
        <Cell label={count ? "Difference" : "Stock after"}>
          <p className={`text-sm font-semibold tabular-nums ${after < 0 ? "text-rose-700" : "text-slate-900"}`} aria-live="polite">
            {result.row === undefined ? <span className="font-normal text-slate-400">—</span> : count ? (result.delta ? signed(result.delta) : result.row ? "Pack opened" : "Matches") : withUnit(after, target.unit)}
          </p>
        </Cell>
        <div className="col-start-2 flex justify-end gap-1 xl:col-start-auto">
          {count ? null : (
            <Button variant="icon" title={kind.mode === "in" ? "Add another expiry date" : "Take from another stock entry"} aria-label={`${kind.mode === "in" ? "Add another expiry date" : "Take from another stock entry"}: ${name}`} onClick={onRepeat}>
              <CopyPlus className="h-4 w-4" aria-hidden="true" />
            </Button>
          )}
          <Button variant="icon" title="Remove" aria-label={`Remove ${name}`} onClick={onRemove}>
            <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
          </Button>
        </div>
      </div>
      {notSold ? <p className="mt-2 text-sm font-medium text-amber-700">Not sold at this branch: it will not be saved.</p> : error ? <p role="alert" className="mt-2 text-sm font-medium text-rose-700">{error}</p> : null}
    </div>
  )
}

export function StockMovementFormPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const refreshApi = useRefreshAll()
  const isAdmin = auth.user.role === "store_admin"
  const ownLocation = resolveDashboardLocation(auth)
  const locationsQuery = useLocationsQuery({ enabled: isAdmin })
  const suppliersQuery = useSuppliersQuery()
  const staffQuery = useStaffQuery()
  const saveBulk = useCreateStockMovementsBulk()

  // The admin picks the branch; a manager works at their own (the API uses it when none is named).
  const branches = useMemo(() => (locationsQuery.data || []).filter((row) => row.is_active !== false), [locationsQuery.data])
  const [branchId, setBranchId] = useState("")
  const branch = isAdmin ? (branches.length === 1 ? branches[0] : branches.find((row) => String(row.id) === branchId) || null) : ownLocation

  const [kindValue, setKindValue] = useState("receive")
  const kind = MOVEMENT_KINDS.find((row) => row.value === kindValue)
  const [reason, setReason] = useState("damage")
  const [supplierId, setSupplierId] = useState("")
  const [note, setNote] = useState("")
  const [staffId, setStaffId] = useState("")
  const [lines, setLines] = useState([])
  // Products picked whose lines are made once they are loaded: { id, variantId (a scanned variant) }.
  const [picking, setPicking] = useState([])
  const [errors, setErrors] = useState({})
  const [error, setError] = useState("")
  const focusNext = useRef(null)

  // Each product with its packs and variants, and its stock at every branch (kept fresh by the live sync).
  const productIds = [...new Set([...lines.map((line) => line.productId), ...picking.map((row) => row.id)])]
  const one = (path, params = {}) => ({ queryKey: ["api", path, params], queryFn: async () => { const json = await apiGet(withQuery(path, params), { auth: true }); return { data: json.data ?? null, rows: Array.isArray(json.data) ? json.data : [], pagination: json.pagination || null } } })
  const productQueries = useQueries({ queries: productIds.map((id) => one(`/api/v1/products/${id}`)) })
  const stockQueries = useQueries({ queries: productIds.map((id) => one("/api/v1/products/stock", { product_id: id, limit: 1 })) })
  const loaded = new Map()
  const failedLoads = []
  productIds.forEach((id, index) => {
    const product = productQueries[index].data?.data
    const problem = productQueries[index].error || stockQueries[index].error
    if (product && stockQueries[index].data) loaded.set(id, { product, targets: targetsOf(product), stock: stockQueries[index].data.rows[0]?.product || null })
    else if (problem) failedLoads.push({ id, message: problem.message })
  })
  const loadedKey = [...loaded.keys()].join(",")

  const addLines = (fresh) => {
    // Already in the list: go to its line instead of a second one.
    const added = fresh.filter((line) => !lines.some((row) => sameTarget(row, line)))
    focusNext.current = lines.find((row) => sameTarget(row, fresh[0]))?.key ?? added[0]?.key ?? null
    setLines((current) => [...current, ...added])
  }
  useEffect(() => {
    const ready = picking.find((row) => loaded.has(row.id))
    if (!ready) return
    const targets = loaded.get(ready.id).targets
    const scanned = targets.filter((target) => target.variantId === ready.variantId)
    addLines((scanned.length ? scanned : targets).map((target) => newLine(ready.id, target.variantId)))
    setPicking((current) => current.filter((row) => row !== ready))
    // loaded is built on every render; loadedKey says when it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking, loadedKey])
  useEffect(() => {
    if (focusNext.current == null) return
    const field = document.getElementById(`packs-${focusNext.current}`) || document.getElementById(`loose-${focusNext.current}`)
    if (!field) return
    focusNext.current = null
    field.focus()
  })

  const branchNumber = branch ? Number(branch.id) : null
  // One view per line: its product, its stock at the branch and what it does.
  const views = lines
    .filter((line) => loaded.has(line.productId))
    .map((line) => {
      const { product, targets, stock } = loaded.get(line.productId)
      const target = targets.find((row) => row.variantId === line.variantId)
      if (!target) return null
      const held = line.variantId == null ? stock : (stock?.variants || []).find((row) => Number(row.id) === line.variantId)
      // A manager's reply holds their own branch only.
      const row = isAdmin ? (held?.stock || []).find((entry) => Number(entry.location?.id) === branchNumber) : held?.stock?.[0]
      const now = stockNow(row)
      const notSold = isAdmin && product.location_scope === "selected" && !(product.location_ids || []).map(Number).includes(branchNumber)
      return { line, title: product.title, target, now, notSold, result: notSold ? { empty: true } : lineResult(kind, line, target, now) }
    })
    .filter(Boolean)
  const afterOf = (view) => Math.round((view.now.qty + views.filter((row) => sameTarget(row.line, view.line)).reduce((sum, row) => sum + (row.result.delta || 0), 0)) * 10000) / 10000
  const filled = views.filter((view) => view.result.row !== undefined)
  const toSave = filled.filter((view) => view.result.row)
  const units = Math.round(toSave.reduce((sum, view) => sum + Math.abs(view.result.delta), 0) * 10000) / 10000

  const clearError = (key) => setErrors((current) => (current[key] ? { ...current, [key]: undefined } : current))
  const patchLine = (key, fields) => {
    clearError(key)
    setError("")
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...fields } : line)))
  }
  // Another kind means other numbers (received ≠ counted): the products stay, the numbers are cleared.
  const resetLines = (fields) => {
    setErrors({})
    setError("")
    setLines((current) => current.map((line) => ({ ...line, ...fields })))
  }
  const pickKind = (value) => {
    if (value === kindValue) return
    setKindValue(value)
    resetLines({ packs: "", loose: "", expiry_date: "", lot_id: "", base: null })
  }
  const pickBranch = (value) => {
    setBranchId(value)
    // A count belongs to the branch it was made at.
    resetLines({ lot_id: "", base: null, ...(kind.mode === "count" ? { packs: "", loose: "" } : {}) })
  }
  const repeat = (line) => {
    const copy = newLine(line.productId, line.variantId)
    focusNext.current = copy.key
    setLines((current) => current.flatMap((row) => (row.key === line.key ? [row, copy] : [row])))
  }

  async function save(event) {
    event.preventDefault()
    if (saveBulk.isPending) return
    setError("")
    if (!branch) return setError("Choose the branch.")
    if (!lines.length) return setError("Add at least one product.")
    const problems = {}
    for (const view of views) {
      if (view.result.error) problems[view.line.key] = view.result.error
      else if (kind.mode === "out" && view.result.delta && afterOf(view) < 0) problems[view.line.key] = `Only ${withUnit(view.now.qty, view.target.unit)} in stock.`
    }
    setErrors(problems)
    if (Object.keys(problems).length) return setError("Fix the lines marked in red.")
    if (!filled.length) return setError(kind.mode === "count" ? "Enter what you counted for at least one product." : "Enter a quantity for at least one product.")
    if (!toSave.length) return setError("The count matches the system: there is nothing to save.")

    const body = {
      ...(staffId ? { staffId } : {}),
      items: toSave.map((view) => lineItem(kind, view.line, view.result.row, { locationId: isAdmin ? branch.id : null, reason, supplierId, note: note.trim() })),
    }
    let failed
    try {
      failed = (await saveBulk.mutateAsync(body))?.failed || []
    } catch (err) {
      // Every line was refused: each has its own message.
      failed = err.body?.failed || []
      if (!failed.length) return setError(err.message)
    }
    refreshApi()
    if (!failed.length) {
      toast(kind.done)
      navigate("/movements")
      return
    }
    const refused = Object.fromEntries(failed.map((row) => [toSave[row.index]?.line.key, row.message]))
    const savedKeys = new Set(toSave.map((view) => view.line.key).filter((key) => !(key in refused)))
    setLines((current) => current.filter((line) => !savedKeys.has(line.key)))
    setErrors(refused)
    const left = Object.keys(refused).length
    setError(`${savedKeys.size ? `${savedKeys.size} saved. ` : ""}${left} ${left === 1 ? "line was" : "lines were"} not saved: see the message at the line.`)
  }

  if (isAdmin && locationsQuery.isPending) return <PageLoader label="Loading…" />

  const staff = (staffQuery.data || []).filter((row) => row.is_active !== false && row.id !== auth.user.id)
  const count = kind.mode === "count"
  const heads = ["Product", count ? "In the system" : "In stock now", count ? "Packs counted" : "Packs", count ? "Units counted" : "Loose / qty", ...(kind.mode === "in" ? ["Expiry (optional)"] : kind.mode === "out" ? ["Take from"] : []), count ? "Difference" : "Stock after", ""]
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`

  return (
    <section className="space-y-6">
      <Link to="/movements" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft className="h-4 w-4" />
        Back to stock movements
      </Link>
      <PageHeader section="Inventory" title="Record stock movement" description="One entry is one thing that happened at one branch, for as many products as you need." />

      <form
        onSubmit={save}
        // Enter in a number box (or a scanner's) must not save a half filled entry.
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target.tagName === "INPUT") event.preventDefault()
        }}
        className="product-form space-y-6"
      >
        <Step number={1} title="What happened?">
          <div role="radiogroup" aria-label="What happened?" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {MOVEMENT_KINDS.map((row) => {
              const Icon = KIND_ICONS[row.value]
              const on = row.value === kindValue
              return (
                <button
                  key={row.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => pickKind(row.value)}
                  className={`flex items-center gap-3 rounded-lg border px-4 py-3 text-left transition xl:flex-col xl:items-start ${on ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-slate-300 bg-white hover:bg-slate-50"}`}
                >
                  <Icon className={`h-6 w-6 shrink-0 ${on ? "text-brand-700" : "text-slate-500"}`} aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold text-slate-900">{row.title}</span>
                    <span className="block text-xs text-slate-600">{row.hint}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </Step>

        <Step number={2} title="Details" hint="Once for the whole entry.">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {isAdmin && branches.length !== 1 ? (
              <Select label="Branch *" value={branchId} onChange={(event) => pickBranch(event.target.value)}>
                <option value="">Choose the branch</option>
                {branches.map((row) => (
                  <option key={row.id} value={row.id}>{row.name}</option>
                ))}
              </Select>
            ) : (
              <div>
                <span className="mb-1.5 block text-sm font-semibold text-slate-700">Branch</span>
                <p className="flex min-h-11 items-center text-sm text-slate-900">{branch?.name || "No branch on this account"}</p>
              </div>
            )}
            {kind.reasons ? (
              <Select label="Reason" value={reason} onChange={(event) => setReason(event.target.value)}>
                {kind.reasons.map((value) => (
                  <option key={value} value={value}>{LOSS_REASONS[value]}</option>
                ))}
              </Select>
            ) : null}
            {kind.supplier ? (
              <Select label="Supplier (optional)" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
                <option value="">No supplier</option>
                {(suppliersQuery.data || []).filter((row) => row.is_active !== false).map((row) => (
                  <option key={row.id} value={row.id}>{row.name}</option>
                ))}
              </Select>
            ) : null}
            <Input label={kind.value === "receive" ? "Bill number or note (optional)" : "Note (optional)"} placeholder={kind.supplier ? "e.g. Bill #4521" : count ? "e.g. Monthly count" : "e.g. Broke while unloading"} value={note} onChange={(event) => setNote(event.target.value)} />
            <Select label="Done by" value={staffId} onChange={(event) => setStaffId(event.target.value)}>
              <option value="">Me ({auth.user.name})</option>
              {staff.map((row) => (
                <option key={row.id} value={row.id}>{row.name} · {String(row.role || "").replaceAll("_", " ")}</option>
              ))}
            </Select>
          </div>
        </Step>

        <Step number={3} title="Products" hint={count ? "Enter what is on the shelf now. The difference is worked out for you." : "Search or scan each product, then enter how much. A line left empty is skipped."}>
          {!branch ? (
            <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm text-slate-600">Choose the branch above to add products.</p>
          ) : (
            <div className="space-y-4">
              <ProductSearch
                label="Add a product"
                placeholder="Search by name, SKU or barcode, or scan it"
                addedIds={lines.map((line) => line.productId)}
                onPick={(row) => setPicking((current) => [...current, { id: row.id, variantId: row.matched_variant ? Number(row.matched_variant.id) : undefined }])}
              />
              {failedLoads.map((row) => (
                <p key={row.id} role="alert" className="text-sm font-medium text-rose-700">Product #{row.id} could not be loaded: {row.message}</p>
              ))}
              {picking.some((row) => !failedLoads.some((bad) => bad.id === row.id)) ? <p className="text-sm text-slate-600">Loading product…</p> : null}
              {views.length ? (
                <div className="overflow-hidden rounded-xl border border-slate-200" style={{ "--cols": columnsOf(kind) }}>
                  <div className="hidden gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600 xl:grid xl:[grid-template-columns:var(--cols)]" aria-hidden="true">
                    {heads.map((head, index) => <span key={index}>{head}</span>)}
                  </div>
                  <div className="divide-y divide-slate-200">
                    {views.map((view) => (
                      <MovementLine
                        key={view.line.key}
                        {...view}
                        kind={kind}
                        after={afterOf(view)}
                        error={errors[view.line.key]}
                        onChange={(fields) => patchLine(view.line.key, fields)}
                        onRemove={() => setLines((current) => current.filter((line) => line.key !== view.line.key))}
                        onRepeat={() => repeat(view.line)}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </Step>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-t-xl border border-slate-200 bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(16,24,40,0.08)] sm:px-6">
          {error ? (
            <p role="alert" className="min-w-0 flex-1 basis-60 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{error}</p>
          ) : (
            <p className="mr-auto text-sm tabular-nums text-slate-700" aria-live="polite">
              {filled.length
                ? [count ? `${filled.length} counted, ${toSave.length} different` : `${plural(filled.length, "line")}, ${plural(units, "unit")}`, branch?.name].filter(Boolean).join(" · ")
                : "Nothing entered yet"}
            </p>
          )}
          <Link to="/movements" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Cancel
          </Link>
          <Button type="submit" className="min-h-11 px-5" disabled={saveBulk.isPending}>{saveBulk.isPending ? "Saving…" : kind.submit}</Button>
        </div>
      </form>
    </section>
  )
}
