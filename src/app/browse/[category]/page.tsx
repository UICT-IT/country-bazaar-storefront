import { Suspense } from "react";
import BrowseClientPage, {
  type StoreProduct,
} from "@/components/BrowseClientPage";
import { resolveCategoryFromSlug } from "@/lib/category-slug";
import { getCachedProducts } from "@/lib/products-json";

interface BrowsePageProps {
  params: Promise<{ category: string }>;
  searchParams: Promise<{
    page?: string;
    sort?: string;
    stock?: string;
    q?: string;
  }>;
}

function slugToTitle(slug: string): string {
  return decodeURIComponent(slug)
    .replace(/-/g, " ")
    .replace(/\band\b/gi, "&")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

async function BrowseLoader({ params, searchParams }: BrowsePageProps) {
  const { category: rawSlug } = await params;
  const sp = await searchParams;

  const cache = await getCachedProducts();
  const allProducts: StoreProduct[] = cache.products.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    price: p.price,
    imageUrl: p.imageUrl ?? `/products/${p.id}.jpg`,
    barcode: p.barcode ?? null,
    stock: p.qtyAvailable ?? (p.inStock ? 1 : 0),
  }));

  const categorySet = new Set<string>();
  for (const c of cache.categories ?? []) {
    const name = typeof c === "string" ? c : c?.name;
    if (name && name.trim()) categorySet.add(name.trim());
  }
  for (const p of allProducts) {
    if (p.category && p.category.trim()) categorySet.add(p.category.trim());
  }

  const categoryNames = Array.from(categorySet).sort((a, b) =>
    a.localeCompare(b),
  );
  const resolved = resolveCategoryFromSlug(rawSlug, categoryNames);
  const activeCategory =
    resolved ?? (rawSlug === "all" ? "All" : slugToTitle(rawSlug));

  const currentPage = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const sort = sp.sort ?? "relevance";
  const onlyInStock = sp.stock === "1";
  const initialQuery = (sp.q ?? "").trim();

  return (
    <BrowseClientPage
      rawSlug={rawSlug}
      activeCategory={activeCategory}
      categories={categoryNames}
      allProducts={allProducts}
      currentPage={currentPage}
      sort={sort}
      onlyInStock={onlyInStock}
      initialQuery={initialQuery}
    />
  );
}

export default function BrowseCategoryPage(props: BrowsePageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 text-sm text-neutral-500">
          Loading...
        </div>
      }
    >
      <BrowseLoader {...props} />
    </Suspense>
  );
}
