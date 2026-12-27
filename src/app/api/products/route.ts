import { NextRequest, NextResponse } from "next/server";
import { queryOdooProducts } from "@/lib/odoo";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const searchParams = req.nextUrl.searchParams;
    const rawCategory = (searchParams.get("category") || "All").trim();
    const q = (searchParams.get("q") || "").trim();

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

    const result = await queryOdooProducts({
      categoryId: isNumericId ? numericCategoryId : undefined,
      categoryName:
        !isNumericId && rawCategory !== "All" ? rawCategory : undefined,
      search: q || undefined,
      limit,
      offset,
    });

    const isDefaultHomeCatalog = rawCategory === "All" && !q && offset === 0;

    return NextResponse.json(result, {
      headers: {
        "Cache-Control": isDefaultHomeCatalog
          ? "public, s-maxage=60, stale-while-revalidate=300"
          : "no-store",
      },
    });
  } catch (error: any) {
    console.error("GET /api/products error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to load products." },
      { status: 500 },
    );
  }
}
