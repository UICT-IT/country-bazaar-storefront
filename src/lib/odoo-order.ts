import "server-only";
import type { OrderPayload } from "@/lib/order-fulfillment";

export interface OdooOrderResult {
  saleOrderId: number | null;
  invoiceId: number | null;
  alreadyExists: boolean;
}

export async function createOdooOrderAndNotify(
  payload: OrderPayload,
): Promise<OdooOrderResult> {
  const url = process.env.ODOO_URL?.trim().replace(/\/+$/, "");
  const db = process.env.ODOO_DB?.trim();
  const username = process.env.ODOO_USERNAME?.trim();
  const apiKey = process.env.ODOO_API_KEY?.trim();
  const companyId = Number(process.env.ODOO_COMPANY_ID || 4);
  const staffEmail = (
    process.env.ORDER_RECEIVER_EMAIL || "info@tadinda.co.za"
  ).trim();

  if (!url || !db || !username || !apiKey) {
    return { saleOrderId: null, invoiceId: null, alreadyExists: false };
  }

  const rpc = async (service: string, method: string, args: unknown[]) => {
    const res = await fetch(`${url}/jsonrpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "call",
        params: { service, method, args },
        id: Date.now(),
      }),
      cache: "no-store",
    });
    const json = await res.json();
    if (json.error) {
      throw new Error(
        json.error.data?.message || json.error.message || "Odoo RPC error",
      );
    }
    return json.result;
  };

  const uid = await rpc("common", "authenticate", [db, username, apiKey, {}]);
  if (!uid) throw new Error("Odoo authentication failed");

  const ctx =
    companyId > 0
      ? { allowed_company_ids: [companyId], company: companyId }
      : {};

  // 1. Idempotency: aynı orderNumber zaten varsa tekrar açma
  const existingOrders: number[] = await rpc("object", "execute_kw", [
    db,
    uid,
    apiKey,
    "sale.order",
    "search",
    [[["client_order_ref", "=", payload.orderNumber]]],
    { limit: 1, context: ctx },
  ]);

  if (existingOrders?.length) {
    const existingOrderId = existingOrders[0];
    const orderRows: Array<{ invoice_ids?: number[] }> = await rpc(
      "object",
      "execute_kw",
      [
        db,
        uid,
        apiKey,
        "sale.order",
        "read",
        [[existingOrderId], ["invoice_ids"]],
        { context: ctx },
      ],
    );
    return {
      saleOrderId: existingOrderId,
      invoiceId: orderRows?.[0]?.invoice_ids?.[0] ?? null,
      alreadyExists: true,
    };
  }

  // 2. Müşteriyi bul veya oluştur
  const partnerDomain: unknown[] = payload.customer.email
    ? [
        "|",
        ["email", "=", payload.customer.email],
        ["phone", "=", payload.customer.phone],
      ]
    : [["phone", "=", payload.customer.phone]];

  const existingPartners: number[] = await rpc("object", "execute_kw", [
    db,
    uid,
    apiKey,
    "res.partner",
    "search",
    [partnerDomain],
    { limit: 1, context: ctx },
  ]);

  let partnerId = existingPartners?.[0];
  if (!partnerId) {
    partnerId = await rpc("object", "execute_kw", [
      db,
      uid,
      apiKey,
      "res.partner",
      "create",
      [
        {
          name: payload.customer.fullName,
          phone: payload.customer.phone,
          email: payload.customer.email || false,
          street: payload.customer.address,
          company_id: companyId > 0 ? companyId : false,
        },
      ],
      { context: ctx },
    ]);
  }

  // 3. Sipariş satırları
  const orderLines = [];
  for (const item of payload.items) {
    const tmplRows: Array<{ product_variant_id?: [number, string] }> =
      await rpc("object", "execute_kw", [
        db,
        uid,
        apiKey,
        "product.template",
        "read",
        [[item.id], ["product_variant_id"]],
        { context: ctx },
      ]);
    const productId = tmplRows?.[0]?.product_variant_id?.[0];

    orderLines.push([
      0,
      0,
      {
        ...(productId ? { product_id: productId } : { name: item.name }),
        product_uom_qty: item.quantity,
        price_unit: item.price,
      },
    ]);
  }

  const saleOrderId: number = await rpc("object", "execute_kw", [
    db,
    uid,
    apiKey,
    "sale.order",
    "create",
    [
      {
        partner_id: partnerId,
        client_order_ref: payload.orderNumber,
        origin: `iKhokha ${payload.paymentRef || payload.orderNumber}`,
        note: [
          `Email: ${payload.customer.email || "-"}`,
          `Phone: ${payload.customer.phone}`,
          `Address: ${payload.customer.address}`,
          payload.customer.notes ? `Notes: ${payload.customer.notes}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        order_line: orderLines,
        ...(companyId > 0 ? { company_id: companyId } : {}),
      },
    ],
    { context: ctx },
  ]);

  // 4. Quotation -> Sales Order
  await rpc("object", "execute_kw", [
    db,
    uid,
    apiKey,
    "sale.order",
    "action_confirm",
    [[saleOrderId]],
    { context: ctx },
  ]);

  // 5. Sales Order -> Invoice (public wizard: sale.advance.payment.inv)
  const wizardContext = {
    ...ctx,
    active_model: "sale.order",
    active_id: saleOrderId,
    active_ids: [saleOrderId],
  };

  const wizardId: number = await rpc("object", "execute_kw", [
    db,
    uid,
    apiKey,
    "sale.advance.payment.inv",
    "create",
    [
      {
        advance_payment_method: "delivered",
      },
    ],
    { context: wizardContext },
  ]);

  try {
    await rpc("object", "execute_kw", [
      db,
      uid,
      apiKey,
      "sale.advance.payment.inv",
      "create_invoices",
      [[wizardId]],
      { context: wizardContext },
    ]);
  } catch {
    await rpc("object", "execute_kw", [
      db,
      uid,
      apiKey,
      "sale.advance.payment.inv",
      "action_create_invoices",
      [[wizardId]],
      { context: wizardContext },
    ]);
  }

  const confirmedOrderRows: Array<{ invoice_ids?: number[] }> = await rpc(
    "object",
    "execute_kw",
    [
      db,
      uid,
      apiKey,
      "sale.order",
      "read",
      [[saleOrderId], ["invoice_ids"]],
      { context: ctx },
    ],
  );

  const invoiceId = confirmedOrderRows?.[0]?.invoice_ids?.[0] ?? null;

  // 6. Ödeme başarılı olduğu için faturayı direkt onayla (Posted)
  if (invoiceId) {
    await rpc("object", "execute_kw", [
      db,
      uid,
      apiKey,
      "account.move",
      "action_post",
      [[invoiceId]],
      { context: ctx },
    ]);
  }

  // 7. Faturaya bağlı PDF attachment varsa topla (Odoo'nun mailde altta vermesi için)
  let attachmentIds: number[] = [];
  if (invoiceId) {
    attachmentIds = await rpc("object", "execute_kw", [
      db,
      uid,
      apiKey,
      "ir.attachment",
      "search",
      [
        [
          ["res_model", "=", "account.move"],
          ["res_id", "=", invoiceId],
        ],
      ],
      { context: ctx },
    ]);
  }

  // 8. Odoo üzerinden mail/bildirim tetikle
  const linesHtml = payload.items
    .map(
      (i) =>
        `<li>${i.name} — ${i.quantity} ${i.unit} × R ${i.price.toFixed(2)} = <strong>R ${(
          i.quantity * i.price
        ).toFixed(2)}</strong></li>`,
    )
    .join("");

  const bodyHtml = `
    <p><strong>Paid iKhokha Order #${payload.orderNumber}</strong></p>
    <p>Payment Ref: ${payload.paymentRef || payload.orderNumber}<br/>
    Invoice ID: ${invoiceId ?? "-"}<br/>
    Customer: ${payload.customer.fullName}<br/>
    Phone: ${payload.customer.phone}<br/>
    Email: ${payload.customer.email || "-"}<br/>
    Address: ${payload.customer.address}</p>
    <ul>${linesHtml}</ul>
    <p><strong>Total: R ${payload.total.toFixed(2)}</strong></p>
  `;

  const staffPartners: number[] = staffEmail
    ? await rpc("object", "execute_kw", [
        db,
        uid,
        apiKey,
        "res.partner",
        "search",
        [[["email", "=", staffEmail]]],
        { limit: 1 },
      ])
    : [];

  const recipientPartnerIds = Array.from(
    new Set([partnerId, ...(staffPartners || [])].filter(Boolean)),
  );

  // Önce faturanın standart mail şablonunu (PDF ekli) tetiklemeyi dene; olmazsa message_post'a düş
  let emailedViaTemplate = false;
  if (invoiceId) {
    try {
      const templateIds: number[] = await rpc("object", "execute_kw", [
        db,
        uid,
        apiKey,
        "mail.template",
        "search",
        [[["model", "=", "account.move"]]],
        { limit: 1 },
      ]);
      if (templateIds?.length) {
        await rpc("object", "execute_kw", [
          db,
          uid,
          apiKey,
          "mail.template",
          "send_mail",
          [templateIds[0], invoiceId],
          { force_send: true, context: ctx },
        ]);
        emailedViaTemplate = true;
      }
    } catch {
      emailedViaTemplate = false;
    }
  }

  await rpc("object", "execute_kw", [
    db,
    uid,
    apiKey,
    "sale.order",
    "message_post",
    [[saleOrderId]],
    {
      body: bodyHtml,
      subject: `Paid Order #${payload.orderNumber} - ${payload.customer.fullName}`,
      message_type: emailedViaTemplate ? "comment" : "email",
      subtype_xmlid: "mail.mt_comment",
      ...(emailedViaTemplate ? {} : { partner_ids: recipientPartnerIds }),
      ...(attachmentIds?.length ? { attachment_ids: attachmentIds } : {}),
      context: ctx,
    },
  ]);

  return { saleOrderId, invoiceId, alreadyExists: false };
}
