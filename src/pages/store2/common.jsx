import { useQueryClient } from "@tanstack/react-query"
import { apiBulkPatch, apiDelete, apiPatch, apiPost, sessionStoreId } from "../../lib/http.js"
import { useToast } from "../../ui/Toast.jsx"

const auth = { auth: true }

/** Refresh every cached API list / record (after an add, edit or delete). */
export function useRefreshAll() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: ["api"] })
}

/** How long the Undo of a delete stays. */
const UNDO_MS = 10000

/**
 * The toast of a delete, with Undo: deleted(reply of the delete, label). Undo restores all of it, as the
 * Recently Deleted page does; that page still has it once the toast is gone.
 */
export function useDeletedToast() {
  const { toast } = useToast()
  const refresh = useRefreshAll()
  return (json, what) => {
    const label = what.charAt(0).toUpperCase() + what.slice(1)
    const id = json?.deleted_item_id
    if (!id) return toast(`${label} deleted`)
    const undo = async () => {
      try {
        await apiPost("/api/v1/deleted-items/restore", { items: [{ id, with_staff: true }] }, auth)
        toast(`${label} restored`)
        await refresh()
      } catch (err) {
        toast(err?.message || "Could not restore", "error")
      }
    }
    return toast(`${label} deleted`, "success", { action: { label: "Undo", onClick: undo }, duration: UNDO_MS })
  }
}

/** Delete with a confirm: remove(path, label) → asks, deletes, toasts (with Undo), refreshes. */
export function useRemove() {
  const { toast, confirmToast } = useToast()
  const refresh = useRefreshAll()
  const deleted = useDeletedToast()
  return async (path, label) => {
    const ok = await confirmToast({ title: `Delete ${label}?`, message: "You can bring it back from Recently Deleted.", confirmLabel: "Delete" })
    if (!ok) return
    try {
      deleted(await apiDelete(path, auth), label)
      await refresh()
    } catch (err) {
      toast(err?.message || "Could not delete", "error")
    }
  }
}

/** PATCH and refresh; throws the API message (FormModal shows it). */
export function usePatch() {
  const refresh = useRefreshAll()
  const { toast } = useToast()
  return async (path, body, message = "Saved") => {
    const json = await apiPatch(path, body, auth)
    if (json?.failed?.length) throw new Error(json.failed[0].message)
    toast(message)
    await refresh()
    return json
  }
}

/**
 * PATCH /<resource>/bulk with the body the endpoint docs give it — the body of its POST:
 * { storeId, items: [{ id, ...the POST fields }] }. rows: one row or several. Refreshes; a refused row throws.
 */
export function useBulkPatch() {
  const refresh = useRefreshAll()
  const { toast } = useToast()
  return async (path, rows, message = "Saved") => {
    const json = await apiBulkPatch(path, Array.isArray(rows) ? rows : [rows])
    if (json?.failed?.length) throw new Error(json.failed[0].message)
    toast(message)
    await refresh()
    return json
  }
}

/** POST and refresh; a bulk body gets the storeId the docs start it with; a refused row throws. */
export function usePost() {
  const refresh = useRefreshAll()
  const { toast } = useToast()
  return async (path, body, message = "Created") => {
    const storeId = sessionStoreId()
    const json = await apiPost(path, Array.isArray(body?.items) && storeId != null && body.storeId === undefined ? { storeId, ...body } : body, auth)
    if (json?.failed?.length) throw new Error(json.failed[0].message)
    toast(message)
    await refresh()
    return json
  }
}

/** The values of a form with the empty ones left out (and numbers as numbers where asked). */
export function compact(values, numberKeys = []) {
  const out = {}
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === "") continue
    out[key] = numberKeys.includes(key) ? Number(value) : value
  }
  return out
}

/** The values an edit changed (compared with what the form opened with); one that was emptied is null. */
export function changed(values, initial, keys) {
  const same = (value) => (value === undefined || value === null ? "" : String(value).trim())
  const out = {}
  for (const key of keys) if (same(values[key]) !== same(initial[key])) out[key] = same(values[key]) === "" ? null : values[key]
  return out
}

export const ACTIVE_OPTIONS = [
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
]
export const ROLE_OPTIONS = [
  { value: "manager", label: "Manager" },
  { value: "cashier", label: "Cashier" },
]
export const LOCATIONS_FILTER = { key: "locations", label: "Locations", type: "locations" }
