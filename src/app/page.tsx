import React, { Suspense } from "react";
import { getCachedProducts } from "@/lib/products-json";
import MarketStorefront from "@/components/MarketStorefront";

async function StorefrontLoader() {
  const { products, source, errorMessage } = await getCachedProducts();
  return (
    <MarketStorefront
      initialProducts={products}
      dataSource={source}
      dataWarning={errorMessage}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-6">
          <div className="text-center space-y-2">
            <div className="w-8 h-8 border-4 border-neutral-900 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-semibold text-black">
              Loading Country Bazaar catalogue...
            </p>
          </div>
        </div>
      }
    >
      <StorefrontLoader />
    </Suspense>
  );
}