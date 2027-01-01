import { useApiOne } from "../../lib/apiList.js"
import { money } from "../../ui/cells.jsx"

// Opening and cash sales always show; the others only when there is something in them.
const LINES = [
  ["opening_amount", "Opening cash", 1, true],
  ["cash_sales", "Cash sales", 1, true],
  ["cash_refunds", "Refunds and voids", -1],
  ["udhaar_received", "Udhaar received", 1],
  ["other_pay_in", "Other Pay In", 1],
  ["pay_out", "Pay Out", -1],
]

/** What the count means next to the expected cash: the variance the batch will be closed with. */
function Difference({ counted, expected }) {
  if (counted === "" || counted == null || Number.isNaN(Number(counted))) return null
  const difference = Math.round((Number(counted) - expected) * 100) / 100
  const [label, tone] = difference === 0 ? ["Matches the expected cash", "text-emerald-700"] : difference < 0 ? ["Short by", "text-rose-700"] : ["Over by", "text-amber-700"]
  return (
    <div className={`flex justify-between gap-4 border-t border-slate-200 pt-2 font-semibold ${tone}`}>
      <dt>{label}</dt>
      <dd className="shrink-0 whitespace-nowrap tabular-nums">{difference === 0 ? "" : money(Math.abs(difference))}</dd>
    </div>
  )
}

/** Expected Cash in Drawer, in the Close Batch form: how it adds up, and the difference from the cash counted. */
export function DrawerCash({ batchId, counted }) {
  // Asked again whenever the form opens: sales may have come in since.
  const query = useApiOne("/api/v1/cash-movements/expected-cash", { batchId }, { enabled: Boolean(batchId), fresh: true })
  const drawer = query.data?.data || null
  const note = drawer ? null : query.error ? "Could not load the expected cash." : "Loading…"
  return (
    <section aria-label="Expected cash in drawer" aria-live="polite" className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
      {note ? (
        <p className="text-slate-500">{note}</p>
      ) : (
        <dl className="space-y-1.5">
          {LINES.filter(([key, , , always]) => always || drawer[key]).map(([key, label, sign]) => (
            <div key={key} className="flex justify-between gap-4">
              <dt className="text-slate-500">{label}</dt>
              <dd className="shrink-0 whitespace-nowrap tabular-nums text-slate-900">{sign < 0 ? "− " : ""}{money(drawer[key])}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 text-base font-semibold text-slate-900">
            <dt>Expected cash in drawer</dt>
            <dd className="shrink-0 whitespace-nowrap tabular-nums">{money(drawer.expected_cash)}</dd>
          </div>
          <Difference counted={counted} expected={drawer.expected_cash} />
        </dl>
      )}
    </section>
  )
}
