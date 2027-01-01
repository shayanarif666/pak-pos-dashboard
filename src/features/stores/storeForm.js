import { EMAIL_PROBLEM, PHONE_PROBLEM, isEmail } from "../../lib/contact.js"
import { isPhone } from "../../lib/phone.js"
import { PIN_LENGTH, isPin } from "../../ui/pin.js"

/*
 * The store form of the Super Admin: register (POST /admin/stores) and edit (PATCH /admin/stores/:id).
 * Every detail is asked once. The first location takes the store's address, city and phone, and the admin
 * the owner's name, email and phone, unless their switch (location_same / admin_same) is turned off.
 * Managers are added by the store admin under Staff, and taxes under Settings: neither is asked here.
 */

export const BUSINESS_TYPES = [
  "grocery",
  "boutique",
  "retail",
  "pharmacy",
  "restaurant",
  "cafe",
  "bakery",
  "electronics",
  "fashion",
  "clothing",
  "beauty",
  "furniture",
  "hardware",
  "sports",
  "books",
  "jewelry",
  "supermarket",
  "convenience",
  "wholesale",
  "other",
]
export const BILLING_STATUSES = ["pending", "paid", "failed", "refunded"]
export const STORE_STATUSES = [
  { value: "active", label: "Active (purchased plan)" },
  { value: "trial", label: "Trial (3-day free trial)" },
]

/** [the field of its own, the store's field it is otherwise the same as] */
export const LOCATION_PAIRS = [
  ["location_address", "address"],
  ["location_city", "city"],
  ["location_phone", "contact_phone"],
]
export const ADMIN_PAIRS = [
  ["admin_name", "owner_name"],
  ["admin_email", "contact_email"],
  ["admin_phone", "contact_phone"],
]

const text = (value) => String(value ?? "").trim()

export function emptyStoreForm() {
  return {
    status: "active",
    plan_id: "",
    name: "",
    legal_name: "",
    owner_name: "",
    business_type: "grocery",
    address: "",
    city: "",
    contact_email: "",
    contact_phone: "",
    domain: "",
    ntn: "",
    strn: "",
    logo_url: "",
    favicon_url: "",
    logo_file: null,
    favicon_file: null,
    location_name: "",
    location_same: true,
    location_address: "",
    location_city: "",
    location_phone: "",
    admin_same: true,
    admin_name: "",
    admin_email: "",
    admin_phone: "",
    admin_password: "",
    admin_pin: "",
    billing_status: "pending",
    amount: "",
    method_note: "",
    billing_note: "",
    pos_enabled: true,
    web_enabled: true,
  }
}

/** Whether the fields of their own say the same as the store's (an empty one takes the store's). */
const sameAs = (form, pairs) => pairs.every(([own, shared]) => !text(form[own]) || text(form[own]).toLowerCase() === text(form[shared]).toLowerCase())

export function storeToForm(store) {
  const location =
    (store.locations || []).find((row) => row.id === store.default_location_id) ||
    (store.locations || []).find((row) => row.is_default) ||
    store.locations?.[0] ||
    {}
  const admin = store.admin || {}
  const billing = store.billings?.[0] || {}

  const form = {
    ...emptyStoreForm(),
    status: store.status || "active",
    plan_id: store.plan_id || store.plan?.id || "",
    name: store.name || "",
    legal_name: store.legal_name || "",
    owner_name: store.owner_name || admin.name || "",
    business_type: store.business_type || "grocery",
    address: store.address || "",
    city: store.city || "",
    contact_email: store.contact_email || "",
    contact_phone: store.contact_phone || "",
    domain: store.custom_domain || "",
    logo_url: store.logo_url || "",
    favicon_url: store.favicon_url || "",
    location_name: location.name || "",
    location_address: location.address_line || "",
    // "N/A" is what a location is saved with when no city was given.
    location_city: location.city === "N/A" ? "" : location.city || "",
    location_phone: location.phone || "",
    admin_name: admin.name || "",
    admin_email: admin.email || "",
    admin_phone: admin.phone || "",
    admin_pin: admin.pin || "",
    billing_status: billing.status || "pending",
    amount: billing.amount ?? "",
    method_note: billing.method_note || "",
    billing_note: billing.note || "",
    pos_enabled: Boolean(store.pos_enabled),
    web_enabled: Boolean(store.web_enabled),
  }
  form.location_same = sameAs(form, LOCATION_PAIRS)
  form.admin_same = sameAs(form, ADMIN_PAIRS)
  return form
}

/** Turns one of the "same" switches: off starts the fields from the store's own details, to be changed. */
export function switchSame(form, key, pairs, same) {
  return { ...form, [key]: same, ...(same ? {} : Object.fromEntries(pairs.map(([own, shared]) => [own, form[shared]]))) }
}

/** What is wrong with the form: { field: message }, empty when it can be saved. saved: the form of the store being edited. */
export function storeFormProblems(form, saved = null) {
  const problems = {}
  // What the store was saved with may stay as it is.
  const kept = (key) => saved && form[key] === saved[key]
  const need = (key, message) => {
    if (!text(form[key])) problems[key] = message
  }
  const email = (key) => {
    if (text(form[key]) && !isEmail(form[key]) && !kept(key)) problems[key] = EMAIL_PROBLEM
  }
  const phone = (key) => {
    if (text(form[key]) && !isPhone(form[key]) && !kept(key)) problems[key] = PHONE_PROBLEM
  }

  need("name", "Enter the store name")
  need("owner_name", "Enter the owner's name")
  need("contact_email", "Enter the email")
  email("contact_email")
  need("contact_phone", "Enter the phone number")
  phone("contact_phone")
  need("address", "Enter the address")
  need("location_name", "Enter the location name")
  if (!form.location_same) phone("location_phone")
  if (!form.admin_same) {
    need("admin_name", "Enter the admin's name")
    need("admin_email", "Enter the admin's email")
    email("admin_email")
    phone("admin_phone")
  }
  if ((!saved || form.admin_password) && form.admin_password.trim().length < 6) problems.admin_password = "At least 6 characters"
  if (!isPin(form.admin_pin) && !(text(form.admin_pin) && kept("admin_pin"))) problems.admin_pin = `Enter ${PIN_LENGTH} digits`
  need("plan_id", "Select a plan")
  return problems
}

/** The logo / favicon files picked in the form (sent as multipart). */
export function storeFormFiles(form) {
  return { logo: form.logo_file || null, favicon: form.favicon_file || null }
}

function wholePayload(form) {
  const own = (same, pairs) => Object.fromEntries(pairs.map(([key, shared]) => [key, text(same ? form[shared] : form[key] || form[shared]) || null]))
  const payload = {
    plan_id: form.plan_id,
    name: text(form.name),
    legal_name: text(form.legal_name) || null,
    owner_name: text(form.owner_name) || null,
    business_type: form.business_type,
    address: text(form.address),
    city: text(form.city) || null,
    contact_email: text(form.contact_email),
    contact_phone: text(form.contact_phone),
    custom_domain: text(form.domain) || null,
    location_name: text(form.location_name),
    ...own(form.location_same, LOCATION_PAIRS),
    ...own(form.admin_same, ADMIN_PAIRS),
    admin_pin: text(form.admin_pin),
    billing_status: form.billing_status,
    method_note: text(form.method_note) || null,
    billing_note: text(form.billing_note) || null,
    pos_enabled: Boolean(form.pos_enabled),
    web_enabled: Boolean(form.web_enabled),
  }
  // A picked file uploads in place of the URL.
  if (!form.logo_file) payload.logo_url = text(form.logo_url) || null
  if (!form.favicon_file) payload.favicon_url = text(form.favicon_url) || null
  if (form.amount !== "" && form.amount != null) payload.amount = Number(form.amount)
  if (form.admin_password.trim()) payload.admin_password = form.admin_password
  return payload
}

/** The body to send. Editing (saved given): only what changed, so nothing else of the store is written over. */
export function storeFormPayload(form, saved = null) {
  const payload = wholePayload(form)
  if (!saved) return { ...payload, status: form.status, ntn: text(form.ntn) || null, strn: text(form.strn) || null }
  const before = wholePayload(saved)
  return Object.fromEntries(Object.entries(payload).filter(([key, value]) => value !== before[key]))
}
