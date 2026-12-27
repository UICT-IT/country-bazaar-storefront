import crypto from "node:crypto";
import fs from "node:fs";

// .env.local dosyasını basitçe oku
const envLines = fs.readFileSync(".env.local", "utf8").split("\n");
for (const line of envLines) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) {
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const ENDPOINT = "https://api.ikhokha.com/public-api/v1/api/payment";
const PATH = "/public-api/v1/api/payment";

const appId = process.env.IKHOKHA_APP_ID?.trim();
const secret = process.env.IKHOKHA_APP_SECRET?.trim();
const entityId = (process.env.IKHOKHA_ENTITY_ID || appId)?.trim();
const appUrl = (process.env.APP_URL || "http://localhost:3000").replace(
  /\/+$/,
  "",
);

if (!appId || !secret || !entityId) {
  console.error("Eksik env değişkeni var.");
  process.exit(1);
}

const payload = {
  entityID: entityId,
  externalEntityID: `TEST-${Date.now()}`,
  amount: 12000, // R120.00 (cent)
  currency: "ZAR",
  requesterUrl: `${appUrl}/checkout`,
  description: "Localhost test order",
  mode: process.env.IKHOKHA_MODE || "live",
  externalTransactionID: `TX-${Date.now()}`,
  urls: {
    callbackUrl: `${appUrl}/api/ikhokha/webhook`,
    successPageUrl: `${appUrl}/checkout/success`,
    failurePageUrl: `${appUrl}/checkout/failed`,
    cancelUrl: `${appUrl}/checkout/cancelled`,
  },
};

const rawBody = JSON.stringify(payload);

const variants = {
  plain: PATH + rawBody,
  jsEscape: (PATH + rawBody)
    .replace(/[\\"']/g, "\\$&")
    .replace(/\u0000/g, "\\0"),
  slashEscape: PATH + rawBody.replace(/([\\/'"])/g, "\\$1"),
};

for (const [name, toSign] of Object.entries(variants)) {
  const sig = crypto
    .createHmac("sha256", secret)
    .update(toSign, "utf8")
    .digest("hex");
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "IK-APPID": appId,
      "IK-SIGN": sig,
    },
    body: rawBody,
  });
  const text = await res.text();
  console.log(`\n--- [${name}] HTTP ${res.status} ---`);
  console.log(text);
}
