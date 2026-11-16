/** On / off toggle. onChange gets the next value. */
export function Switch({ checked, onChange, disabled = false, label, className = "" }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation()
        onChange(!checked)
      }}
      className={[
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:ring-4 focus-visible:ring-brand-500/25",
        checked ? "bg-gradient-to-r from-brand-500 to-brand-700" : "bg-slate-300",
        disabled ? "cursor-wait opacity-60" : "cursor-pointer",
        className,
      ].join(" ")}
    >
      <span className={["inline-block h-5 w-5 rounded-full bg-white shadow-md transition-transform duration-200", checked ? "translate-x-5" : "translate-x-0.5"].join(" ")} />
    </button>
  )
}
