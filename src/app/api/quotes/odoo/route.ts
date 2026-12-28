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
  fulfillment?: {
    mode?: "delivery" | "pickup";
    storeName?: string;
    distanceBand?: string;
    estimatedWeightKg?: number;
    address?: string;
  };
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

  const data = await res.json();
  if (!res.ok || data?.error) {
    throw new Error(
      data?.error?.message || `Odoo RPC failed (${service}.${method})`,
    );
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

    const url = process.env.ODOO_URL?.replace(/\/+$/, "");
    const db = process.env.ODOO_DB;
    const username = process.env.ODOO_USERNAME;
    const apiKey = process.env.ODOO_API_KEY;
    const companyIdRaw = process.env.ODOO_COMPANY_ID;
    const companyId = companyIdRaw ? Number(companyIdRaw) : undefined;

    if (!url || !db || !apiKey) {
      return NextResponse.json(
        { error: "Odoo environment variables are not configured." },
        { status: 500 },
      );
    }

    // ODOO_UID varsa onu kullan; yoksa ODOO_USERNAME + ODOO_API_KEY ile authenticate et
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
          ...(companyId && Number.isFinite(companyId)
            ? { company_id: companyId }
            : {}),
        },
      ]);
    }

    // 2. Sepet kalemleri varsa sale.order.line olarak hazırla
    const orderLines = Array.isArray(body.items)
      ? body.items
          .filter((item) => item && Number(item.quantity) > 0)
          .map((item) => [
            0,
            0,
            {
              ...(Number(item.id) > 0 ? { product_id: Number(item.id) } : {}),
              name: (item.name || "Product").trim(),
              product_uom_qty: Number(item.quantity),
              price_unit: Number(item.price) || 0,
            },
          ])
      : [];

    // 3. Sadece draft quotation (sale.order) oluştur — onay/fatura/ödeme yok
    const originParts = ["Storefront Quote"];
    if (orderRef) originParts.push(`Ref: ${orderRef}`);

    const quoteId = await rpc<number>("sale.order", "create", [
      {
        partner_id: partnerId,
        origin: originParts.join(" | "),
        note: note || undefined,
        ...(companyId && Number.isFinite(companyId)
          ? { company_id: companyId }
          : {}),
        ...(orderLines.length > 0 ? { order_line: orderLines } : {}),
      },
    ]);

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
