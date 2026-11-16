const variants = {
  primary:
    "bg-gradient-to-b from-brand-600 to-brand-700 text-white shadow-[0_8px_18px_-8px_rgba(4,120,87,0.7)] ring-1 ring-inset ring-white/10 hover:from-brand-700 hover:to-brand-800 disabled:from-brand-300 disabled:to-brand-300 disabled:shadow-none",
  ghost: "border border-brand-200 bg-white text-brand-700 shadow-sm hover:border-brand-300 hover:bg-brand-50 disabled:opacity-50",
  soft: "bg-brand-50 text-brand-800 ring-1 ring-inset ring-brand-100 hover:bg-brand-100 disabled:opacity-50",
  danger:
    "bg-gradient-to-b from-rose-500 to-rose-600 text-white shadow-[0_8px_18px_-8px_rgba(225,29,72,0.6)] hover:from-rose-600 hover:to-rose-700 disabled:opacity-50",
  icon: "rounded-xl border border-slate-200 bg-white p-2.5 text-slate-700 shadow-sm hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50",
}

export function Button({ variant = "primary", className = "", type = "button", children, ...props }) {
  return (
    <button
      type={type}
      className={[
        "inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition duration-150 active:scale-[0.98] disabled:cursor-not-allowed",
        variants[variant] || variants.primary,
        className,
      ].join(" ")}
      {...props}
    >
      {children}
    </button>
  )
}
