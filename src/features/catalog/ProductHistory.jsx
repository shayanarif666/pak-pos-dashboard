import { useState } from "react"
import { useApiOne } from "../../lib/apiList.js"
import { MiniTable } from "../../ui/Detail.jsx"
import { Button } from "../../ui/Button.jsx"
import { Badge, DateCell, PersonCell } from "../../ui/cells.jsx"
import { humanize } from "../../lib/exportFile.js"

const LIMIT = 10
const text = (value) => {
  if (value === null || value === undefined || value === "") return "—"
  if (typeof value === "boolean") return value ? "Yes" : "No"
  return typeof value === "object" ? JSON.stringify(value) : String(value)
}

function Changes({ row }) {
  if (row.action !== "update") return <span className="text-slate-500">{row.action === "create" ? "Product added" : row.note || "—"}</span>
  return (
    <ul className="space-y-0.5">
      {row.changes.map((change) => (
        <li key={change.field} className="break-words">
          <span className="text-slate-500">{humanize(change.field)}:</span> {text(change.before)} → <span className="font-semibold text-slate-900">{text(change.after)}</span>
        </li>
      ))}
    </ul>
  )
}

/** Every create and edit of a product, newest first: when, who, on which till and what changed. */
export function ProductHistory({ id }) {
  const [page, setPage] = useState(1)
  const query = useApiOne(`/api/v1/products/${id}/history`, { page, limit: LIMIT })
  if (query.error) return <p className="py-6 text-center text-sm text-rose-700">{query.error.message}</p>
  if (query.isPending) return <p className="py-6 text-center text-sm text-slate-500">Loading…</p>
  const { data, pagination } = query.data
  return (
    <>
      <MiniTable
        rows={data || []}
        empty="No changes yet."
        columns={[
          { key: "created_at", header: "Date", render: (row) => <DateCell value={row.created_at} /> },
          { key: "action", header: "Action", render: (row) => <Badge value={row.action} /> },
          { key: "variant", header: "Variant", render: (row) => row.variant?.name || "—" },
          { key: "changes", header: "What changed", render: (row) => <Changes row={row} /> },
          { key: "staff", header: "By", render: (row) => <PersonCell person={row.staff} /> },
          { key: "device_uid", header: "Till (device)", render: (row) => (row.device_uid ? <span className="font-mono text-xs">{row.device_uid}</span> : "—") },
        ]}
      />
      {(pagination?.total_pages || 1) > 1 ? (
        <div className="mt-8 flex items-center justify-end gap-2 text-sm text-slate-500">
          <span>Page {page} of {pagination.total_pages}</span>
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</Button>
          <Button variant="outline" disabled={page >= pagination.total_pages} onClick={() => setPage(page + 1)}>Older</Button>
        </div>
      ) : null}
    </>
  )
}
