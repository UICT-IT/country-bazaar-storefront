import { connection } from "next/server";

export interface OdooProduct {
  id: number;
  name: string;
  price: number;
  category: string;
  categoryIds: number[];
  unit: string;
  inStock: boolean;
  qtyAvailable: number;
  imageUrl: string | null;
  barcode?: string;
  websiteSequence: number;
}

export interface OdooCategory {
  id: number;
  name: string;
  productCount: number;
}

let rpcCounter = 1;

async function odooRpc(
  url: string,
  service: string,
  method: string,
  args: unknown[],
) {
  rpcCounter = (rpcCounter + 1) % 1000000;

  const response = await fetch(`${url}/jsonrpc`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "call",
      params: { service, method, args },
      id: rpcCounter,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Odoo HTTP error: ${response.status}`);
  }

  const data = await response.json();
  if (data.error) {
    throw new Error(
      data.error.data?.message || data.error.message || "Odoo RPC Error",
    );
  }
  return data.result;
}

export async function getOdooProducts(): Promise<{
  products: OdooProduct[];
  categories: OdooCategory[];
  source: "odoo" | "fallback";
  errorMessage?: string;
}> {
  await connection();

  const url = process.env.ODOO_URL?.trim();
  const db = process.env.ODOO_DB?.trim();
  const username = process.env.ODOO_USERNAME?.trim();
  const apiKey = process.env.ODOO_API_KEY?.trim();
  const companyId = Number(process.env.ODOO_COMPANY_ID || 4);

  if (!url || !db || !username || !apiKey) {
    const products = getMockProducts();
    return {
      products,
      categories: buildCategoriesFromProducts(products),
      source: "fallback",
      errorMessage:
        "Odoo environment variables are incomplete; showing sample market catalogue.",
    };
  }

  try {
    const uid = await odooRpc(url, "common", "authenticate", [
      db,
      username,
      apiKey,
      {},
    ]);
    if (!uid) {
      throw new Error(
        "Odoo authentication failed. Check ODOO_USERNAME, ODOO_API_KEY, and ODOO_DB.",
      );
    }

    const domain: unknown[] = [
      ["sale_ok", "=", true],
      ["active", "=", true],
      ["is_published", "=", true], // Websitede yayınlanmış ürünler
    ];

    if (companyId > 0) {
      domain.push(["company_id", "in", [false, companyId]]);
    }

    const records = await odooRpc(url, "object", "execute_kw", [
      db,
      uid,
      apiKey,
      "product.template",
      "search_read",
      [domain],
      {
        fields: [
          "id",
          "name",
          "list_price",
          "categ_id",
          "public_categ_ids",
          "website_sequence",
          "uom_id",
          "qty_available",
          "image_256",
          "barcode",
        ],
        order: "website_sequence asc, id asc",
        limit: 300,
        context:
          companyId > 0
            ? { allowed_company_ids: [companyId], company: companyId }
            : {},
      },
    ]);

    // E-ticaret kategori adlarını tek seferde çek
    const allPublicCategIds = Array.from(
      new Set(
        (records || []).flatMap((item: any) =>
          Array.isArray(item.public_categ_ids) ? item.public_categ_ids : [],
        ),
      ),
    );

    const publicCategoryMap = new Map<number, string>();
    if (allPublicCategIds.length > 0) {
      const publicCategories = await odooRpc(url, "object", "execute_kw", [
        db,
        uid,
        apiKey,
        "product.public.category",
        "read",
        [allPublicCategIds, ["id", "name"]],
      ]);

      for (const cat of publicCategories || []) {
        publicCategoryMap.set(cat.id, cat.name);
      }
    }

    const mapped: OdooProduct[] = (records || []).map((item: any) => {
      const qty = Number(item.qty_available ?? 0);
      const publicIds: number[] = Array.isArray(item.public_categ_ids)
        ? item.public_categ_ids
        : [];

      const firstPublicName =
        publicIds.length > 0 ? publicCategoryMap.get(publicIds[0]) : undefined;

      const fallbackCategName = Array.isArray(item.categ_id)
        ? String(item.categ_id[1]).split("/").pop()?.trim() || "General"
        : "General";

      return {
        id: item.id,
        name: item.name,
        price: Number(item.list_price || 0),
        category: firstPublicName || fallbackCategName,
        categoryIds: publicIds,
        unit: Array.isArray(item.uom_id) ? item.uom_id[1] : "Unit",
        qtyAvailable: qty,
        inStock: qty > 0,
        imageUrl: item.image_256
          ? `data:image/png;base64,${item.image_256}`
          : null,
        barcode: item.barcode || undefined,
        websiteSequence: Number(item.website_sequence ?? 0),
      };
    });

    return {
      products: mapped,
      categories: buildCategoriesFromProducts(mapped, publicCategoryMap),
      source: "odoo",
    };
  } catch (error: any) {
    console.error("Odoo fetch error:", error);
    const products = getMockProducts();
    return {
      products,
      categories: buildCategoriesFromProducts(products),
      source: "fallback",
      errorMessage: error?.message || "Could not reach Odoo catalog.",
    };
  }
}

function buildCategoriesFromProducts(
  products: OdooProduct[],
  publicCategoryMap?: Map<number, string>,
): OdooCategory[] {
  const counts = new Map<string, { id: number; name: string; count: number }>();

  for (const product of products) {
    if (product.categoryIds.length > 0 && publicCategoryMap) {
      for (const catId of product.categoryIds) {
        const name = publicCategoryMap.get(catId);
        if (!name) continue;
        const key = `pub:${catId}`;
        const existing = counts.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          counts.set(key, { id: catId, name, count: 1 });
        }
      }
    } else {
      const key = `name:${product.category}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, {
          id: counts.size + 1,
          name: product.category,
          count: 1,
        });
      }
    }
  }

  return Array.from(counts.values())
    .filter((c) => c.count > 0) // Sadece ürünü olan kategoriler
    .map(({ id, name, count }) => ({ id, name, productCount: count }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function getMockProducts(): OdooProduct[] {
  return [
    {
      id: 1,
      name: "Farm Fresh Free-Range Eggs (18 Pack)",
      price: 64.99,
      category: "Dairy & Eggs",
      categoryIds: [1],
      unit: "Pack",
      qtyAvailable: 45,
      inStock: true,
      imageUrl: null,
      websiteSequence: 10,
    },
    {
      id: 2,
      name: "Organic Hass Avocados (4 Pack)",
      price: 49.99,
      category: "Fresh Produce",
      categoryIds: [2],
      unit: "Pack",
      qtyAvailable: 30,
      inStock: true,
      imageUrl: null,
      websiteSequence: 20,
    },
    {
      id: 3,
      name: "Artisanal Sourdough Loaf",
      price: 38.5,
      category: "Bakery",
      categoryIds: [3],
      unit: "Loaf",
      qtyAvailable: 20,
      inStock: true,
      imageUrl: null,
      websiteSequence: 30,
    },
    {
      id: 4,
      name: "Karoo Lamb Chops (500g)",
      price: 119.0,
      category: "Butchery",
      categoryIds: [4],
      unit: "500g",
      qtyAvailable: 18,
      inStock: true,
      imageUrl: null,
      websiteSequence: 40,
    },
    {
      id: 5,
      name: "Raw Fynbos Honey (500g)",
      price: 89.0,
      category: "Pantry",
      categoryIds: [5],
      unit: "Jar",
      qtyAvailable: 25,
      inStock: true,
      imageUrl: null,
      websiteSequence: 50,
    },
    {
      id: 6,
      name: "Full Cream Farm Milk (2L)",
      price: 34.99,
      category: "Dairy & Eggs",
      categoryIds: [1],
      unit: "2L",
      qtyAvailable: 60,
      inStock: true,
      imageUrl: null,
      websiteSequence: 60,
    },
    {
      id: 7,
      name: "Beef Biltong Sliced (250g)",
      price: 95.0,
      category: "Butchery",
      categoryIds: [4],
      unit: "250g",
      qtyAvailable: 15,
      inStock: true,
      imageUrl: null,
      websiteSequence: 70,
    },
    {
      id: 8,
      name: "Sweet Pink Lady Apples (1.5kg)",
      price: 39.99,
      category: "Fresh Produce",
      categoryIds: [2],
      unit: "Bag",
      qtyAvailable: 40,
      inStock: true,
      imageUrl: null,
      websiteSequence: 80,
    },
  ];
}
