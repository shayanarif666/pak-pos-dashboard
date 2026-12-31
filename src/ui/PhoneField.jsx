import { useId, useState } from "react"
import PhoneInput from "react-phone-number-input"
import flags from "react-phone-number-input/flags"
import "react-phone-number-input/style.css"
import { PHONE_PROBLEM } from "../lib/contact.js"
import { HOME_COUNTRY, isPhone, toFieldPhone, toSavedPhone } from "../lib/phone.js"
import { fieldClass } from "./Input.jsx"

/** A phone number with a country dropdown (flag and code). value and onChange use the saved form, see lib/phone.js. */
export function PhoneField({ label, hint, error, value, onChange, className = "", placeholder = "0300 1234567", required = false }) {
  const id = useId()
  // The number as the field has it, and the saved text it stands for: another value from outside starts it again.
  const [own, setOwn] = useState({ saved: value || "", number: toFieldPhone(value), typed: false })
  if ((value || "") !== own.saved) setOwn({ saved: value || "", number: toFieldPhone(value), typed: false })
  const [left, setLeft] = useState(false)
  const unreadable = Boolean(own.saved) && !own.number
  const problem = error || (own.typed && left && own.saved && !isPhone(own.saved) ? PHONE_PROBLEM : "")

  return (
    <div className={`block text-sm text-slate-700 ${className}`}>
      {label ? <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label> : null}
      <PhoneInput
        id={id}
        flags={flags}
        defaultCountry={HOME_COUNTRY}
        countryOptionsOrder={[HOME_COUNTRY, "|", "..."]}
        countrySelectProps={{ "aria-label": `Country of ${String(label || "phone").replace(/\s*\*$/, "").toLowerCase()}` }}
        limitMaxLength
        autoComplete="tel"
        required={required}
        placeholder={placeholder}
        value={own.number}
        onChange={(number) => {
          const saved = toSavedPhone(number)
          setOwn({ saved, number, typed: true })
          if (saved !== (value || "")) onChange(saved)
        }}
        onFocus={() => setLeft(false)}
        onBlur={() => setLeft(true)}
        numberInputProps={{ className: `${fieldClass}${problem ? " border-rose-400 focus:border-rose-500" : ""}`, "aria-invalid": Boolean(problem) }}
      />
      {problem ? <span className="mt-1 block text-xs font-medium text-rose-700">{problem}</span> : null}
      {!problem && unreadable ? <span className="mt-1 block text-xs text-amber-700">Saved now: “{own.saved}”, which is not a phone number. Type the right one.</span> : null}
      {!problem && !unreadable && hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </div>
  )
}

export default PhoneField
