import { NextResponse } from "next/server";
import crypto from "crypto";

const IKHOKHA_ENDPOINT = "https://api.ikhokha.com/public-api/v1/api/payment";

function signPayload(
  endpointUrl: string,
  rawBody: string,
  secret: string,
): string {
  const parsed = new URL(endpointUrl);
  // Query parametresi varsa dahil et, yoksa pathname + rawBody
  const basePath = `${parsed.pathname}${parsed.search || ""}`;
  const payloadToSign = `${basePath}${rawBody}`;
  return crypto
    .createHmac("sha256", secret)
    .update(payloadToSign)
    .digest("hex");
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "http://localhost:3000";
  if (!/^https?:\/\//i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return trimmed;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { customer, items, total } = body;

    if (!items?.length || !customer?.fullName || !customer?.phone || !total) {
      return NextResponse.json(
        { error: "Missing required order fields" },
        { status: 400 },
      );
    }

    const appId = process.env.IKHOKHA_APP_ID?.trim();
    const appSecret = process.env.IKHOKHA_APP_SECRET?.trim();
    const entityId = process.env.IKHOKHA_ENTITY_ID?.trim() || appId;
    const appUrl = normalizeUrl(process.env.APP_URL || "http://localhost:3000");

    if (!appId || !appSecret || !entityId) {
      return NextResponse.json(
        { error: "iKhokha env variables are missing" },
        { status: 500 },
      );
    }

    const amountCents = Math.round(Number(total) * 100);
    if (!Number.isFinite(amountCents) || amountCents <= 0) {
      return NextResponse.json(
        { error: "Invalid order total" },
        { status: 400 },
      );
    }

    const orderNumber = `CB-${Date.now().toString().slice(-6)}-${Math.floor(
      Math.random() * 100,
    )}`;

    // TODO: Siparişi kalıcı DB/KV'de (ör. Supabase/Postgres/Redis) PENDING olarak kaydet
    // await savePendingOrder({ orderNumber, customer, items, total, status: "PENDING" });

    const ikPayload = {
      entityID: entityId,
      externalEntityID: entityId,
      amount: amountCents,
      currency: "ZAR",
      requesterUrl: appUrl,
      mode: (process.env.IKHOKHA_MODE || "live").trim(),
      description: `Order #${orderNumber}`,
      externalTransactionID: orderNumber,
      urls: {
        callbackUrl: `${appUrl}/api/ikhokha/webhook`,
        successPageUrl: `${appUrl}/checkout/success?order=${orderNumber}`,
        failurePageUrl: `${appUrl}/checkout/failed?order=${orderNumber}`,
        cancelUrl: `${appUrl}/checkout/cancelled?order=${orderNumber}`,
      },
    };

    const rawBody = JSON.stringify(ikPayload);
    const signature = signPayload(IKHOKHA_ENDPOINT, rawBody, appSecret);

    const ikRes = await fetch(IKHOKHA_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "IK-APPID": appId,
        "IK-SIGN": signature,
      },
      body: rawBody,
      cache: "no-store",
    });

    const rawText = await ikRes.text();
    let data: any = null;
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }

    if (!ikRes.ok || !data?.paylinkUrl) {
      console.error("iKhokha API error:", {
        status: ikRes.status,
        rawText,
        orderNumber,
      });

      return NextResponse.json(
        {
          error:
            data?.message ||
            data?.responseMessage ||
            rawText ||
            "Failed to create iKhokha payment link",
          ikStatus: ikRes.status,
        },
        { status: 502 },
      );
    }

    return NextResponse.json({
      success: true,
      orderNumber,
      paylinkUrl: data.paylinkUrl,
      paylinkID: data.paylinkID,
    });
  } catch (error: any) {
    console.error("Checkout API error:", error);
    return NextResponse.json(
      { error: error?.message || "Checkout failed" },
      { status: 500 },
    );
  }
}
