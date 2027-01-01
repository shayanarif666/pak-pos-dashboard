import { Suspense, lazy, useEffect, useMemo, useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { usePlansQuery, useSaveStore, useStoreQuery } from "../../features/admin/adminQuery.js"
import { emptyStoreForm, storeFormFiles, storeFormPayload, storeToForm } from "../../features/stores/storeForm.js"
import { PageHeader } from "../../ui/PageHeader.jsx"
import { PageLoader } from "../../ui/Spinner.jsx"
import { useToast } from "../../ui/Toast.jsx"

// Loaded with the page: it brings the phone field and its flags.
const StoreRegistrationForm = lazy(() => import("../../features/stores/StoreRegistrationForm.jsx"))

export function StoreFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { toast } = useToast()
  const plansQuery = usePlansQuery()
  const storeQuery = useStoreQuery(id, { enabled: isEdit })
  const saveStore = useSaveStore()
  const [form, setForm] = useState(emptyStoreForm())
  const [error, setError] = useState("")
  const allPlans = plansQuery.data || []
  const activePlans = allPlans.filter((plan) => plan.is_active)
  const store = storeQuery.data
  const plans =
    store?.plan && !activePlans.some((plan) => plan.id === store.plan.id)
      ? [store.plan, ...(activePlans.length ? activePlans : allPlans)]
      : activePlans.length
        ? activePlans
        : allPlans
  const saved = useMemo(() => (isEdit && store ? storeToForm(store) : null), [isEdit, store])
  const loading = plansQuery.isPending || (isEdit && storeQuery.isPending)

  useEffect(() => {
    if (saved) setForm(saved)
  }, [saved])

  async function submit() {
    setError("")
    const body = storeFormPayload(form, saved)
    const files = storeFormFiles(form)
    if (isEdit && !Object.keys(body).length && !files.logo && !files.favicon) {
      toast("Nothing was changed")
      return
    }
    try {
      await saveStore.mutateAsync({ id: isEdit ? id : undefined, body, files })
      toast(isEdit ? "Store updated" : "Store registered")
      navigate("/stores")
    } catch (err) {
      setError(err.message)
    }
  }

  if (loading) {
    return <PageLoader label={isEdit ? "Loading store…" : "Loading form…"} />
  }

  return (
    <section className="max-w-5xl space-y-6">
      <PageHeader
        section="Super Admin"
        title={isEdit ? "Edit store" : "Register store"}
        description={isEdit ? "Only what you change is saved." : "A new store with its first location, its admin login and its plan."}
      />
      <Suspense fallback={<PageLoader label="Loading form…" />}>
        <StoreRegistrationForm
          form={form}
          saved={saved}
          hasBill={Boolean(store?.billings?.length)}
          onChange={setForm}
          plans={plans}
          submitting={saveStore.isPending}
          error={error || plansQuery.error?.message || storeQuery.error?.message || ""}
          onSubmit={submit}
          onCancel={() => navigate(isEdit ? `/stores/${id}` : "/stores")}
        />
      </Suspense>
    </section>
  )
}
