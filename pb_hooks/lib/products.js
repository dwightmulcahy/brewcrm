// Parse decimal input without binary floating point rounding.
function minor(value) {
  const m = /^(\d{1,10})(?:\.(\d{1,3}))?$/.exec(String(value));
  if (!m) throw new BadRequestError("Invalid price");
  const frac = (m[2] || "") + "000";
  return Number(m[1]) * 100 + Number(frac.slice(0, 2)) + Number(frac[2] >= "5");
}

function saveProduct(auth, body) {
  if (!["administrator", "manager"].includes(auth.getString("role"))) throw new ForbiddenError("Manager required");
  const row = body.id ? $app.findRecordById("products", body.id) : new Record($app.findCollectionByNameOrId("products"));
  if (!["draft", "can", "sixtel"].includes(body.pack) ||
      !["brewed", "resold"].includes(body.origin_kind) || typeof body.active !== "boolean" ||
      typeof body.name !== "string" || !body.name.trim()) throw new BadRequestError("Invalid product");
  for (const key of ["name", "pack", "origin_kind", "item_key", "variant_key"]) row.set(key, String(body[key] || "").trim());
  row.set("active", body.active);
  for (const currency of ["crc","usd"]) row.set(currency + "_minor", minor(body[currency]));
  $app.save(row);
  return { id: row.id };
}

function event(body) {
  const product = $app.findRecordById("products", body.product);
  if (!product.getBool("active") || !["CRC","USD"].includes(body.currency) ||
      !["quote","tap_on","tap_off"].includes(body.kind) ||
      !Number.isSafeInteger(body.quantity) || body.quantity < 1 ||
      (body.kind !== "quote" && product.getString("pack") === "can")) throw new BadRequestError("Invalid product event");
  const price = product.getFloat(body.currency.toLowerCase() + "_minor");
  const total = price * body.quantity;
  if (!Number.isSafeInteger(total)) throw new BadRequestError("Amount out of range");
  const row = new Record($app.findCollectionByNameOrId("product_events"));
  for (const key of ["account", "currency", "kind", "quantity"]) row.set(key, body[key]);
  row.set("product", product.id);
  row.set("product_name", product.getString("name"));
  row.set("pack", product.getString("pack"));
  row.set("unit_minor", price);
  row.set("total_minor", total);
  $app.save(row);
  return { id: row.id, total_minor: total };
}

module.exports = { saveProduct, event };
