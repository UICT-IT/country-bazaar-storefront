import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { createOdooOrderAndNotify } from "@/lib/odoo-order";
import { getPendingOrder, markOrderStatus } from "@/lib/pending-orders";

const CALLBACK_PATH = "/api/ikhokha/webhook";

type OrderPayload = Parameters<typeof createOdooOrderAndNotify>[0];

function jsStringEscape(value: string) {
  return value.replace(/[\\"']/g, "\\$&").replace(/\u0000/g, "\\0");
}

function verifySignature(
  rawBody: string,
  appId: string | null,
  sign: string | null,
  secret: string,
  expectedAppId?: string,
) {
  if (!appId || !sign || !secret) return false;
  if (expectedAppId && appId.trim() !== expectedAppId.trim()) return false;

  const expected = createHmac("sha256", secret.trim())
    .update(jsStringEscape(CALLBACK_PATH + rawBody), "utf8")
    .digest("hex");

  return expected === sign.trim();
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const appId = req.headers.get("ik-appid");
    const sign = req.headers.get("ik-sign");
    const secret = process.env.IKHOKHA_APP_SECRET;
    const expectedAppId = process.env.IKHOKHA_APP_ID;

    if (
      !secret ||
      !verifySignature(rawBody, appId, sign, secret, expectedAppId)
    ) {
      console.warn("[ikhokha-webhook] 401 invalid signature", {
        hasSecret: Boolean(secret),
        hasExpectedAppId: Boolean(expectedAppId),
        appIdMatch: expectedAppId
          ? appId?.trim() === expectedAppId.trim()
          : null,
        hasSign: Boolean(sign),
        bodyLen: rawBody.length,
      });
      return NextResponse.json(
        { error: "Invalid webhook signature" },
        { status: 401 },
      );
    }

    const event = JSON.parse(rawBody);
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

    console.log("[ikhokha-webhook] received", {
      orderNumber,
      paymentRef,
      status,
      responseCode,
    });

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
      console.warn("[ikhokha-webhook] pending_order_not_found", {
        orderNumber,
      });
      return NextResponse.json(
        {
          received: true,
          status: "SUCCESS",
          warning: "pending_order_not_found",
        },
        { status: 200 },
      );
    }

    if (pending.status === "FULFILLED" && pending.odooOrderId) {
      return NextResponse.json({
        success: true,
        duplicate: true,
        orderNumber,
        odooOrderId: pending.odooOrderId,
      });
    }

    const basePayload =
      pending.payload && typeof pending.payload === "object"
        ? (pending.payload as Partial<OrderPayload>)
        : {};

    const items = Array.isArray(pending.items) ? pending.items : [];
    if (items.length === 0) {
      console.error("[ikhokha-webhook] empty pending items", { orderNumber });
      return NextResponse.json(
        { error: "Pending order has no items" },
        { status: 422 },
      );
    }

    const { saleOrderId, alreadyExists } = await createOdooOrderAndNotify({
      ...basePayload,
      customer: pending.customer,
      items: items as OrderPayload["items"],
      total: pending.total,
      orderNumber,
      paymentRef,
    } as OrderPayload);

    if (saleOrderId == null) {
      console.error("[ikhokha-webhook] odoo returned null saleOrderId", {
        orderNumber,
      });
      return NextResponse.json(
        { error: "Failed to create Odoo sales order" },
        { status: 502 },
      );
    }

    await markOrderStatus(orderNumber, "FULFILLED", {
      odooOrderId: saleOrderId,
    });

    console.log("[ikhokha-webhook] fulfilled", {
      orderNumber,
      saleOrderId,
      alreadyExists,
    });

    return NextResponse.json({
      success: true,
      orderNumber,
      paymentRef,
      odooOrderId: saleOrderId,
      alreadyExists: Boolean(alreadyExists),
    });
  } catch (error: any) {
    console.error("iKhokha webhook error:", error);
    return NextResponse.json(
      { error: error?.message || "Webhook error" },
      { status: 500 },
    );
  }
}
