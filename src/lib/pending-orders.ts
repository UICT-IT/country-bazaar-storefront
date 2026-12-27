import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import type { OrderPayload } from "@/lib/order-fulfillment";

type PendingRecord = {
  orderNumber: string;
  createdAt: string;
  status: "PENDING" | "FULFILLED" | "FAILED";
  odooOrderId?: number | null;
  payload: Omit<OrderPayload, "orderNumber" | "paymentRef">;
};

const STORE_PATH = path.join(process.cwd(), ".data", "pending-orders.json");

async function readStore(): Promise<Record<string, PendingRecord>> {
  try {
    const raw = await fs.readFile(STORE_PATH, "utf8");
    return JSON.parse(raw) as Record<string, PendingRecord>;
  } catch {
    return {};
  }
}

async function writeStore(data: Record<string, PendingRecord>) {
  await fs.mkdir(path.dirname(STORE_PATH), { recursive: true });
  await fs.writeFile(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

export async function savePendingOrder(
  orderNumber: string,
  payload: Omit<OrderPayload, "orderNumber" | "paymentRef">,
) {
  const store = await readStore();
  store[orderNumber] = {
    orderNumber,
    createdAt: new Date().toISOString(),
    status: "PENDING",
    payload,
  };
  await writeStore(store);
}

export async function getPendingOrder(orderNumber: string) {
  const store = await readStore();
  return store[orderNumber] ?? null;
}

export async function markOrderStatus(
  orderNumber: string,
  status: "PENDING" | "FULFILLED" | "FAILED",
  odooOrderId?: number | null,
) {
  const store = await readStore();
  if (!store[orderNumber]) return;
  store[orderNumber].status = status;
  if (odooOrderId !== undefined) {
    store[orderNumber].odooOrderId = odooOrderId;
  }
  await writeStore(store);
}
