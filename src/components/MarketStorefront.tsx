"use client";

import React, { useState, useMemo, useEffect } from "react";
import SiteFooter from "./SiteFooter";
import {
  ShoppingBasket,
  Plus,
  Minus,
  X,
  Truck,
  AlertCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import HeroCarousel from "./HeroCarousel";
import CategoryProductRows from "./CategoryProductRows";
import type { OdooProduct } from "@/lib/odoo";
import SiteHeader from "./SiteHeader";
import CategoryPageView from "./CategoryPageView";
import CategoryBubbleStrip from "./CategoryBubbleStrip";

interface CartItem extends OdooProduct {
  quantity: number;
}

const CART_STORAGE_KEY = "cb_cart_items";
const CART_DETAILS_KEY = "cb_cart_details";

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

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [cart, setCart] = useState<Record<number, number>>({});
  const [cartHydrated, setCartHydrated] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // 1. İlk yüklemede sepeti localStorage'dan oku
  useEffect(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const clean: Record<number, number> = {};
          for (const [key, qty] of Object.entries(parsed)) {
            const id = Number(key);
            const numQty = Number(qty);
            if (Number.isFinite(id) && numQty > 0) {
              clean[id] = numQty;
            }
          }
          setCart(clean);
        }
      }
    } catch {
      setCart({});
    } finally {
      setCartHydrated(true);
    }
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(initialProducts.map((p) => p.category)));
    return ["All", ...unique];
  }, [initialProducts]);

  const cartItems: CartItem[] = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, quantity]) => {
        const product = initialProducts.find((p) => p.id === Number(id));
        if (!product) return null;
        return { ...product, quantity };
      })
      .filter((item): item is CartItem => item !== null);
  }, [cart, initialProducts]);

  // 2. Hydration bittikten sonra cart ve detayları localStorage'a yaz
  useEffect(() => {
    if (!cartHydrated) return;
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
      const minimalDetails = cartItems.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        unit: item.unit,
      }));
      localStorage.setItem(CART_DETAILS_KEY, JSON.stringify(minimalDetails));
    } catch {
      // ignore storage quota errors
    }
  }, [cart, cartItems, cartHydrated]);

  const totalCount = cartItems.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = cartItems.reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );

  const updateQty = (id: number, delta: number) => {
    setCart((prev) => {
      const next = (prev[id] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[id];
        return copy;
      }
      return { ...prev, [id]: next };
    });
  };

  const goToCheckout = () => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
      const minimalDetails = cartItems.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        unit: item.unit,
      }));
      localStorage.setItem(CART_DETAILS_KEY, JSON.stringify(minimalDetails));
    } catch {
      // ignore
    }
    setIsCartOpen(false);
    router.push("/checkout");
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

      {/* Main Header */}
      <SiteHeader
        products={initialProducts}
        search={search}
        onSearchChange={setSearch}
        categories={categories}
        onSelectCategory={setSelectedCategory}
        onAddToCart={updateQty}
        totalCount={totalCount}
        totalAmount={totalAmount}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenCheckout={goToCheckout}
      />

      <CategoryBubbleStrip
        categories={categories}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
      />

      {!isCategoryPage && (
        <HeroCarousel
          categories={categories}
          onSelectCategory={setSelectedCategory}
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
          onSelectCategory={setSelectedCategory}
          search={search}
          onClearSearch={() => setSearch("")}
          cart={cart}
          onUpdateQty={updateQty}
        />
      ) : (
        <CategoryProductRows
          products={initialProducts}
          categories={categories}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          search={search}
          onClearSearch={() => setSearch("")}
          cart={cart}
          onUpdateQty={updateQty}
          dataSource={dataSource}
          dataWarning={dataWarning}
        />
      )}

      {/* Slide-over Basket Drawer */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl border-l border-neutral-200">
            <div className="p-4 border-b border-neutral-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBasket className="w-5 h-5 text-black" />
                <h3 className="font-extrabold text-lg text-black">
                  Your Basket ({totalCount})
                </h3>
              </div>
              <button
                onClick={() => setIsCartOpen(false)}
                className="p-1.5 rounded-lg hover:bg-neutral-100 text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {cartItems.length === 0 ? (
                <div className="text-center py-20 text-neutral-400">
                  <ShoppingBasket className="w-12 h-12 mx-auto mb-3 opacity-30" />
                  <p className="font-medium">Your basket is currently empty.</p>
                </div>
              ) : (
                cartItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-neutral-50 border border-neutral-200"
                  >
                    <div className="flex-1">
                      <p className="font-semibold text-sm text-black">
                        {item.name}
                      </p>
                      <p className="text-xs text-neutral-500 tabular-nums">
                        R {item.price.toFixed(2)} / {item.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updateQty(item.id, -1)}
                        className="w-7 h-7 rounded-lg bg-white border border-neutral-300 text-black flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-bold text-black tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        onClick={() => updateQty(item.id, 1)}
                        className="w-7 h-7 rounded-lg bg-white border border-neutral-300 text-black flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="w-20 text-right font-bold text-sm text-black tabular-nums">
                      R {(item.price * item.quantity).toFixed(2)}
                    </div>
                  </div>
                ))
              )}
            </div>

            {cartItems.length > 0 && (
              <div className="p-4 border-t border-neutral-200 bg-neutral-50 space-y-3">
                <div className="flex items-center justify-between text-base font-extrabold text-black">
                  <span>Estimated Total</span>
                  <span className="text-black text-xl tabular-nums">
                    R {totalAmount.toFixed(2)}
                  </span>
                </div>
                <button
                  onClick={goToCheckout}
                  className="w-full py-3.5 bg-black hover:bg-neutral-800 text-white font-bold rounded-xl shadow-md transition cursor-pointer"
                >
                  Continue to Order Summary
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <SiteFooter
        onOpenCart={() => setIsCartOpen(true)}
        onOpenCheckout={goToCheckout}
        onResetFilters={() => {
          setSelectedCategory("All");
          setSearch("");
        }}
      />
    </div>
  );
}
