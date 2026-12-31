import { useMemo, useState } from "react"
import { PageHeader } from "../../ui/PageHeader.jsx"
import {
  useAdminAuditLogsQuery,
  useStoresQuery,
} from "../../features/admin/adminQuery.js"
import { AUDIT_ACTIONS, AuditLogsTable } from "../../features/audit/AuditLogsTable.jsx"
import { rangeProblem } from "../../lib/dateRange.js"
import { Input } from "../../ui/Input.jsx"
import { Select } from "../../ui/Select.jsx"
import { PageLoader } from "../../ui/Spinner.jsx"

export function AuditPage() {
  const [storeId, setStoreId] = useState("")
  const [action, setAction] = useState("")
  const [entityType, setEntityType] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const dateProblem = rangeProblem(from, to)

  const filters = useMemo(
    () => ({
      store_id: storeId || undefined,
      action: action || undefined,
      entity_type: entityType.trim() || undefined,
      // Dates that make no range are not sent (the page says so).
      from: (!dateProblem && from) || undefined,
      to: (!dateProblem && to) || undefined,
      limit: 200,
    }),
    [storeId, action, entityType, from, to, dateProblem]
  )

  const storesQuery = useStoresQuery()
  const auditQuery = useAdminAuditLogsQuery(filters)
  const stores = storesQuery.data || []
  const rows = auditQuery.data || []

  return (
    <section className="space-y-6">
      <PageHeader
        section="Super Admin"
        title="Platform audit"
        description="Complete audit trail across all stores. Sensitive fields are redacted."
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select label="Store" value={storeId} onChange={(e) => setStoreId(e.target.value)}>
          <option value="">All stores</option>
          {stores.map((row) => (
            <option key={row.id} value={row.id}>
              {row.name}
            </option>
          ))}
        </Select>
        <Select label="Action" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {AUDIT_ACTIONS.map((row) => (
            <option key={row} value={row}>
              {row}
            </option>
          ))}
        </Select>
        <Input
          label="Entity type"
          placeholder="orders, licenses…"
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
        />
        <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      {dateProblem ? <p role="alert" className="text-sm font-medium text-rose-700">{dateProblem}. The dates are not used.</p> : null}

      {auditQuery.isPending || storesQuery.isPending ? (
        <PageLoader label="Loading platform audit…" />
      ) : null}
      {auditQuery.error ? (
        <p className="text-sm text-rose-700">{auditQuery.error.message}</p>
      ) : null}

      <AuditLogsTable
        rows={rows}
        loading={auditQuery.isPending}
        showStore
        empty="No platform audit entries."
      />
    </section>
  )
}
