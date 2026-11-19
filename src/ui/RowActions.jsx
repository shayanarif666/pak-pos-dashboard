import { Eye, Pencil, Trash2 } from "lucide-react"

// Quiet grey icon buttons that take their colour on hover (view green, edit blue, delete red).
const base = "inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition duration-150 focus-visible:ring-2 focus-visible:ring-brand-500/30"
const TONES = {
  view: "hover:bg-brand-50 hover:text-brand-700",
  edit: "hover:bg-blue-50 hover:text-blue-700",
  delete: "hover:bg-red-50 hover:text-red-600",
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
    <span className="inline-flex items-center justify-end gap-0.5">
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
