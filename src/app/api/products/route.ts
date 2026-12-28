import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { getCachedProducts } from "@/lib/products-json";

export async function GET(req: NextRequest) {
  await connection();

  try {
    const searchParams = req.nextUrl.searchParams;
    const rawCategory = (searchParams.get("category") || "All").trim();
    const q = (searchParams.get("q") || "").trim().toLowerCase();

    const parsedLimit = Number(searchParams.get("limit"));
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, 500)
        : 60;

    const parsedOffset = Number(searchParams.get("offset"));
    const offset =
      Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0;

    const numericCategoryId = Number(rawCategory);
    const isNumericId =
      rawCategory !== "All" &&
      Number.isInteger(numericCategoryId) &&
      numericCategoryId > 0;

    const cache = await getCachedProducts();
    let list = cache.products;

    if (rawCategory !== "All") {
      if (isNumericId) {
        list = list.filter(
          (p) =>
            Array.isArray(p.categoryIds) &&
            p.categoryIds.includes(numericCategoryId),
        );
      } else {
        const catLower = rawCategory.toLowerCase();
        list = list.filter((p) => p.category.toLowerCase() === catLower);
      }
    }

    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q)),
      );
    }

    const totalCount = list.length;
    const paged = list.slice(offset, offset + limit);
    const isDefaultHomeCatalog = rawCategory === "All" && !q && offset === 0;

    return NextResponse.json(
      {
        products: paged,
        categories: cache.categories,
        totalCount,
        hasMore: offset + paged.length < totalCount,
        source: cache.source,
        errorMessage: cache.errorMessage,
      },
      {
        headers: {
          "Cache-Control": isDefaultHomeCatalog
            ? "public, s-maxage=10800, stale-while-revalidate=86400"
            : "no-store",
        },
      },
    );
  } catch (error: any) {
    console.error("GET /api/products error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to load products." },
      { status: 500 },
    );
  }
}
