import { createElement } from "react"
import { toEditorHtml } from "./richText.js"

const TAGS = new Set(["p", "strong", "b", "em", "i", "u", "ul", "ol", "li", "br"])

const toNodes = (parent) =>
  [...parent.childNodes].map((node, index) => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent
    if (node.nodeType !== Node.ELEMENT_NODE) return null
    const tag = node.tagName.toLowerCase()
    if (tag === "br") return <br key={index} />
    if (tag === "script" || tag === "style") return null
    // Any other tag gives its text only; no attribute is ever kept.
    return TAGS.has(tag) ? createElement(tag, { key: index }, ...toNodes(node)) : <span key={index}>{toNodes(node)}</span>
  })

/** A text of the RichTextEditor with its formatting, built from the allowed tags (never set as HTML). */
export function RichText({ value, className = "" }) {
  const doc = new DOMParser().parseFromString(toEditorHtml(value), "text/html")
  return <div className={`rich-text ${className}`}>{toNodes(doc.body)}</div>
}
