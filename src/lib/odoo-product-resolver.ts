export interface OdooResolvedProduct {
  id: number;
  name: string;
  barcode?: string;
  defaultCode?: string;
  listPrice: number;
}

type RpcFn = <T>(
  model: string,
  method: string,
  args: unknown[],
) => Promise<T>;

export async function resolveOdooProduct(
  rpc: RpcFn,
  item: {
    id?: number;
    name?: string;
    barcode?: string;
    sku?: string;
  },
): Promise<OdooResolvedProduct | null> {
  const fields = ["id", "name", "display_name", "barcode", "default_code", "list_price"];

  const mapRow = (row: any): OdooResolvedProduct => ({
    id: Number(row.id),
    name: String(row.display_name || row.name || "").trim(),
    barcode: typeof row.barcode === "string" ? row.barcode.trim() : undefined,
    defaultCode:
      typeof row.default_code === "string" ? row.default_code.trim() : undefined,
    listPrice: Number(row.list_price) || 0,
  });

  // 1. Barkod ile ara
  const barcode = (item.barcode || "").trim();
  if (barcode) {
    const byBarcode = await rpc<any[]>("product.product", "search_read", [
      [["barcode", "=", barcode]],
      fields,
    ]);
    if (byBarcode[0]) return mapRow(byBarcode[0]);
  }

  // 2. SKU / default_code ile ara
  const sku = (item.sku || "").trim();
  if (sku) {
    const bySku = await rpc<any[]>("product.product", "search_read", [
      [["default_code", "=", sku]],
      fields,
    ]);
    if (bySku[0]) return mapRow(bySku[0]);
  }

  // 3. product.product ID ile doğrula (MissingError yemeden)
  const id = Number(item.id);
  if (Number.isInteger(id) && id > 0) {
    const byId = await rpc<any[]>("product.product", "search_read", [
      [["id", "=", id]],
      fields,
    ]);
    if (byId[0]) return mapRow(byId[0]);

    // 4. product.template ID fallback
    const byTmpl = await rpc<any[]>("product.product", "search_read", [
      [["product_tmpl_id", "=", id]],
      fields,
    ]);
    if (byTmpl[0]) return mapRow(byTmpl[0]);
  }

  // 5. İsim ile fallback
  const name = (item.name || "").trim();
  if (name) {
    const byName = await rpc<any[]>("product.product", "search_read", [
      [["name", "=ilike", name]],
      fields,
    ]);
    if (byName[0]) return mapRow(byName[0]);
  }

  return null;
}