import { NextResponse } from "next/server";
import { createHmac } from "node:crypto";
import { savePendingOrder } from "@/lib/pending-orders";

const API_ORIGIN = "https://api.ikhokha.com";
const CREATE_PAYMENT_PATH = "/public-api/v1/api/payment";
const DEFAULT_APP_URL = "https://country-bazaar-storefront.vercel.app";

function jsStringEscape(value: string) {
  return value.replace(/[\\"']/g, "\\$&").replace(/\u0000/g, "\\0");
}

function createIkhokhaSignature(
  pathWithQuery: string,
  rawBody: string,
  secret: string,
) {
  return createHmac("sha256", secret.trim())
    .update(jsStringEscape(pathWithQuery + rawBody), "utf8")
    .digest("hex");
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_APP_URL;
  if (!/^https?:\/\//i.test(trimmed)) return `https://${trimmed}`;
  return trimmed;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { customer, items, total } = body;

    const email = String(customer?.email || "").trim();
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (
      !items?.length ||
      !customer?.fullName?.trim() ||
      !customer?.phone?.trim() ||
      !isValidEmail ||
      !total
    ) {
      return NextResponse.json(
        { error: "Missing or invalid required order fields" },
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

    // Webhook geldiğinde Odoo'ya yazabilmek için siparişi PENDING kaydet
    await savePendingOrder(orderNumber, {
      customer: {
        fullName: String(customer.fullName).trim(),
        phone: String(customer.phone).trim(),
        email,
        address: String(customer.address || "").trim(),
        notes: customer.notes ? String(customer.notes).trim() : undefined,
      },
      items,
      total: Number(total),
    });

    const ikPayload = {
      entityID: entityId,
      externalEntityID: orderNumber,
      amount: amountCents,
      currency: "ZAR",
      requesterUrl: `${appUrl}/checkout`,
      description: `Country Bazaar order ${orderNumber}`,
      paymentReference: orderNumber,
      mode: (process.env.IKHOKHA_MODE || "live").trim(),
      externalTransactionID: orderNumber,
      urls: {
        callbackUrl: `${appUrl}/api/ikhokha/webhook`,
        successPageUrl: `${appUrl}/checkout/success?order=${encodeURIComponent(orderNumber)}`,
        failurePageUrl: `${appUrl}/checkout/failed?order=${encodeURIComponent(orderNumber)}`,
        cancelUrl: `${appUrl}/checkout/cancelled?order=${encodeURIComponent(orderNumber)}`,
      },
    };

    const rawBody = JSON.stringify(ikPayload);
    const url = new URL(CREATE_PAYMENT_PATH, API_ORIGIN);
    const signature = createIkhokhaSignature(
      url.pathname + url.search,
      rawBody,
      appSecret,
    );

    console.log("[checkout] ikhokha paylink", {
      orderNumber,
      appUrl,
      callbackUrl: ikPayload.urls.callbackUrl,
      mode: ikPayload.mode,
    });

    const ikRes = await fetch(url, {
      method: "POST",
      headers: {
        Accept: "application/json",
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

    if (
      !ikRes.ok ||
      !data ||
      data.responseCode !== "00" ||
      !data.paylinkUrl ||
      !data.paylinkID
    ) {
      console.error("iKhokha API error:", {
        status: ikRes.status,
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
