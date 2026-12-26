import { NextResponse } from "next/server";
import {
  createOdooSaleOrder,
  generateOrderPdf,
  sendOrderEmail,
  type OrderPayload,
} from "@/lib/order-fulfillment";

export async function POST(req: Request) {
  try {
    const event = await req.json();

    const status = String(
      event?.status || event?.paymentStatus || "",
    ).toUpperCase();
    const orderNumber = String(
      event?.externalTransactionID ||
        event?.externalReference ||
        event?.orderNumber ||
        "",
    );
    const paymentRef = String(event?.paylinkID || event?.transactionID || "");

    if (!orderNumber) {
      return NextResponse.json(
        { error: "Missing order reference" },
        { status: 400 },
      );
    }

    if (status !== "PAID") {
      // TODO: DB'de siparişi FAILED/CANCELLED işaretle
      return NextResponse.json({ received: true, status });
    }

    // TODO: DB'den PENDING siparişi çek ve zaten PAID/FULFILLED ise 200 dön (idempotency)
    // const pending = await getPendingOrder(orderNumber);
    // if (!pending || pending.fulfilled) return NextResponse.json({ ok: true, duplicate: true });

    const payload = event?.metadata?.orderPayload as OrderPayload | undefined;
    if (!payload) {
      // Gerçek canlı akışta payload'ı DB'deki `pending` kayıttan almalısın.
      return NextResponse.json(
        { error: "Persist pending order in DB/KV and load it in webhook" },
        { status: 400 },
      );
    }

    const normalizedPayload: OrderPayload = {
      ...payload,
      orderNumber,
      paymentRef,
    };

    const odooOrderId = await createOdooSaleOrder(normalizedPayload);
    const pdfBuffer = await generateOrderPdf(normalizedPayload);
    const emailSent = await sendOrderEmail(normalizedPayload, pdfBuffer);

    // TODO: DB'de siparişi FULFILLED + odooOrderId olarak güncelle

    return NextResponse.json({
      success: true,
      orderNumber,
      odooOrderId,
      emailSent,
    });
  } catch (error: any) {
    console.error("iKhokha webhook error:", error);
    return NextResponse.json(
      { error: error?.message || "Webhook error" },
      { status: 500 },
    );
  }
}
