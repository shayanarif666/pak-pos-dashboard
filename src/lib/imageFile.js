// What the API takes for a picture (upload.middleware.js on the backend).
const IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon"]
const MAX_IMAGE_MB = 5

/** For a file input's accept. */
export const IMAGE_ACCEPT = IMAGE_TYPES.join(",")

/** Why this file cannot be the picture, or "". */
export function imageProblem(file) {
  if (!IMAGE_TYPES.includes(file.type)) return `"${file.name}" is not a picture we can use. Choose a JPG, PNG, WebP, GIF, SVG or ICO file.`
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return `"${file.name}" is ${(file.size / 1024 / 1024).toFixed(1)} MB. The most is ${MAX_IMAGE_MB} MB.`
  return ""
}
