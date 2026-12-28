import fs from "node:fs/promises";
import path from "node:path";

const ODOO_URL = process.env.ODOO_URL?.trim();
const ODOO_DB = process.env.ODOO_DB?.trim();
const ODOO_USERNAME = process.env.ODOO_USERNAME?.trim();
const ODOO_API_KEY = process.env.ODOO_API_KEY?.trim();
const ODOO_COMPANY_ID = Number(process.env.ODOO_COMPANY_ID || 4);

const OUT_JSON = path.join(process.cwd(), "public/data/products.json");
const IMG_DIR = path.join(process.cwd(), "public/products");

let rpcCounter = 1;

async function odooRpc(service, method, args) {
  rpcCounter = (rpcCounter + 1) % 1000000;
  const res = await fetch(`${ODOO_URL}/jsonrpc`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "call",
      params: { service, method, args },
      id: rpcCounter,
    }),
  });
  if (!res.ok) throw new Error(`Odoo HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) {
    throw new Error(
      data.error.data?.message || data.error.message || "Odoo RPC error",
    );
  }
  return data.result;
}

async function fileExists(filePath) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function run() {
  if (!ODOO_URL || !ODOO_DB || !ODOO_USERNAME || !ODOO_API_KEY) {
    throw new Error(
      "Missing ODOO_URL, ODOO_DB, ODOO_USERNAME, or ODOO_API_KEY",
    );
  }

  await fs.mkdir(path.dirname(OUT_JSON), { recursive: true });
  await fs.mkdir(IMG_DIR, { recursive: true });

  const uid = await odooRpc("common", "authenticate", [
    ODOO_DB,
    ODOO_USERNAME,
    ODOO_API_KEY,
    {},
  ]);
  if (!uid) throw new Error("Odoo auth failed");

  const domain = [
    ["sale_ok", "=", true],
    ["active", "=", true],
    ["is_published", "=", true],
  ];
  if (ODOO_COMPANY_ID > 0) {
    domain.push(["company_id", "in", [false, ODOO_COMPANY_ID]]);
  }

  const ctx =
    ODOO_COMPANY_ID > 0
      ? { allowed_company_ids: [ODOO_COMPANY_ID], company: ODOO_COMPANY_ID }
      : {};

  const [records, allPublicCategories] = await Promise.all([
    odooRpc("object", "execute_kw", [
      ODOO_DB,
      uid,
      ODOO_API_KEY,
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
          "barcode",
          "image_512",
        ],
        order: "website_sequence asc, id asc",
        limit: 2000,
        context: ctx,
      },
    ]),
    odooRpc("object", "execute_kw", [
      ODOO_DB,
      uid,
      ODOO_API_KEY,
      "product.public.category",
      "search_read",
      [[]],
      { fields: ["id", "name"], limit: 1500, context: ctx },
    ]),
  ]);

  const catMap = new Map();
  for (const c of allPublicCategories || []) {
    catMap.set(Number(c.id), String(c.name));
  }

  const products = [];
  let savedImages = 0;

  for (const item of records || []) {
    const id = Number(item.id);
    const qty = Number(item.qty_available ?? 0);
    const publicIds = Array.isArray(item.public_categ_ids)
      ? item.public_categ_ids.map(Number)
      : [];
    const firstPublic =
      publicIds.length > 0 ? catMap.get(publicIds[0]) : undefined;
    const fallbackCateg = Array.isArray(item.categ_id)
      ? String(item.categ_id[1]).split("/").pop()?.trim() || "General"
      : "General";

    let imageUrl = null;
    const fileName = `${id}.jpg`;
    const filePath = path.join(IMG_DIR, fileName);

    if (item.image_512) {
      await fs.writeFile(filePath, Buffer.from(item.image_512, "base64"));
      imageUrl = `/products/${fileName}`;
      savedImages += 1;
    } else if (await fileExists(filePath)) {
      imageUrl = `/products/${fileName}`;
    }

    products.push({
      id,
      name: String(item.name),
      price: Number(item.list_price || 0),
      category: firstPublic || fallbackCateg,
      categoryIds: publicIds,
      unit: Array.isArray(item.uom_id) ? String(item.uom_id[1]) : "Unit",
      qtyAvailable: qty,
      inStock: qty > 0,
      imageUrl,
      barcode: item.barcode || undefined,
      websiteSequence: Number(item.website_sequence ?? 0),
    });
  }

  const categories = (allPublicCategories || [])
    .map((c) => ({
      id: Number(c.id),
      name: String(c.name),
      productCount: products.filter((p) => p.categoryIds.includes(Number(c.id)))
        .length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  await fs.writeFile(
    OUT_JSON,
    JSON.stringify(
      {
        syncedAt: new Date().toISOString(),
        totalCount: products.length,
        products,
        categories,
      },
      null,
      2,
    ),
    "utf8",
  );

  console.log(
    `Done: ${products.length} products, ${categories.length} categories, ${savedImages} images saved.`,
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
