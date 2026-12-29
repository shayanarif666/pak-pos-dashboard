import { useEffect, useId, useRef } from "react"
import { EditorContent, useEditor, useEditorState } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { Bold, Italic, List, ListOrdered, Redo2, Underline, Undo2 } from "lucide-react"
import { toEditorHtml } from "./richText.js"

const EXTENSIONS = [StarterKit.configure({ heading: false, blockquote: false, code: false, codeBlock: false, horizontalRule: false, link: false, strike: false })]

const TOOLS = [
  { key: "bold", label: "Bold", icon: Bold, run: (chain) => chain.toggleBold() },
  { key: "italic", label: "Italic", icon: Italic, run: (chain) => chain.toggleItalic() },
  { key: "underline", label: "Underline", icon: Underline, run: (chain) => chain.toggleUnderline() },
  { key: "bulletList", label: "Bullet list", icon: List, run: (chain) => chain.toggleBulletList() },
  { key: "orderedList", label: "Numbered list", icon: ListOrdered, run: (chain) => chain.toggleOrderedList() },
]

/** The editor's text to save: plain while nothing is formatted, "" when empty, else HTML. */
function valueOf(editor) {
  if (!editor.getText().trim()) return ""
  let formatted = false
  editor.state.doc.descendants((node) => {
    if (node.marks.length || !["paragraph", "text", "hardBreak"].includes(node.type.name)) formatted = true
  })
  // The editor keeps an empty line under a list: not part of the text.
  return formatted ? editor.getHTML().replace(/(<p><\/p>)+$/, "") : editor.getText({ blockSeparator: "\n" }).trim()
}

function ToolButton({ label, icon: Icon, active = false, disabled = false, onClick }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keep the selection in the text.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition disabled:opacity-40 ${active ? "bg-brand-100 text-brand-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

/** A small text editor (bold, italic, underline, lists). value / onChange: see richText.js. */
export default function RichTextEditor({ label, hint, className = "", value, onChange, placeholder = "" }) {
  const labelId = useId()
  const last = useRef(value ?? "")
  const change = useRef(onChange)
  change.current = onChange
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: toEditorHtml(value),
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-labelledby": labelId, class: "rich-text min-h-24 px-3 py-2 text-sm text-slate-900 outline-none" } },
    onUpdate: ({ editor: current }) => {
      last.current = valueOf(current)
      change.current(last.current)
    },
  })
  // Another value from outside (the form was opened for another row).
  useEffect(() => {
    if (!editor || (value ?? "") === last.current) return
    last.current = value ?? ""
    editor.commands.setContent(toEditorHtml(value), { emitUpdate: false })
  }, [editor, value])
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      active: Object.fromEntries(TOOLS.map((tool) => [tool.key, current?.isActive(tool.key) || false])),
      empty: current?.isEmpty ?? true,
      undo: current?.can().undo() || false,
      redo: current?.can().redo() || false,
    }),
  })

  return (
    <div className={`text-sm text-slate-700 ${className}`}>
      <span id={labelId} className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      <div className="overflow-hidden rounded-lg border border-slate-300 bg-white transition focus-within:border-brand-400 hover:border-brand-300">
        <div role="toolbar" aria-label={`${label} formatting`} className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 px-1.5 py-1">
          {TOOLS.map((tool) => (
            <ToolButton key={tool.key} label={tool.label} icon={tool.icon} active={state?.active[tool.key]} onClick={() => tool.run(editor.chain().focus()).run()} />
          ))}
          <span className="ml-auto flex gap-0.5">
            <ToolButton label="Undo" icon={Undo2} disabled={!state?.undo} onClick={() => editor.chain().focus().undo().run()} />
            <ToolButton label="Redo" icon={Redo2} disabled={!state?.redo} onClick={() => editor.chain().focus().redo().run()} />
          </span>
        </div>
        <div className="relative max-h-56 overflow-y-auto">
          {state?.empty && !state.active.bulletList && !state.active.orderedList ? <span aria-hidden="true" className="pointer-events-none absolute left-3 top-2 text-slate-400">{placeholder}</span> : null}
          <EditorContent editor={editor} />
        </div>
      </div>
      {hint ? <span className="mt-1 block text-xs text-slate-500">{hint}</span> : null}
    </div>
  )
}
