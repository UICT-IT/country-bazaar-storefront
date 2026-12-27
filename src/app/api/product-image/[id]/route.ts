import { NextRequest, NextResponse } from "next/server";

let cachedAuth: { uid: number; expiresAt: number; key: string } | null = null;

async function getUid(
  url: string,
  db: string,
  username: string,
  apiKey: string,
) {
  const key = `${url}|${db}|${username}`;
  const now = Date.now();
  if (cachedAuth && cachedAuth.key === key && cachedAuth.expiresAt > now) {
    return cachedAuth.uid;
  }

  const res = await fetch(`${url}/jsonrpc`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "call",
      params: {
        service: "common",
        method: "authenticate",
        args: [db, username, apiKey, {}],
      },
      id: 1,
    }),
    cache: "no-store",
  });

  const data = await res.json();
  if (!data?.result) throw new Error("Odoo auth failed");
  cachedAuth = { uid: data.result, expiresAt: now + 15 * 60 * 1000, key };
  return data.result;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) {
    return new NextResponse("Invalid id", { status: 400 });
  }

  const url = process.env.ODOO_URL?.trim();
  const db = process.env.ODOO_DB?.trim();
  const username = process.env.ODOO_USERNAME?.trim();
  const apiKey = process.env.ODOO_API_KEY?.trim();
  if (!url || !db || !username || !apiKey) {
    return new NextResponse("Missing Odoo config", { status: 500 });
  }

  try {
    const uid = await getUid(url, db, username, apiKey);
    const res = await fetch(`${url}/jsonrpc`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "call",
        params: {
          service: "object",
          method: "execute_kw",
          args: [
            db,
            uid,
            apiKey,
            "product.template",
            "read",
            [[productId], ["image_256"]],
          ],
        },
        id: 2,
      }),
      cache: "no-store",
    });

    const data = await res.json();
    const base64Img: string | false | undefined = data?.result?.[0]?.image_256;
    if (!base64Img) {
      return new NextResponse(null, { status: 404 });
    }

    const buffer = Buffer.from(base64Img, "base64");
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control":
          "public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
