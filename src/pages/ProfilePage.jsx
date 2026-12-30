import { useState } from "react"
import { KeyRound, Pencil, ShieldCheck, UserRound } from "lucide-react"
import { useAuth } from "../auth/AuthContext.jsx"
import { ROLE_LABEL } from "../auth/roles.js"
import { useUpdateMe } from "../features/settings/settingsQuery.js"
import { Button } from "../ui/Button.jsx"
import { DetailCard, InfoRows } from "../ui/Detail.jsx"
import { FormModal } from "../ui/FormModal.jsx"
import { PageHeader } from "../ui/PageHeader.jsx"
import { useToast } from "../ui/Toast.jsx"
import { formatDate, formatDateTime } from "../ui/format.js"
import { PIN_LENGTH, isPin } from "../ui/pin.js"

function initialsOf(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return "?"
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase()
}

/** One way to sign in: what it is for, and its Change button. */
function SignInRow({ icon: Icon, title, text, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4 first:pt-0 last:pb-0">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><Icon className="h-[18px] w-[18px]" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-medium text-slate-900">{title}</p>
        <p className="mt-0.5 text-sm text-slate-500">{text}</p>
      </div>
      <Button type="button" variant="ghost" onClick={onChange} aria-label={`Change ${title}`}>Change</Button>
    </div>
  )
}

/** The three forms of this page: their fields, checks and the PATCH /auth/me body. */
const FORMS = {
  details: {
    title: "Edit profile",
    done: "Profile saved",
    fields: [
      { key: "name", label: "Name", required: true, span: 2, autoComplete: "name" },
      { key: "phone", label: "Phone", span: 2, autoComplete: "tel" },
    ],
    body: ({ name, phone }) => {
      if (!name.trim()) throw new Error("Name is required")
      return { name: name.trim(), phone: phone.trim() || null }
    },
  },
  password: {
    title: "Change password",
    done: "Password changed",
    fields: [
      { key: "current_password", label: "Current password", type: "password", required: true, span: 2, autoComplete: "current-password" },
      { key: "password", label: "New password", type: "password", required: true, hint: "At least 6 characters" },
      { key: "confirm", label: "Repeat new password", type: "password", required: true },
    ],
    body: ({ current_password, password, confirm }) => {
      if (password.length < 6) throw new Error("The new password needs at least 6 characters")
      if (password !== confirm) throw new Error("The two new passwords are not the same")
      return { current_password, password }
    },
  },
  pin: {
    title: "Change POS PIN",
    done: "POS PIN changed",
    fields: [
      { key: "pin", label: "New PIN", type: "pin", required: true },
      { key: "confirm", label: "Repeat new PIN", type: "pin", required: true },
    ],
    body: ({ pin, confirm }) => {
      if (!isPin(pin)) throw new Error(`The PIN needs ${PIN_LENGTH} digits`)
      if (pin !== confirm) throw new Error("The two PINs are not the same")
      return { pin }
    },
  },
}

/** Profile: only the signed-in person (the store has its own page, Settings → Store information). */
export function ProfilePage() {
  const { user, location, locations, refreshSession } = useAuth()
  const { toast } = useToast()
  const updateMe = useUpdateMe()
  const [open, setOpen] = useState(null)
  const isPlatform = user.role === "superadmin"
  const places = locations?.length ? locations.map((row) => row.name).join(", ") : location?.name
  const form = FORMS[open]

  async function save(values) {
    await updateMe.mutateAsync(form.body(values))
    refreshSession().catch(() => {})
    toast(form.done)
  }

  return (
    <section className="space-y-5">
      <PageHeader title="Profile" description="Your own details and how you sign in." />

      <div className="card flex flex-wrap items-center gap-4 px-5 py-5 sm:px-6">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xl font-semibold text-white" aria-hidden="true">{initialsOf(user.name)}</span>
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="break-words text-xl font-semibold tracking-tight text-slate-900">{user.name}</h2>
          <p className="mt-1 text-sm text-slate-500">{[ROLE_LABEL[user.role], user.user_number ? `Staff #${user.user_number}` : null].filter(Boolean).join(" · ")}</p>
        </div>
        <Button type="button" onClick={() => setOpen("details")}><Pencil className="h-4 w-4" aria-hidden="true" />Edit profile</Button>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <DetailCard title="Personal details" icon={UserRound}>
          <InfoRows
            items={[
              ["Name", user.name],
              ["Email", user.email, "You sign in with this email. It cannot be changed here."],
              ["Phone", user.phone],
              ["Role", ROLE_LABEL[user.role]],
              isPlatform ? null : ["Works at", user.role === "store_admin" ? "All locations" : places],
              user.created_at ? ["Member since", formatDate(user.created_at)] : null,
            ]}
          />
        </DetailCard>
        <DetailCard title="Sign-in & security" icon={ShieldCheck} hint={user.last_login_at ? `Last sign-in ${formatDateTime(user.last_login_at)}` : null}>
          <div className="divide-y divide-slate-100">
            <SignInRow icon={KeyRound} title="Password" text={isPlatform ? "For signing in to the dashboard." : "For signing in to the dashboard and the POS."} onChange={() => setOpen("password")} />
            {isPlatform ? null : <SignInRow icon={ShieldCheck} title="POS PIN" text={`${PIN_LENGTH} digits you enter on the till.`} onChange={() => setOpen("pin")} />}
          </div>
        </DetailCard>
      </div>

      {Object.entries(FORMS).map(([key, item]) => (
        <FormModal
          key={key}
          open={open === key}
          onClose={() => setOpen(null)}
          title={item.title}
          fields={item.fields}
          initial={key === "details" ? { name: user.name || "", phone: user.phone || "" } : {}}
          onSubmit={save}
        />
      ))}
    </section>
  )
}
