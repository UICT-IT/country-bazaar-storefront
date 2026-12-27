import fs from "node:fs/promises";
import path from "node:path";

export type PendingOrderStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED"
  | "FULFILLED";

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
  items: unknown[];
  total: number;
  odooOrderId?: number | string;
  payload?: unknown;
}

const FALLBACK_DATA_DIR = "/tmp/country-bazaar-data";
const FALLBACK_PENDING_ORDERS_FILE = path.join(
  FALLBACK_DATA_DIR,
  "pending-orders.json",
);

const DATA_DIR =
  process.env.VERCEL || process.env.NODE_ENV === "production"
    ? FALLBACK_DATA_DIR
    : path.join(process.cwd(), ".data");

const PENDING_ORDERS_FILE = path.join(DATA_DIR, "pending-orders.json");

function isReadOnlyError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === "EROFS" || code === "EACCES" || code === "EPERM";
}

async function readStoreFrom(
  filePath: string,
): Promise<Record<string, PendingOrderRecord>> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (err: any) {
    if (err?.code === "ENOENT") return {};
    throw err;
  }
}

async function readStore(): Promise<Record<string, PendingOrderRecord>> {
  try {
    return await readStoreFrom(PENDING_ORDERS_FILE);
  } catch (err) {
    if (isReadOnlyError(err)) {
      return readStoreFrom(FALLBACK_PENDING_ORDERS_FILE);
    }
    throw err;
  }
}

async function writeStoreTo(
  dir: string,
  filePath: string,
  data: Record<string, PendingOrderRecord>,
) {
  await fs.mkdir(dir, { recursive: true });
  const tmpFile = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmpFile, filePath);
}

async function writeStore(data: Record<string, PendingOrderRecord>) {
  try {
    await writeStoreTo(DATA_DIR, PENDING_ORDERS_FILE, data);
  } catch (err) {
    if (isReadOnlyError(err)) {
      await writeStoreTo(FALLBACK_DATA_DIR, FALLBACK_PENDING_ORDERS_FILE, data);
      return;
    }
    throw err;
  }
}

export async function savePendingOrder(
  orderNumber: string,
  payload: Omit<PendingOrderRecord, "orderNumber" | "createdAt" | "status">,
) {
  const store = await readStore();
  store[orderNumber] = {
    orderNumber,
    createdAt: new Date().toISOString(),
    status: "PENDING",
    ...payload,
  };
  await writeStore(store);
}

export async function getPendingOrder(orderNumber: string) {
  const store = await readStore();
  return store[orderNumber] ?? null;
}

export async function updatePendingOrderStatus(
  orderNumber: string,
  status: PendingOrderStatus,
  meta?: { odooOrderId?: number | string; payload?: unknown },
) {
  const store = await readStore();
  if (!store[orderNumber]) return null;
  store[orderNumber].status = status;
  if (meta?.odooOrderId !== undefined) {
    store[orderNumber].odooOrderId = meta.odooOrderId;
  }
  if (meta?.payload !== undefined) {
    store[orderNumber].payload = meta.payload;
  }
  await writeStore(store);
  return store[orderNumber];
}

export async function markOrderStatus(
  orderNumber: string,
  status: PendingOrderStatus,
  meta?: { odooOrderId?: number | string; payload?: unknown },
) {
  return updatePendingOrderStatus(orderNumber, status, meta);
}
