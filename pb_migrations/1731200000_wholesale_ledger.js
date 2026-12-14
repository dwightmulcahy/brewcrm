migrate(app => {
  app.save(new Collection({
    name: "wholesale_ledger", type: "base",
    fields: [
      { name: "event_key", type: "text", required: true, max: 80 },
      { name: "quote", type: "text", required: true, max: 80 },
      { name: "payload", type: "text", required: true, max: 4000 },
      { name: "actor", type: "text", required: true, max: 80 },
      { name: "sequence", type: "number", required: true },
      { name: "created", type: "autodate", onCreate: true },
    ],
    indexes: ["CREATE UNIQUE INDEX idx_wholesale_event_key ON wholesale_ledger (event_key)", "CREATE UNIQUE INDEX idx_wholesale_sequence ON wholesale_ledger (sequence)", "CREATE INDEX idx_wholesale_quote ON wholesale_ledger (quote)"],
  }));
}, app => {
  // Do not silently delete the ledger on rollback.
  const ledger = app.findCollectionByNameOrId("wholesale_ledger");
  if (app.countRecords("wholesale_ledger") > 0) throw new Error("Export and preserve the wholesale ledger before rollback.");
  app.delete(ledger);
});
