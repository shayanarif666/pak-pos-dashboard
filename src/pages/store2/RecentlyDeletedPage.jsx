import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { RotateCcw, TriangleAlert } from "lucide-react"
import { useAuth } from "../../auth/AuthContext.jsx"
import { useApiOne } from "../../lib/apiList.js"
import { apiPost } from "../../lib/http.js"
import { Button } from "../../ui/Button.jsx"
import { DateCell, PersonCell, dateTime } from "../../ui/cells.jsx"
import { presetRange } from "../../ui/FilterBar.jsx"
import { useLookup } from "../../ui/FilterDrawer.jsx"
import { ListPage } from "../../ui/ListPage.jsx"
import { Modal, ModalCard } from "../../ui/Modal.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { LOCATIONS_FILTER, useRefreshAll } from "./common.jsx"

const PATH = "/api/v1/deleted-items"

/* type: [name, where it is listed, true = only the store admin deletes it]. */
const TYPES = {
  product: ["Product", "/products"],
  variant: ["Variant", "/products"],
  category: ["Category", "/categories"],
  supplier: ["Supplier", "/suppliers"],
  customer: ["Customer", "/customers"],
  staff: ["Staff member", "/staff"],
  location: ["Location", "/locations", true],
  tax: ["Tax", "/settings/taxes", true],
  order_discount: ["Order discount", "/discounts"],
  bulk_discount: ["Bulk discount", "/discounts?tab=bulk"],
  bundle_discount: ["Bundle discount", "/discounts?tab=bundle"],
  stock_movement: ["Stock movement", "/movements"],
  stock_transfer: ["Stock transfer", "/transfers", true],
  cash_movement: ["Cash movement", "/cash-movements"],
  batch: ["Batch", "/batches"],
  staff_session: ["Staff session", "/sessions"],
}
const typeName = (row) => TYPES[row.type]?.[0] || row.type_label
const sourceOf = (row) => (row.channel === "pos" ? "POS" : row.channel === "web" ? "Portal" : "")
const dash = <span className="text-slate-400">—</span>

/** What the restore will do, or why it cannot be done; asked from the API when it opens. */
function RestoreDialog({ row, onClose }) {
  const [also, setAlso] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const { toast } = useToast()
  const refresh = useRefreshAll()
  const preview = useApiOne(row ? `${PATH}/${row.id}` : null)
  const plan = preview.data?.data
  useEffect(() => {
    setAlso(true)
    setError("")
  }, [row?.id])

  async function restore() {
    setBusy(true)
    setError("")
    try {
      await apiPost(`${PATH}/restore`, { items: [{ id: row.id, ...(plan.ask ? { [plan.ask.key]: also } : {}) }] }, { auth: true })
      toast(`${row.title} restored`)
      onClose()
      await refresh()
    } catch (err) {
      setError(err?.message || "Could not restore")
    } finally {
      setBusy(false)
    }
  }

  const problem = error || preview.error?.message || plan?.blocked
  return (
    <Modal open={Boolean(row)} onClose={busy ? undefined : onClose} size="sm">
      {row ? (
        <ModalCard title={problem ? "This cannot be restored now" : `Restore this ${typeName(row).toLowerCase()}?`} onClose={busy ? undefined : onClose}>
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
            <p className="break-words font-semibold text-slate-900">{row.title}</p>
            <p className="mt-0.5 text-sm text-slate-500">
              {[row.detail, `Deleted ${dateTime(row.deleted_at)}${row.deleted_by ? ` by ${row.deleted_by.name}` : ""}`].filter(Boolean).join(" · ")}
            </p>
          </div>
          <div className="mt-4 min-h-12 text-sm text-slate-700" aria-live="polite">
            {problem ? (
              <p className="flex items-start gap-2 text-rose-700">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{problem}</span>
              </p>
            ) : plan ? (
              plan.effect
            ) : (
              <span className="text-slate-500">Checking what will come back…</span>
            )}
          </div>
          {!problem && plan?.ask ? (
            <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
              <input type="checkbox" checked={also} onChange={(event) => setAlso(event.target.checked)} className="h-4 w-4 accent-brand-700" />
              {plan.ask.label}
            </label>
          ) : null}
          <div className="mt-6 flex justify-end gap-3">
            <Button variant="ghost" onClick={onClose} disabled={busy}>{problem ? "Close" : "Cancel"}</Button>
            {problem ? null : (
              <Button onClick={restore} disabled={busy || !plan}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> {busy ? "Restoring…" : "Restore"}
              </Button>
            )}
          </div>
        </ModalCard>
      ) : null}
    </Modal>
  )
}

/**
 * Recently Deleted: everything deleted on the portal or a till, newest first, with Restore. The store admin
 * sees the whole store; a manager what belongs to their location and what its staff deleted.
 */
export function RecentlyDeletedPage() {
  const { user } = useAuth()
  const isAdmin = user?.role === "store_admin"
  const [picked, setPicked] = useState(null)
  // The staff list leaves the store admin out.
  const people = [{ value: "admin", label: "Store admin" }, ...useLookup("staff", true)]
  const [week] = useState(() => presetRange("7"))

  const columns = [
    {
      key: "title",
      header: "Deleted",
      primary: true,
      sortable: false,
      render: (row) => (
        <span className="flex min-w-0 max-w-72 flex-col whitespace-normal leading-tight">
          <span className="line-clamp-2 break-words font-medium text-slate-900" title={row.title}>{row.title}</span>
          {row.detail ? <span className="mt-0.5 line-clamp-1 text-xs text-slate-500" title={row.detail}>{row.detail}</span> : null}
        </span>
      ),
    },
    {
      key: "type",
      header: "Type",
      sortable: false,
      render: (row) => (TYPES[row.type] ? <Link to={TYPES[row.type][1]} className="text-slate-700 hover:text-brand-700 hover:underline">{typeName(row)}</Link> : typeName(row)),
    },
    { key: "location", header: "Location", sortable: false, render: (row) => row.location?.name || <span className="text-slate-500">Whole store</span> },
    { key: "deleted_by", header: "Deleted by", sortable: false, render: (row) => (row.deleted_by ? <PersonCell person={row.deleted_by} avatar={false} /> : dash) },
    { key: "channel", header: "From", sortable: false, render: (row) => (sourceOf(row) ? <span title={row.device_uid ? `Device ${row.device_uid}` : undefined}>{sourceOf(row)}</span> : dash) },
    { key: "deleted_at", header: "When", sortable: false, render: (row) => <DateCell value={row.deleted_at} /> },
    {
      key: "__actions",
      header: "Actions",
      align: "right",
      sortable: false,
      render: (row) =>
        row.can_restore ? (
          <Button variant="soft" onClick={() => setPicked(row)} aria-label={`Restore ${row.title}`}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Restore
          </Button>
        ) : (
          <span className="text-xs text-slate-500">Store admin only</span>
        ),
    },
  ]

  return (
    <>
      <ListPage
        section="Account"
        title="Recently deleted"
        description={
          isAdmin
            ? "Everything deleted in the store, on the portal or a till. Nothing here is gone for good: restore it any time."
            : "What was deleted at your location, on the portal or a till. Nothing here is gone for good: restore it any time."
        }
        path={PATH}
        columns={columns}
        search={{ param: "q", placeholder: "Name, phone, SKU or number" }}
        filters={[
          { key: "type", label: "Type", type: "multi", options: Object.entries(TYPES).filter(([, type]) => isAdmin || !type[2]).map(([value, [label]]) => ({ value, label })) },
          { key: "deleted_by", label: "Deleted by", type: "select", options: people, allLabel: "Anyone" },
          ...(isAdmin ? [{ ...LOCATIONS_FILTER, param: "location_id" }] : []),
        ]}
        dateRange
        defaultDates={week}
        emptyText="Nothing was deleted in these days."
      />
      <RestoreDialog row={picked} onClose={() => setPicked(null)} />
    </>
  )
}
