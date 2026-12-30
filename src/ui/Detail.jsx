import { Link } from "react-router-dom"
import { ArrowLeft, Inbox } from "lucide-react"
import { Spinner } from "./Spinner.jsx"

/** The "← Back to …" link above a detail page's title. */
export function BackLink({ to, label }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-slate-500 transition hover:text-brand-700">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      {label}
    </Link>
  )
}

/** A white card with a titled header (an icon chip, the title, a hint and actions on the right). */
export function DetailCard({ title, icon: Icon, hint, actions = null, children, className = "", bodyClassName = "p-5" }) {
  return (
    <div className={`card overflow-hidden ${className}`}>
      {title ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {Icon ? (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-700">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
            ) : null}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-slate-900">{title}</h2>
              {hint ? <p className="truncate text-xs text-slate-500">{hint}</p> : null}
            </div>
          </div>
          {actions}
        </div>
      ) : null}
      <div className={bodyClassName}>{children}</div>
    </div>
  )
}

/** Label / value pairs in a responsive grid: items = [[label, value], …] (a null value shows "—"). */
export function KeyValues({ items, columns = 3 }) {
  const grid = columns === 2 ? "sm:grid-cols-2" : columns === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-2 lg:grid-cols-3"
  return (
    <dl className={`grid grid-cols-1 gap-x-6 gap-y-4 ${grid}`}>
      {items
        .filter(Boolean)
        .map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-medium text-slate-500">{label}</dt>
            <dd className="mt-0.5 break-words text-sm font-medium text-slate-900">{value === null || value === undefined || value === "" ? "—" : value}</dd>
          </div>
        ))}
    </dl>
  )
}

/** Label on the left, value on the right, a line per fact: items = [[label, value, hint?], …] (an empty value shows "Not added"). */
export function InfoRows({ items }) {
  return (
    <dl className="-my-3 divide-y divide-slate-100">
      {items.filter(Boolean).map(([label, value, hint]) => (
        <div key={label} className="grid gap-x-4 gap-y-0.5 py-3 text-sm sm:grid-cols-[minmax(120px,38%)_minmax(0,1fr)]">
          <dt className="text-slate-500">{label}</dt>
          <dd className="min-w-0 break-words font-medium text-slate-900">
            {value === null || value === undefined || value === "" ? <span className="font-normal text-slate-500">Not added</span> : value}
            {hint ? <span className="mt-0.5 block text-xs font-normal text-slate-500">{hint}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** A compact table inside a detail card: columns = [{ key, header, render?, align? }]. */
export function MiniTable({ columns, rows, rowKey = (row, index) => row.id ?? index, empty = "Nothing here yet.", onRowClick = null }) {
  if (!rows?.length) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center text-sm text-slate-500">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
          <Inbox className="h-5 w-5" aria-hidden="true" />
        </span>
        {empty}
      </div>
    )
  }
  return (
    <div className="-mx-5 -mb-5 overflow-x-auto">
      <table className="ui-table w-full text-left text-sm">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={column.align === "right" ? "text-right" : column.align === "center" ? "text-center" : ""}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={rowKey(row, index)} className={onRowClick ? "cursor-pointer" : ""} onClick={onRowClick ? () => onRowClick(row) : undefined}>
              {columns.map((column) => (
                <td key={column.key} className={column.align === "right" ? "text-right tabular-nums" : column.align === "center" ? "text-center" : ""}>
                  {column.render ? column.render(row) : row[column.key] ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Loading / not found / error states of a detail page. */
export function DetailState({ query, children }) {
  if (query.isPending) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Spinner />
      </div>
    )
  }
  if (query.error) {
    return <div className="card px-6 py-10 text-center text-sm text-rose-700">{query.error.message || "Could not load this record."}</div>
  }
  return children(query.data?.data, query.data)
}

/** A big total line: label on the left, amount on the right. */
export function TotalRow({ label, value, strong = false, tone = "" }) {
  return (
    <div className={["flex items-center justify-between gap-4 py-1.5", strong ? "border-t border-dashed border-slate-200 pt-3 text-base font-semibold text-slate-950" : "text-sm text-slate-600", tone].join(" ")}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}
