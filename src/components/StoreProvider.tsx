"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { ShoppingBasket, Plus, Minus, X } from "lucide-react";
import SiteHeader from "./SiteHeader";
import SiteFooter from "./SiteFooter";
import type { OdooProduct } from "@/lib/odoo";
import { categoryToSlug } from "@/lib/category-slug";

interface CartItem extends OdooProduct {
  quantity: number;
}

interface CachedCartDetail {
  id: number;
  name: string;
  price: number;
  quantity: number;
  unit?: string;
}

interface StoreContextValue {
  products: OdooProduct[];
  categories: string[];
  search: string;
  setSearch: (val: string) => void;
  cart: Record<number, number>;
  cartItems: CartItem[];
  totalCount: number;
  totalAmount: number;
  addToCart: (id: number, delta: number) => void;
  clearCart: () => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  goToCheckout: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}

const CART_STORAGE_KEY = "cb_cart_items";
const CART_DETAILS_KEY = "cb_cart_details";

function readCartFromStorage(): Record<number, number> {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<number, number> = {};
    for (const [key, qty] of Object.entries(parsed)) {
      const id = Number(key);
      const numQty = Number(qty);
      if (Number.isFinite(id) && numQty > 0) {
        clean[id] = numQty;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function readCartDetailsFromStorage(): CachedCartDetail[] {
  try {
    const raw = localStorage.getItem(CART_DETAILS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x) =>
          x && Number.isFinite(Number(x.id)) && Number(x.quantity) > 0,
      )
      .map((x) => ({
        id: Number(x.id),
        name: String(x.name || `Item #${x.id}`),
        price: Number(x.price || 0),
        quantity: Number(x.quantity || 0),
        unit: x.unit ? String(x.unit) : "Unit",
      }));
  } catch {
    return [];
  }
}

export default function StoreProvider({
  initialProducts = [],
  children,
}: {
  initialProducts?: OdooProduct[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [products, setProducts] = useState<OdooProduct[]>(initialProducts);
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<Record<number, number>>({});
  const [cartDetails, setCartDetails] = useState<CachedCartDetail[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  useEffect(() => {
    if (initialProducts.length > 0) {
      setProducts(initialProducts);
    }
  }, [initialProducts]);

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(products.map((p) => p.category).filter(Boolean)),
    );
    return unique.includes("All") ? unique : ["All", ...unique];
  }, [products]);

  const cartItems: CartItem[] = useMemo(() => {
    const detailMap = new Map(cartDetails.map((d) => [Number(d.id), d]));

    return Object.entries(cart)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([id, quantity]) => {
        const numId = Number(id);
        const qty = Number(quantity);
        const product = products.find((p) => Number(p.id) === numId);
        if (product) {
          return { ...product, quantity: qty };
        }

        const cached = detailMap.get(numId);
        if (cached) {
          return {
            id: numId,
            name: cached.name,
            price: cached.price,
            category: "General",
            categoryIds: [],
            unit: cached.unit || "Unit",
            inStock: true,
            qtyAvailable: qty,
            imageUrl: `/api/product-image/${numId}`,
            websiteSequence: 0,
            quantity: qty,
          };
        }

        return null;
      })
      .filter((item): item is CartItem => item !== null);
  }, [cart, cartDetails, products]);

  const totalCount = useMemo(() => {
    return Object.values(cart).reduce(
      (sum, qty) => sum + (Number(qty) || 0),
      0,
    );
  }, [cart]);

  const totalAmount = useMemo(() => {
    return cartItems.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );
  }, [cartItems]);

  const writeCartStorage = useCallback(
    (nextCart: Record<number, number>) => {
      try {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextCart));

        const keys = Object.keys(nextCart);
        if (keys.length === 0) {
          localStorage.setItem(CART_DETAILS_KEY, JSON.stringify([]));
          setCartDetails([]);
          return;
        }

        const existingMap = new Map(
          readCartDetailsFromStorage().map((d) => [Number(d.id), d]),
        );

        const nextDetails: CachedCartDetail[] = [];
        for (const [idStr, qtyRaw] of Object.entries(nextCart)) {
          const id = Number(idStr);
          const qty = Number(qtyRaw);
          if (!Number.isFinite(id) || qty <= 0) continue;

          const p = products.find((prod) => Number(prod.id) === id);
          const prev = existingMap.get(id);

          if (p) {
            nextDetails.push({
              id: p.id,
              name: p.name,
              price: p.price,
              quantity: qty,
              unit: p.unit,
            });
          } else if (prev) {
            nextDetails.push({ ...prev, quantity: qty });
          }
        }

        if (nextDetails.length > 0) {
          localStorage.setItem(CART_DETAILS_KEY, JSON.stringify(nextDetails));
          setCartDetails(nextDetails);
        }
      } catch {
        // ignore
      }
    },
    [products],
  );

  useEffect(() => {
    setCart(readCartFromStorage());
    setCartDetails(readCartDetailsFromStorage());

    const onStorage = (e: StorageEvent) => {
      if (e.key === CART_STORAGE_KEY) setCart(readCartFromStorage());
      if (e.key === CART_DETAILS_KEY) {
        setCartDetails(readCartDetailsFromStorage());
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const addToCart = useCallback(
    (id: number, delta: number) => {
      setCart((prev) => {
        const next = (prev[id] ?? 0) + delta;
        const copy = { ...prev };
        if (next <= 0) delete copy[id];
        else copy[id] = next;
        writeCartStorage(copy);
        return copy;
      });
    },
    [writeCartStorage],
  );

  const clearCart = useCallback(() => {
    setCart({});
    setCartDetails([]);
    try {
      localStorage.removeItem(CART_STORAGE_KEY);
      localStorage.removeItem(CART_DETAILS_KEY);
    } catch {
      // ignore
    }
  }, []);

  const goToCheckout = useCallback(() => {
    writeCartStorage(cart);
    setIsCartOpen(false);
    router.push("/checkout");
  }, [cart, writeCartStorage, router]);

  return (
    <StoreContext.Provider
      value={{
        products,
        categories,
        search,
        setSearch,
        cart,
        cartItems,
        totalCount,
        totalAmount,
        addToCart,
        clearCart,
        isCartOpen,
        setIsCartOpen,
        goToCheckout,
      }}
    >
      <SiteHeader
        products={products}
        search={search}
        onSearchChange={setSearch}
        categories={categories}
        onSelectCategory={(cat) => {
          const slug = cat === "All" ? "all" : categoryToSlug(cat);
          router.push(`/browse/${slug}`);
        }}
        onAddToCart={addToCart}
        totalCount={totalCount}
        totalAmount={totalAmount}
        onOpenCart={() => setIsCartOpen(true)}
        onOpenCheckout={goToCheckout}
      />

      <div className="min-h-[calc(100vh-160px)]">{children}</div>

      <SiteFooter
        onOpenCart={() => setIsCartOpen(true)}
        onOpenCheckout={goToCheckout}
        onResetFilters={() => {
          setSearch("");
          router.push("/");
        }}
      />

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
                type="button"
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
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-black truncate">
                        {item.name}
                      </p>
                      <p className="text-xs text-neutral-500 tabular-nums">
                        R {item.price.toFixed(2)} / {item.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => addToCart(item.id, -1)}
                        className="w-7 h-7 rounded-lg bg-white border border-neutral-300 text-black flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-bold text-black tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => addToCart(item.id, 1)}
                        className="w-7 h-7 rounded-lg bg-white border border-neutral-300 text-black flex items-center justify-center hover:bg-neutral-100 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="w-20 text-right font-bold text-sm text-black tabular-nums shrink-0">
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
                  type="button"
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
    </StoreContext.Provider>
  );
}