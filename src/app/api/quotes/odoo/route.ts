import { NextRequest, NextResponse } from "next/server";

interface QuoteRequestBody {
  orderRef?: string;
  customerName?: string;
  email?: string;
  phone?: string;
  note?: string;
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
    const uid = Number(process.env.ODOO_UID);
    const apiKey = process.env.ODOO_API_KEY;

    if (!url || !db || !Number.isFinite(uid) || !apiKey) {
      return NextResponse.json(
        { error: "Odoo environment variables are not configured." },
        { status: 500 },
      );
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

    // 2. Sadece draft quotation (sale.order) oluştur — onay/fatura/ödeme yok
    const originParts = ["Storefront Quote"];
    if (orderRef) originParts.push(`Ref: ${orderRef}`);

    const quoteId = await rpc<number>("sale.order", "create", [
      {
        partner_id: partnerId,
        origin: originParts.join(" | "),
        note: note || undefined,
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
