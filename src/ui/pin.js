/** How many digits a till PIN has in the forms. To allow longer PINs, change this number only. */
export const PIN_LENGTH = 4
/** The typed text as a PIN: digits only, no more than PIN_LENGTH. */
export const pinDigits = (text) => String(text ?? "").replace(/\D/g, "").slice(0, PIN_LENGTH)
export const isPin = (value) => new RegExp(`^\\d{${PIN_LENGTH}}$`).test(String(value ?? "").trim())
