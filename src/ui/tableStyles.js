/*
 * The look every table in the dashboard shares (DataTable and the hand-built ones): a white card with a
 * 1 px border, a light grey sticky header with small uppercase titles, white rows with thin dividers and a
 * grey hover. Cells do not wrap; a wide table scrolls sideways inside its card.
 */
export const table = {
  card: "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]",
  header: "flex flex-wrap items-center justify-between gap-3 px-4 py-3",
  title: "text-sm font-semibold text-slate-900",
  count: "rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600",
  scroll: "max-h-[70vh] overflow-auto",
  table: "w-full border-separate border-spacing-0 text-left text-sm",
  thead: "",
  th: "sticky top-0 z-[1] whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] first:pl-4 last:pr-4 font-semibold uppercase tracking-[0.04em] text-slate-500",
  tr: "group/row transition-colors hover:bg-slate-50",
  td: "whitespace-nowrap border-b border-slate-100 px-3 py-3 align-middle text-slate-900 first:pl-4 last:pr-4",
  footer: "flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-3 text-sm text-slate-500",
  empty: "px-5 py-14 text-center",
}

/** "right" / "center" column alignment classes. */
export const alignClass = (align) => (align === "right" ? "text-right tabular-nums" : align === "center" ? "text-center" : "")
