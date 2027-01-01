"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronRight,
  Plus,
  Minus,
  ShoppingBasket,
  X,
  ArrowUpDown,
  Check,
  Search,
  Tag,
} from "lucide-react";
import type { OdooProduct } from "@/lib/odoo";
import {
  calculateLinePromoPricing,
  extractProductBarcode,
  getPromotionsForCategory,
  matchPromotionForProduct,
} from "@/lib/promotions";

interface CategoryPageViewProps {
  products: OdooProduct[];
  categories: string[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  search: string;
  onClearSearch: () => void;
  cart: Record<number, number>;
  onUpdateQty: (id: number, delta: number) => void;
  onAddBundle?: (product: OdooProduct, bundleQty: number) => void;
  isLoading?: boolean;
}

type SortOption = "featured" | "price_asc" | "price_desc" | "name_asc";

export default function CategoryPageView({
  products,
  categories,
  selectedCategory,
  onSelectCategory,
  search,
  onClearSearch,
  cart,
  onUpdateQty,
  onAddBundle,
  isLoading = false,
}: CategoryPageViewProps) {
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>("featured");
  const [expandedCat, setExpandedCat] = useState<string>(selectedCategory);
  const [activeSubFocus, setActiveSubFocus] = useState<string>("");

  const sidebarCategories = useMemo(
    () => categories.filter((c) => c.toLowerCase() !== "all"),
    [categories],
  );

  useEffect(() => {
    setExpandedCat(selectedCategory);
    setActiveSubFocus("");
    const section = document.getElementById("products-grid");
    if (section) {
      section.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selectedCategory]);

  const normalizedSearch = search.trim().toLowerCase();
  const normalizedFocus = activeSubFocus.trim().toLowerCase();

  const categoryBaseProducts = useMemo(
    () =>
      products.filter(
        (p) => p.category.toLowerCase() === selectedCategory.toLowerCase(),
      ),
    [products, selectedCategory],
  );

  const activeCategoryPromos = useMemo(
    () => getPromotionsForCategory(selectedCategory),
    [selectedCategory],
  );

  const promoProducts = useMemo(() => {
    if (activeCategoryPromos.length === 0) return [];
    const promoIds = new Set(activeCategoryPromos.map((r) => r.id));
    return categoryBaseProducts
      .map((product) => ({ product, rule: matchPromotionForProduct(product) }))
      .filter(
        (
          entry,
        ): entry is {
          product: OdooProduct;
          rule: NonNullable<typeof entry.rule>;
        } => Boolean(entry.rule && promoIds.has(entry.rule.id)),
      );
  }, [categoryBaseProducts, activeCategoryPromos]);

  const filteredProducts = useMemo(() => {
    return categoryBaseProducts.filter((p) => {
      const matchSearch =
        !normalizedSearch ||
        p.name.toLowerCase().includes(normalizedSearch) ||
        p.category.toLowerCase().includes(normalizedSearch) ||
        (p.barcode && p.barcode.toLowerCase().includes(normalizedSearch));
      const matchFocus =
        !normalizedFocus || p.name.toLowerCase().includes(normalizedFocus);
      const matchStock = !inStockOnly || p.inStock;
      return matchSearch && matchFocus && matchStock;
    });
  }, [categoryBaseProducts, normalizedSearch, normalizedFocus, inStockOnly]);

  const sortedProducts = useMemo(() => {
    const list = [...filteredProducts];
    if (sortBy === "price_asc") return list.sort((a, b) => a.price - b.price);
    if (sortBy === "price_desc") return list.sort((a, b) => b.price - a.price);
    if (sortBy === "name_asc")
      return list.sort((a, b) => a.name.localeCompare(b.name));
    return list;
  }, [filteredProducts, sortBy]);

  const featuredProducts = useMemo(
    () => sortedProducts.slice(0, 4),
    [sortedProducts],
  );

  const handleClearAll = () => {
    setInStockOnly(false);
    setSortBy("featured");
    setActiveSubFocus("");
    onClearSearch();
  };

  const handleAddBundleClick = (product: OdooProduct, bundleQty: number) => {
    if (onAddBundle) {
      onAddBundle(product, bundleQty);
    } else {
      onUpdateQty(product.id, bundleQty);
    }
  };

  return (
    <section
      id="products-grid"
      className="max-w-7xl mx-auto px-4 py-6 space-y-6 scroll-mt-24"
    >
      {/* Breadcrumb & Başlık */}
      <div className="space-y-1.5">
        <nav className="flex items-center gap-1.5 text-xs text-neutral-500">
          <button
            type="button"
            onClick={() => onSelectCategory("All")}
            className="hover:text-black font-medium transition cursor-pointer"
          >
            Home
          </button>
          <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
          <button
            type="button"
            onClick={() => setActiveSubFocus("")}
            className={`transition cursor-pointer ${
              activeSubFocus
                ? "hover:text-black font-medium"
                : "text-black font-semibold"
            }`}
          >
            {selectedCategory}
          </button>
          {activeSubFocus && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
              <span className="text-black font-semibold">{activeSubFocus}</span>
            </>
          )}
        </nav>

        <h1 className="text-2xl sm:text-3xl font-extrabold text-black tracking-tight">
          {activeSubFocus
            ? `${selectedCategory} — ${activeSubFocus}`
            : selectedCategory}
        </h1>
        <span className="block w-10 h-1 bg-black rounded-full" />
      </div>

      {/* Sol Sidebar + Sağ Ürün Alanı */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-6 items-start">
        {/* SOL PANEL */}
        <aside className="space-y-5 lg:sticky lg:top-24">
          <div className="bg-white rounded-xl border border-neutral-200 p-4 space-y-3 shadow-2xs">
            <h2 className="text-sm font-bold text-black">Filters</h2>

            <div className="flex flex-wrap gap-2">
              {inStockOnly && (
                <button
                  type="button"
                  onClick={() => setInStockOnly(false)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-100 hover:bg-neutral-200 text-xs font-medium text-black cursor-pointer"
                >
                  <span>In Stock</span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {activeSubFocus && (
                <button
                  type="button"
                  onClick={() => setActiveSubFocus("")}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-100 border border-neutral-300 text-xs font-medium text-black cursor-pointer"
                >
                  <span className="truncate max-w-[150px]">
                    {activeSubFocus}
                  </span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {search.trim() !== "" && (
                <button
                  type="button"
                  onClick={onClearSearch}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-100 hover:bg-neutral-200 text-xs font-medium text-black cursor-pointer"
                >
                  <span className="truncate max-w-[140px]">
                    Search: {search}
                  </span>
                  <X className="w-3 h-3" />
                </button>
              )}
              {!inStockOnly && !activeSubFocus && search.trim() === "" && (
                <span className="text-xs text-neutral-400">
                  Showing all items in category
                </span>
              )}
            </div>

            {(inStockOnly ||
              activeSubFocus ||
              search.trim() !== "" ||
              sortBy !== "featured") && (
              <button
                type="button"
                onClick={handleClearAll}
                className="w-full py-1.5 rounded-lg border border-black bg-white hover:bg-neutral-100 text-black text-xs font-bold transition cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>

          <div className="bg-white rounded-xl border border-neutral-200 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-black">Categories</h2>
              <button
                type="button"
                onClick={() => onSelectCategory("All")}
                className="text-[11px] font-semibold text-neutral-500 hover:text-black transition cursor-pointer"
              >
                All Categories
              </button>
            </div>

            <div className="divide-y divide-neutral-100">
              {sidebarCategories.map((cat) => {
                const isSelected =
                  cat.toLowerCase() === selectedCategory.toLowerCase();
                const isExpanded =
                  expandedCat.toLowerCase() === cat.toLowerCase();
                const catItems = products.filter(
                  (p) => p.category.toLowerCase() === cat.toLowerCase(),
                );

                return (
                  <div key={cat} className="py-1.5">
                    <div
                      className={`flex items-center justify-between rounded-lg px-2.5 py-2 transition ${
                        isSelected
                          ? "bg-black text-white"
                          : "hover:bg-neutral-50 text-neutral-800"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectCategory(cat);
                          setExpandedCat(cat);
                          setActiveSubFocus("");
                        }}
                        className={`text-left text-xs flex-1 truncate cursor-pointer ${
                          isSelected ? "font-extrabold" : "font-semibold"
                        }`}
                      >
                        {cat}
                      </button>

                      <button
                        type="button"
                        aria-label={isExpanded ? "Collapse" : "Expand"}
                        onClick={() => setExpandedCat(isExpanded ? "" : cat)}
                        className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer shrink-0 ${
                          isSelected
                            ? "hover:bg-white/15 text-white"
                            : "hover:bg-neutral-200/70 text-neutral-700"
                        }`}
                      >
                        {isExpanded ? (
                          <Minus className="w-3.5 h-3.5" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>

                    {isExpanded && catItems.length > 0 && (
                      <ul className="mt-1.5 ml-2.5 pl-2.5 border-l-2 border-black space-y-1 max-h-60 overflow-y-auto pr-1">
                        {catItems.map((item) => {
                          const isFocused =
                            isSelected &&
                            activeSubFocus.toLowerCase() ===
                              item.name.toLowerCase();
                          return (
                            <li key={item.id}>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isSelected) {
                                    onSelectCategory(cat);
                                  }
                                  setActiveSubFocus(isFocused ? "" : item.name);
                                }}
                                className={`w-full text-left text-[11px] py-1 px-1.5 rounded truncate transition cursor-pointer ${
                                  isFocused
                                    ? "bg-black text-white font-bold"
                                    : "text-neutral-600 hover:bg-neutral-100 hover:text-black"
                                }`}
                              >
                                {item.name}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* SAĞ PANEL */}
        <div className="space-y-6 min-w-0">
          {isLoading ? (
            <div className="bg-white rounded-2xl border border-neutral-200 p-16 text-center space-y-3 shadow-2xs">
              <div className="mx-auto w-7 h-7 rounded-full border-2 border-neutral-200 border-t-black animate-spin" />
              <p className="text-sm font-bold text-black">Loading...</p>
            </div>
          ) : (
            <>
              {/* Kategoriye Özel Promotions Bloğu (En Üstte) */}
              {promoProducts.length > 0 && (
                <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-white">
                        Promotions
                      </span>
                      <span className="text-xs font-bold text-black">
                        {selectedCategory} Special Offers
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-neutral-500">
                      {promoProducts.length} items
                    </span>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                    {promoProducts.map(({ product, rule }) => {
                      const qtyInCart = cart[product.id] || 0;
                      const barcode = extractProductBarcode(product);
                      const bundlePreview = calculateLinePromoPricing({
                        qty: Math.max(qtyInCart, rule.bundleQty),
                        unitPrice: product.price,
                        rule,
                      });

                      return (
                        <div
                          key={`promo-${product.id}`}
                          className="bg-white rounded-2xl border border-neutral-200 hover:border-black p-3 flex flex-col justify-between transition"
                        >
                          <div>
                            <div className="relative h-32 rounded-xl bg-neutral-50 border border-neutral-100 flex items-center justify-center overflow-hidden mb-2.5">
                              <span className="absolute top-2 left-2 rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                                {rule.badge}
                              </span>
                              {product.imageUrl ? (
                                <img
                                  src={product.imageUrl}
                                  alt={product.name}
                                  className="h-full w-full object-contain p-2"
                                />
                              ) : (
                                <ShoppingBasket className="w-7 h-7 text-neutral-300" />
                              )}
                            </div>

                            <h3 className="text-xs font-semibold text-black line-clamp-2 min-h-[2.2rem]">
                              {product.name}
                            </h3>
                            {barcode && (
                              <p className="text-[10px] text-neutral-400 mt-0.5 tabular-nums">
                                {barcode}
                              </p>
                            )}
                          </div>

                          <div className="pt-2.5 mt-2.5 border-t border-neutral-100 space-y-1.5">
                            <div className="bg-neutral-100 text-black font-extrabold text-xs text-center py-1 rounded-lg tabular-nums">
                              R {product.price.toFixed(2)}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleAddBundleClick(product, rule.bundleQty)
                              }
                              className="w-full py-1.5 rounded-xl bg-black hover:bg-neutral-800 text-white font-bold text-[11px] cursor-pointer tabular-nums"
                            >
                              + {rule.bundleQty} for R{" "}
                              {bundlePreview.lineTotal.toLocaleString()}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Öne Çıkanlar */}
              {featuredProducts.length > 0 && (
                <div className="space-y-3">
                  <h2 className="text-center text-lg sm:text-xl font-extrabold text-black tracking-tight">
                    Featured in {selectedCategory}
                  </h2>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                    {featuredProducts.map((product) => {
                      const qtyInCart = cart[product.id] || 0;
                      const rule = matchPromotionForProduct(product);
                      const pricing = calculateLinePromoPricing({
                        qty: qtyInCart,
                        unitPrice: product.price,
                        rule,
                      });

                      return (
                        <div
                          key={`top-${product.id}`}
                          className="bg-white rounded-2xl border border-neutral-200 hover:border-black p-3 flex flex-col justify-between shadow-2xs hover:shadow-md transition"
                        >
                          <div>
                            <div className="relative h-32 sm:h-36 rounded-xl bg-neutral-50 border border-neutral-100 flex items-center justify-center overflow-hidden mb-2.5">
                              <span className="absolute top-2 left-2 bg-black text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                                {rule ? rule.badge : "TOP PICK"}
                              </span>
                              {product.imageUrl ? (
                                <img
                                  src={product.imageUrl}
                                  alt={product.name}
                                  className="w-full h-full object-contain p-2"
                                />
                              ) : (
                                <ShoppingBasket className="w-7 h-7 text-neutral-300" />
                              )}
                            </div>
                            <h3 className="text-xs font-semibold text-black line-clamp-2 min-h-[2.2rem] leading-snug">
                              {product.name}
                            </h3>
                          </div>

                          <div className="pt-2.5 mt-2.5 space-y-2">
                            <div className="bg-neutral-100 border border-neutral-200 text-black font-extrabold text-xs sm:text-sm text-center py-1 rounded-lg tabular-nums">
                              R{" "}
                              {(qtyInCart > 0
                                ? pricing.lineTotal
                                : product.price
                              ).toFixed(2)}
                            </div>

                            {qtyInCart > 0 ? (
                              <div className="flex items-center justify-between bg-black text-white rounded-xl px-2 py-1">
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(product.id, -1)}
                                  className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="text-xs font-extrabold tabular-nums">
                                  {qtyInCart}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onUpdateQty(product.id, 1)}
                                  className="w-6 h-6 rounded-md bg-white text-black hover:bg-neutral-200 flex items-center justify-center cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onUpdateQty(product.id, 1)}
                                className="w-full py-2 rounded-xl bg-black hover:bg-neutral-800 text-white font-bold text-xs transition cursor-pointer"
                              >
                                Add to Basket
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Stok & Sıralama Çubuğu */}
              <div className="bg-white rounded-xl border border-neutral-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setInStockOnly((v) => !v)}
                    className="inline-flex items-center gap-2 text-xs font-semibold text-black cursor-pointer"
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border transition ${
                        inStockOnly
                          ? "bg-black border-black text-white"
                          : "border-neutral-300 bg-white"
                      }`}
                    >
                      {inStockOnly && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span>In Stock</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <ArrowUpDown className="w-3.5 h-3.5 text-neutral-500" />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as SortOption)}
                    className="text-xs font-semibold text-black bg-neutral-50 border border-neutral-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-black cursor-pointer"
                  >
                    <option value="featured">Smart Sort</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="name_asc">Name: A to Z</option>
                  </select>
                </div>
              </div>

              {/* Ürün Grid'i */}
              {sortedProducts.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {sortedProducts.map((product) => {
                    const qtyInCart = cart[product.id] || 0;
                    const rule = matchPromotionForProduct(product);
                    const pricing = calculateLinePromoPricing({
                      qty: qtyInCart,
                      unitPrice: product.price,
                      rule,
                    });

                    return (
                      <div
                        key={product.id}
                        className="bg-white rounded-2xl border border-neutral-200 hover:border-black p-3 flex flex-col justify-between shadow-2xs hover:shadow-md transition"
                      >
                        <div>
                          <div className="relative h-36 w-full rounded-xl bg-neutral-50 border border-neutral-100 flex items-center justify-center overflow-hidden mb-3">
                            {rule && (
                              <span className="absolute top-2 left-2 bg-red-600 text-white text-[10px] font-extrabold px-2 py-0.5 rounded-md">
                                {rule.badge}
                              </span>
                            )}
                            {product.imageUrl ? (
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                className="w-full h-full object-contain p-2"
                              />
                            ) : (
                              <div className="flex flex-col items-center justify-center text-neutral-400 gap-1">
                                <Search className="w-6 h-6 stroke-[1.6]" />
                                <span className="text-[11px] font-bold uppercase">
                                  {product.name.slice(0, 2)}
                                </span>
                              </div>
                            )}
                          </div>

                          <h3 className="text-xs sm:text-sm font-semibold text-black line-clamp-2 min-h-[2.5rem] leading-snug">
                            {product.name}
                          </h3>
                          <p className="text-[11px] text-neutral-500 mt-1">
                            Unit: {product.unit}
                          </p>
                        </div>

                        <div className="pt-3 mt-3 border-t border-neutral-100 space-y-2">
                          <span className="block bg-neutral-100 border border-neutral-200 text-black font-extrabold text-xs sm:text-sm text-center py-1 rounded-lg tabular-nums">
                            R{" "}
                            {(qtyInCart > 0
                              ? pricing.lineTotal
                              : product.price
                            ).toFixed(2)}
                          </span>

                          {qtyInCart > 0 ? (
                            <div className="flex items-center justify-between bg-black text-white rounded-xl px-2 py-1.5">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(product.id, -1)}
                                className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-extrabold tabular-nums">
                                {qtyInCart}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(product.id, 1)}
                                className="w-7 h-7 rounded-lg bg-white text-black hover:bg-neutral-200 flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onUpdateQty(product.id, 1)}
                              className="w-full py-2 rounded-xl bg-black hover:bg-neutral-800 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add to Basket</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-neutral-200 p-10 text-center space-y-3">
                  <p className="text-sm font-bold text-black">
                    No products matched in {selectedCategory}.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="bg-black hover:bg-neutral-800 text-white font-bold text-xs px-4 py-2 rounded-xl cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
