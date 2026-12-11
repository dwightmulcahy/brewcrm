migrate(app => {
  const read = "@request.auth.id != '' && @request.auth.must_change_password = false";
  const text = (name, max = 200) => ({ name, type: "text", max });
  const products = new Collection({
    name: "products", type: "base", listRule: read, viewRule: read,
    fields: [text("name"), text("item_key"), text("variant_key"), text("pack"), text("origin_kind"),
      { name: "active", type: "bool" }, { name: "crc_minor", type: "number" }, { name: "usd_minor", type: "number" }],
    indexes: ["CREATE UNIQUE INDEX idx_variant ON products (variant_key) WHERE variant_key != ''"],
  });
  app.save(products);
  app.save(new Collection({
    name: "product_events", type: "base", listRule: read, viewRule: read,
    fields: [text("kind"), text("product"), text("product_name"), text("pack"), text("currency"),
      { name: "account", type: "relation", collectionId: app.findCollectionByNameOrId("accounts").id, maxSelect: 1, required: true, cascadeDelete: true },
      { name: "quantity", type: "number" }, { name: "unit_minor", type: "number" },
      { name: "total_minor", type: "number" }, { name: "created", type: "autodate", onCreate: true }],
  }));
  const deals = app.findCollectionByNameOrId("deals");
  const touches = app.findCollectionByNameOrId("touches");
  deals.fields.add(new SelectField({ name: "currency", maxSelect: 1, values: ["CRC", "USD"] }));
  app.save(deals);
  touches.fields.add(new TextField({ name: "pos_lines", max: 1048576 }));
  app.save(touches);
}, app => {
  const deals = app.findCollectionByNameOrId("deals");
  const touches = app.findCollectionByNameOrId("touches");
  deals.fields.removeByName("currency");
  app.save(deals);
  touches.fields.removeByName("pos_lines");
  app.save(touches);
  for (const name of ["product_events", "products"]) app.delete(app.findCollectionByNameOrId(name));
});
