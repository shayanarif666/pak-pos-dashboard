import { isValidPhoneNumber, parsePhoneNumber } from "react-phone-number-input"

/*
 * Phone numbers are saved the way the store and its tills write them: a Pakistani one as 03001234567,
 * one of another country with its code (+14155552671). The phone field itself works with +92….
 */
export const HOME_COUNTRY = "PK"
const HOME_CODE = "+92"

/** A saved number → the field's +923001234567; undefined when it is no phone number ("abc"). */
export const toFieldPhone = (saved) => (saved ? parsePhoneNumber(String(saved), HOME_COUNTRY)?.number : undefined)

/** The field's number → as it is saved. */
export function toSavedPhone(number) {
  if (!number) return ""
  if (!number.startsWith(HOME_CODE)) return number
  const rest = number.slice(HOME_CODE.length)
  return rest ? `0${rest}` : ""
}

export const isPhone = (saved) => isValidPhoneNumber(String(saved ?? ""), HOME_COUNTRY)
