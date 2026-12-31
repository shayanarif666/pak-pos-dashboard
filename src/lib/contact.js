/** name@example.com: one @, a dot in the part after it, no spaces. */
export const isEmail = (value) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(String(value ?? "").trim())
export const EMAIL_PROBLEM = "Enter a valid email, e.g. name@example.com"
export const PHONE_PROBLEM = "Enter a valid phone number for the chosen country"
