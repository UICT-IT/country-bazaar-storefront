"use client";

import { useEffect } from "react";
import { clearBasketStorage } from "@/lib/clear-basket";

export function OrderSuccessCleaner({ isPaid }: { isPaid: boolean }) {
  useEffect(() => {
    if (!isPaid) return;
    clearBasketStorage();
  }, [isPaid]);

  return null;
}