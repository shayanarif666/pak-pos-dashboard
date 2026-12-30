/** HysabPOS mark: a green "h" with a gold coin. `mono` draws the h in white in the light theme too, for green panels. */
export function LogoMark({ className = "h-9 w-9", mono = false }) {
  return (
    <svg viewBox="0 0 200 200" className={`shrink-0 ${className}`} aria-hidden="true">
      <path
        className={mono ? "fill-white" : "fill-[#159a46] dark:fill-white"}
        d="M8 32a24 24 0 0 1 48 0V80H128a64 64 0 0 1 64 64V168a24 24 0 0 1-48 0V144a16 16 0 0 0-16-16H56V168a24 24 0 0 1-48 0Z"
      />
      <circle cx="164" cy="36" r="28" fill="#e1a63f" />
    </svg>
  )
}

/** The mark and the name. The size follows the font size in `className`. */
export function Logo({ mono = false, className = "text-[22px]" }) {
  return (
    <span className={`inline-flex items-center gap-[0.32em] font-brand font-extrabold leading-none tracking-[-0.035em] ${className}`}>
      <LogoMark mono={mono} className="h-[1.25em] w-[1.25em]" />
      <span role="img" aria-label="HysabPOS">
        <span className={mono ? "text-white" : "text-[#159a46] dark:text-white"}>Hysab</span>
        <span className="text-[#e1a63f]">POS</span>
      </span>
    </span>
  )
}
