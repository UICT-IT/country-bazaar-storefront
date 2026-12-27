import { Suspense } from "react";
import Link from "next/link";
import { OrderSuccessCleaner } from "@/components/order-success-cleaner"; // yolunu kendine göre ayarla

interface SuccessPageProps {
  searchParams: Promise<{ order?: string }>;
}

async function OrderReference({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;

  if (!order) return null;

  return (
    <div className="mt-6 rounded-lg bg-neutral-50 px-4 py-3 text-sm text-neutral-800">
      Order Reference:{" "}
      <span className="font-mono font-semibold">{order}</span>
    </div>
  );
}

export default function CheckoutSuccessPage({
  searchParams,
}: SuccessPageProps) {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center">
      {/* Sayfa açıldığı anda tarayıcıdaki sepeti sıfırlar */}
      <OrderSuccessCleaner isPaid={true} />

      <div className="w-full rounded-2xl border border-neutral-300 bg-white p-8 shadow-sm">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-neutral-100 text-2xl font-bold text-neutral-800">
          ✓
        </div>
        <h1 className="text-2xl font-bold text-neutral-900">
          Payment Successful
        </h1>
        <p className="mt-2 text-sm text-neutral-600">
          Thank you for shopping at Country Bazaar. Your payment has been
          received and your order is being processed.
        </p>

        <Suspense fallback={null}>
          <OrderReference searchParams={searchParams} />
        </Suspense>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="rounded-lg bg-black px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-900"
          >
            Continue Shopping
          </Link>
        </div>
      </div>
    </main>
  );
}