import fs from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import type { OdooCategory, OdooProduct, OdooProductsResult } from "./odoo";

const CACHE_PATH = path.join(process.cwd(), "public/data/products.json");

export async function getCachedProducts(): Promise<OdooProductsResult> {
  "use cache";
  cacheLife({ expire: 10800 }); // 3 saat

  try {
    const raw = await fs.readFile(CACHE_PATH, "utf8");
    const parsed = JSON.parse(raw) as {
      products?: OdooProduct[];
      categories?: OdooCategory[];
      totalCount?: number;
    };

    const products = Array.from(
      Array.isArray(parsed.products) ? parsed.products : [],
    );
    const categories = Array.isArray(parsed.categories)
      ? parsed.categories
      : [];

    return {
      products,
      categories,
      totalCount: parsed.totalCount ?? products.length,
      hasMore: false,
      source: products.length > 0 ? "odoo" : "fallback",
    };
  } catch {
    return {
      products: [],
      categories: [],
      totalCount: 0,
      hasMore: false,
      source: "fallback",
      errorMessage: "public/data/products.json not found yet.",
    };
  }
}
