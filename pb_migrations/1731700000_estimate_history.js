migrate(app=>{
  const deals=app.findCollectionByNameOrId("deals");
  deals.fields.add(new TextField({name:"estimate_history",max:1048576}));
  app.save(deals);
},app=>{
  if (app.countRecords("deals","estimate_history != ''")) throw new Error("Preserve estimate history before rollback");
  const deals=app.findCollectionByNameOrId("deals");
  deals.fields.removeByName("estimate_history");
  app.save(deals);
});
