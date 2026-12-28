export function categoryToSlug(category: string): string {
  return category
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function resolveCategoryFromSlug(
  slug: string,
  categories: string[],
): string | null {
  if (!slug || slug === "all") return "All";
  const found = categories.find((cat) => categoryToSlug(cat) === slug);
  return found ?? null;
}
