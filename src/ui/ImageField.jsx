import { useEffect, useState } from "react"
import { ImagePlus, X } from "lucide-react"
import { IMAGE_ACCEPT, imageProblem } from "../lib/imageFile.js"
import { Button } from "./Button.jsx"

/** One picture in a form: a small preview, "Choose" and remove. file = newly picked, url = the saved one. */
export function ImageField({ label, file, url, hint = null, className = "", onFile, onClear }) {
  const [preview, setPreview] = useState("")
  const [problem, setProblem] = useState("")
  useEffect(() => {
    if (!file) {
      setPreview("")
      return undefined
    }
    const objectUrl = URL.createObjectURL(file)
    setPreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])
  const shown = preview || url

  return (
    <div className={`text-sm ${className}`}>
      <span className="mb-1.5 block font-medium text-slate-600">{label}</span>
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
          {shown ? <img src={shown} alt="" className="h-full w-full object-contain" /> : <ImagePlus className="h-5 w-5 text-slate-400" />}
        </span>
        <span className="min-w-0 flex-1 truncate text-slate-600">{file ? file.name : url ? "Current image" : "No image"}</span>
        <label className="cursor-pointer rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-brand-300 hover:text-brand-700">
          Choose
          <input
            type="file"
            accept={IMAGE_ACCEPT}
            className="hidden"
            onChange={(event) => {
              const picked = event.target.files?.[0]
              const refused = picked ? imageProblem(picked) : ""
              setProblem(refused)
              if (picked && !refused) onFile(picked)
              event.target.value = ""
            }}
          />
        </label>
        {shown ? (
          <Button variant="icon" type="button" aria-label={`Remove ${label.toLowerCase()}`} onClick={onClear}>
            <X className="h-4 w-4" />
          </Button>
        ) : null}
      </div>
      {problem ? <span role="alert" className="mt-1 block text-xs font-medium text-rose-700">{problem}</span> : null}
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </div>
  )
}
