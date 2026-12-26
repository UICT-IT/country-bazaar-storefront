import { NextResponse } from "next/server";
import crypto from "crypto";

const IKHOKHA_ENDPOINT = "https://api.ikhokha.com/public-api/v1/api/payment";
const DEFAULT_APP_URL = "https://country-bazaar-storefront.vercel.app";

function jsStringEscape(str: string): string {
  return str.replace(/([\\/'"])/g, "\\$1");
}

function signPayload(
  endpointUrl: string,
  rawBody: string,
  secret: string,
  useJsEscape = false,
): string {
  const parsed = new URL(endpointUrl);
  const basePath = `${parsed.pathname}${parsed.search || ""}`;
  const bodyForSign = useJsEscape ? jsStringEscape(rawBody) : rawBody;
  const payloadToSign = `${basePath}${bodyForSign}`;
  return crypto
    .createHmac("sha256", secret)
    .update(payloadToSign)
    .digest("hex");
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_APP_URL;
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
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
    const appUrl = normalizeUrl(process.env.APP_URL || DEFAULT_APP_URL);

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
    // Önce düz rawBody ile dene; gerekirse useJsEscape = true ile test et
    const useJsEscape = process.env.IKHOKHA_SIGN_ESCAPE === "true";
    const signature = signPayload(
      IKHOKHA_ENDPOINT,
      rawBody,
      appSecret,
      useJsEscape,
    );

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
        useJsEscape,
        appIdSuffix: appId.slice(-4),
        orderNumber,
        rawText,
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
