import fs from "node:fs/promises";
import path from "node:path";

export interface PendingOrderRecord {
  orderNumber: string;
  createdAt: string;
  status: "PENDING" | "PAID" | "FAILED" | "CANCELLED";
  customer: {
    fullName: string;
    phone: string;
    email: string;
    address: string;
    notes?: string;
  };
  items: unknown[];
  total: number;
}

const DATA_DIR =
  process.env.VERCEL || process.env.NODE_ENV === "production"
    ? "/tmp/country-bazaar-data"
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
      return readStoreFrom("/tmp/country-bazaar-data/pending-orders.json");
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
      await writeStoreTo(
        "/tmp/country-bazaar-data",
        "/tmp/country-bazaar-data/pending-orders.json",
        data,
      );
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
  status: PendingOrderRecord["status"],
) {
  const store = await readStore();
  if (!store[orderNumber]) return null;
  store[orderNumber].status = status;
  await writeStore(store);
  return store[orderNumber];
}

export async function markOrderStatus(
  orderNumber: string,
  status: PendingOrderRecord["status"],
) {
  return updatePendingOrderStatus(orderNumber, status);
}
