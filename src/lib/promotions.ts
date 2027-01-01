import { categoryToSlug } from "@/lib/category-slug";

export interface BundlePromoRule {
  id: string;
  badge: string;
  title: string;
  category: string;
  /** Sadece bu barkodlar kampanyaya girer */
  barcodes: string[];
  bundleQty: number;
  bundlePrice: number;
  heroSlide?: {
    src: string;
    alt: string;
  };
}

export const PROMOTION_RULES: BundlePromoRule[] = [
  {
    id: "balsari-4-for-3499",
    badge: "4 FOR R3,499",
    title: "Balsari Extra Virgin Olive Oil 5L",
    category: "Oils & Vinegars",
    barcodes: ["8695871101141"],
    bundleQty: 4,
    bundlePrice: 3499,
    heroSlide: {
      src: "/slide-2.jpeg",
      alt: "Balsari Extra Virgin Olive Oil 5L - 4 for R3,499",
    },
  },
  {
    id: "oncu-3-for-299",
    badge: "3 FOR R299",
    title: "Öncü Mild Pepper Paste 1650g",
    category: "Sauces & Condiments",
    barcodes: ["8693891196048"],
    bundleQty: 3,
    bundlePrice: 299,
    heroSlide: {
      src: "/slide-3.jpeg",
      alt: "Öncü Mild Pepper Paste - 3 for R299",
    },
  },
];

export function extractProductBarcode(product: {
  name?: string;
  barcode?: string | null;
  sku?: string | null;
}): string | null {
  const direct = (product.barcode || "").trim();
  if (direct) return direct;

  const sku = (product.sku || "").trim();
  if (/^\d{8,14}$/.test(sku)) return sku;

  const name = (product.name || "").trim();
  const allDigits = name.match(/\b\d{8,14}\b/g);
  return allDigits ? allDigits[allDigits.length - 1] : null;
}

export function matchPromotionForProduct(product: {
  name?: string;
  barcode?: string | null;
  sku?: string | null;
  category?: string;
}): BundlePromoRule | null {
  const barcode = extractProductBarcode(product);
  if (!barcode) return null;

  return (
    PROMOTION_RULES.find((r) => r.barcodes.some((b) => b.trim() === barcode)) ??
    null
  );
}

export function getPromotionsForCategory(category: string): BundlePromoRule[] {
  const targetSlug = categoryToSlug(category);
  const targetLower = category.trim().toLowerCase();

  return PROMOTION_RULES.filter(
    (r) =>
      r.category.toLowerCase() === targetLower ||
      categoryToSlug(r.category) === targetSlug,
  );
}

export function calculateLinePromoPricing(params: {
  qty: number;
  unitPrice: number;
  rule: BundlePromoRule | null;
}) {
  const qty = Math.max(0, Number(params.qty) || 0);
  const unitPrice = Math.max(0, Number(params.unitPrice) || 0);
  const rule = params.rule;

  if (!rule || qty < rule.bundleQty) {
    return {
      lineTotal: qty * unitPrice,
      effectiveUnitPrice: unitPrice,
      bundlesApplied: 0,
      remainderQty: qty,
      savings: 0,
      appliedRule: null,
    };
  }

  const bundlesApplied = Math.floor(qty / rule.bundleQty);
  const remainderQty = qty % rule.bundleQty;
  const lineTotal =
    bundlesApplied * rule.bundlePrice + remainderQty * unitPrice;
  const regularTotal = qty * unitPrice;

  return {
    lineTotal,
    effectiveUnitPrice: qty > 0 ? lineTotal / qty : unitPrice,
    bundlesApplied,
    remainderQty,
    savings: Math.max(0, regularTotal - lineTotal),
    appliedRule: rule,
  };
}
