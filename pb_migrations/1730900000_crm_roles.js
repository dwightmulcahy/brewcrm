/// <reference path="../pb_data/types.d.ts" />
// Shared sales workspace: existing users without an explicit role are salespeople.
// Destructive actions are restricted to managers and administrators. The configured
// bootstrap administrator is promoted by the bootstrap hook without resetting passwords.
const COLLECTIONS = ["accounts", "contacts", "deals", "touches", "leads"];
const ACTIVE = "@request.auth.id != '' && @request.auth.must_change_password = false";
const MANAGE = ACTIVE + " && (@request.auth.role = 'manager' || @request.auth.role = 'administrator')";
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  users.fields.add(new SelectField({ name: "role", maxSelect: 1, values: ["salesperson", "manager", "administrator"] }));
  app.save(users);
  for (const name of COLLECTIONS) {
    const c = app.findCollectionByNameOrId(name);
    c.deleteRule = MANAGE;
    app.save(c);
  }
}, (app) => {
  for (const name of COLLECTIONS) {
    const c = app.findCollectionByNameOrId(name);
    c.deleteRule = ACTIVE;
    app.save(c);
  }
  const users = app.findCollectionByNameOrId("users");
  users.fields.removeByName("role");
  app.save(users);
});
