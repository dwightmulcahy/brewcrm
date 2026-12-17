const sizes = {can12:354.88235475,can16:473.176473,sixtel:19557.960884,half:58673.882652};
function save(auth,body) {
  const {variant,effective,pack,product,id,updated} = body;
  const date = new Date(effective);
  if (typeof variant!=="string" || !variant.trim() || variant!==variant.trim() ||
      !Number.isFinite(date.getTime()) || date.toISOString().slice(0,10)!==effective ||
      !["draft","can12","can16","sixtel","half","custom","excluded","nonbeer"].includes(pack))
    throw new BadRequestError("Check variant, effective date and packaging");
  const skip = pack==="excluded" || pack==="nonbeer";
  const ml = skip ? 0 : sizes[pack] || Number(body.milliliters);
  if (!skip && (!Number.isFinite(ml) || ml<=0 || ml>1000000)) throw new BadRequestError("Invalid serving size");
  let result;
  $app.runInTransaction(tx=>{
    const row = id ? tx.findRecordById("variant_history",id) : new Record(tx.findCollectionByNameOrId("variant_history"));
    if (id && (row.getString("variant")!==variant || row.getString("effective")!==effective || row.getString("updated")!==updated))
      throw new BadRequestError("Refresh mapping history before editing");
    const source = skip ? null : tx.findRecordById("products",product);
    row.set("variant",variant);
    row.set("effective",effective);
    row.set("pack",pack);
    row.set("milliliters",ml);
    row.set("actor",auth.id);
    row.set("product",source ? source.id : "");
    row.set("product_name",source ? source.getString("name") : "");
    row.set("origin_kind",source ? source.getString("origin_kind") : "");
    tx.save(row);
    result={id:row.id};
  });
  return result;
}
module.exports={save};
