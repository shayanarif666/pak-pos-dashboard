/** The stock lines of a product: its variants, or the product itself (id null). */
export const stockLines = (product) => (product.variants?.length ? product.variants : [{ ...product, id: null, name: null, stock: product.stock || [] }])
