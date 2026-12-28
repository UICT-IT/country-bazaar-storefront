"use client";

import React, { useState, useMemo } from "react";
import { Truck, AlertCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import HeroCarousel from "./HeroCarousel";
import CategoryProductRows from "./CategoryProductRows";
import type { OdooProduct } from "@/lib/odoo";
import CategoryPageView from "./CategoryPageView";
import { useStore } from "./StoreProvider";
import { categoryToSlug } from "@/lib/category-slug";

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
      {/* Top Promo Strip */}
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

      {/* Fallback Notice if Odoo isn't connected yet */}
      {dataSource === "fallback" && dataWarning && (
        <div className="max-w-7xl mx-auto px-4 pt-4">
          <div className="rounded-xl bg-neutral-50 border border-neutral-300 px-4 py-2.5 text-xs text-black flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-neutral-700 shrink-0" />
            <span>{dataWarning}</span>
          </div>
        </div>
      )}

      {/* Dual View: All Categories Rows vs Sidebar Category Page */}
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
        <CategoryProductRows
          products={initialProducts}
          categories={categories}
          selectedCategory={selectedCategory}
          onSelectCategory={handleSelectCategory}
          search={search}
          onClearSearch={() => setSearch("")}
          cart={cart}
          onUpdateQty={addToCart}
          dataSource={dataSource}
          dataWarning={dataWarning}
        />
      )}
    </div>
  );
}
