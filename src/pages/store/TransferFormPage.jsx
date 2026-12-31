import { useEffect, useRef, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { ArrowLeft, ArrowRight, MapPin, Package, Trash2, Truck } from "lucide-react"
import { useLocationsQuery } from "../../features/catalog/catalogQuery.jsx"
import { ProductSearch, Thumb } from "../../features/catalog/ProductSearch.jsx"
import { packTotal } from "../../features/catalog/productForm.js"
import { useCreateStockTransfer, useUpdateStockTransfer } from "../../features/inventory/inventoryQuery.js"
import { stockNow, unitProblem } from "../../features/inventory/movementLines.js"
import { stockRowsOf, useLoadedProducts } from "../../features/inventory/useLoadedProducts.js"
import { useRefreshAll } from "../store2/common.jsx"
import { Button } from "../../ui/Button.jsx"
import { FormSection } from "../../ui/FormSection.jsx"
import { Input } from "../../ui/Input.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { Select } from "../../ui/Select.jsx"
import { PageLoader } from "../../ui/Spinner.jsx"
import { TickChips } from "../../ui/TickChips.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { useRowFromList } from "../../ui/cells.jsx"
import { unitShort, withUnit } from "../../ui/units.js"

/*
 * New stock transfer (/transfers/new) or edit one (/transfers/:transferNumber/edit — the same form, filled in,
 * sent to PATCH /stock-transfers/bulk as { items: [{ id, ...the same body }] }): from one location, several
 * products, to one or several branches, each with its own qty:
 * { from_location_id, note, destinations: [{ to_location_id, products: [{ product_id, variant_id?, qty }] }] }.
 *
 * A line is one product (or one variant): { key, productId, variantId, amounts: { [branch id]: { packs, loose } },
 * units: { [branch id]: qty } }. units = the qty of the transfer being edited, until its pack size is known.
 */

let nextKey = 1
const newLine = (productId, variantId, units = null) => ({ key: nextKey++, productId, variantId, amounts: {}, units })
const sameTarget = (a, b) => a.productId === b.productId && a.variantId === b.variantId
const round4 = (value) => Math.round(value * 10000) / 10000

/** The lines of a transfer that are still on the way: [{ productId, variantId, to, qty, title }]. */
const openLines = (transfer) =>
  (transfer?.destinations || []).flatMap((dest) =>
    (dest.products || [])
      .filter((line) => line.status !== "cancelled" && line.product)
      .map((line) => ({ productId: Number(line.product.id), variantId: line.product.variant ? Number(line.product.variant.id) : null, to: Number(dest.to_location?.id), qty: Number(line.qty || 0), title: line.product.title }))
  )

/** What a line sends to a location: { empty } | { error } | { qty } (in units). */
function amountResult(amount, target) {
  const packs = amount?.packs ?? ""
  const loose = amount?.loose ?? ""
  if (packs === "" && loose === "") return { empty: true }
  if (!Number.isInteger(Number(packs)) || Number(packs) < 0) return { error: "Packs must be a whole number, 0 or more" }
  if (!Number.isFinite(Number(loose)) || Number(loose) < 0) return { error: `${target.packSize ? "Loose units" : "Quantity"} must be 0 or more` }
  const qty = target.packSize ? packTotal(packs, loose, target.packSize) : round4(Number(loose))
  if (unitProblem(target, qty)) return { error: unitProblem(target, qty) }
  return qty ? { qty } : { empty: true }
}

/** Units as whole packs and the rest, the way a transfer moves them. */
const packsText = (qty, size) => {
  const packs = Math.floor(round4(qty / size))
  const rest = round4(qty - packs * size)
  return [packs ? `${packs} ${packs === 1 ? "pack" : "packs"}` : null, rest ? `${rest} loose` : null].filter(Boolean).join(" + ")
}

/** One branch a line goes to: how much, and its stock there before and after. */
function DestinationCell({ name, branch, target, amount, now, notSold, result, onChange }) {
  const short = unitShort(target.unit)
  // A pack-only product has no loose box, unless the transfer already holds some.
  const withLoose = !target.packSize || target.sellLoose || Boolean(Number(amount?.loose))
  const field = (key, label, props) => (
    <Input label={label} type="number" min="0" placeholder="0" aria-label={`${label}: ${name} to ${branch.name}`} value={amount?.[key] ?? ""} onChange={(event) => onChange(key, event.target.value)} {...props} />
  )
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 sm:p-4">
      <p className="mb-3 flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-900">
        <MapPin className="h-4 w-4 text-brand-700" aria-hidden="true" />
        {branch.name}
      </p>
      <div className={`grid gap-3 ${target.packSize && withLoose ? "grid-cols-2" : ""}`}>
        {target.packSize ? field("packs", "Packs", { step: "1", inputMode: "numeric" }) : null}
        {withLoose ? field("loose", target.packSize ? `Loose (${short})` : `Quantity (${short})`, { step: "any", inputMode: "decimal" }) : null}
      </div>
      <p className="mt-2.5 text-sm tabular-nums text-slate-600" aria-live="polite">
        {result.qty ? (
          <>
            Sends <span className="font-semibold text-slate-900">{withUnit(result.qty, target.unit)}</span>
            {target.packSize ? ` (${packsText(result.qty, target.packSize)})` : ""}. Has {now.qty}, will have {round4(now.qty + result.qty)}.
          </>
        ) : (
          `Has ${withUnit(now.qty, target.unit)} now`
        )}
      </p>
      {notSold ? <p className="mt-1 text-sm font-medium text-amber-700">This product is not sold at this location.</p> : null}
      {result.error ? <p role="alert" className="mt-1 text-sm font-medium text-rose-700">{result.error}</p> : null}
    </div>
  )
}

function BackToTransfers() {
  return (
    <Link to="/transfers" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700">
      <ArrowLeft className="h-4 w-4" />
      Back to transfers
    </Link>
  )
}

const emptyBox = "rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center text-sm text-slate-600"

export function TransferFormPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const refreshApi = useRefreshAll()
  const locationsQuery = useLocationsQuery()
  const createTransfer = useCreateStockTransfer()
  const updateTransfer = useUpdateStockTransfer()
  const saving = createTransfer.isPending || updateTransfer.isPending
  const { transferNumber } = useParams()
  const editing = Boolean(transferNumber)
  const transferQuery = useRowFromList("/api/v1/stock-transfers", editing ? transferNumber : "", editing ? { q: transferNumber } : {})
  const existing = editing ? transferQuery.row : null
  // Part received = its stock moved: it can no longer be changed.
  const locked = Boolean(existing?.destinations?.some((dest) => dest.products.some((line) => line.status === "completed")))

  const [fromId, setFromId] = useState("")
  const [toIds, setToIds] = useState([])
  const [note, setNote] = useState("")
  const [lines, setLines] = useState([])
  // Products picked whose lines are made once they are loaded: { id, variantId (a scanned variant) }.
  const [picking, setPicking] = useState([])
  const [error, setError] = useState("")
  // The location field saving was refused for: "from", "to" or "".
  const [missing, setMissing] = useState("")
  // The transfer as it was when the form was filled with it (once: a reload does not undo what was typed).
  const [original, setOriginal] = useState(null)
  const focusNext = useRef(null)

  // Edit: start from the transfer as it is (the lines still on the way).
  useEffect(() => {
    if (!existing || original) return
    const open = openLines(existing)
    const from = Number(existing.from_location?.id)
    const start = []
    for (const row of open) {
      let line = start.find((entry) => sameTarget(entry, row))
      if (!line) start.push((line = newLine(row.productId, row.variantId, {})))
      line.units[row.to] = (line.units[row.to] || 0) + row.qty
    }
    setFromId(String(from))
    setToIds([...new Set(open.map((row) => String(row.to)))])
    setNote(existing.note || "")
    setLines(start)
    setOriginal({ from, open })
  }, [existing, original])

  const { loaded, failed } = useLoadedProducts([...new Set([...lines.map((line) => line.productId), ...picking.map((row) => row.id)])])
  const loadedKey = [...loaded.keys()].join(",")
  useEffect(() => {
    // The units of the edited transfer as packs and loose units.
    const waiting = lines.filter((line) => line.units && loaded.has(line.productId))
    if (waiting.length) {
      setLines((current) =>
        current.map((line) => {
          if (!line.units || !loaded.has(line.productId)) return line
          const size = loaded.get(line.productId).targets.find((row) => row.variantId === line.variantId)?.packSize
          const amounts = Object.fromEntries(
            Object.entries(line.units).map(([to, qty]) => {
              const packs = size ? Math.floor(round4(qty / size)) : 0
              const rest = round4(qty - packs * (size || 0))
              return [to, size ? { packs: String(packs), loose: rest ? String(rest) : "" } : { packs: "", loose: String(qty) }]
            })
          )
          return { ...line, amounts, units: null }
        })
      )
    }
    const ready = picking.find((row) => loaded.has(row.id))
    if (!ready) return
    const targets = loaded.get(ready.id).targets
    const scanned = targets.filter((target) => target.variantId === ready.variantId)
    const fresh = (scanned.length ? scanned : targets.filter((target) => target.active)).map((target) => newLine(ready.id, target.variantId))
    // Already in the list: go to its line instead of a second one.
    const added = fresh.filter((line) => !lines.some((row) => sameTarget(row, line)))
    focusNext.current = lines.find((row) => fresh[0] && sameTarget(row, fresh[0]))?.key ?? added[0]?.key ?? null
    setLines((current) => [...current, ...added])
    setPicking((current) => current.filter((row) => row !== ready))
    // loaded is built on every render; loadedKey says when it changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picking, lines, loadedKey])
  useEffect(() => {
    if (focusNext.current == null) return
    const card = document.querySelector(`[data-line="${focusNext.current}"]`)
    if (!card) return
    focusNext.current = null
    // No locations chosen yet = no boxes to fill in: the search keeps the focus.
    const field = card.querySelector("input")
    if (!field) return
    field.focus()
  })

  // A branch switched off since still shows on the transfer that uses it.
  const used = new Set(original ? [original.from, ...original.open.map((row) => row.to)] : [])
  const branches = (locationsQuery.data || []).filter((row) => row.is_active !== false || used.has(Number(row.id)))
  const from = branches.find((row) => String(row.id) === fromId) || null
  const others = branches.filter((row) => String(row.id) !== fromId)
  const destinations = from ? others.filter((row) => toIds.includes(String(row.id))) : []

  const views = lines
    .filter((line) => loaded.has(line.productId) && !line.units)
    .map((line) => {
      const { product, targets, stock } = loaded.get(line.productId)
      const target = targets.find((row) => row.variantId === line.variantId)
      if (!target) return null
      const rows = stockRowsOf(stock, line.variantId)
      const at = (id) => stockNow(rows.find((row) => Number(row.location?.id) === Number(id)))
      const soldAt = (id) => product.location_scope !== "selected" || (product.location_ids || []).map(Number).includes(Number(id))
      const source = from ? at(from.id) : stockNow(null)
      // The stock left the source when the transfer was made: editing it, its own qty can be sent again.
      const held = original && from && original.from === Number(from.id) ? original.open.filter((row) => sameTarget(row, line)).reduce((sum, row) => sum + row.qty, 0) : 0
      const cells = destinations.map((branch) => ({ branch, now: at(branch.id), notSold: !soldAt(branch.id), result: amountResult(line.amounts[branch.id], target) }))
      const sending = round4(cells.reduce((sum, cell) => sum + (cell.result.qty || 0), 0))
      return { line, name: target.label ? `${product.title} · ${target.label}` : product.title, target, source, held, have: round4(source.qty + held), cells, sending }
    })
    .filter(Boolean)
  // Lines that cannot be shown must not be dropped from the transfer without a word.
  const unknown = lines.filter((line) => !views.some((view) => view.line === line))
  const unknownBroken = unknown.filter((line) => loaded.has(line.productId) ? !line.units : failed.some((row) => row.id === line.productId))
  const loadingLines = unknown.length > unknownBroken.length || picking.some((row) => !failed.some((bad) => bad.id === row.id))
  const pickingFailed = picking.filter((row) => failed.some((bad) => bad.id === row.id))
  const sent = views.filter((view) => view.sending > 0)
  const totalTo = (id) => round4(views.reduce((sum, view) => sum + (view.cells.find((cell) => cell.branch.id === id)?.result.qty || 0), 0))

  function pickFrom(value) {
    setError("")
    setMissing("")
    setFromId(value)
    // The source cannot also be a destination; with only one other location there is nothing to choose.
    const rest = branches.filter((row) => String(row.id) !== value)
    setToIds((current) => (value && rest.length === 1 ? [String(rest[0].id)] : current.filter((id) => id !== value)))
  }
  const patchAmount = (key, branchId, field, value) => {
    setError("")
    setLines((current) => current.map((line) => (line.key === key ? { ...line, amounts: { ...line.amounts, [branchId]: { packs: "", loose: "", ...line.amounts[branchId], [field]: value } } } : line)))
  }
  const removeLine = (key) => {
    setError("")
    setLines((current) => current.filter((line) => line.key !== key))
  }

  async function save(event) {
    event.preventDefault()
    if (saving) return
    setError("")
    if (!from || !destinations.length) {
      setMissing(from ? "to" : "from")
      document.querySelector(from ? "#transfer-to button, #transfer-to input" : "#transfer-from")?.focus()
      return setError(from ? "Choose at least one location to send to." : "Choose the location the stock leaves from.")
    }
    if (loadingLines) return setError("Wait until every product has loaded.")
    if (unknownBroken.length) return setError("A product of this transfer could not be loaded. Remove it, or reload the page.")
    if (!lines.length) return setError("Add at least one product.")
    if (views.some((view) => view.cells.some((cell) => cell.result.error))) return setError("Fix the quantities marked in red.")
    const over = views.find((view) => view.sending > view.have)
    if (over) return setError(`${over.name}: only ${withUnit(over.have, over.target.unit)} at ${from.name}, ${over.sending} sent.`)
    if (!sent.length) return setError("Enter a quantity for at least one product.")
    const nothing = destinations.find((branch) => !totalTo(branch.id))
    if (nothing) return setError(`Nothing goes to ${nothing.name}: enter a quantity, or untick it.`)

    const body = {
      from_location_id: from.id,
      note: note.trim() || null,
      destinations: destinations.map((branch) => ({
        to_location_id: branch.id,
        products: sent
          .map((view) => ({ line: view.line, qty: view.cells.find((cell) => cell.branch.id === branch.id).result.qty }))
          .filter((row) => row.qty)
          .map(({ line, qty }) => ({ product_id: line.productId, ...(line.variantId != null ? { variant_id: line.variantId } : {}), qty })),
      })),
    }
    try {
      if (editing) await updateTransfer.mutateAsync({ id: Number(transferNumber), ...body })
      else await createTransfer.mutateAsync(body)
      refreshApi()
      toast(editing ? `Transfer #${transferNumber} updated` : "Transfer created")
      navigate("/transfers")
    } catch (err) {
      setError(err.message)
    }
  }

  if (locationsQuery.isPending || (editing && transferQuery.isPending)) return <PageLoader label="Loading…" />
  const loadError = locationsQuery.error?.message || (editing && transferQuery.error?.message)
  if (loadError || (editing && (!existing || locked))) {
    return (
      <section className="space-y-6">
        <BackToTransfers />
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {loadError || (existing ? `Transfer #${transferNumber} has been received in part or in full, so its stock has moved: it can no longer be edited.` : `Transfer #${transferNumber} was not found.`)}
        </p>
      </section>
    )
  }

  return (
    <section className="space-y-6">
      <BackToTransfers />
      <PageHeader
        section="Inventory"
        title={editing ? `Edit transfer #${transferNumber}` : "New stock transfer"}
        description={editing ? "Saving replaces what is on the way with what you see here." : "The stock leaves the source as soon as you create the transfer, and arrives when the other location receives it."}
      />

      <form
        onSubmit={save}
        // Enter in a number box (or a scanner's) must not send a half filled transfer.
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target.tagName === "INPUT") event.preventDefault()
        }}
        className="product-form space-y-6"
      >
        <FormSection icon={Truck} title="From and to" description="Where the stock leaves from, and where it goes.">
          {branches.length < 2 ? (
            <p className={emptyBox}>A transfer needs two locations. Add another one under Locations.</p>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              <Select id="transfer-from" label="From location *" error={missing === "from" ? "Choose the location the stock leaves from" : ""} value={fromId} onChange={(event) => pickFrom(event.target.value)}>
                <option value="">Choose the location</option>
                {branches.map((row) => (
                  <option key={row.id} value={row.id}>{row.name}</option>
                ))}
              </Select>
              <Input label="Note (optional)" value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. Weekly refill" />
              <div id="transfer-to" className="md:col-span-2">
                <p className="mb-1.5 text-sm font-semibold text-slate-700">Send to *</p>
                {from ? (
                  <TickChips options={others.map((row) => ({ value: row.id, label: row.name }))} value={toIds} onChange={(next) => { setError(""); setMissing(""); setToIds(next) }} />
                ) : (
                  <p className="text-sm text-slate-600">Choose the source location first.</p>
                )}
                {missing === "to" ? <p className="mt-1 text-xs font-medium text-rose-700">Choose at least one location to send to</p> : null}
              </div>
            </div>
          )}
        </FormSection>

        <FormSection icon={Package} title="Products" description="Search or scan each product, then enter how much goes to each location. A product left empty is not sent.">
          <div className="space-y-4">
            <ProductSearch
              label="Add a product"
              placeholder="Search by name, SKU or barcode, or scan it"
              addedIds={lines.map((line) => line.productId)}
              onPick={(row) => { setError(""); setPicking((current) => [...current, { id: row.id, variantId: row.matched_variant ? Number(row.matched_variant.id) : undefined }]) }}
            />
            {pickingFailed.map((row) => (
              <p key={row.id} role="alert" className="text-sm font-medium text-rose-700">Product #{row.id} could not be loaded: {failed.find((bad) => bad.id === row.id).message}</p>
            ))}
            {unknownBroken.map((line) => (
              <div key={line.key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3">
                <p role="alert" className="text-sm font-medium text-rose-700">
                  {original?.open.find((row) => sameTarget(row, line))?.title || `Product #${line.productId}`} could not be loaded{failed.find((row) => row.id === line.productId) ? `: ${failed.find((row) => row.id === line.productId).message}` : "."}
                </p>
                <Button variant="ghost" onClick={() => removeLine(line.key)}><Trash2 className="h-4 w-4" aria-hidden="true" /> Remove</Button>
              </div>
            ))}
            {views.map(({ line, name, target, source, held, have, cells, sending }) => (
              <div key={line.key} data-line={line.key} className={`overflow-hidden rounded-xl border bg-white ${sending > have ? "border-rose-400" : "border-slate-300"}`}>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-slate-200 bg-slate-100 px-4 py-3">
                  <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
                    <Thumb src={target.image} title={name} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-950" title={name}>{name}</p>
                      <p className="truncate text-xs text-slate-600">
                        {target.sku}
                        {target.packSize ? ` · pack of ${withUnit(target.packSize, target.unit)}` : ""}
                      </p>
                    </div>
                  </div>
                  {from ? <div className="max-sm:order-1">
                    <p className="text-xs text-slate-600">At {from.name}</p>
                    <p className="text-sm font-semibold tabular-nums text-slate-900">
                      {withUnit(have, target.unit)}
                      {target.packSize && !held ? <span className="font-normal text-slate-600"> ({source.packs} packs + {source.loose})</span> : null}
                      {held ? <span className="font-normal text-slate-600"> (with this transfer's {held})</span> : null}
                    </p>
                  </div> : null}
                  {from ? <div className="max-sm:order-1">
                    <p className="text-xs text-slate-600">Left after</p>
                    <p className={`text-sm font-semibold tabular-nums ${sending > have ? "text-rose-700" : "text-slate-900"}`} aria-live="polite">{withUnit(round4(have - sending), target.unit)}</p>
                  </div> : null}
                  <Button variant="icon" title="Remove" aria-label={`Remove ${name}`} onClick={() => removeLine(line.key)}>
                    <Trash2 className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  </Button>
                </div>
                {!cells.length ? <p className="px-4 py-3 text-sm text-slate-600">{from ? "Choose where it goes above, then enter how much." : "Choose the locations above, then enter how much goes to each."}</p> : null}
                <div className={`grid gap-3 ${cells.length ? "p-4" : ""} ${cells.length > 2 ? "md:grid-cols-2 2xl:grid-cols-3" : cells.length > 1 ? "md:grid-cols-2" : ""}`}>
                  {cells.map((cell) => (
                    <DestinationCell key={cell.branch.id} {...cell} name={name} target={target} amount={line.amounts[cell.branch.id]} onChange={(field, value) => patchAmount(line.key, cell.branch.id, field, value)} />
                  ))}
                </div>
                {sending > have ? <p role="alert" className="px-4 pb-4 text-sm font-medium text-rose-700">Only {withUnit(have, target.unit)} at {from.name}, {sending} sent.</p> : null}
              </div>
            ))}
            {loadingLines ? <p className="text-sm text-slate-600">Loading products…</p> : null}
          </div>
        </FormSection>

        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-t-xl border border-slate-200 bg-white px-4 py-3 shadow-[0_-4px_12px_rgba(16,24,40,0.08)] sm:px-6">
          {error ? (
            <p role="alert" className="min-w-0 flex-1 basis-60 rounded-lg border border-rose-300 bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700">{error}</p>
          ) : (
            <p className="mr-auto flex min-w-0 flex-wrap items-center gap-x-2 text-sm tabular-nums text-slate-700" aria-live="polite">
              {sent.length ? (
                <>
                  <span>{sent.length} {sent.length === 1 ? "product" : "products"}, {round4(sent.reduce((sum, view) => sum + view.sending, 0))} units</span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">{from?.name} <ArrowRight className="h-4 w-4" aria-label="to" /> {destinations.map((branch) => branch.name).join(", ")}</span>
                </>
              ) : (
                lines.length && !destinations.length ? "Choose the locations to send these products" : "Nothing entered yet"
              )}
            </p>
          )}
          <Link to="/transfers" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Cancel
          </Link>
          <Button type="submit" className="min-h-11 px-5" disabled={saving}>{saving ? "Saving…" : editing ? "Save transfer" : "Create transfer"}</Button>
        </div>
      </form>
    </section>
  )
}
