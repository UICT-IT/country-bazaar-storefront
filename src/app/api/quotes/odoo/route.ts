import { NextRequest, NextResponse } from "next/server";

interface QuoteItemInput {
  id?: number;
  productId?: number;
  product_id?: number;
  name?: string;
  title?: string;
  product_name?: string;
  barcode?: string;
  quantity?: number;
  qty?: number;
  price?: number;
  unit_price?: number;
  price_unit?: number;
}

interface QuoteRequestBody {
  orderRef?: string;
  customerName?: string;
  email?: string;
  phone?: string;
  note?: string;
  items?: QuoteItemInput[];
}

interface OdooProductVariant {
  id: number;
  name?: string;
  display_name?: string;
  default_code?: string | false;
  barcode?: string | false;
  list_price?: number;
  product_tmpl_id?: [number, string] | false;
}

async function odooJsonRpc<T>(
  url: string,
  service: string,
  method: string,
  args: unknown[],
): Promise<T> {
  const res = await fetch(`${url}/jsonrpc`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "call",
      id: Date.now(),
      params: { service, method, args },
    }),
    cache: "no-store",
  });

  const text = await res.text();
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(
      `Odoo returned non-JSON (${res.status}): ${text.slice(0, 200)}`,
    );
  }

  if (!res.ok || data?.error) {
    const odooDetail =
      data?.error?.data?.message ||
      data?.error?.message ||
      `Odoo RPC failed (${service}.${method})`;
    throw new Error(odooDetail);
  }

  return data.result as T;
}

function normalizeItem(item: QuoteItemInput) {
  const rawId = Number(item?.id ?? item?.productId ?? item?.product_id ?? 0);
  const id = Number.isInteger(rawId) && rawId > 0 ? rawId : undefined;
  const name = String(
    item?.name ?? item?.title ?? item?.product_name ?? "",
  ).trim();
  const barcode = String(item?.barcode ?? "").trim();
  const quantity = Number(item?.quantity ?? item?.qty ?? 0);
  const price = Number(
    item?.price ?? item?.price_unit ?? item?.unit_price ?? 0,
  );

  return {
    id,
    name,
    barcode,
    quantity: Number.isFinite(quantity) ? quantity : 0,
    price: Number.isFinite(price) ? price : 0,
  };
}

function formatLineDescription(
  variant: OdooProductVariant | undefined,
  fallbackName: string,
  fallbackBarcode: string,
): string {
  const baseName = (
    variant?.display_name ||
    variant?.name ||
    fallbackName ||
    "Storefront Item"
  ).trim();

  const sku =
    variant?.default_code && typeof variant.default_code === "string"
      ? variant.default_code.trim()
      : "";
  const barcode = (
    (variant?.barcode && typeof variant.barcode === "string"
      ? variant.barcode
      : "") || fallbackBarcode
  ).trim();

  const meta: string[] = [];
  if (sku) meta.push(`SKU: ${sku}`);
  if (barcode) meta.push(`Barcode: ${barcode}`);

  return meta.length > 0 ? `${baseName} [${meta.join(" | ")}]` : baseName;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as QuoteRequestBody;
    const customerName = (body.customerName || "").trim();
    const email = (body.email || "").trim();
    const phone = (body.phone || "").trim();
    const note = (body.note || "").trim();
    const orderRef = (body.orderRef || "").trim();

    if (!customerName || !email) {
      return NextResponse.json(
        { error: "Customer name and email are required." },
        { status: 400 },
      );
    }

    const url = process.env.ODOO_URL?.trim().replace(/\/+$/, "");
    const db = process.env.ODOO_DB?.trim();
    const username = process.env.ODOO_USERNAME?.trim();
    const apiKey = process.env.ODOO_API_KEY?.trim();
    const companyIdRaw = process.env.ODOO_COMPANY_ID?.trim();
    const companyId =
      companyIdRaw && Number.isFinite(Number(companyIdRaw))
        ? Number(companyIdRaw)
        : undefined;

    if (!url || !db || !apiKey) {
      return NextResponse.json(
        { error: "Odoo environment variables are not configured." },
        { status: 500 },
      );
    }

    let uid = Number(process.env.ODOO_UID);
    if (!Number.isFinite(uid) || uid <= 0) {
      if (!username) {
        return NextResponse.json(
          { error: "ODOO_UID or ODOO_USERNAME is required." },
          { status: 500 },
        );
      }
      const authResult = await odooJsonRpc<number | false>(
        url,
        "common",
        "authenticate",
        [db, username, apiKey, {}],
      );
      if (!authResult || typeof authResult !== "number") {
        return NextResponse.json(
          { error: "Odoo authentication failed." },
          { status: 401 },
        );
      }
      uid = authResult;
    }

    const rpc = <T>(model: string, method: string, args: unknown[]) =>
      odooJsonRpc<T>(url, "object", "execute_kw", [
        db,
        uid,
        apiKey,
        model,
        method,
        args,
      ]);

    // 1. Partner bul veya oluştur (normal sales order ile aynı)
    const existingPartners = await rpc<number[]>("res.partner", "search", [
      [["email", "=ilike", email]],
    ]);

    let partnerId = existingPartners[0];
    if (!partnerId) {
      partnerId = await rpc<number>("res.partner", "create", [
        {
          name: customerName,
          email,
          ...(phone ? { phone } : {}),
        },
      ]);
    }

    // 2. Kalemleri normalize et
    const normalizedItems = (Array.isArray(body.items) ? body.items : [])
      .map(normalizeItem)
      .filter((i) => i.quantity > 0);

    const candidateIds = Array.from(
      new Set(
        normalizedItems
          .map((i) => i.id)
          .filter((id): id is number => typeof id === "number" && id > 0),
      ),
    );

    const variantById = new Map<number, OdooProductVariant>();
    const variantByTmplId = new Map<number, OdooProductVariant>();
    const variantByBarcode = new Map<string, OdooProductVariant>();

    const productFields = [
      "id",
      "name",
      "display_name",
      "default_code",
      "barcode",
      "list_price",
      "product_tmpl_id",
    ];

    if (candidateIds.length > 0) {
      try {
        const variants = await rpc<OdooProductVariant[]>(
          "product.product",
          "search_read",
          [[["id", "in", candidateIds]], productFields],
        );
        for (const v of variants) {
          variantById.set(v.id, v);
          if (typeof v.barcode === "string" && v.barcode.trim()) {
            variantByBarcode.set(v.barcode.trim(), v);
          }
        }
      } catch (err) {
        console.warn("product.product id lookup skipped:", err);
      }

      const missingIds = candidateIds.filter((id) => !variantById.has(id));
      if (missingIds.length > 0) {
        try {
          const byTmpl = await rpc<OdooProductVariant[]>(
            "product.product",
            "search_read",
            [[["product_tmpl_id", "in", missingIds]], productFields],
          );
          for (const v of byTmpl) {
            const tmplId = Array.isArray(v.product_tmpl_id)
              ? v.product_tmpl_id[0]
              : undefined;
            if (tmplId && !variantByTmplId.has(tmplId)) {
              variantByTmplId.set(tmplId, v);
            }
            if (typeof v.barcode === "string" && v.barcode.trim()) {
              variantByBarcode.set(v.barcode.trim(), v);
            }
          }
        } catch (err) {
          console.warn("product.product tmpl lookup skipped:", err);
        }
      }
    }

    const barcodesToLookup = Array.from(
      new Set(
        normalizedItems
          .map((i) => i.barcode)
          .filter((b) => b && !variantByBarcode.has(b)),
      ),
    );
    if (barcodesToLookup.length > 0) {
      try {
        const byBarcode = await rpc<OdooProductVariant[]>(
          "product.product",
          "search_read",
          [[["barcode", "in", barcodesToLookup]], productFields],
        );
        for (const v of byBarcode) {
          if (typeof v.barcode === "string" && v.barcode.trim()) {
            variantByBarcode.set(v.barcode.trim(), v);
          }
        }
      } catch (err) {
        console.warn("product.product barcode lookup skipped:", err);
      }
    }

    // 3. Normal sales order satır yapısıyla draft order_line oluştur
    const orderLines = normalizedItems.map((item) => {
      const matched =
        (item.id ? variantById.get(item.id) : undefined) ||
        (item.id ? variantByTmplId.get(item.id) : undefined) ||
        (item.barcode ? variantByBarcode.get(item.barcode) : undefined);

      const unitPrice =
        item.price > 0
          ? item.price
          : typeof matched?.list_price === "number"
            ? matched.list_price
            : 0;

      return [
        0,
        0,
        {
          ...(matched ? { product_id: matched.id } : {}),
          name: formatLineDescription(matched, item.name, item.barcode),
          product_uom_qty: item.quantity,
          price_unit: unitPrice,
        },
      ];
    });

    const originParts = ["Storefront Quote"];
    if (orderRef) originParts.push(`Ref: ${orderRef}`);

    // 4. Sadece draft quotation (sale.order) aç — onay/fatura/ödeme yok
    const baseOrderVals: Record<string, unknown> = {
      partner_id: partnerId,
      origin: originParts.join(" | "),
      ...(note ? { note } : {}),
      ...(orderLines.length > 0 ? { order_line: orderLines } : {}),
    };

    let quoteId: number;
    try {
      quoteId = await rpc<number>("sale.order", "create", [
        {
          ...baseOrderVals,
          ...(companyId ? { company_id: companyId } : {}),
        },
      ]);
    } catch {
      quoteId = await rpc<number>("sale.order", "create", [baseOrderVals]);
    }

    const [quoteRecord] = await rpc<Array<{ id: number; name: string }>>(
      "sale.order",
      "read",
      [[quoteId], ["name"]],
    );

    return NextResponse.json({
      ok: true,
      orderId: quoteId,
      quoteName: quoteRecord?.name || `SO-${quoteId}`,
      state: "draft",
      lineCount: orderLines.length,
    });
  } catch (err: any) {
    console.error("POST /api/quotes/odoo error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to create Odoo quotation." },
      { status: 500 },
    );
  }
}
