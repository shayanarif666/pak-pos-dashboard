import { useState } from "react"
import { Link } from "react-router-dom"
import { Lock } from "lucide-react"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { useBackupsQuery, useCreateBackup, useRestoreBackup } from "../../features/settings/settingsQuery.js"
import { Button } from "../../ui/Button.jsx"
import { Input } from "../../ui/Input.jsx"
import { PageLoader } from "../../ui/Spinner.jsx"
import { useToast } from "../../ui/Toast.jsx"

export function BackupPage() {
  const { toast, confirmToast } = useToast()
  const backupsQuery = useBackupsQuery()
  const createBackup = useCreateBackup()
  const restoreBackup = useRestoreBackup()
  const [note, setNote] = useState("")
  const rows = backupsQuery.data || []
  // The plan has no backup (or the list cannot be read): nothing to press, only why.
  const blocked = backupsQuery.error

  async function create(event) {
    event.preventDefault()
    try {
      await createBackup.mutateAsync({ note: note.trim() || null })
      setNote("")
      toast("Backup created")
    } catch (err) {
      toast(err.message, "error")
    }
  }

  async function restore(row) {
    const ok = await confirmToast({
      title: "Restore this backup?",
      message: `Store data will be replaced with the backup from ${new Date(row.created_at).toLocaleString()}.`,
      confirmLabel: "Restore",
    })
    if (!ok) return
    try {
      await restoreBackup.mutateAsync(row.id)
      toast("Backup restored")
    } catch (err) {
      toast(err.message, "error")
    }
  }

  return (
    <section className="space-y-6">
      <PageHeader
        section="Admin"
        title="Backup & restore"
        description="Save a copy of the store's data, and go back to one."
      />
      {blocked ? (
        <div role="status" className="card flex max-w-2xl flex-wrap items-center gap-4 px-5 py-4 text-sm">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-700"><Lock className="h-5 w-5" aria-hidden="true" /></span>
          <p className="min-w-0 flex-1 basis-60 text-slate-700">{backupsQuery.error.message}</p>
          <Link to="/billing" className="font-semibold text-brand-700 hover:underline">See your plan</Link>
        </div>
      ) : (
        <form onSubmit={create} className="flex max-w-xl items-end gap-3">
          <Input className="flex-1" label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button type="submit" disabled={createBackup.isPending || backupsQuery.isPending}>Back up now</Button>
        </form>
      )}
      {backupsQuery.isPending ? <PageLoader label="Loading backups…" /> : null}
      {blocked ? null : <ul className="max-w-2xl divide-y divide-slate-200 rounded-[24px] border border-slate-200">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm text-slate-700">
            <span>
              {new Date(row.created_at).toLocaleString()}
              {row.note ? ` · ${row.note}` : ""}
            </span>
            <Button variant="ghost" onClick={() => restore(row)} disabled={restoreBackup.isPending}>Restore</Button>
          </li>
        ))}
        {!backupsQuery.isPending && !backupsQuery.error && !rows.length ? (
          <li className="px-4 py-6 text-sm text-slate-500">No backups yet.</li>
        ) : null}
      </ul>}
    </section>
  )
}
