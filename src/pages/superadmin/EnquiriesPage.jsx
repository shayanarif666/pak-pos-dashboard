import { useEnquiriesQuery, useUpdateEnquiry } from "../../features/admin/adminQuery.js"
import { Button } from "../../ui/Button.jsx"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { StatusBadge } from "../../ui/Pill.jsx"
import { PageLoader } from "../../ui/Spinner.jsx"
import { table as ui } from "../../ui/tableStyles.js"
import { useToast } from "../../ui/Toast.jsx"

/** wa.me wants the country code and no zero in front: 0300… is a Pakistani number. */
const whatsappUrl = (phone) => `https://wa.me/${phone.replace(/\D/g, "").replace(/^00/, "").replace(/^0/, "92")}`

/** Requests sent from the contact form of hysabpos.com, the unanswered ones first. */
export function EnquiriesPage() {
  const { toast } = useToast()
  const query = useEnquiriesQuery()
  const update = useUpdateEnquiry()
  const rows = query.data || []

  async function setHandled(row, handled) {
    try {
      await update.mutateAsync({ id: row.id, handled })
      toast(handled ? "Marked as answered" : "Moved back to new")
    } catch (err) {
      toast(err.message, "error")
    }
  }

  return (
    <section className="space-y-6">
      <PageHeader section="Stores" title="Website enquiries" description="Requests sent from the contact form of hysabpos.com." />
      {query.isPending ? <PageLoader label="Loading enquiries…" /> : null}
      {query.error ? <p role="alert" className="text-sm text-rose-700">{query.error.message}</p> : null}
      {query.data ? (
        <div className={ui.card}>
          <div className={ui.scroll}>
            <table className="ui-table min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {["Business", "Wants", "Notes", "Status"].map((head) => (
                    <th key={head} className="px-4 py-3 font-medium">{head}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-slate-200 align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{row.business}</p>
                      <a href={whatsappUrl(row.phone)} target="_blank" rel="noopener noreferrer" title="Open in WhatsApp" className="font-semibold text-brand-700 hover:underline">
                        {row.phone}
                      </a>
                      <p className="whitespace-normal! text-slate-600">{[row.city, row.industry, row.outlets ? `Branches: ${row.outlets}` : null].filter(Boolean).join(" · ")}</p>
                      <p className="text-xs text-slate-500">{new Date(row.created_at).toLocaleString()}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {row.interest || "—"}
                      {row.tools ? <p>Uses now: {row.tools}</p> : null}
                    </td>
                    <td className="min-w-[200px] max-w-sm whitespace-pre-line! break-words px-4 py-3 text-slate-600">{row.notes || "—"}</td>
                    <td className="px-4 py-3">
                      <StatusBadge value={row.handled_at ? "answered" : "new"} tone={row.handled_at ? "emerald" : "amber"} />
                      <Button variant="ghost" className="mt-2 block" disabled={update.isPending} onClick={() => setHandled(row, !row.handled_at)}>
                        {row.handled_at ? "Move back to new" : "Mark as answered"}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!rows.length ? <p className="px-4 py-8 text-sm text-slate-500">No enquiries yet.</p> : null}
        </div>
      ) : null}
    </section>
  )
}
