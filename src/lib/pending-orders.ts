import "server-only";

export type PendingOrderStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "FULFILLED";

export interface SlimOrderItem {
  id: number | string;
  name: string;
  quantity: number;
  price: number;
  unit: string;
}

export interface PendingOrderRecord {
  orderNumber: string;
  createdAt: string;
  status: PendingOrderStatus;
  customer: {
    fullName: string;
    phone: string;
    email: string;
    address: string;
    notes?: string;
  };
  items: SlimOrderItem[];
  total: number;
  odooOrderId?: number | string;
  payload?: Record<string, unknown>;
}

function getSheetConfig() {
  const url = process.env.PENDING_ORDERS_SHEET_URL?.trim();
  const secret = process.env.PENDING_ORDERS_SHEET_SECRET?.trim();
  if (!url || !secret) {
    throw new Error(
      "Missing PENDING_ORDERS_SHEET_URL or PENDING_ORDERS_SHEET_SECRET",
    );
  }
  return { url, secret };
}

function sanitizeItems(items: unknown): SlimOrderItem[] {
  if (!Array.isArray(items)) return [];
  return items.map((raw) => {
    const item = (raw && typeof raw === "object" ? raw : {}) as Record<
      string,
      unknown
    >;
    const quantity = Number(item.quantity ?? 1);
    const price = Number(item.price ?? 0);
    return {
      id:
        typeof item.id === "number" || typeof item.id === "string"
          ? item.id
          : "",
      name: String(item.name ?? ""),
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
      price: Number.isFinite(price) && price >= 0 ? price : 0,
      unit: String(item.unit ?? "unit"),
    };
  });
}

function sanitizePayload(
  payload: unknown,
): Record<string, unknown> | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const obj = { ...(payload as Record<string, unknown>) };
  delete obj.image;
  delete obj.imageUrl;
  delete obj.image_256;
  delete obj.image_1920;
  delete obj.base64;
  if (Array.isArray(obj.items)) {
    obj.items = sanitizeItems(obj.items);
  }
  return obj;
}

async function callSheetGet(orderNumber: string) {
  const { url, secret } = getSheetConfig();
  const endpoint = `${url}${url.includes("?") ? "&" : "?"}token=${encodeURIComponent(
    secret,
  )}&orderNumber=${encodeURIComponent(orderNumber)}`;

  const res = await fetch(endpoint, {
    method: "GET",
    cache: "no-store",
    redirect: "follow",
  });

  if (!res.ok) {
    throw new Error(`Sheets GET failed with status ${res.status}`);
  }

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    order?: PendingOrderRecord | null;
  };
  if (!data.ok) {
    throw new Error(data.error || "Sheets GET error");
  }
  return data.order ?? null;
}

async function callSheetPost(body: Record<string, unknown>) {
  const { url, secret } = getSheetConfig();
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: secret, ...body }),
    cache: "no-store",
    redirect: "follow",
  });

  if (!res.ok) {
    throw new Error(`Sheets POST failed with status ${res.status}`);
  }

  const data = (await res.json()) as {
    ok?: boolean;
    error?: string;
    order?: PendingOrderRecord | null;
  };
  if (!data.ok) {
    throw new Error(data.error || "Sheets POST error");
  }
  return data;
}

export async function savePendingOrder(
  orderNumber: string,
  payload: Omit<PendingOrderRecord, "orderNumber" | "createdAt" | "status">,
) {
  const record: PendingOrderRecord = {
    orderNumber,
    createdAt: new Date().toISOString(),
    status: "PENDING",
    customer: payload.customer,
    items: sanitizeItems(payload.items),
    total: Number(payload.total || 0),
    ...(payload.odooOrderId !== undefined
      ? { odooOrderId: payload.odooOrderId }
      : {}),
    ...(sanitizePayload(payload.payload) !== undefined
      ? { payload: sanitizePayload(payload.payload) }
      : {}),
  };

  await callSheetPost({
    action: "upsert",
    orderNumber,
    record,
  });
}

export async function getPendingOrder(orderNumber: string) {
  const order = await callSheetGet(orderNumber);
  if (!order) return null;
  return {
    ...order,
    items: sanitizeItems(order.items),
    payload: sanitizePayload(order.payload),
  };
}

export async function updatePendingOrderStatus(
  orderNumber: string,
  status: PendingOrderStatus,
  meta?: { odooOrderId?: number | string; payload?: unknown },
) {
  const cleanMeta = meta
    ? {
        ...(meta.odooOrderId !== undefined
          ? { odooOrderId: meta.odooOrderId }
          : {}),
        ...(meta.payload !== undefined
          ? { payload: sanitizePayload(meta.payload) }
          : {}),
      }
    : undefined;

  const res = await callSheetPost({
    action: "updateStatus",
    orderNumber,
    status,
    meta: cleanMeta,
  });

  return res.order ?? null;
}

export async function markOrderStatus(
  orderNumber: string,
  status: PendingOrderStatus,
  meta?: { odooOrderId?: number | string; payload?: unknown },
) {
  return updatePendingOrderStatus(orderNumber, status, meta);
}
