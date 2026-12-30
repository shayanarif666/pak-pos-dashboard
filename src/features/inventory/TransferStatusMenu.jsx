import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Check, CheckCircle2, ChevronDown, Truck, XCircle } from "lucide-react"
import { useBulkPatch } from "../../pages/store2/common.jsx"
import { useToast } from "../../ui/Toast.jsx"
import { useFollowBox } from "../../ui/useFollowBox.js"

const PATH = "/api/v1/stock-transfers/bulk"
const WIDTH = 288
const linesOf = (transfer) => (transfer.destinations || []).flatMap((dest) => dest.products || [])

export const isOpenTransfer = (transfer) => transfer.status === "on_the_way" || transfer.status === "pending"
/** Something of it arrived: its stock has moved, so it can no longer be edited or deleted. */
export const hasArrivals = (transfer) => linesOf(transfer).some((line) => line.status === "completed")

/** What each status means for this transfer: off = why it cannot be chosen now. */
function choicesOf(transfer, isAdmin) {
  const from = transfer.from_location?.name || "the source branch"
  const open = isOpenTransfer(transfer)
  const cancelled = transfer.status === "cancelled"
  const rest = !isAdmin ? "What is coming to your branch" : hasArrivals(transfer) ? "What is still on the way" : "Everything"
  const done = "The stock has already arrived"
  return [
    {
      value: "on_the_way",
      label: "On the way",
      icon: Truck,
      hint: cancelled ? `Send the same products from ${from} again` : "",
      off: open || cancelled ? (cancelled && !isAdmin ? "Only the store admin can send it again" : "") : done,
      confirm: { title: `Send transfer #${transfer.id} again?`, message: `The same products and quantities leave ${from} again.`, confirmLabel: "Send again" },
    },
    {
      value: "completed",
      label: "Completed",
      icon: CheckCircle2,
      hint: `${rest} arrived in full`,
      off: cancelled ? "Cancelled: put it on the way first" : "",
      confirm: { title: `Complete transfer #${transfer.id}?`, message: `${rest} is added in full to the stock of the branch it was sent to. This cannot be undone.`, confirmLabel: "Complete" },
    },
    {
      value: "cancelled",
      label: "Cancelled",
      icon: XCircle,
      hint: `${rest} goes back to ${from}`,
      off: open || cancelled ? "" : done,
      confirm: { title: `Cancel transfer #${transfer.id}?`, message: `${rest} goes back to the stock of ${from}.`, confirmLabel: "Cancel transfer", cancelLabel: "Keep it" },
    },
  ]
}

/** "Status ▾" of a transfer's row: put it on the way (again), complete it or cancel it. */
export function TransferStatusMenu({ transfer, isAdmin }) {
  const { toast, confirmToast } = useToast()
  const patch = useBulkPatch()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const box = useRef(null)
  const panel = useRef(null)
  const place = useFollowBox(box, open, { room: 210 })
  const current = transfer.status === "pending" ? "on_the_way" : transfer.status
  const choices = choicesOf(transfer, isAdmin)

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => {
      if (!box.current?.contains(event.target) && !panel.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener("mousedown", close)
    return () => document.removeEventListener("mousedown", close)
  }, [open])
  const shown = Boolean(place)
  useEffect(() => {
    if (shown) panel.current?.querySelector("button:not(:disabled)")?.focus({ preventScroll: true })
  }, [shown])

  async function choose(choice) {
    setOpen(false)
    if (!(await confirmToast(choice.confirm))) return
    setBusy(true)
    try {
      if (choice.value === "on_the_way") {
        const destinations = (transfer.destinations || []).map((dest) => ({
          to_location_id: dest.to_location?.id,
          products: (dest.products || []).map((line) => ({ product_id: line.product?.id, ...(line.product?.variant ? { variant_id: line.product.variant.id } : {}), qty: line.qty })),
        }))
        await patch(PATH, { id: transfer.id, destinations }, `Transfer #${transfer.id} is on the way again`)
      } else {
        await patch(`${PATH}/status`, { id: transfer.id, status: choice.value }, `Transfer #${transfer.id} ${choice.value}`)
      }
    } catch (err) {
      toast(err?.message || "Could not change the status", "error")
    } finally {
      setBusy(false)
    }
  }

  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      setOpen(false)
      box.current?.querySelector("button")?.focus()
    } else if (event.key === "Tab") setOpen(false)
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault()
      const items = [...(panel.current?.querySelectorAll("button:not(:disabled)") || [])]
      const at = items.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1)
      items[(at + items.length) % items.length]?.focus()
    }
  }

  // The menu ends where its button ends, inside the window.
  const { left, width, ...vertical } = place || {}
  const menuLeft = Math.max(8, Math.min(left + width - WIDTH, window.innerWidth - WIDTH - 8))

  return (
    // A click here (the menu too: React passes it on from the portal) must not open the row.
    <span ref={box} className="mr-1 inline-flex" onClick={(event) => event.stopPropagation()} onKeyDown={open ? onKeyDown : undefined}>
      <button
        type="button"
        title="Change status"
        aria-label={`Change status of transfer #${transfer.id}`}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition hover:border-brand-300 hover:text-brand-700 focus-visible:ring-2 focus-visible:ring-brand-500/30 disabled:opacity-60"
      >
        {busy ? "Saving…" : "Status"}
        <ChevronDown className={`h-3.5 w-3.5 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {place ? createPortal(
        <div ref={panel} role="menu" aria-label="Change status" style={{ ...vertical, left: menuLeft, width: WIDTH }} className="fixed z-[70] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 text-left shadow-[0_16px_32px_-12px_rgba(16,24,40,0.25)]">
          {choices.map((choice) => {
            const Icon = choice.icon
            const isCurrent = choice.value === current
            const off = isCurrent || Boolean(choice.off)
            return (
              <button key={choice.value} type="button" role="menuitemradio" aria-checked={isCurrent} disabled={off} onClick={() => choose(choice)} className="flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left outline-none enabled:hover:bg-slate-100 enabled:focus-visible:bg-slate-100 disabled:cursor-not-allowed">
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${off ? "text-slate-400" : "text-brand-700"}`} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-semibold ${off && !isCurrent ? "text-slate-500" : "text-slate-900"}`}>{choice.label}</span>
                  <span className="block text-xs text-slate-500">{isCurrent ? "Current status" : choice.off || choice.hint}</span>
                </span>
                {isCurrent ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" /> : null}
              </button>
            )
          })}
        </div>,
        document.body,
      ) : null}
    </span>
  )
}
