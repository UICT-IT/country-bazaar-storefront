export interface SearchableProduct {
  name: string;
  category: string;
  barcode?: string | null;
}

export function matchesProductQuery(
  product: SearchableProduct,
  rawQuery: string,
): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  return (
    product.name.toLowerCase().includes(q) ||
    product.category.toLowerCase().includes(q) ||
    Boolean(product.barcode && product.barcode.toLowerCase().includes(q))
  );
}
