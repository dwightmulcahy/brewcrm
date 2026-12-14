// Replay only visits, not general collection writes. Account ownership is checked at sync time.
function visit(tx, auth, body) {
  if (!auth || auth.collection().name !== "users") throw new ForbiddenError("CRM users only");
  if (!/^[a-zA-Z0-9]{15}$/.test(String(body.account || "")) ||
      !/^[a-f0-9-]{36}$/.test(String(body.key || "")) ||
      typeof body.summary !== "string" || body.summary.length > 2000 ||
      typeof body.occurred_at !== "string" || !Number.isFinite(Date.parse(body.occurred_at))) throw new BadRequestError("Invalid visit");
  const account = tx.findRecordById("accounts",body.account);
  if (!["administrator","manager"].includes(auth.getString("role")) && account.getString("owner") !== auth.id) throw new ForbiddenError("Account no longer assigned to you");
  const occurred = new Date(body.occurred_at).toISOString();
  if (Date.parse(occurred) > Date.now()+300000) throw new BadRequestError("Visit date is in the future");
  const external = "offline-visit:" + auth.id + ":" + body.key;
  const existing = tx.findRecordsByFilter("touches","external_id = {:key}","",1,0,{key:external});
  if (existing.length) {
    const row = existing[0];
    if (row.getString("account") !== account.id || row.getString("summary") !== body.summary ||
        row.getString("type") !== "visit" || new Date(row.getString("occurred_at").replace(" ","T")).toISOString() !== occurred) throw new BadRequestError("Visit retry conflict");
    return {status:"duplicate",id:row.id};
  }
  const row = new Record(tx.findCollectionByNameOrId("touches"));
  row.set("account",account.id);
  row.set("user",auth.id);
  row.set("type","visit");
  row.set("direction","out");
  row.set("source","manual");
  row.set("summary",body.summary);
  row.set("occurred_at",occurred);
  row.set("external_id",external);
  tx.save(row);
  return {status:"saved",id:row.id};
}

module.exports = { visit };
