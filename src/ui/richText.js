/*
 * Text of the RichTextEditor: plain text while it has no formatting ("Net 30"), else simple HTML
 * (<p>, <strong>, <em>, <u>, <ul>, <ol>). It is never put into the page as HTML outside the editor.
 */
const HTML = /<\/?(p|br|strong|b|em|i|u|s|ul|ol|li)\b[^>]*>/i
const escapeHtml = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

/** What the editor opens with: a saved plain text becomes paragraphs. */
export function toEditorHtml(value) {
  const text = String(value ?? "")
  if (HTML.test(text)) return text
  return text.split(/\r?\n/).map((line) => `<p>${escapeHtml(line)}</p>`).join("")
}

/** The words only, on one line (tables and tooltips). */
export function richTextToPlain(value) {
  const text = String(value ?? "")
  if (!HTML.test(text)) return text.replace(/\s*\r?\n\s*/g, ", ").trim()
  const doc = new DOMParser().parseFromString(text, "text/html")
  return [...doc.querySelectorAll("p")].map((node) => node.textContent.trim()).filter(Boolean).join(", ") || doc.body.textContent.trim()
}
