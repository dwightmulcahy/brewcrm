migrate(app => {
  const deals = app.findCollectionByNameOrId("deals");
  deals.fields.add(new TextField({ name: "stage_history", max: 1048576 }));
  app.save(deals);
}, app => {
  const deals = app.findCollectionByNameOrId("deals");
  deals.fields.removeByName("stage_history");
  app.save(deals);
});
