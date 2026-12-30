import { AlertTriangle, X } from "lucide-react"
import { KeyValues } from "../../ui/Detail.jsx"
import { LocationText } from "../../ui/LocationText.jsx"
import { Modal } from "../../ui/Modal.jsx"
import { Badge, ProductCell, dateTime } from "../../ui/cells.jsx"
import { Spinner } from "../../ui/Spinner.jsx"
import { withUnit } from "../../ui/units.js"

const round4 = (value) => Math.round(value * 10000) / 10000
/** What was sent but did not arrive (0 while the line is still on the way). */
const lostOf = (line) => (line.status === "completed" && line.received_qty != null ? Math.max(0, round4(Number(line.qty) - Number(line.received_qty))) : 0)

function Line({ line }) {
  const lost = lostOf(line)
  const unit = line.product?.unit
  const figure = (label, value, tone = "text-slate-900") => (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`text-sm font-semibold tabular-nums ${tone}`}>{value}</dd>
    </div>
  )
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-44"><ProductCell product={line.product} name="Deleted product" /></div>
        <dl className="flex gap-6">
          {figure("Sent", withUnit(Number(line.qty), unit))}
          {figure("Received", line.received_qty == null ? "—" : withUnit(Number(line.received_qty), unit))}
          {figure("Lost", lost ? withUnit(lost, unit) : "—", lost ? "text-rose-700" : undefined)}
        </dl>
        <Badge value={line.status} />
      </div>
      {lost ? (
        <p className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words"><span className="font-semibold">Loss note:</span> {line.loss_reason_note || "No reason was given"}</span>
        </p>
      ) : null}
    </li>
  )
}

/** Everything about one transfer; loading / error show in the dialog (a transfer opened by its link). */
export function TransferDetailModal({ open, transfer, loading = false, error = "", onClose }) {
  const lines = (transfer?.destinations || []).flatMap((dest) => dest.products || [])
  const lost = lines.filter(lostOf).length
  return (
    <Modal open={open} onClose={onClose} size="xl" labelledBy="transfer-title">
      <div className="flex max-h-[85vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_24px_48px_-12px_rgba(16,24,40,0.25)]">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            <h2 id="transfer-title" className="text-lg font-semibold text-slate-900">{transfer ? `Transfer #${transfer.id}` : "Transfer"}</h2>
            {transfer ? <Badge value={transfer.status} /> : null}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        {!transfer ? (
          <div className="flex min-h-40 items-center justify-center p-6 text-sm text-slate-600">{loading ? <Spinner /> : error || "Transfer not found."}</div>
        ) : (
          <div className="space-y-5 overflow-y-auto overscroll-contain p-5">
            <KeyValues
              items={[
                ["From", <LocationText key="from" name={transfer.from_location?.name} />],
                ["To", <LocationText key="to" name={(transfer.destinations || []).map((dest) => dest.to_location?.name)} />],
                ["Date", dateTime(transfer.created_at)],
                ["Staff", transfer.staff?.name],
                ["Items", `${lines.length}${lost ? ` (${lost} with a loss)` : ""}`],
                ["Note", transfer.note],
              ]}
            />
            {(transfer.destinations || []).map((dest) => (
              <section key={dest.to_location?.id} className="overflow-hidden rounded-lg border border-slate-200">
                <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
                  <h3 className="min-w-0 text-sm font-semibold text-slate-900">To {dest.to_location?.name}</h3>
                  <Badge value={dest.status} />
                </div>
                <ul className="divide-y divide-slate-200">
                  {(dest.products || []).map((line, index) => <Line key={index} line={line} />)}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
