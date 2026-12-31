/** Is the text a real day, YYYY-MM-DD, in a year a store can have ("2026-02-31" and "0026-01-01" are not)? */
export function isDay(text) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(text || "")) return false
  const date = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text
}

/**
 * What is wrong with a from / to pair, or "". Either may be left empty. box: the element around the two
 * date inputs; a date typed half or wrong (31/02) reaches the page as an empty value, only the input knows.
 */
export function rangeProblem(from, to, box = null) {
  const broken = [...(box?.querySelectorAll('input[type="date"]') || [])].some((input) => input.validity.badInput)
  if (broken || (from && !isDay(from)) || (to && !isDay(to))) return "Enter a valid date"
  if (from && to && from > to) return "The From date is after the To date"
  return ""
}
