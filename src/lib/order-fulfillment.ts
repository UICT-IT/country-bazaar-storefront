import PDFDocument from "pdfkit";
import nodemailer from "nodemailer";

export interface OrderItem {
  id: number;
  name: string;
  price: number;
  quantity: number;
  unit: string;
}

export interface OrderPayload {
  orderNumber: string;
  paymentRef?: string;
  customer: {
    fullName: string;
    phone: string;
    email?: string;
    address: string;
    notes?: string;
  };
  items: OrderItem[];
  total: number;
}

export function generateOrderPdf(payload: OrderPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const chunks: Buffer[] = [];

    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fillColor("#14532d").fontSize(22).text("COUNTRY BAZAAR MIDRAND");
    doc.fillColor("#b91c1c").fontSize(10).text("Fresh Market & Deli • South Africa (ZAR)");
    doc.moveDown();

    doc.fillColor("#111827").fontSize(13).text(`ORDER SLIP: #${payload.orderNumber}`);
    doc.fontSize(10).fillColor("#4b5563").text(`Date: ${new Date().toLocaleString("en-ZA")}`);
    if (payload.paymentRef) {
      doc.text(`Payment Ref: ${payload.paymentRef}`);
    }
    doc.moveDown();

    doc.rect(50, doc.y, 495, 95).fillAndStroke("#f9fafb", "#e5e7eb");
    const boxTop = doc.y + 10;
    doc.fillColor("#111827").fontSize(11).text("Customer & Delivery Details", 65, boxTop, { underline: true });
    doc.fontSize(10).fillColor("#374151");
    doc.text(`Name: ${payload.customer.fullName}`, 65, boxTop + 18);
    doc.text(`Phone: ${payload.customer.phone}`, 65, boxTop + 33);
    doc.text(`Address: ${payload.customer.address}`, 65, boxTop + 48);
    if (payload.customer.notes) {
      doc.text(`Notes: ${payload.customer.notes}`, 65, boxTop + 63);
    }

    doc.y = boxTop + 105;

    const tableTop = doc.y;
    doc.fillColor("#14532d").fontSize(10);
    doc.text("Item", 50, tableTop);
    doc.text("Qty", 310, tableTop, { width: 55, align: "center" });
    doc.text("Unit Price", 370, tableTop, { width: 80, align: "right" });
    doc.text("Subtotal", 460, tableTop, { width: 85, align: "right" });

    doc.moveTo(50, tableTop + 15).lineTo(545, tableTop + 15).strokeColor("#d1d5db").stroke();

    let currentY = tableTop + 24;
    doc.fillColor("#1f2937").fontSize(10);

    for (const item of payload.items) {
      const subtotal = item.price * item.quantity;
      doc.text(item.name, 50, currentY, { width: 250 });
      doc.text(`${item.quantity} ${item.unit}`, 310, currentY, { width: 55, align: "center" });
      doc.text(`R ${item.price.toFixed(2)}`, 370, currentY, { width: 80, align: "right" });
      doc.text(`R ${subtotal.toFixed(2)}`, 460, currentY, { width: 85, align: "right" });
      currentY += 22;
    }

    doc.moveTo(50, currentY + 5).lineTo(545, currentY + 5).strokeColor("#14532d").stroke();
    doc
      .fontSize(13)
      .fillColor("#14532d")
      .text(`TOTAL: R ${payload.total.toFixed(2)}`, 350, currentY + 15, { width: 195, align: "right" });

    doc.end();
  });
}

export async function createOdooSaleOrder(payload: OrderPayload): Promise<number | null> {
  const url = process.env.ODOO_URL?.trim();
  const db = process.env.ODOO_DB?.trim();
  const username = process.env.ODOO_USERNAME?.trim();
  const apiKey = process.env.ODOO_API_KEY?.trim();
  const companyId = Number(process.env.ODOO_COMPANY_ID || 4);

  if (!url || !db || !username || !apiKey) return null;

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
      throw new Error(json.error.data?.message || json.error.message || "Odoo RPC error");
    }
    return json.result;
  };

  const uid = await rpc("common", "authenticate", [db, username, apiKey, {}]);
  if (!uid) throw new Error("Odoo authentication failed");

  // Müşteriyi telefon veya e-posta ile bul, yoksa oluştur
  const partnerDomain: unknown[] = payload.customer.email
    ? ["|", ["email", "=", payload.customer.email], ["phone", "=", payload.customer.phone]]
    : [["phone", "=", payload.customer.phone]];

  const existingPartners: number[] = await rpc("object", "execute_kw", [
    db,
    uid,
    apiKey,
    "res.partner",
    "search",
    [partnerDomain],
    { limit: 1 },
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
    ]);
  }

  // product.template id -> product.product id eşlemesi
  const orderLines = [];
  for (const item of payload.items) {
    const tmplRows: Array<{ product_variant_id?: [number, string] }> = await rpc("object", "execute_kw", [
      db,
      uid,
      apiKey,
      "product.template",
      "read",
      [[item.id], ["product_variant_id"]],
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
          `Address: ${payload.customer.address}`,
          payload.customer.notes ? `Notes: ${payload.customer.notes}` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        order_line: orderLines,
        ...(companyId > 0 ? { company_id: companyId } : {}),
      },
    ],
    {
      context: companyId > 0 ? { allowed_company_ids: [companyId], company: companyId } : {},
    },
  ]);

  // İstersen burada sale.order'ı action_confirm ile onaylayabilirsin:
  // await rpc("object", "execute_kw", [db, uid, apiKey, "sale.order", "action_confirm", [[saleOrderId]]]);

  return saleOrderId;
}

export async function sendOrderEmail(payload: OrderPayload, pdfBuffer: Buffer): Promise<boolean> {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return false;
  }

  const receiver = process.env.ORDER_RECEIVER_EMAIL || "info@tadinda.co.za";

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 465),
    secure: Number(process.env.SMTP_PORT || 465) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const itemsHtml = payload.items
    .map(
      (i) =>
        `<li>${i.name} — ${i.quantity} ${i.unit} × R ${i.price.toFixed(2)} = <strong>R ${(
          i.quantity * i.price
        ).toFixed(2)}</strong></li>`,
    )
    .join("");

  await transporter.sendMail({
    from: `"Country Bazaar Orders" <${process.env.SMTP_USER}>`,
    to: receiver,
    cc: payload.customer.email || undefined,
    subject: `PAID Order #${payload.orderNumber} - ${payload.customer.fullName} (R ${payload.total.toFixed(2)})`,
    html: `
      <h2>New Paid Order (#${payload.orderNumber})</h2>
      <p><strong>Payment Ref:</strong> ${payload.paymentRef || "iKhokha PAID"}</p>
      <p><strong>Customer:</strong> ${payload.customer.fullName}</p>
      <p><strong>Phone:</strong> ${payload.customer.phone}</p>
      <p><strong>Address:</strong> ${payload.customer.address}</p>
      <ul>${itemsHtml}</ul>
      <p><strong>Total Amount:</strong> R ${payload.total.toFixed(2)}</p>
      <p>Detailed order slip is attached as a PDF.</p>
    `,
    attachments: [
      {
        filename: `Order-${payload.orderNumber}.pdf`,
        content: pdfBuffer,
        contentType: "application/pdf",
      },
    ],
  });

  return true;
}