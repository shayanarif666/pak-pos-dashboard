import { Inbox } from "lucide-react"

// The column that names a row on a phone, when the table does not say (primary: true).
const NAME_KEYS = ["title", "product", "name", "staff", "customer", "details"]
const STATUS_KEYS = ["status", "order_status", "active"]

/**
 * A table's rows on a phone: a card per row instead of columns that scroll sideways. On top the row's name
 * and its status, then the other columns as label and value, and the row's buttons at the bottom.
 */
export function RowCards({ columns, rows, rowKey, loading, onRowClick, renderExpanded, expanded, empty }) {
  if (loading) {
    return (
      <div className="divide-y divide-slate-100">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="space-y-3 p-4">
            <div className="h-4 w-1/2 animate-pulse rounded-full bg-slate-100" />
            <div className="h-3.5 w-4/5 animate-pulse rounded-full bg-slate-100" />
          </div>
        ))}
      </div>
    )
  }
  if (!rows.length) return <div className="px-5 py-12 text-center">{empty}</div>

  const plain = columns.filter((column) => !column.key.startsWith("__"))
  const byKey = (keys) => keys.map((key) => plain.find((column) => column.key === key)).find(Boolean)
  const name = plain.find((column) => column.primary) || byKey(NAME_KEYS) || plain[0]
  const status = byKey(STATUS_KEYS)
  const number = plain[0]?.key === "id" && plain[0] !== name ? plain[0] : null
  const tools = columns.filter((column) => column.key === "__select" || column.key === "__expand")
  const actions = columns.find((column) => column.key === "__actions")
  const facts = plain.filter((column) => ![name, status, number].includes(column))
  const cell = (column, row) => (column.render ? column.render(row) : (row[column.key] ?? "—"))

  return (
    <ul className="divide-y divide-slate-200">
      {rows.map((row, index) => {
        const key = rowKey(row) ?? index
        const detail = renderExpanded && expanded.has(key) ? renderExpanded(row) : null
        return (
          <li key={key} onClick={onRowClick ? () => onRowClick(row) : undefined} className={`p-4 text-sm text-slate-900 ${onRowClick ? "cursor-pointer active:bg-slate-50" : ""}`}>
            <div className="flex items-start gap-3">
              {tools.map((column) => <span key={column.key} className="mt-1.5 shrink-0">{cell(column, row)}</span>)}
              <div className="min-w-0 flex-1 break-words">
                {number ? <span className="block">{cell(number, row)}</span> : null}
                {cell(name, row)}
              </div>
              {status ? <span className="shrink-0">{cell(status, row)}</span> : null}
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5">
              {facts.map((column) => (
                <div key={column.key} className="min-w-0">
                  <dt className="text-xs text-slate-500">{column.header}</dt>
                  <dd className="mt-0.5 min-w-0 break-words">{cell(column, row)}</dd>
                </div>
              ))}
            </dl>
            {actions ? <div className="mt-2 flex justify-end empty:hidden">{cell(actions, row)}</div> : null}
            {detail ? <div className="mt-3 rounded-lg bg-slate-50 p-3">{detail}</div> : null}
          </li>
        )
      })}
    </ul>
  )
}

/** What an empty table says, with a way back when filters hide everything. */
export function EmptyRows({ text, onClear = null }) {
  return (
    <>
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-medium text-slate-700">{text}</p>
      {onClear ? (
        <button type="button" onClick={onClear} className="mt-2 text-sm font-semibold text-brand-700 hover:underline">
          Clear filters
        </button>
      ) : null}
    </>
  )
}
