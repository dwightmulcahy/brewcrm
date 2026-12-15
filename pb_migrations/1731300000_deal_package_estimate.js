migrate(app => {
  const deals=app.findCollectionByNameOrId("deals");
  deals.fields.add(new TextField({name:"package_estimate",max:2000}));
  app.save(deals);
}, app => {
  const deals=app.findCollectionByNameOrId("deals");
  // Retain the derived legacy liters and value fields if reverting.
  deals.fields.removeByName("package_estimate");
  app.save(deals);
});
