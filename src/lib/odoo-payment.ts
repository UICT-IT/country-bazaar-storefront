interface OdooPaidInput {
  orderNumber: string;
  paymentRef?: string;
  amount: number;
  currency?: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  items?: Array<{
    id?: number;
    name: string;
    quantity: number;
    price: number;
  }>;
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

  const text = await res.text();
  const data = JSON.parse(text);
  if (!res.ok || data?.error) {
    throw new Error(
      data?.error?.data?.message ||
        data?.error?.message ||
        `Odoo RPC failed (${service}.${method})`,
    );
  }
  return data.result as T;
}

export async function markOdooOrderPaid(input: OdooPaidInput): Promise<{
  ok: boolean;
  saleOrderId?: number;
  invoiceId?: number;
  alreadyPaid?: boolean;
  error?: string;
}> {
  try {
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
      return { ok: false, error: "Odoo env missing" };
    }

    let uid = Number(process.env.ODOO_UID);
    if (!Number.isFinite(uid) || uid <= 0) {
      if (!username) return { ok: false, error: "ODOO_UID/USERNAME missing" };
      const auth = await odooJsonRpc<number | false>(
        url,
        "common",
        "authenticate",
        [db, username, apiKey, {}],
      );
      if (!auth || typeof auth !== "number") {
        return { ok: false, error: "Odoo auth failed" };
      }
      uid = auth;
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

    const ref = (input.paymentRef || input.orderNumber).trim();

    // 1. Idempotency: aynı referansla zaten ödenmiş fatura varsa tekrar işlem yapma
    const existingPaidInvoices = await rpc<
      Array<{ id: number; payment_state: string }>
    >("account.move", "search_read", [
      [
        ["move_type", "=", "out_invoice"],
        ["state", "=", "posted"],
        ["payment_state", "in", ["paid", "in_payment"]],
        "|",
        ["payment_reference", "=", ref],
        ["ref", "=", input.orderNumber],
      ],
      ["id", "payment_state"],
    ]);

    if (existingPaidInvoices.length > 0) {
      return {
        ok: true,
        invoiceId: existingPaidInvoices[0].id,
        alreadyPaid: true,
      };
    }

    // 2. Partner bul veya oluştur
    const partnerIds = await rpc<number[]>("res.partner", "search", [
      [["email", "=ilike", input.customerEmail.trim()]],
    ]);
    let partnerId = partnerIds[0];
    if (!partnerId) {
      partnerId = await rpc<number>("res.partner", "create", [
        {
          name: input.customerName.trim() || input.customerEmail.trim(),
          email: input.customerEmail.trim(),
          ...(input.customerPhone ? { phone: input.customerPhone.trim() } : {}),
        },
      ]);
    }

    // 3. Mevcut sale.order ara (yoksa oluştur)
    const existingOrders = await rpc<Array<{ id: number; state: string }>>(
      "sale.order",
      "search_read",
      [
        [
          "|",
          ["client_order_ref", "=", input.orderNumber],
          ["origin", "ilike", input.orderNumber],
        ],
        ["id", "state"],
      ],
    );

    let saleOrderId = existingOrders[0]?.id;
    const orderState = existingOrders[0]?.state;

    if (!saleOrderId) {
      const orderLines = (input.items || [])
        .filter((i) => Number(i.quantity) > 0)
        .map((i) => [
          0,
          0,
          {
            name: i.name,
            product_uom_qty: Number(i.quantity),
            price_unit: Number(i.price) || 0,
          },
        ]);

      const baseVals: Record<string, unknown> = {
        partner_id: partnerId,
        client_order_ref: input.orderNumber,
        origin: `iKhokha ${input.orderNumber}`,
        ...(input.note ? { note: input.note } : {}),
        ...(orderLines.length > 0 ? { order_line: orderLines } : {}),
      };

      try {
        saleOrderId = await rpc<number>("sale.order", "create", [
          { ...baseVals, ...(companyId ? { company_id: companyId } : {}) },
        ]);
      } catch {
        saleOrderId = await rpc<number>("sale.order", "create", [baseVals]);
      }
    }

    // 4. Siparişi onayla (draft/sent ise)
    if (!orderState || ["draft", "sent"].includes(orderState)) {
      await rpc("sale.order", "action_confirm", [[saleOrderId]]);
    }

    // 5. Fatura oluştur (yoksa _create_invoices ile aç)
    const [orderData] = await rpc<Array<{ id: number; invoice_ids: number[] }>>(
      "sale.order",
      "read",
      [[saleOrderId], ["invoice_ids"]],
    );

    let invoiceId = orderData?.invoice_ids?.[0];
    if (!invoiceId) {
      const createdIds = await rpc<number[]>("sale.order", "_create_invoices", [
        [saleOrderId],
      ]);
      invoiceId = createdIds?.[0];
    }

    if (!invoiceId) {
      return {
        ok: false,
        saleOrderId,
        error: "Invoice could not be created from sale.order",
      };
    }

    // 6. Referansı yaz ve faturayı kesinleştir
    await rpc("account.move", "write", [
      [invoiceId],
      {
        payment_reference: ref,
        ref: input.orderNumber,
      },
    ]);

    const [invState] = await rpc<Array<{ id: number; state: string }>>(
      "account.move",
      "read",
      [[invoiceId], ["state"]],
    );
    if (invState?.state === "draft") {
      await rpc("account.move", "action_post", [[invoiceId]]);
    }

    // 7. Ödeme kaydı / wizard ile "paid" yap (Odoo versiyonuna göre güvenli)
    const journalIds = await rpc<number[]>("account.journal", "search", [
      [
        ["type", "in", ["bank", "cash"]],
        ...(companyId ? [["company_id", "=", companyId]] : []),
      ],
      { limit: 1 },
    ]);

    const wizardId = await rpc<number>("account.payment.register", "create", [
      {
        amount: Number(input.amount) || 0,
        communication: ref,
        ...(journalIds[0] ? { journal_id: journalIds[0] } : {}),
      },
      {
        context: {
          active_model: "account.move",
          active_ids: [invoiceId],
        },
      },
    ]);

    await rpc("account.payment.register", "action_create_payments", [
      [wizardId],
      {
        context: {
          active_model: "account.move",
          active_ids: [invoiceId],
        },
      },
    ]);

    return { ok: true, saleOrderId, invoiceId };
  } catch (err: any) {
    console.error("markOdooOrderPaid error:", err);
    return { ok: false, error: err?.message || "Odoo payment sync failed" };
  }
}
