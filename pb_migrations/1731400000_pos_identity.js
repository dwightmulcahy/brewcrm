migrate(app => {
  const accounts = app.findCollectionByNameOrId("accounts");
  for (const name of ["pos_pending", "pos_code"]) accounts.fields.add(new TextField({name,max:100}));
  app.save(accounts);
  // Keep every claimant and receipt intact. No arbitrary winner during upgrade.
  app.db().newQuery(`UPDATE accounts SET pos_pending=pos_customer_id, pos_customer_id='', pos_backfilled=0
    WHERE pos_customer_id IN (SELECT pos_customer_id FROM accounts WHERE pos_customer_id!=''
    GROUP BY pos_customer_id HAVING count(*)>1)`).execute();
  accounts.indexes = [...accounts.indexes, "CREATE UNIQUE INDEX idx_pos_identity ON accounts (pos_customer_id) WHERE pos_customer_id != ''"];
  app.save(accounts);
}, app => {
  const accounts = app.findCollectionByNameOrId("accounts");
  accounts.indexes = accounts.indexes.filter(i => !i.includes("idx_pos_identity"));
  app.save(accounts);
  app.db().newQuery("UPDATE accounts SET pos_customer_id=pos_pending WHERE pos_pending!=''").execute();
  for (const name of ["pos_pending","pos_code"]) accounts.fields.removeByName(name);
  app.save(accounts);
});
