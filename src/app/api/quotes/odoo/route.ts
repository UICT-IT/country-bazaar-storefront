import { NextRequest, NextResponse } from "next/server";

interface QuoteItemInput {
  id?: number;
  name?: string;
  quantity?: number;
  price?: number;
}

interface QuoteRequestBody {
  orderRef?: string;
  customerName?: string;
  email?: string;
  phone?: string;
  note?: string;
  items?: QuoteItemInput[];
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

    // 1. Partner bul veya oluştur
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

    // 2. Silinmiş/görünmeyen product.product ID'lerinde patlamamak için search_read ile doğrula
    const candidateIds = Array.from(
      new Set(
        (Array.isArray(body.items) ? body.items : [])
          .map((i) => Number(i?.id))
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    );

    const existingProductIds = new Set<number>();
    if (candidateIds.length > 0) {
      try {
        const found = await rpc<Array<{ id: number }>>(
          "product.product",
          "search_read",
          [[["id", "in", candidateIds]], ["id"]],
        );
        for (const row of found) existingProductIds.add(row.id);
      } catch (lookupErr) {
        console.warn(
          "product.product lookup skipped, falling back to text lines:",
          lookupErr,
        );
      }
    }

    const orderLines = Array.isArray(body.items)
      ? body.items
          .filter((item) => item && Number(item.quantity) > 0)
          .map((item) => {
            const pid = Number(item.id);
            const validProductId =
              Number.isInteger(pid) && existingProductIds.has(pid)
                ? pid
                : undefined;
            return [
              0,
              0,
              {
                ...(validProductId ? { product_id: validProductId } : {}),
                name: (item.name || "Product").trim(),
                product_uom_qty: Number(item.quantity),
                price_unit: Number(item.price) || 0,
              },
            ];
          })
      : [];

    const originParts = ["Storefront Quote"];
    if (orderRef) originParts.push(`Ref: ${orderRef}`);

    // 3. Draft quotation (sale.order) oluştur — onay/fatura/ödeme yok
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
    });
  } catch (err: any) {
    console.error("POST /api/quotes/odoo error:", err);
    return NextResponse.json(
      { error: err?.message || "Failed to create Odoo quotation." },
      { status: 500 },
    );
  }
}
