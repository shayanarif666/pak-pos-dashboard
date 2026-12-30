import { apiBulkPatch, apiDelete, apiGet, apiPatch, apiPost, apiPut, postNames, withQuery } from "../lib/http.js"

const auth = { auth: true }

export function listCategories(page = 1) {
  return apiGet(`/api/v1/categories?limit=200&page=${page}`, auth)
}

/** One category with its products and totals (params: location_id). */
export function getCategory(id, params = {}) {
  return apiGet(withQuery(`/api/v1/categories/${id}`, params), auth)
}

export function createCategory(body, imageFile) {
  if (imageFile) {
    const form = objectToForm(body)
    form.append("image", imageFile)
    return apiPost("/api/v1/categories", form, auth)
  }
  return apiPost("/api/v1/categories", body, auth)
}

export function updateCategory(id, body, imageFile) {
  if (imageFile) {
    const form = objectToForm(body)
    form.append("image", imageFile)
    return apiPatch(`/api/v1/categories/${id}`, form, auth)
  }
  return apiBulkPatch("/api/v1/categories/bulk", [{ id, ...postNames(body) }])
}

/** Where several categories are sold: { category_ids, location_scope, location_ids } → one PATCH /categories/bulk row each. */
export function updateCategoryLocations({ category_ids = [], location_scope, location_ids }) {
  return apiBulkPatch("/api/v1/categories/bulk", category_ids.map((id) => ({ id, location_scope, ...(location_scope === "selected" ? { location_ids } : {}) })))
}

export function deleteCategory(id) {
  return apiDelete(`/api/v1/categories/${id}`, auth)
}

export function listProducts(params = {}) {
  return apiGet(withQuery("/api/v1/products", params), auth)
}

export function getProduct(id, params = {}) {
  return apiGet(withQuery(`/api/v1/products/${id}`, params), auth)
}

export function createProduct(body, { featuredFile, imageFiles, existingImages } = {}) {
  const hasMedia =
    featuredFile ||
    (imageFiles && imageFiles.length) ||
    existingImages !== undefined
  if (hasMedia) {
    const form = objectToForm(body)
    if (existingImages !== undefined) {
      form.append("existing_images", JSON.stringify(existingImages))
    }
    if (featuredFile) form.append("featured", featuredFile)
    for (const file of imageFiles || []) form.append("images", file)
    return apiPost("/api/v1/products", form, auth)
  }
  return apiPost("/api/v1/products", body, auth)
}

export function updateProduct(id, body, { featuredFile, imageFiles, existingImages } = {}) {
  const hasMedia =
    featuredFile ||
    (imageFiles && imageFiles.length) ||
    existingImages !== undefined
  if (hasMedia) {
    const form = objectToForm(body)
    if (existingImages !== undefined) {
      form.append("existing_images", JSON.stringify(existingImages))
    }
    if (featuredFile) form.append("featured", featuredFile)
    for (const file of imageFiles || []) form.append("images", file)
    return apiPatch(`/api/v1/products/${id}`, form, auth)
  }
  return apiBulkPatch("/api/v1/products/bulk", [{ id, ...postNames(body) }])
}

/** Several products on / off sale: items = [{ id (product number), is_active }] → PATCH /products/bulk with isActive. */
export function bulkUpdateProductStatus(items) {
  return apiBulkPatch("/api/v1/products/bulk", items.map((row) => postNames(row)))
}

export function deleteProduct(id) {
  return apiDelete(`/api/v1/products/${id}`, auth)
}

export function listBulkTiers(productId) {
  return apiGet(`/api/v1/products/${productId}/bulk-tiers`, auth)
}

export function putBulkTiers(productId, tiers) {
  return apiPut(`/api/v1/products/${productId}/bulk-tiers`, { tiers }, auth)
}

export function listProductStocks(params = {}) {
  return apiGet(withQuery("/api/v1/product-stocks", params), auth)
}

export function listLowProductStocks(params = {}) {
  return apiGet(withQuery("/api/v1/product-stocks/low", params), auth)
}

/** The product's one image: upload (replaces any earlier one) or remove. */
export function uploadProductImage(productId, file) {
  const form = new FormData()
  form.append("image", file)
  return apiPost(`/api/v1/products/${productId}/image`, form, auth)
}

/** A variant's own image: variantId = its number in the product or its UUID. */
export function uploadVariantImage(productId, variantId, file) {
  const form = new FormData()
  form.append("image", file)
  return apiPost(`/api/v1/products/${productId}/variants/${variantId}/image`, form, auth)
}

/** Soft delete of one variant: hidden everywhere; its stock, movements and sales stay. */
export function deleteVariant(productId, variantId) {
  return apiDelete(`/api/v1/products/${productId}/variants/${variantId}`, auth)
}

export function removeVariantImage(productId, variantId) {
  return apiDelete(`/api/v1/products/${productId}/variants/${variantId}/image`, auth)
}

export function removeProductImage(productId) {
  return apiDelete(`/api/v1/products/${productId}/image`, auth)
}

export function putProductStock(productId, body) {
  return apiPut(`/api/v1/product-stocks/${productId}`, body, auth)
}

export function listLocations() {
  return apiGet("/api/v1/locations?limit=200", auth)
}

/** One row per lot (all=1: lots without an expiry date too — the whole stock, lot by lot). */
export function listExpiryProducts() {
  return apiGet("/api/v1/products/expiry?all=1", auth)
}

export function listWeightProducts() {
  return apiGet("/api/v1/products/weight", auth)
}

export function patchProductWeight(id, is_weight_based) {
  return apiBulkPatch("/api/v1/products/bulk", [{ id, is_weight_based }])
}

export function objectToForm(body) {
  const form = new FormData()
  for (const [key, value] of Object.entries(body || {})) {
    if (value === undefined) continue
    if (key === "images" || key === "existing_images") continue
    if (value === null) form.append(key, "")
    else if (typeof value === "boolean") form.append(key, value ? "true" : "false")
    else if (typeof value === "object") form.append(key, JSON.stringify(value))
    else form.append(key, String(value))
  }
  return form
}
