migrate(app=>{
  const touches=app.findCollectionByNameOrId("touches");
  touches.indexes=[...touches.indexes,"CREATE INDEX idx_touch_sales_date ON touches (source,type,occurred_at DESC,id)"];
  app.save(touches);
},app=>{
  const touches=app.findCollectionByNameOrId("touches");
  touches.indexes=touches.indexes.filter(i=>!i.includes("idx_touch_sales_date"));
  app.save(touches);
});
