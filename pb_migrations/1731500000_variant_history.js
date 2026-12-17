migrate(app=>{
  const read="@request.auth.id != '' && @request.auth.must_change_password = false";
  app.save(new Collection({
    name:"variant_history",type:"base",listRule:read,viewRule:read,
    fields:[
      ...["variant","effective","product","product_name","origin_kind","pack","actor"].map(name=>({name,type:"text",max:200})),
      {name:"milliliters",type:"number"},
      {name:"updated",type:"autodate",onCreate:true,onUpdate:true}
    ],
    indexes:["CREATE UNIQUE INDEX idx_variant_history ON variant_history (variant,effective)"]
  }));
},app=>{
  if (app.countRecords("variant_history")) throw new Error("Export variant history before rollback");
  app.delete(app.findCollectionByNameOrId("variant_history"));
});
