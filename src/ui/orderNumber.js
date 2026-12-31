/*
 * The number a sale is known by. The till makes it (client_local_id): 1-1-261231-171231-8BFAE7, and prints
 * its last part on the receipt, so that is what the portal shows: #8BFAE7 (its payments #8BFAE7-P1). An old
 * till number (ORD-20261231-000001) is shown whole: two tills can end in the same digits. A sale without
 * a till number shows the server's own number.
 */
const TILL_NUMBER = /^\d+-\d+-[\d-]+-([A-Z0-9]{4,}(?:-P\d+)?)$/i
const OLD_TILL_NUMBER = /^ORD-\d{8}-\d+$/i

/** "#8BFAE7" of { id, client_local_id } (an order or a transaction). */
export function orderNumber(row) {
  const local = row?.client_local_id
  const short = local?.match(TILL_NUMBER)?.[1] || (local && OLD_TILL_NUMBER.test(local) ? local : null)
  return `#${short || (row?.id ?? "—")}`
}
