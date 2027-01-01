"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { categoryToSlug } from "@/lib/category-slug";
import { matchesProductQuery } from "@/lib/product-search";
import { useStore } from "@/components/StoreProvider";
import {
  calculateLinePromoPricing,
  extractProductBarcode,
  matchPromotionForProduct,
} from "@/lib/promotions";

export interface StoreProduct {
  id: number;
  name: string;
  category: string;
  price: number;
  imageUrl?: string | null;
  barcode?: string | null;
  stock?: number;
}

export type CategoryProp = string | { name: string; slug?: string };

interface BrowseClientPageProps {
  rawSlug: string;
  activeCategory: string;
  categories: CategoryProp[];
  allProducts: StoreProduct[];
  currentPage: number;
  sort: string;
  onlyInStock: boolean;
  initialQuery?: string;
}

const PAGE_SIZE = 24;

function buildBrowseUrl(
  slug: string,
  opts: { page?: number; sort?: string; stock?: boolean; q?: string },
) {
  const sp = new URLSearchParams();
  if (opts.page && opts.page > 1) sp.set("page", String(opts.page));
  if (opts.sort && opts.sort !== "relevance") sp.set("sort", opts.sort);
  if (opts.stock) sp.set("stock", "1");
  if (opts.q && opts.q.trim()) sp.set("q", opts.q.trim());
  const qs = sp.toString();
  return `/browse/${slug}${qs ? `?${qs}` : ""}`;
}

function getPaginationItems(
  current: number,
  total: number,
): (number | "...")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const items: (number | "...")[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) items.push("...");
  for (let i = start; i <= end; i++) items.push(i);
  if (end < total - 1) items.push("...");
  items.push(total);
  return items;
}

export default function BrowseClientPage({
  rawSlug,
  activeCategory,
  categories,
  allProducts,
  currentPage,
  sort,
  onlyInStock,
  initialQuery = "",
}: BrowseClientPageProps) {
  const { addToCart } = useStore();
  const [search, setSearch] = useState(initialQuery);

  useEffect(() => {
    if (initialQuery) {
      setSearch(initialQuery);
      return;
    }
    const sp = new URLSearchParams(window.location.search);
    setSearch((sp.get("q") ?? "").trim());
  }, [initialQuery]);

  const sidebarCategories = useMemo(() => {
    const map = new Map<string, { name: string; slug: string }>();

    const add = (rawName?: string, rawSlugVal?: string) => {
      const name = (rawName || "").trim();
      if (!name || name.toLowerCase() === "all") return;
      const key = name.toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name,
          slug: rawSlugVal || categoryToSlug(name),
        });
      }
    };

    for (const c of categories) {
      if (typeof c === "string") add(c);
      else if (c && typeof c === "object") add(c.name, c.slug);
    }

    for (const p of allProducts) {
      add(p.category);
    }

    if (activeCategory && activeCategory !== "All") {
      add(activeCategory, rawSlug);
    }

    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [categories, allProducts, activeCategory, rawSlug]);

  const categoryBaseProducts = useMemo(() => {
    const activeLower = activeCategory.toLowerCase();
    return activeCategory === "All"
      ? allProducts
      : allProducts.filter(
          (p) =>
            p.category.toLowerCase() === activeLower ||
            categoryToSlug(p.category) === rawSlug,
        );
  }, [allProducts, activeCategory, rawSlug]);

  const promoEntries = useMemo(() => {
    return categoryBaseProducts
      .map((item) => ({ item, rule: matchPromotionForProduct(item) }))
      .filter(
        (
          entry,
        ): entry is {
          item: StoreProduct;
          rule: NonNullable<typeof entry.rule>;
        } => Boolean(entry.rule),
      );
  }, [categoryBaseProducts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = categoryBaseProducts;

    if (onlyInStock) {
      list = list.filter((p) => (p.stock ?? 0) > 0);
    }

    if (q) {
      list = list.filter((p) => matchesProductQuery(p, q));
    }

    if (sort === "price-asc") {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sort === "price-desc") {
      return [...list].sort((a, b) => b.price - a.price);
    }
    if (sort === "name-asc") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [categoryBaseProducts, onlyInStock, search, sort]);

  const totalItems = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE,
  );
  const pagination = getPaginationItems(safePage, totalPages);

  return (
    <div className="min-h-screen bg-white text-black">
      <main id="products-grid" className="mx-auto max-w-7xl px-4 py-6">
        <nav className="mb-4 text-xs text-neutral-500">
          <Link href="/" className="hover:text-black">
            Home
          </Link>
          <span className="mx-2">/</span>
          <span className="font-medium text-neutral-900">{activeCategory}</span>
        </nav>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <aside className="space-y-6 lg:col-span-3">
            <div className="border-b border-neutral-200 pb-4">
              <h2 className="mb-3 text-xs font-extrabold tracking-wider uppercase">
                Categories
              </h2>
              <ul className="space-y-1.5 text-sm">
                <li>
                  <Link
                    href="/browse/all"
                    className={
                      activeCategory === "All"
                        ? "font-bold text-black"
                        : "text-neutral-600 hover:text-black"
                    }
                  >
                    All Products
                  </Link>
                </li>
                {sidebarCategories.map((cat) => {
                  const active =
                    cat.name.toLowerCase() === activeCategory.toLowerCase() ||
                    cat.slug === rawSlug;
                  return (
                    <li key={cat.slug}>
                      <Link
                        href={`/browse/${cat.slug}`}
                        className={
                          active
                            ? "font-bold text-black"
                            : "text-neutral-600 hover:text-black"
                        }
                      >
                        {cat.name}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="border-b border-neutral-200 pb-4">
              <h2 className="mb-3 text-xs font-extrabold tracking-wider uppercase">
                Availability
              </h2>
              <Link
                href={buildBrowseUrl(rawSlug, {
                  page: 1,
                  sort,
                  stock: !onlyInStock,
                  q: search,
                })}
                className="inline-flex items-center gap-2 text-sm text-neutral-800"
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center border ${
                    onlyInStock
                      ? "border-black bg-black text-[10px] text-white"
                      : "border-neutral-400"
                  }`}
                >
                  {onlyInStock ? "✓" : ""}
                </span>
                In stock only
              </Link>
            </div>
          </aside>

          <section className="lg:col-span-9 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-4">
              <div>
                <h1 className="text-xl font-extrabold tracking-wide uppercase text-black">
                  {activeCategory}
                </h1>
                <p className="mt-1 text-xs text-neutral-500">
                  {totalItems} Items Found
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 text-neutral-500">Sort By:</span>
                {[
                  { id: "relevance", label: "Relevance" },
                  { id: "price-asc", label: "Price: Low-High" },
                  { id: "price-desc", label: "Price: High-Low" },
                  { id: "name-asc", label: "Name A-Z" },
                ].map((opt) => (
                  <Link
                    key={opt.id}
                    href={buildBrowseUrl(rawSlug, {
                      page: 1,
                      sort: opt.id,
                      stock: onlyInStock,
                      q: search,
                    })}
                    className={`rounded border px-2.5 py-1.5 font-medium ${
                      sort === opt.id
                        ? "border-black bg-black text-white"
                        : "border-neutral-300 text-neutral-700 hover:border-black"
                    }`}
                  >
                    {opt.label}
                  </Link>
                ))}
              </div>
            </div>

            {promoEntries.length > 0 && (
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-red-600 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white">
                      Promotions
                    </span>
                    <span className="text-xs font-bold text-black">
                      Bundle Deals
                    </span>
                  </div>
                  <span className="text-[11px] text-neutral-500">
                    {promoEntries.length} items
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {promoEntries.map(({ item, rule }) => {
                    const barcode = extractProductBarcode(item);
                    const preview = calculateLinePromoPricing({
                      qty: rule.bundleQty,
                      unitPrice: item.price,
                      rule,
                    });

                    return (
                      <article
                        key={`promo-${item.id}`}
                        className="flex flex-col justify-between rounded-lg border border-neutral-200 bg-white p-3"
                      >
                        <div>
                          <div className="relative aspect-square overflow-hidden rounded bg-neutral-100">
                            <span className="absolute top-2 left-2 z-10 rounded bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                              {rule.badge}
                            </span>
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-full w-full object-cover"
                                loading="lazy"
                              />
                            ) : null}
                          </div>
                          <h2 className="mt-2.5 line-clamp-2 text-xs font-semibold text-neutral-900">
                            {item.name}
                          </h2>
                          {barcode && (
                            <p className="mt-0.5 text-[10px] text-neutral-400 tabular-nums">
                              {barcode}
                            </p>
                          )}
                        </div>

                        <div className="mt-3 space-y-1.5">
                          <div className="flex items-center justify-between text-xs tabular-nums">
                            <span className="text-neutral-500">
                              R {item.price.toFixed(2)} ea
                            </span>
                            <span className="font-extrabold text-red-600">
                              R {preview.lineTotal.toLocaleString()}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => addToCart(item.id, rule.bundleQty)}
                            className="w-full rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 cursor-pointer tabular-nums"
                          >
                            + Add {rule.bundleQty}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {search.trim() && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3.5 py-2 text-xs">
                <span>
                  Search results for{" "}
                  <strong>&ldquo;{search.trim()}&rdquo;</strong> ({totalItems})
                </span>
                <Link
                  href={buildBrowseUrl(rawSlug, {
                    page: 1,
                    sort,
                    stock: onlyInStock,
                  })}
                  className="font-bold underline hover:text-black"
                >
                  Clear search
                </Link>
              </div>
            )}

            {pageItems.length === 0 ? (
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-8 text-center text-sm text-neutral-600">
                No products found in this category.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {pageItems.map((item) => {
                  const rule = matchPromotionForProduct(item);
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col justify-between rounded-lg border border-neutral-200 bg-white p-3"
                    >
                      <div>
                        <div className="relative aspect-square overflow-hidden rounded bg-neutral-100">
                          {rule && (
                            <span className="absolute top-2 left-2 z-10 rounded bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                              {rule.badge}
                            </span>
                          )}
                          {item.imageUrl ? (
                            <img
                              src={item.imageUrl}
                              alt={item.name}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          ) : null}
                        </div>
                        <h2 className="mt-2.5 line-clamp-2 text-xs font-semibold text-neutral-900">
                          {item.name}
                        </h2>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-2">
                        <span className="text-sm font-extrabold tabular-nums text-black">
                          R {item.price.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => addToCart(item.id, 1)}
                          className="rounded-md bg-black px-2.5 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 cursor-pointer"
                        >
                          + Add
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {totalPages > 1 && (
              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-5 text-xs font-bold uppercase">
                <span className="font-normal normal-case text-neutral-500">
                  {totalItems} Items Found
                </span>

                <div className="flex items-center gap-1.5">
                  <Link
                    href={buildBrowseUrl(rawSlug, {
                      page: Math.max(1, safePage - 1),
                      sort,
                      stock: onlyInStock,
                      q: search,
                    })}
                    className={`border px-3 py-2 ${
                      safePage === 1
                        ? "pointer-events-none border-neutral-200 text-neutral-300"
                        : "border-neutral-300 text-black hover:border-black"
                    }`}
                  >
                    &lt; PREV
                  </Link>

                  {pagination.map((p, idx) =>
                    p === "..." ? (
                      <span
                        key={`dots-${idx}`}
                        className="px-2 py-2 text-neutral-400"
                      >
                        ...
                      </span>
                    ) : (
                      <Link
                        key={p}
                        href={buildBrowseUrl(rawSlug, {
                          page: p,
                          sort,
                          stock: onlyInStock,
                          q: search,
                        })}
                        className={`min-w-[36px] border px-2.5 py-2 text-center ${
                          p === safePage
                            ? "border-black bg-white text-black ring-1 ring-black"
                            : "border-neutral-300 text-neutral-700 hover:border-black"
                        }`}
                      >
                        {p}
                      </Link>
                    ),
                  )}

                  <Link
                    href={buildBrowseUrl(rawSlug, {
                      page: Math.min(totalPages, safePage + 1),
                      sort,
                      stock: onlyInStock,
                      q: search,
                    })}
                    className={`border px-3 py-2 ${
                      safePage === totalPages
                        ? "pointer-events-none border-neutral-200 text-neutral-300"
                        : "border-neutral-300 text-black hover:border-black"
                    }`}
                  >
                    NEXT &gt;
                  </Link>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
