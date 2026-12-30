import { money } from "../../ui/cells.jsx"

/** "10%" or "Rs. 100". */
export const valueText = (type, value) => (type === "fixed" ? money(value) : `${value}%`)

/** What a bundle gives: "Free: 1 × Pepsi" or "10% off". */
export const rewardText = (reward) =>
  reward?.type === "free_item" ? `Free: ${(reward.items || []).map((item) => `${item.qty} × ${item.product?.variant ? `${item.product.title} ${item.product.variant.name}` : item.product?.title}`).join(", ")}` : reward ? `${valueText(reward.type, reward.value)} off` : "—"
