import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createOdooOrderAndNotify } from "@/lib/odoo-order";
import { markOdooOrderPaid } from "@/lib/odoo-payment";
import { getPendingOrder, markOrderStatus } from "@/lib/pending-orders";

const CALLBACK_PATH = "/api/ikhokha/webhook";

type OrderPayload = Parameters<typeof createOdooOrderAndNotify>[0];

function jsStringEscape(value: string) {
  return value.replace(/[\\"']/g, "\\$&").replace(/\u0000/g, "\\0");
}

function safeEqualHex(a: string, b: string) {
  const bufA = Buffer.from(a.trim().toLowerCase(), "utf8");
  const bufB = Buffer.from(b.trim().toLowerCase(), "utf8");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function hmacHex(secret: string, message: string) {
  return createHmac("sha256", secret.trim())
    .update(message, "utf8")
    .digest("hex");
}

function getRequestPathname(req: Request) {
  try {
    return new URL(req.url).pathname || CALLBACK_PATH;
  } catch {
    return CALLBACK_PATH;
  }
}

function getFullCallbackUrl(req: Request) {
  const envUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
  if (envUrl) {
    const origin = /^https?:\/\//i.test(envUrl) ? envUrl : `https://${envUrl}`;
    return `${origin}${CALLBACK_PATH}`;
  }
  const url = new URL(req.url);
  return `${url.origin}${CALLBACK_PATH}`;
}

function verifyWebhookSignature(
  req: Request,
  rawBody: string,
  parsedEvent: Record<string, unknown> | null,
  appId: string | null,
  sign: string | null,
  secret: string,
  expectedAppId?: string,
) {
  if (!appId || !sign || !secret) return { ok: false, matched: null };
  if (expectedAppId && appId.trim() !== expectedAppId.trim()) {
    return { ok: false, matched: null };
  }

  const reqPath = getRequestPathname(req);
  const fullCallbackUrl = getFullCallbackUrl(req);
  const paths = Array.from(new Set([CALLBACK_PATH, reqPath]));

  const candidates: Array<{ name: string; msg: string }> = [];

  if (parsedEvent && typeof parsedEvent === "object") {
    const { text: _ignored, ...withoutText } = parsedEvent;
    const withoutTextJson = JSON.stringify(withoutText);
    const fullJson = JSON.stringify(parsedEvent);

    for (const p of paths) {
      candidates.push(
        { name: `path_without_text:${p}`, msg: p + withoutTextJson },
        {
          name: `path_escaped_without_text:${p}`,
          msg: jsStringEscape(p + withoutTextJson),
        },
        { name: `path_full_json:${p}`, msg: p + fullJson },
        { name: `path_raw:${p}`, msg: p + rawBody },
        { name: `path_escaped_raw:${p}`, msg: jsStringEscape(p + rawBody) },
      );
    }

    candidates.push(
      { name: "url_without_text", msg: fullCallbackUrl + withoutTextJson },
      { name: "url_full_json", msg: fullCallbackUrl + fullJson },
    );
  } else {
    for (const p of paths) {
      candidates.push(
        { name: `path_raw:${p}`, msg: p + rawBody },
        { name: `path_escaped_raw:${p}`, msg: jsStringEscape(p + rawBody) },
      );
    }
  }

  candidates.push(
    { name: "url_raw", msg: fullCallbackUrl + rawBody },
    { name: "body_raw", msg: rawBody },
  );

  for (const c of candidates) {
    if (safeEqualHex(hmacHex(secret, c.msg), sign)) {
      return { ok: true, matched: c.name };
    }
  }

  return { ok: false, matched: null };
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const appId = req.headers.get("ik-appid");
    const sign = req.headers.get("ik-sign");
    const secret = process.env.IKHOKHA_APP_SECRET;
    const expectedAppId = process.env.IKHOKHA_APP_ID;

    let event: Record<string, any> | null = null;
    try {
      event = JSON.parse(rawBody);
    } catch {
      event = null;
    }

    const sig = verifyWebhookSignature(
      req,
      rawBody,
      event,
      appId,
      sign,
      secret || "",
      expectedAppId,
    );

    if (!secret || !sig.ok) {
      console.warn("[ikhokha-webhook] 401 invalid signature", {
        hasSecret: Boolean(secret),
        hasExpectedAppId: Boolean(expectedAppId),
        appIdMatch: expectedAppId
          ? appId?.trim() === expectedAppId.trim()
          : null,
        hasSign: Boolean(sign),
        signLen: sign?.trim().length ?? 0,
        hasTextField: Boolean(event && "text" in event),
        bodyKeys: event ? Object.keys(event) : [],
        bodyLen: rawBody.length,
        path: getRequestPathname(req),
      });
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 401 },
      );
    }

    console.log("[ikhokha-webhook] signature ok", { matched: sig.matched });

    const status = String(
      event?.status || event?.paymentStatus || "",
    ).toUpperCase();
    const responseCode = String(event?.responseCode || "");
    const orderNumber = String(
      event?.externalTransactionID ||
        event?.externalReference ||
        event?.orderNumber ||
        "",
    ).trim();
    const paymentRef = String(
      event?.paylinkID || event?.transactionID || "",
    ).trim();

    if (!orderNumber) {
      return NextResponse.json(
        { error: "Missing order reference" },
        { status: 400 },
      );
    }

    if (status !== "SUCCESS" && status !== "PAID") {
      await markOrderStatus(orderNumber, "FAILED");
      return NextResponse.json({ received: true, status });
    }

    if (responseCode && responseCode !== "00") {
      await markOrderStatus(orderNumber, "FAILED");
      return NextResponse.json({ received: true, status, responseCode });
    }

    const pending = await getPendingOrder(orderNumber);
    if (!pending) {
      return NextResponse.json(
        {
          received: true,
          status: "SUCCESS",
          warning: "pending_order_not_found",
        },
        { status: 200 },
      );
    }

    const items = Array.isArray(pending.items) ? pending.items : [];
    const customer = (pending.customer || {}) as {
      fullName?: string;
      name?: string;
      email?: string;
      phone?: string;
    };

    if (pending.status === "FULFILLED" && pending.odooOrderId) {
      const paymentSync = await markOdooOrderPaid({
        orderNumber,
        paymentRef: paymentRef || orderNumber,
        amount: Number(pending.total) || 0,
        currency: "ZAR",
        customerName: customer.fullName || customer.name || "",
        customerEmail: customer.email || "",
        customerPhone: customer.phone || "",
        items: items as Array<{
          id?: number;
          name: string;
          quantity: number;
          price: number;
        }>,
        note: `Paid via iKhokha (${orderNumber})`,
      });

      return NextResponse.json({
        success: true,
        duplicate: true,
        orderNumber,
        odooOrderId: pending.odooOrderId,
        odooPaymentSynced: paymentSync.ok,
      });
    }

    if (items.length === 0) {
      return NextResponse.json(
        { error: "Pending order has no items" },
        { status: 422 },
      );
    }

    const basePayload =
      pending.payload && typeof pending.payload === "object"
        ? (pending.payload as Partial<OrderPayload>)
        : {};

    const { saleOrderId, alreadyExists } = await createOdooOrderAndNotify({
      ...basePayload,
      customer: pending.customer,
      items: items as OrderPayload["items"],
      total: pending.total,
      orderNumber,
      paymentRef,
    } as OrderPayload);

    if (saleOrderId == null) {
      return NextResponse.json(
        { error: "Failed to create Odoo sales order" },
        { status: 502 },
      );
    }

    await markOrderStatus(orderNumber, "FULFILLED", {
      odooOrderId: saleOrderId,
    });

    const paymentSync = await markOdooOrderPaid({
      orderNumber,
      paymentRef: paymentRef || orderNumber,
      amount: Number(pending.total) || 0,
      currency: "ZAR",
      customerName: customer.fullName || customer.name || "",
      customerEmail: customer.email || "",
      customerPhone: customer.phone || "",
      items: items as Array<{
        id?: number;
        name: string;
        quantity: number;
        price: number;
      }>,
      note: `Paid via iKhokha (${orderNumber})`,
    });

    if (!paymentSync.ok) {
      console.warn(
        "[ikhokha-webhook] order fulfilled, Odoo payment sync needs review:",
        paymentSync.error,
      );
    }

    return NextResponse.json({
      success: true,
      orderNumber,
      paymentRef,
      odooOrderId: saleOrderId,
      alreadyExists: Boolean(alreadyExists),
      odooPaymentSynced: paymentSync.ok,
      odooInvoiceId: paymentSync.invoiceId ?? null,
    });
  } catch (error: any) {
    console.error("iKhokha webhook error:", error);
    return NextResponse.json(
      { error: error?.message || "Webhook error" },
      { status: 500 },
    );
  }
}
