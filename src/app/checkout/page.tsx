"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Lock, MapPin, Phone, ShoppingBasket } from "lucide-react";

interface CheckoutItem {
  id: number;
  name: string;
  price: number;
  quantity: number;
  unit: string;
  imageUrl?: string | null;
}

const CART_DETAILS_KEY = "cb_cart_details";
const CART_STORAGE_KEY = "cb_cart_items";

export default function CheckoutPage() {
  const [items, setItems] = useState<CheckoutItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const rawDetails = localStorage.getItem(CART_DETAILS_KEY);
      if (rawDetails) {
        const parsed = JSON.parse(rawDetails);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setItems(
            parsed.filter(
              (item) =>
                item &&
                Number(item.id) > 0 &&
                Number(item.quantity) > 0 &&
                typeof item.name === "string",
            ),
          );
          setLoaded(true);
          return;
        }
      }
    } catch {
      // ignore
    }
    setItems([]);
    setLoaded(true);
  }, []);

  const totalCount = items.reduce((sum, i) => sum + Number(i.quantity), 0);
  const totalAmount = items.reduce(
    (sum, i) => sum + Number(i.price) * Number(i.quantity),
    0,
  );

  async function handlePayWithIkhokha(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError("Your basket is empty.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: {
            fullName: fullName.trim(),
            phone: phone.trim(),
            email: email.trim() || undefined,
            address: address.trim(),
            notes: notes.trim() || undefined,
          },
          items,
          total: totalAmount,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.paylinkUrl) {
        throw new Error(data?.error || "Could not start iKhokha payment.");
      }

      localStorage.setItem("cb_last_order_number", data.orderNumber || "");
      window.location.href = data.paylinkUrl;
    } catch (err: any) {
      setError(err?.message || "Payment initialization failed.");
      setSubmitting(false);
    }
  }

  function clearBasketAndBack() {
    localStorage.removeItem(CART_STORAGE_KEY);
    localStorage.removeItem(CART_DETAILS_KEY);
    setItems([]);
  }

  return (
    <main className="min-h-screen bg-stone-50 py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex items-center justify-between border-b border-stone-200 pb-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-stone-700 hover:text-stone-950"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Market
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600">
            <Lock className="w-3.5 h-3.5 text-emerald-800" /> iKhokha Checkout
          </span>
        </div>

        {!loaded ? (
          <div className="bg-white border border-stone-200 p-10 text-center text-sm text-stone-500">
            Loading basket...
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white border border-stone-200 p-10 text-center space-y-4">
            <ShoppingBasket className="w-11 h-11 text-stone-300 mx-auto" />
            <h1 className="text-lg font-bold text-stone-900">
              Your basket is empty
            </h1>
            <p className="text-sm text-stone-500">
              Add items from the market before proceeding to checkout.
            </p>
            <Link
              href="/"
              className="inline-block bg-emerald-900 hover:bg-emerald-950 text-white font-semibold px-5 py-2.5 text-sm"
            >
              Browse Products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Customer & Delivery Form */}
            <form
              onSubmit={handlePayWithIkhokha}
              className="lg:col-span-7 bg-white border border-stone-200 p-6 space-y-4"
            >
              <div className="border-b border-stone-100 pb-3">
                <h1 className="text-xl font-bold text-stone-900">Checkout</h1>
                <p className="text-xs text-stone-500 mt-1">
                  Paid orders are recorded in Odoo and emailed to
                  info@tadinda.co.za.
                </p>
              </div>

              {error && (
                <div className="p-3 bg-red-50 border border-red-300 text-sm text-red-800 font-medium">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Full Name *
                </label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="w-full px-3 py-2 border border-stone-300 text-sm focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Phone / WhatsApp *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                    <input
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+27 82 000 0000"
                      className="w-full pl-9 pr-3 py-2 border border-stone-300 text-sm focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 border border-stone-300 text-sm focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Delivery Address *
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                  <input
                    required
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Street address, suburb, Midrand"
                    className="w-full pl-9 pr-3 py-2 border border-stone-300 text-sm focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Order Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Gate code, preferred delivery window..."
                  className="w-full px-3 py-2 border border-stone-300 text-sm focus:border-emerald-800 focus:outline-none"
                />
              </div>

              <button
                disabled={submitting}
                type="submit"
                className="w-full py-3 bg-emerald-900 hover:bg-emerald-950 disabled:opacity-50 text-white font-semibold transition cursor-pointer"
              >
                {submitting
                  ? "Redirecting to iKhokha..."
                  : `Pay R ${totalAmount.toFixed(2)} with iKhokha`}
              </button>
            </form>

            {/* Order Summary with Product Images */}
            <aside className="lg:col-span-5 bg-white border border-stone-200 p-6 space-y-4 h-fit">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h2 className="text-base font-bold text-stone-900">
                  Order Summary ({totalCount})
                </h2>
                <button
                  type="button"
                  onClick={clearBasketAndBack}
                  className="text-xs text-stone-500 hover:text-red-700 cursor-pointer"
                >
                  Clear
                </button>
              </div>

              <div className="divide-y divide-stone-100">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-center gap-3 text-sm"
                  >
                    <div className="w-12 h-12 bg-stone-100 border border-stone-200 shrink-0 overflow-hidden flex items-center justify-center">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[11px] font-bold text-stone-400">
                          {item.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-stone-900 leading-snug">
                        {item.name}
                      </p>
                      <p className="text-xs text-stone-500 mt-0.5 tabular-nums">
                        {item.quantity} {item.unit} × R{" "}
                        {Number(item.price).toFixed(2)}
                      </p>
                    </div>

                    <span className="font-bold text-stone-900 tabular-nums shrink-0">
                      R{" "}
                      {(Number(item.price) * Number(item.quantity)).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-stone-200 flex items-center justify-between">
                <span className="font-semibold text-stone-700">Total</span>
                <span className="text-lg font-bold text-stone-950 tabular-nums">
                  R {totalAmount.toFixed(2)}
                </span>
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
