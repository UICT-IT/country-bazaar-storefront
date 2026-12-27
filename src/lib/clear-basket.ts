export function clearBasketStorage() {
  if (typeof window === "undefined") return;

  const keys = [
    "cart",
    "basket",
    "country_bazaar_cart",
    "pending_order_number",
  ];

  for (const key of keys) {
    try {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    } catch {
      // storage erişim hatalarını yut
    }
  }
}