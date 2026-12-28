"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Lock,
  MapPin,
  Phone,
  ShoppingBasket,
  Store,
  Truck,
  Scale,
  AlertCircle,
  FileText,
} from "lucide-react";

interface CheckoutItem {
  id: number;
  name: string;
  price: number;
  quantity: number;
  unit: string;
  weightKg?: number;
  imageUrl?: string | null;
}

type FulfillmentMode = "delivery" | "pickup";
type DistanceBand = "0-10" | "10-50" | "50-100" | "100-500" | "500+";
type PickupStoreId = "midrand" | "centurion" | "norwood";

interface PickupStore {
  id: PickupStoreId;
  name: string;
  address: string;
  minOrder: number;
}

const PICKUP_STORES: PickupStore[] = [
  {
    id: "midrand",
    name: "Country Bazaar Midrand",
    address: "276 George Rd, Noordwyk, Midrand, 1687",
    minOrder: 0,
  },
  {
    id: "centurion",
    name: "Country Bazaar Centurion",
    address:
      "Buyuk Chamlija – Socio, Eco, Techno Village, Kisikli St, Lekkerhoekie 450-Jr, Centurion, 0183",
    minOrder: 250,
  },
  {
    id: "norwood",
    name: "Tadında Mediterranean Eatery Norwood",
    address: "82 Grant Ave, Norwood, Johannesburg, 2192",
    minOrder: 250,
  },
];

const DISTANCE_BANDS: {
  id: DistanceBand;
  label: string;
  baseFee: number | null;
}[] = [
  { id: "0-10", label: "0–10 km", baseFee: 89 },
  { id: "10-50", label: "10–50 km", baseFee: 149 },
  { id: "50-100", label: "50–100 km", baseFee: 179 },
  { id: "100-500", label: "100–500 km", baseFee: 219 },
  { id: "500+", label: "500+ km", baseFee: null },
];

function getWeightSurcharge(totalWeightKg: number): number | null {
  if (totalWeightKg <= 10) return 0;
  if (totalWeightKg <= 15) return 30;
  if (totalWeightKg <= 20) return 60;
  if (totalWeightKg <= 30) return 100;
  return null; // 30 kg üzeri -> Request a Quote
}

function getWithin10KmPromoFee(subtotal: number): number {
  if (subtotal >= 1500) return 0;
  if (subtotal >= 1000) return 29;
  if (subtotal >= 500) return 59;
  return 89;
}

const CART_DETAILS_KEY = "cb_cart_details";
const CART_STORAGE_KEY = "cb_cart_items";

export default function CheckoutPage() {
  const [items, setItems] = useState<CheckoutItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [fulfillmentMode, setFulfillmentMode] =
    useState<FulfillmentMode>("delivery");
  const [pickupStoreId, setPickupStoreId] = useState<PickupStoreId>("midrand");
  const [distanceBand, setDistanceBand] = useState<DistanceBand>("0-10");
  const [manualWeightKg, setManualWeightKg] = useState<string>("5");

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quoteResult, setQuoteResult] = useState<{
    quoteName: string;
    orderId: number;
  } | null>(null);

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

  const totalCount = useMemo(
    () => items.reduce((sum, i) => sum + Number(i.quantity), 0),
    [items],
  );

  const subtotal = useMemo(
    () =>
      items.reduce((sum, i) => sum + Number(i.price) * Number(i.quantity), 0),
    [items],
  );

  const estimatedWeightKg = useMemo(() => {
    const hasItemWeights = items.some(
      (i) => typeof i.weightKg === "number" && i.weightKg > 0,
    );
    if (hasItemWeights) {
      return items.reduce(
        (sum, i) => sum + (Number(i.weightKg) || 0) * Number(i.quantity),
        0,
      );
    }
    const parsed = Number(manualWeightKg);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [items, manualWeightKg]);

  const selectedStore = useMemo(
    () => PICKUP_STORES.find((s) => s.id === pickupStoreId) || PICKUP_STORES[0],
    [pickupStoreId],
  );

  const pickupMinMet = subtotal >= selectedStore.minOrder;

  const deliveryQuote = useMemo(() => {
    if (fulfillmentMode !== "delivery") {
      return {
        requiresQuote: false,
        reason: null as string | null,
        fee: 0,
        baseFee: 0,
        weightFee: 0,
        promoApplied: false,
      };
    }

    const band = DISTANCE_BANDS.find((b) => b.id === distanceBand)!;
    const weightFee = getWeightSurcharge(estimatedWeightKg);

    if (band.baseFee === null || weightFee === null) {
      const reasons: string[] = [];
      if (band.baseFee === null) reasons.push("500+ km distance");
      if (weightFee === null) reasons.push("30+ kg weight");
      return {
        requiresQuote: true,
        reason: reasons.join(" & "),
        fee: 0,
        baseFee: 0,
        weightFee: 0,
        promoApplied: false,
      };
    }

    const promoApplied = distanceBand === "0-10";
    const baseFee = promoApplied
      ? getWithin10KmPromoFee(subtotal)
      : band.baseFee;
    return {
      requiresQuote: false,
      reason: null,
      fee: baseFee + weightFee,
      baseFee,
      weightFee,
      promoApplied,
    };
  }, [fulfillmentMode, distanceBand, estimatedWeightKg, subtotal]);

  const fulfillmentFee =
    fulfillmentMode === "pickup"
      ? 0
      : deliveryQuote.requiresQuote
        ? 0
        : deliveryQuote.fee;

  const grandTotal = subtotal + fulfillmentFee;

  const canProceed =
    items.length > 0 &&
    (fulfillmentMode === "delivery"
      ? !deliveryQuote.requiresQuote
      : pickupMinMet);

  function validateCustomerFields(
    requireAddressForDelivery: boolean,
  ): string | null {
    if (items.length === 0) {
      return "Your basket is empty.";
    }
    if (!fullName.trim()) {
      return "Please enter your full name.";
    }
    if (!phone.trim()) {
      return "Please enter your phone or WhatsApp number.";
    }
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      return "Please enter a valid email address.";
    }
    if (
      requireAddressForDelivery &&
      fulfillmentMode === "delivery" &&
      !address.trim()
    ) {
      return "Please enter a delivery address.";
    }
    return null;
  }

  async function handleRequestQuote() {
    setError(null);
    setQuoteResult(null);

    const validationError = validateCustomerFields(false);
    if (validationError) {
      setError(validationError);
      return;
    }

    setQuoting(true);
    try {
      const res = await fetch("/api/quotes/odoo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          note: [
            notes.trim(),
            fulfillmentMode === "pickup"
              ? `Click & Collect: ${selectedStore.name}`
              : `Delivery (${distanceBand} km, ${estimatedWeightKg.toFixed(1)} kg)${address.trim() ? ` - ${address.trim()}` : ""}`,
          ]
            .filter(Boolean)
            .join(" | "),
          items: items.map((item) => ({
            id: item.id,
            name: item.name,
            quantity: Number(item.quantity),
            price: Number(item.price),
          })),
          fulfillment:
            fulfillmentMode === "pickup"
              ? { mode: "pickup", storeName: selectedStore.name }
              : {
                  mode: "delivery",
                  distanceBand,
                  estimatedWeightKg,
                  address: address.trim() || undefined,
                },
        }),
      });

      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Could not create Odoo quotation.");
      }

      setQuoteResult({
        quoteName: data.quoteName || `SO-${data.orderId}`,
        orderId: Number(data.orderId) || 0,
      });
    } catch (err: any) {
      setError(err?.message || "Failed to submit quote request.");
    } finally {
      setQuoting(false);
    }
  }

  async function handlePayWithIkhokha(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const validationError = validateCustomerFields(true);
    if (validationError) {
      setError(validationError);
      return;
    }

    const trimmedEmail = email.trim();

    if (fulfillmentMode === "pickup" && !pickupMinMet) {
      setError(
        `Minimum order for ${selectedStore.name} is R ${selectedStore.minOrder.toFixed(2)}.`,
      );
      return;
    }

    if (fulfillmentMode === "delivery" && deliveryQuote.requiresQuote) {
      setError(
        `Request a Quote required (${deliveryQuote.reason}). Click "Request Quote" below to send a draft quotation to Odoo without payment.`,
      );
      return;
    }

    const fulfillmentPayload =
      fulfillmentMode === "pickup"
        ? {
            mode: "pickup" as const,
            fee: 0,
            store: {
              id: selectedStore.id,
              name: selectedStore.name,
              address: selectedStore.address,
              minOrder: selectedStore.minOrder,
            },
          }
        : {
            mode: "delivery" as const,
            fee: deliveryQuote.fee,
            distanceBand,
            estimatedWeightKg,
            baseFee: deliveryQuote.baseFee,
            weightFee: deliveryQuote.weightFee,
            promoApplied: deliveryQuote.promoApplied,
          };

    const invoiceLines = [
      ...items.map((item) => ({
        productId: item.id,
        name: item.name,
        quantity: Number(item.quantity),
        unitPrice: Number(item.price),
        lineType: "product" as const,
      })),
      ...(fulfillmentMode === "delivery" && fulfillmentFee > 0
        ? [
            {
              code: "DELIVERY_FEE",
              name: `Delivery (${distanceBand} km, ${estimatedWeightKg.toFixed(1)} kg)`,
              quantity: 1,
              unitPrice: fulfillmentFee,
              lineType: "delivery" as const,
            },
          ]
        : [
            {
              code: "CLICK_AND_COLLECT",
              name: `Click & Collect – ${selectedStore.name}`,
              quantity: 1,
              unitPrice: 0,
              lineType: "pickup" as const,
            },
          ]),
    ];

    setSubmitting(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: {
            fullName: fullName.trim(),
            phone: phone.trim(),
            email: trimmedEmail,
            address:
              fulfillmentMode === "delivery"
                ? address.trim()
                : selectedStore.address,
            notes: notes.trim() || undefined,
          },
          items,
          fulfillment: fulfillmentPayload,
          invoiceLines,
          subtotal,
          deliveryFee: fulfillmentFee,
          total: grandTotal,
          odooInvoice: {
            fulfillmentType: fulfillmentMode,
            pickupLocation:
              fulfillmentMode === "pickup" ? selectedStore.name : null,
            deliveryZone: fulfillmentMode === "delivery" ? distanceBand : null,
            deliveryFee: fulfillmentFee,
            narration:
              fulfillmentMode === "pickup"
                ? `Click & Collect: ${selectedStore.name} (${selectedStore.address})`
                : `Delivery: ${address.trim()} | Zone: ${distanceBand} km | Weight: ${estimatedWeightKg.toFixed(1)} kg | Fee: R ${fulfillmentFee.toFixed(2)}`,
          },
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
    <main className="min-h-screen bg-neutral-50 py-8 px-4">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-700 hover:text-black"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Market
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600">
            <Lock className="w-3.5 h-3.5 text-black" /> iKhokha Checkout
          </span>
        </div>

        {!loaded ? (
          <div className="bg-white border border-neutral-200 p-10 text-center text-sm text-neutral-500">
            Loading basket...
          </div>
        ) : items.length === 0 ? (
          <div className="bg-white border border-neutral-200 p-10 text-center space-y-4">
            <ShoppingBasket className="w-11 h-11 text-neutral-300 mx-auto" />
            <h1 className="text-lg font-bold text-neutral-900">
              Your basket is empty
            </h1>
            <p className="text-sm text-neutral-500">
              Add items from the market before proceeding to checkout.
            </p>
            <Link
              href="/"
              className="inline-block bg-neutral-900 hover:bg-black text-white font-semibold px-5 py-2.5 text-sm"
            >
              Browse Products
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Customer & Fulfillment Form */}
            <form
              onSubmit={handlePayWithIkhokha}
              className="lg:col-span-7 bg-white border border-neutral-200 p-6 space-y-5"
            >
              <div className="border-b border-neutral-100 pb-3">
                <h1 className="text-xl font-bold text-neutral-900">Checkout</h1>
                <p className="text-xs text-neutral-500 mt-1">
                  Select Delivery or Click &amp; Collect. Synced to Odoo
                  Invoice, or request a no-payment Odoo quotation.
                </p>
              </div>

              {quoteResult && (
                <div className="p-4 bg-emerald-50 border border-emerald-300 text-sm text-emerald-950 space-y-1">
                  <p className="font-bold">
                    Quotation created in Odoo (no payment charged)
                  </p>
                  <p className="text-xs font-mono">
                    Reference: {quoteResult.quoteName}
                  </p>
                </div>
              )}

              {error && (
                <div className="p-3 bg-red-50 border border-red-300 text-sm text-red-800 font-medium">
                  {error}
                </div>
              )}

              {/* Fulfillment Mode Selector */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setFulfillmentMode("delivery")}
                  className={`p-3 border text-left transition cursor-pointer flex items-center gap-2.5 ${
                    fulfillmentMode === "delivery"
                      ? "border-black bg-neutral-900 text-white"
                      : "border-neutral-300 bg-white text-neutral-800 hover:border-black"
                  }`}
                >
                  <Truck className="w-4 h-4 shrink-0" />
                  <div>
                    <p className="text-xs font-bold leading-tight">Delivery</p>
                    <p
                      className={`text-[11px] ${
                        fulfillmentMode === "delivery"
                          ? "text-neutral-300"
                          : "text-neutral-500"
                      }`}
                    >
                      Distance &amp; weight based
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFulfillmentMode("pickup")}
                  className={`p-3 border text-left transition cursor-pointer flex items-center gap-2.5 ${
                    fulfillmentMode === "pickup"
                      ? "border-black bg-neutral-900 text-white"
                      : "border-neutral-300 bg-white text-neutral-800 hover:border-black"
                  }`}
                >
                  <Store className="w-4 h-4 shrink-0" />
                  <div>
                    <p className="text-xs font-bold leading-tight">
                      Click &amp; Collect
                    </p>
                    <p
                      className={`text-[11px] ${
                        fulfillmentMode === "pickup"
                          ? "text-neutral-300"
                          : "text-neutral-500"
                      }`}
                    >
                      FREE store pickup
                    </p>
                  </div>
                </button>
              </div>

              {/* Delivery Options */}
              {fulfillmentMode === "delivery" ? (
                <div className="space-y-4 p-4 bg-neutral-50 border border-neutral-200">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Delivery Address *
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street address, suburb, Midrand"
                        className="w-full pl-9 pr-3 py-2 bg-white border border-neutral-300 text-sm focus:border-black focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Distance Zone
                      </label>
                      <select
                        value={distanceBand}
                        onChange={(e) =>
                          setDistanceBand(e.target.value as DistanceBand)
                        }
                        className="w-full px-3 py-2 bg-white border border-neutral-300 text-sm focus:border-black focus:outline-none"
                      >
                        {DISTANCE_BANDS.map((band) => (
                          <option key={band.id} value={band.id}>
                            {band.label} —{" "}
                            {band.baseFee === null
                              ? "Request a Quote"
                              : `R ${band.baseFee}`}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-neutral-700 mb-1">
                        Estimated Weight (kg)
                      </label>
                      <div className="relative">
                        <Scale className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
                        <input
                          type="number"
                          min={0}
                          step="0.5"
                          value={
                            items.some(
                              (i) =>
                                typeof i.weightKg === "number" &&
                                i.weightKg > 0,
                            )
                              ? estimatedWeightKg.toFixed(1)
                              : manualWeightKg
                          }
                          disabled={items.some(
                            (i) =>
                              typeof i.weightKg === "number" && i.weightKg > 0,
                          )}
                          onChange={(e) => setManualWeightKg(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 bg-white border border-neutral-300 text-sm disabled:bg-neutral-100 focus:border-black focus:outline-none tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {distanceBand === "0-10" && (
                    <p className="text-[11px] text-neutral-700 bg-white border border-neutral-200 px-3 py-2">
                      0–10 km promo active: &lt;R500 = R89, R500–999.99 = R59,
                      R1,000–1,499.99 = R29, R1,500+ = FREE (plus weight
                      surcharge).
                    </p>
                  )}

                  {deliveryQuote.requiresQuote && (
                    <div className="flex items-start gap-2 text-xs text-amber-900 bg-amber-50 border border-amber-300 p-3">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        <strong>Request a Quote:</strong> {deliveryQuote.reason}{" "}
                        exceeds standard online tiers. Use{" "}
                        <strong>Request Quote</strong> below to create an Odoo
                        quotation without payment.
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                /* Pickup Store Selector */
                <div className="space-y-2.5 p-4 bg-neutral-50 border border-neutral-200">
                  <p className="text-xs font-semibold text-neutral-800">
                    Select Click &amp; Collect Store (FREE)
                  </p>
                  {PICKUP_STORES.map((store) => {
                    const active = store.id === pickupStoreId;
                    const belowMin = subtotal < store.minOrder;
                    return (
                      <label
                        key={store.id}
                        className={`block p-3 border cursor-pointer transition ${
                          active
                            ? "border-black bg-white"
                            : "border-neutral-200 bg-white/70 hover:border-neutral-400"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="radio"
                            name="pickupStore"
                            checked={active}
                            onChange={() => setPickupStoreId(store.id)}
                            className="mt-1 accent-black"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-neutral-900">
                                {store.name}
                              </span>
                              <span className="text-[11px] font-semibold text-neutral-600 shrink-0">
                                {store.minOrder === 0
                                  ? "No min. order"
                                  : `Min. R ${store.minOrder}`}
                              </span>
                            </div>
                            <p className="text-[11px] text-neutral-500 mt-0.5">
                              {store.address}
                            </p>
                            {active && belowMin && (
                              <p className="text-[11px] text-red-700 font-medium mt-1">
                                Add R {(store.minOrder - subtotal).toFixed(2)}{" "}
                                more to meet this store&apos;s minimum order.
                              </p>
                            )}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Full Name *
                </label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. John Doe"
                  className="w-full px-3 py-2 border border-neutral-300 text-sm focus:border-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Phone / WhatsApp *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
                    <input
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+27 82 000 0000"
                      className="w-full pl-9 pr-3 py-2 border border-neutral-300 text-sm focus:border-black focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Email *
                  </label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3 py-2 border border-neutral-300 text-sm focus:border-black focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Order Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Gate code, preferred pickup/delivery window..."
                  className="w-full px-3 py-2 border border-neutral-300 text-sm focus:border-black focus:outline-none"
                />
              </div>

              <div className="space-y-2.5">
                <button
                  disabled={submitting || quoting || !canProceed}
                  type="submit"
                  className="w-full py-3 bg-neutral-900 hover:bg-black disabled:opacity-50 text-white font-semibold transition cursor-pointer"
                >
                  {submitting
                    ? "Redirecting to iKhokha..."
                    : deliveryQuote.requiresQuote
                      ? "Request a Quote Required"
                      : fulfillmentMode === "pickup" && !pickupMinMet
                        ? `Min. Order R ${selectedStore.minOrder.toFixed(2)} Required`
                        : `Pay R ${grandTotal.toFixed(2)} with iKhokha`}
                </button>

                <button
                  disabled={submitting || quoting}
                  type="button"
                  onClick={handleRequestQuote}
                  className="w-full py-2.5 border border-neutral-900 bg-white hover:bg-neutral-100 disabled:opacity-50 text-neutral-900 font-semibold text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  {quoting
                    ? "Sending Quotation to Odoo..."
                    : "Request Quote (No Payment)"}
                </button>
              </div>
            </form>

            {/* Order Summary with Product Images */}
            <aside className="lg:col-span-5 bg-white border border-neutral-200 p-6 space-y-4 h-fit">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <h2 className="text-base font-bold text-neutral-900">
                  Order Summary ({totalCount})
                </h2>
                <button
                  type="button"
                  onClick={clearBasketAndBack}
                  className="text-xs text-neutral-500 hover:text-red-700 cursor-pointer"
                >
                  Clear
                </button>
              </div>

              <div className="divide-y divide-neutral-100">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex items-center gap-3 text-sm"
                  >
                    <div className="w-12 h-12 bg-neutral-100 border border-neutral-200 shrink-0 overflow-hidden flex items-center justify-center">
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-[11px] font-bold text-neutral-400">
                          {item.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-neutral-900 leading-snug">
                        {item.name}
                      </p>
                      <p className="text-xs text-neutral-500 mt-0.5 tabular-nums">
                        {item.quantity} {item.unit} × R{" "}
                        {Number(item.price).toFixed(2)}
                      </p>
                    </div>

                    <span className="font-bold text-neutral-900 tabular-nums shrink-0">
                      R{" "}
                      {(Number(item.price) * Number(item.quantity)).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-neutral-200 space-y-2 text-sm">
                <div className="flex items-center justify-between text-neutral-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">R {subtotal.toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between text-neutral-600">
                  <span>
                    {fulfillmentMode === "pickup"
                      ? `Click & Collect (${selectedStore.name})`
                      : `Delivery (${distanceBand} km)`}
                  </span>
                  <span className="tabular-nums font-medium text-neutral-900">
                    {fulfillmentMode === "pickup"
                      ? "FREE"
                      : deliveryQuote.requiresQuote
                        ? "Quote"
                        : fulfillmentFee === 0
                          ? "FREE"
                          : `R ${fulfillmentFee.toFixed(2)}`}
                  </span>
                </div>

                <div className="pt-2 border-t border-neutral-200 flex items-center justify-between">
                  <span className="font-semibold text-neutral-700">Total</span>
                  <span className="text-lg font-bold text-black tabular-nums">
                    {deliveryQuote.requiresQuote
                      ? "Quote"
                      : `R ${grandTotal.toFixed(2)}`}
                  </span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
