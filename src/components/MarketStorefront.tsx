"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Truck, AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import HeroCarousel from "./HeroCarousel";
import type { OdooProduct } from "@/lib/odoo";
import CategoryPageView from "./CategoryPageView";
import { useStore } from "./StoreProvider";
import { categoryToSlug } from "@/lib/category-slug";

const CATEGORY_TILES = [
  {
    category: "Turkish Tea",
    slug: "turkish-tea",
    src: "/categories/country-bazaar-01-turkish-tea.png",
    alt: "Turkish Tea",
  },
  {
    category: "Turkish Coffee",
    slug: "turkish-coffee",
    src: "/categories/country-bazaar-02-turkish-coffee.png",
    alt: "Turkish Coffee",
  },
  {
    category: "Cookware",
    slug: "cookware",
    src: "/categories/country-bazaar-03-cookware.png",
    alt: "Cookware",
  },
  {
    category: "Glassware & Tableware",
    slug: "glassware",
    src: "/categories/country-bazaar-04-glassware.png",
    alt: "Glassware & Tableware",
  },
];

export default function MarketStorefront({
  initialProducts,
  dataSource = "odoo",
  dataWarning,
}: {
  initialProducts: OdooProduct[];
  dataSource?: "odoo" | "fallback";
  dataWarning?: string;
}) {
  const router = useRouter();
  const { cart, addToCart } = useStore();

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(initialProducts.map((p) => p.category).filter(Boolean)),
    );
    return ["All", ...unique];
  }, [initialProducts]);

  const handleSelectCategory = (category: string) => {
    if (category === "All") {
      setSelectedCategory("All");
      return;
    }
    router.push(`/browse/${categoryToSlug(category)}`);
  };

  const isCategoryPage = selectedCategory !== "All";

  return (
    <div className="min-h-screen bg-white text-black">
      <div className="bg-black text-white text-xs py-2 px-4 text-center font-semibold tracking-wide border-b border-neutral-800">
        <span className="inline-flex items-center gap-2">
          <Truck className="w-4 h-4 text-neutral-300" />
          Country Bazaar Midrand • Order Online
        </span>
      </div>

      {!isCategoryPage && (
        <HeroCarousel
          categories={categories}
          onSelectCategory={handleSelectCategory}
        />
      )}

      {dataSource === "fallback" && dataWarning && (
        <div className="max-w-7xl mx-auto px-4 pt-4">
          <div className="rounded-xl bg-neutral-50 border border-neutral-300 px-4 py-2.5 text-xs text-black flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-neutral-700 shrink-0" />
            <span>{dataWarning}</span>
          </div>
        </div>
      )}

      {isCategoryPage ? (
        <CategoryPageView
          products={initialProducts}
          categories={categories}
          selectedCategory={selectedCategory}
          onSelectCategory={handleSelectCategory}
          search={search}
          onClearSearch={() => setSearch("")}
          cart={cart}
          onUpdateQty={addToCart}
        />
      ) : (
        <section className="max-w-7xl mx-auto px-4 py-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {CATEGORY_TILES.map((tile) => (
              <Link
                key={tile.slug}
                href={`/browse/${tile.slug}`}
                className="group block overflow-hidden rounded-2xl border border-neutral-200 bg-black"
              >
                <img
                  src={tile.src}
                  alt={tile.alt}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
