/*
 * The look every table in the dashboard shares (DataTable and the hand-built ones): a white card with a
 * soft shadow, a label row on top, a green-tinted sticky header, zebra rows and a hover tint. Cells do not
 * wrap, so every column stays readable; a wide table scrolls sideways inside its card (custom scrollbar).
 */
export const table = {
  card: "fade-up overflow-hidden rounded-[22px] border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_40px_-26px_rgba(6,78,59,0.3)]",
  header: "flex flex-wrap items-center justify-between gap-3 px-5 py-4",
  title: "font-display text-base font-bold text-slate-950",
  count: "rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-brand-800 ring-1 ring-inset ring-brand-100",
  scroll: "max-h-[70vh] overflow-auto",
  table: "w-full border-separate border-spacing-0 text-left text-sm",
  thead: "",
  th: "sticky top-0 z-[1] whitespace-nowrap border-b border-[#dcebe5] bg-[#f1f8f5] px-5 py-3 text-[11px] font-bold uppercase tracking-[0.08em] text-[#3f5f55]",
  tr: "transition-colors even:bg-[#fbfdfc] hover:bg-brand-50",
  td: "whitespace-nowrap border-b border-[#eef3f1] px-5 py-3.5 align-middle text-slate-700",
  footer: "flex flex-wrap items-center justify-between gap-4 border-t border-slate-200/80 bg-[#f7fbf9] px-5 py-3 text-sm text-slate-600",
  empty: "px-5 py-14 text-center",
}

/** "right" / "center" column alignment classes. */
export const alignClass = (align) => (align === "right" ? "text-right tabular-nums" : align === "center" ? "text-center" : "")
