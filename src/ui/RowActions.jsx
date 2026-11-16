import { Eye, Pencil, Trash2 } from "lucide-react"

const base = "inline-flex h-9 w-9 items-center justify-center rounded-xl ring-1 ring-inset transition duration-150 focus-visible:ring-2"
const TONES = {
  view: "bg-sky-50 text-sky-700 ring-sky-100 hover:bg-sky-100 hover:text-sky-800",
  edit: "bg-amber-50 text-amber-700 ring-amber-100 hover:bg-amber-100 hover:text-amber-800",
  delete: "bg-rose-50 text-rose-700 ring-rose-100 hover:bg-rose-100 hover:text-rose-800",
}

function IconButton({ tone, label, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
      className={`${base} ${TONES[tone]}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

/** The Actions cell: view (eye), edit (pencil), delete (bin) — each only when given. */
export function RowActions({ onView, onEdit, onDelete, children = null }) {
  return (
    <span className="inline-flex items-center justify-end gap-1.5">
      {children}
      {onView ? <IconButton tone="view" label="View" icon={Eye} onClick={onView} /> : null}
      {onEdit ? <IconButton tone="edit" label="Edit" icon={Pencil} onClick={onEdit} /> : null}
      {onDelete ? <IconButton tone="delete" label="Delete" icon={Trash2} onClick={onDelete} /> : null}
    </span>
  )
}

/** A table column with the row actions: actionsColumn((row) => ({ onView, onEdit, onDelete })). */
export function actionsColumn(handlers) {
  return {
    key: "__actions",
    header: "Actions",
    align: "right",
    sortable: false,
    render: (row) => <RowActions {...handlers(row)} />,
  }
}
