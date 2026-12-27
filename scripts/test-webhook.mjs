import crypto from "node:crypto";
import fs from "node:fs";

const envLines = fs.readFileSync(".env.local", "utf8").split("\n");
for (const line of envLines) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) {
    process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const appId = process.env.IKHOKHA_APP_ID?.trim();
const secret = process.env.IKHOKHA_APP_SECRET?.trim();
const baseUrl = (process.env.APP_URL || "http://localhost:3000").replace(
  /\/+$/,
  "",
);
const callbackPath = "/api/ikhokha/webhook";

if (!appId || !secret) {
  console.error("IKHOKHA_APP_ID veya IKHOKHA_APP_SECRET eksik.");
  process.exit(1);
}

const orderNumber = process.argv[2] || "CB-TEST-123";

const payload = {
  paylinkID: "test_paylink_001",
  status: "SUCCESS",
  externalTransactionID: orderNumber,
  responseCode: "00",
};

const rawBody = JSON.stringify(payload);
const toSign = (callbackPath + rawBody)
  .replace(/[\\"']/g, "\\$&")
  .replace(/\u0000/g, "\\0");

const signature = crypto
  .createHmac("sha256", secret)
  .update(toSign, "utf8")
  .digest("hex");

const res = await fetch(`${baseUrl}${callbackPath}`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "IK-APPID": appId,
    "IK-SIGN": signature,
  },
  body: rawBody,
});

console.log(`HTTP ${res.status}`);
console.log(await res.text());
