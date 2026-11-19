/*
 * Buttons: primary = solid green, ghost = white with a grey border (the secondary button), soft = light green,
 * danger = solid red, icon = a square icon button. 36 px tall, 8 px radius.
 */
const variants = {
  primary: "bg-brand-700 text-white shadow-[0_1px_2px_rgba(16,24,40,0.08)] hover:bg-brand-800 disabled:bg-brand-300",
  ghost: "border border-slate-300 bg-white text-slate-700 shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50",
  soft: "bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-200 hover:bg-brand-100 disabled:opacity-50",
  danger: "bg-red-600 text-white shadow-[0_1px_2px_rgba(16,24,40,0.08)] hover:bg-red-700 disabled:opacity-50",
  icon: "border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50",
}

export function Button({ variant = "primary", className = "", type = "button", children, ...props }) {
  return (
    <button
      type={type}
      className={[
        "inline-flex min-h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-semibold transition duration-150 focus-visible:ring-4 focus-visible:ring-brand-500/20 disabled:cursor-not-allowed",
        variants[variant] || variants.primary,
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </button>
  )
}
