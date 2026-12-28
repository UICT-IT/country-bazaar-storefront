"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  ShoppingBasket,
  Headphones,
  Store,
  MapPin,
  ChevronDown,
  ChevronRight,
  Plus,
  Menu,
  X,
} from "lucide-react";
import type { OdooProduct } from "@/lib/odoo";
import { categoryToSlug } from "@/lib/category-slug";
import { matchesProductQuery } from "@/lib/product-search";

interface SiteHeaderProps {
  products: OdooProduct[];
  search: string;
  onSearchChange: (val: string) => void;
  categories: string[];
  onSelectCategory: (cat: string) => void;
  onAddToCart: (id: number, delta: number) => void;
  totalCount: number;
  totalAmount: number;
  onOpenCart: () => void;
  onOpenCheckout: () => void;
}

export default function SiteHeader({
  products,
  search,
  onSearchChange,
  categories,
  onSelectCategory,
  onAddToCart,
  totalCount,
  totalAmount,
  onOpenCart,
}: SiteHeaderProps) {
  const router = useRouter();
  const [logoError, setLogoError] = useState(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isShopMenuOpen, setIsShopMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const searchWrapperRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchWrapperRef.current &&
        !searchWrapperRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setIsShopMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsDropdownOpen(false);
        setIsShopMenuOpen(false);
        setIsMobileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setIsScrolled((prev) => {
        if (!prev && y > 110) return true;
        if (prev && y < 40) return false;
        return prev;
      });
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    if (isMobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isMobileMenuOpen]);

  const query = search.trim().toLowerCase();

  const matchingProducts = useMemo(() => {
    if (!query) return [];
    return products.filter((p) => matchesProductQuery(p, query));
  }, [products, query]);

  const previewProducts = matchingProducts.slice(0, 6);

  const mergedCategories = useMemo(() => {
    const map = new Map<string, string>();

    for (const cat of categories) {
      const trimmed = (cat || "").trim();
      if (!trimmed || trimmed.toLowerCase() === "all") continue;
      const key = trimmed.toLowerCase();
      if (!map.has(key)) map.set(key, trimmed);
    }

    for (const p of products) {
      const trimmed = (p.category || "").trim();
      if (!trimmed || trimmed.toLowerCase() === "all") continue;
      const key = trimmed.toLowerCase();
      if (!map.has(key)) map.set(key, trimmed);
    }

    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [categories, products]);

  const matchingCategories = useMemo(() => {
    if (!query) return [];
    const fromProducts = matchingProducts.map((p) => p.category);
    const fromCats = mergedCategories.filter((c) =>
      c.toLowerCase().includes(query),
    );
    return Array.from(new Set([...fromProducts, ...fromCats])).slice(0, 5);
  }, [matchingProducts, mergedCategories, query]);

  const menuCategories = useMemo(() => {
    return ["All", ...mergedCategories];
  }, [mergedCategories]);

  const goToSearchResults = () => {
    const trimmed = search.trim();
    setIsDropdownOpen(false);
    setIsShopMenuOpen(false);
    setIsMobileMenuOpen(false);

    if (trimmed) {
      router.push(`/browse/all?q=${encodeURIComponent(trimmed)}`);
      return;
    }

    const gridEl = document.getElementById("products-grid");
    if (gridEl) {
      gridEl.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      router.push("/browse/all");
    }
  };

  const handleCategoryPick = (cat: string) => {
    setIsDropdownOpen(false);
    setIsShopMenuOpen(false);
    setIsMobileMenuOpen(false);
    onSelectCategory(cat);
    const slug = cat === "All" ? "all" : categoryToSlug(cat);
    router.push(`/browse/${slug}`);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    goToSearchResults();
  };

  return (
    <>
      <header
        ref={headerRef}
        className={`sticky top-0 z-40 bg-white border-b border-neutral-200 ${
          isScrolled ? "shadow-md" : "shadow-2xs"
        }`}
      >
        {!isScrolled && (
          <div className="bg-neutral-50 border-b border-dashed border-neutral-200 text-[12px] text-black">
            <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center flex-wrap gap-4 sm:gap-6">
                <a
                  href="tel:+27835835600"
                  className="inline-flex items-center gap-1.5 hover:text-neutral-600 transition font-medium"
                >
                  <Headphones className="w-3.5 h-3.5 text-black" />
                  <span>Customer Care: +27 83 583 5600</span>
                </a>
                <span className="hidden sm:inline text-neutral-300">|</span>
                <button
                  type="button"
                  onClick={() => handleCategoryPick("All")}
                  className="inline-flex items-center gap-1.5 hover:text-neutral-600 transition font-medium cursor-pointer"
                >
                  <Store className="w-3.5 h-3.5 text-black" />
                  <span>Country Bazaar Midrand</span>
                </button>
                <span className="hidden md:inline text-neutral-300">|</span>
                <span className="hidden md:inline-flex items-center gap-1.5 text-neutral-600">
                  <MapPin className="w-3.5 h-3.5 text-black" />
                  <span>Midrand, South Africa</span>
                </span>
              </div>

              <div className="flex items-center gap-3 text-neutral-600">
                <a
                  href="https://www.instagram.com/countrybazaarsouthafrica/"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Instagram"
                  className="hover:text-black transition"
                >
                  <svg
                    className="w-4 h-4 fill-current"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.5A4.25 4.25 0 0 0 3.5 7.75v8.5A4.25 4.25 0 0 0 7.75 20.5h8.5a4.25 4.25 0 0 0 4.25-4.25v-8.5A4.25 4.25 0 0 0 16.25 3.5h-8.5Zm4.25 3.25a5.25 5.25 0 1 1 0 10.5 5.25 5.25 0 0 1 0-10.5Zm0 1.5a3.75 3.75 0 1 0 0 7.5 3.75 3.75 0 0 0 0-7.5Zm5.5-2.25a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2.5 sm:gap-6">
          <button
            type="button"
            onClick={() => {
              onSelectCategory("All");
              onSearchChange("");
              setIsDropdownOpen(false);
              setIsShopMenuOpen(false);
              router.push("/");
            }}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer text-left"
          >
            {!logoError ? (
              <img
                src="/images/country-bazaar-logo.jpeg"
                alt="Country Bazaar"
                onError={() => setLogoError(true)}
                className={`w-auto max-w-[140px] sm:max-w-[300px] md:max-w-[360px] object-contain rounded-lg ${
                  isScrolled ? "h-11 sm:h-16" : "h-12 sm:h-20 md:h-[92px]"
                }`}
              />
            ) : (
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-black text-white flex items-center justify-center font-extrabold text-base sm:text-lg shadow-2xs">
                  CB
                </div>
                <div className="hidden sm:block">
                  <span className="block text-xl font-extrabold tracking-tight text-black leading-none">
                    COUNTRY BAZAAR
                  </span>
                  <span className="block text-[10px] font-bold text-neutral-600 uppercase tracking-wider mt-0.5">
                    Midrand Market
                  </span>
                </div>
              </div>
            )}
          </button>

          <div ref={searchWrapperRef} className="flex-1 max-w-2xl relative">
            <form onSubmit={handleSearchSubmit} className="flex items-center">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={search}
                  onFocus={() => {
                    setIsDropdownOpen(true);
                    setIsShopMenuOpen(false);
                  }}
                  onChange={(e) => {
                    onSearchChange(e.target.value);
                    setIsDropdownOpen(true);
                  }}
                  placeholder="Search products..."
                  className="w-full pl-3 sm:pl-4 pr-10 sm:pr-14 py-2 sm:py-2.5 bg-white border border-neutral-300 border-r-0 rounded-l-lg text-sm text-black placeholder:text-neutral-400 focus:outline-none focus:border-black transition"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchChange("");
                      setIsDropdownOpen(false);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-neutral-400 hover:text-black cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <button
                type="submit"
                aria-label="Search"
                className="bg-black hover:bg-neutral-800 text-white font-bold text-xs sm:text-sm px-3 sm:px-5 py-2 sm:py-2.5 rounded-r-lg border border-black hover:border-neutral-800 inline-flex items-center gap-2 transition cursor-pointer shrink-0 shadow-2xs"
              >
                <Search className="w-4 h-4" />
                <span className="hidden sm:inline">SEARCH</span>
              </button>
            </form>

            {isDropdownOpen && query.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl border border-neutral-200 shadow-2xl z-50 p-3.5 space-y-3">
                {previewProducts.length > 0 ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-80 overflow-y-auto pr-0.5">
                      {previewProducts.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2.5 p-2 rounded-xl border border-neutral-200 hover:border-black bg-white transition"
                        >
                          <button
                            type="button"
                            onClick={goToSearchResults}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="w-12 h-12 rounded-lg bg-neutral-100 shrink-0 flex items-center justify-center overflow-hidden">
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-xs font-extrabold text-neutral-500">
                                  {item.name.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-black line-clamp-2 leading-snug">
                                {item.name}
                              </p>
                              <span className="inline-block mt-1 bg-neutral-100 border border-neutral-200 text-black font-extrabold text-xs px-2 py-0.5 rounded-md tabular-nums">
                                R {item.price.toFixed(2)}
                              </span>
                            </div>
                          </button>

                          <button
                            type="button"
                            title="Add to basket"
                            onClick={() => onAddToCart(item.id, 1)}
                            className="w-8 h-8 rounded-lg bg-black hover:bg-neutral-800 text-white flex items-center justify-center shrink-0 transition cursor-pointer"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={goToSearchResults}
                      className="w-full py-2 rounded-lg border border-black text-black bg-white hover:bg-black hover:text-white font-bold text-xs transition cursor-pointer"
                    >
                      Show All ({matchingProducts.length})
                    </button>
                  </>
                ) : (
                  <p className="text-xs text-neutral-500 py-4 text-center">
                    No matching products found for &ldquo;{search}&rdquo;.
                  </p>
                )}

                {matchingCategories.length > 0 && (
                  <div className="pt-2.5 border-t border-neutral-100">
                    <p className="text-xs font-extrabold text-black mb-1.5">
                      Categories
                    </p>
                    <div className="flex flex-col gap-1">
                      {matchingCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => handleCategoryPick(cat)}
                          className="text-left text-xs text-neutral-600 hover:text-black font-medium py-0.5 transition cursor-pointer"
                        >
                          Country Bazaar &gt; {cat}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsShopMenuOpen(false);
                onOpenCart();
              }}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-lg border border-neutral-300 hover:border-black bg-white text-xs sm:text-sm font-semibold text-black transition cursor-pointer"
            >
              <ShoppingBasket className="w-4 h-4 text-black" />
              <span className="hidden sm:inline">My Basket</span>
              <span className="bg-black text-white text-xs font-extrabold px-1.5 sm:px-2 py-0.5 rounded-full tabular-nums">
                {totalCount}
              </span>
              {totalCount > 0 && (
                <span className="hidden xl:inline font-extrabold text-black tabular-nums">
                  R {totalAmount.toFixed(2)}
                </span>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-neutral-500 hidden sm:inline" />
            </button>

            <button
              type="button"
              aria-label="Open categories menu"
              onClick={() => {
                setIsDropdownOpen(false);
                setIsMobileMenuOpen(true);
              }}
              className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-neutral-300 hover:border-black bg-white text-black transition cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div
          className="hidden md:block relative border-t border-neutral-200 bg-white"
          onMouseLeave={() => setIsShopMenuOpen(false)}
        >
          <div className="max-w-7xl mx-auto px-4 flex items-center h-11 text-xs font-bold tracking-wide uppercase">
            <button
              type="button"
              onMouseEnter={() => {
                setIsDropdownOpen(false);
                setIsShopMenuOpen(true);
              }}
              onClick={() => {
                setIsDropdownOpen(false);
                setIsShopMenuOpen((prev) => !prev);
              }}
              aria-expanded={isShopMenuOpen}
              className="inline-flex items-center gap-1.5 h-full text-black hover:text-neutral-600 transition cursor-pointer"
            >
              <span>Shop by Category</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isShopMenuOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          {isShopMenuOpen && (
            <div className="absolute left-0 top-full w-full bg-white border-t border-neutral-200 shadow-xl z-50">
              <div className="max-w-7xl mx-auto px-4">
                <ul className="w-64 bg-white border-r border-neutral-200 py-2 max-h-[70vh] overflow-y-auto">
                  {menuCategories.map((cat) => (
                    <li
                      key={cat}
                      className="border-b border-neutral-100 last:border-b-0"
                    >
                      <button
                        type="button"
                        onClick={() => handleCategoryPick(cat)}
                        className="w-full flex items-center justify-between px-3 py-3 text-sm text-neutral-800 hover:bg-neutral-50 hover:text-black font-medium transition cursor-pointer text-left"
                      >
                        <span>{cat}</span>
                        <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </header>

      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col md:hidden">
          <div className="bg-black text-white flex items-center justify-between pl-4 h-14 shrink-0">
            <span className="text-base font-extrabold tracking-wider uppercase">
              COUNTRY BAZAAR
            </span>
            <div className="flex items-center h-full">
              <button
                type="button"
                aria-label="Open basket"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onOpenCart();
                }}
                className="relative px-3.5 h-full flex items-center justify-center text-white cursor-pointer"
              >
                <ShoppingBasket className="w-5 h-5" />
                <span className="ml-1 bg-red-600 text-white text-[11px] font-bold min-w-[18px] h-[18px] px-1 rounded-full inline-flex items-center justify-center">
                  {totalCount}
                </span>
              </button>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setIsMobileMenuOpen(false)}
                className="bg-white text-black w-14 h-full flex items-center justify-center cursor-pointer"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-4">
            <ul className="divide-y divide-neutral-200">
              {menuCategories.map((cat) => (
                <li key={cat}>
                  <button
                    type="button"
                    onClick={() => handleCategoryPick(cat)}
                    className="w-full flex items-center justify-between py-5 text-left text-base font-extrabold uppercase tracking-wide text-black active:bg-neutral-50 transition cursor-pointer"
                  >
                    <span>{cat}</span>
                    <ChevronRight className="w-5 h-5 text-black shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
