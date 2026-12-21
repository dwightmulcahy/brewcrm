/// <reference path="../pb_data/types.d.ts" />
// BrewCRM routes, hooks and scheduled jobs.

// ---------------------------------------------------------------- bootstrap from .env
// 1. App settings: APP_URL (reset links), SMTP_* (reset emails), rate limits.
// 2. CRM user mirroring PB_ADMIN_EMAIL/PASSWORD. The entrypoint creates the matching
//    PocketBase superuser for /_/. The CRM password is only (re)applied when the .env value
//    changes, so the user can change it in BrewCRM without a restart undoing that.
onBootstrap((e) => {
  e.next(); // DB and system collections are ready after this.
  require(`${__hooks}/lib/secret-files.js`).provisionFileSuperuser($app);
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.markStarted();
  try { crm.applyEnvSettings($app); } catch (err) { crm.log("ERROR", "could not apply settings from .env", err); }
  // Explicit security configuration must fail startup rather than run unrestricted.
  require(`${__hooks}/lib/admin-security.js`).configureAdminSecurity($app);

  const { credential } = require(`${__hooks}/lib/secret-files.js`);
  const separateEmail = credential("CRM_ADMIN_EMAIL");
  const separatePassword = credential("CRM_ADMIN_PASSWORD");
  if (!!separateEmail !== !!separatePassword) {
    crm.log("ERROR", "Set both CRM_ADMIN_EMAIL and CRM_ADMIN_PASSWORD; refusing mixed credentials.");
    return;
  }
  const email = (separateEmail || credential("PB_ADMIN_EMAIL")).replace(/\r/g, "").trim().toLowerCase();
  const password = (separatePassword || credential("PB_ADMIN_PASSWORD")).replace(/\r/g, "");
  if (!email || !password) return;
  let users;
  try { users = $app.findCollectionByNameOrId("users"); } catch (_) { return; } // first-ever migrate run
  try {
    const fingerprint = $security.sha256(email + "\n" + password);
    let user = null;
    try { user = $app.findAuthRecordByEmail("users", email); } catch (_) {}
    if (user && crm.kvGet("bootstrap:admin_fingerprint", "") === fingerprint) {
      if (user.getString("role") !== "administrator") {
        user.set("role", "administrator");
        $app.save(user);
      }
      return; // unchanged credentials; upgrade the configured administrator role once
    }
    const problems = crm.passwordProblems(password, email);
    if (problems.length) {
      crm.log("ERROR", "PB_ADMIN_PASSWORD is too weak for the CRM sign-in: " + problems.map((p) => (p === "EMAIL" ? "contains the email name" : "needs " + p)).join(", "));
      return;
    }
    if (!user) {
      user = new Record(users);
      user.setEmail(email);
      user.set("name", "Admin");
    }
    user.setPassword(password);
    user.setVerified(true);
    user.set("role", "administrator");
    user.set("must_change_password", false); // .env is the source of truth for this account
    $app.save(user);
    crm.kvSet("bootstrap:admin_fingerprint", fingerprint);
  } catch (err) {
    crm.log("ERROR", "could not create CRM user from PB_ADMIN_EMAIL", err);
  }
});

// ---------------------------------------------------------------- users: password policy
// New users (only superusers can create them) start with must_change_password = true unless
// the admin unticks it. A superuser setting someone's password makes it temporary again;
// a user changing their own password (old password required by PocketBase) clears the flag,
// and users can't clear it any other way.
onRecordCreateRequest((e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  const body = e.requestInfo().body || {};
  crm.assertPassword(body.password, body.email || e.record.email());
  if (!Object.prototype.hasOwnProperty.call(body, "must_change_password")) {
    e.record.set("must_change_password", true);
  }
  e.next();
}, "users");

onRecordUpdateRequest((e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  const body = e.requestInfo().body || {};
  const changingPassword = typeof body.password === "string" && body.password !== "";
  const superuser = e.hasSuperuserAuth();
  if (!superuser) e.record.set("role", e.record.original().getString("role"));
  if (changingPassword) {
    crm.assertPassword(body.password, e.record.email());
    if (!superuser && body.password === body.oldPassword) {
      throw new BadRequestError("Choose a password different from the current one.");
    }
    if (superuser) {
      if (!Object.prototype.hasOwnProperty.call(body, "must_change_password")) e.record.set("must_change_password", true);
    } else {
      e.record.set("must_change_password", false);
    }
  } else if (!superuser) {
    e.record.set("must_change_password", e.record.original().getBool("must_change_password"));
  }
  e.next();
}, "users");

onRecordConfirmPasswordResetRequest((e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  const body = e.requestInfo().body || {};
  crm.assertPassword(body.password, e.record.email());
  e.record.set("must_change_password", false); // they chose it themselves via the emailed link
  e.next();
}, "users");

// Public (no auth): what the sign-in page needs to know
routerAdd("GET", "/api/crm/public-config", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  return e.json(200, { password_reset: crm.mailConfigured(), password_min: crm.PASSWORD_MIN, password_long: crm.PASSWORD_LONG });
});

// ---------------------------------------------------------------- JSON access log (stdout, for logwatch)
// One JSON object per request; set ACCESS_LOG=0 to disable. Behind hotpot, the real client IP
// comes from X-Real-IP once Settings > Application > Trusted proxy lists that header.
routerUse((e) => {
  if ($os.getenv("ACCESS_LOG") === "0") return e.next();
  const started = Date.now();
  let status = 0, failure = null;
  try {
    e.next();
  } catch (err) {
    failure = err;
    // thrown Go ApiErrors are wrapped: the HTTP status lives on err.value
    status = (err && err.value && err.value.status) || (err && err.status) || 500;
  }
  try {
    if (!status) status = e.status() || 200;
    const path = e.request.url.path;
    const line = {
      timestamp: new Date().toISOString(),
      level: status >= 500 ? "ERROR" : status >= 400 ? "WARNING" : "INFO",
      method: e.request.method,
      path: path,
      status_code: status,
      duration_ms: Date.now() - started,
      client: e.realIP(),
      user_agent: e.request.header.get("User-Agent") || "",
      api_key: null,
    };
    require(`${__hooks}/lib/crm.js`).writeJsonLine(line);
  } catch (_) {}
  if (failure) throw failure;
});

routerUse((e) => {
  require(`${__hooks}/lib/admin-security.js`).protectRequest(e);
});

// ---------------------------------------------------------------- health (container/CI probe)
routerAdd("GET", "/health", (e) => {
  $app.countRecords("kv"); // touches the DB so a broken data dir fails the probe
  return e.json(200, { status: "ok" });
});

// ---------------------------------------------------------------- status
routerAdd("GET", "/api/crm/status", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  return e.json(200, crm.status());
}, $apis.requireAuth());

routerAdd("GET", "/api/crm/build", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  return e.json(200, crm.buildInfo());
}, $apis.requireAuth());

// ---------------------------------------------------------------- leads
routerAdd("POST", "/api/crm/leads/search", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  const body = e.requestInfo().body || {};
  const query = String(body.query || "").trim();
  if (query.length < 3) throw new BadRequestError("Query too short.");
  return e.json(200, crm.placesSearch(query, String(body.pageToken || ""), e.auth.id, body.locationBias));
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/leads/{id}/enrich", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  const lead = $app.findRecordById("leads", e.request.pathValue("id"));
  const d = crm.placeDetails(lead.getString("place_id"));
  lead.set("phone", d.nationalPhoneNumber || d.internationalPhoneNumber || "");
  lead.set("website", d.websiteUri || "");
  $app.save(lead);
  return e.json(200, { phone: lead.getString("phone"), website: lead.getString("website") });
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/leads/{id}/convert", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  return e.json(200, crm.convertLead(e.request.pathValue("id"), e.auth.id));
}, $apis.requireAuth());

// ---------------------------------------------------------------- Google / Gmail
routerAdd("GET", "/api/crm/google/auth-url", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  crm.requireAdministrator(e);
  return e.json(200, { url: crm.googleAuthUrl(e.auth.id, e.auth.collection().name) });
}, $apis.requireAuth());

// Browser redirect target from Google (no PB auth header available here; protected by one-time state)
routerAdd("GET", "/api/crm/google/callback", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  const q = e.request.url.query();
  const code = q.get("code"), state = q.get("state"), error = q.get("error");
  // PocketBase logs RequestURI after the handler; do not retain OAuth credentials there.
  e.request.url.rawQuery = "";
  if (error) return e.redirect(302, "/#/settings?google=" + (error === "access_denied" ? "access_denied" : "authorization_failed"));
  try {
    const owner = crm.googleCallback(code, state);
    if (!owner) try { crm.gmailSync(); } catch (err) { crm.log("ERROR", "initial gmail sync failed", err); }
    return e.redirect(302, "/#/settings?google=connected");
  } catch (err) {
    return e.redirect(302, "/#/settings?google=" + encodeURIComponent(String(err.message || err).slice(0, 200)));
  }
});

routerAdd("POST", "/api/crm/google/disconnect", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  crm.requireAdministrator(e);
  crm.kvDel("google:oauth_state"); // revoke an outstanding authorization attempt
  crm.kvDel("google:tokens");
  crm.kvDel("gmail:last_sync");
  return e.json(200, { ok: true });
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/sync/gmail", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  crm.requireAdministrator(e);
  return e.json(200, crm.gmailSync());
}, $apis.requireAuth());

// ---------------------------------------------------------------- Loyverse POS
routerAdd("GET", "/api/crm/pos/customers", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  return e.json(200, crm.loyverseCustomers(e.request.url.query().get("q")));
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/pos/directory", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  return e.json(200, require(`${__hooks}/lib/directory.js`).directory(e.auth,e.requestInfo().body));
}, $apis.requireAuth());

onRecordCreateRequest(e=>{
  if (e.auth.collection().name==="users" && ["pos_customer_id","pos_code","pos_pending","pos_backfilled"].some(k=>e.record.get(k))) throw new ForbiddenError("Use the Loyverse directory");
  e.next();
}, "accounts");

onRecordDeleteRequest(e=>{
  if (e.record.getString("pos_customer_id") || e.record.getString("pos_pending")) throw new ForbiddenError("Resolve or unlink this customer first");
  e.next();
}, "accounts");

onRecordUpdateRequest(e=>{
  for (const key of ["pos_customer_id","pos_code","pos_pending","pos_backfilled","order_count","order_total","last_order_at"]) {
    if (e.record.original().getString(key)!==e.record.getString(key)) throw new ForbiddenError("Use the Loyverse directory");
  }
  e.next();
}, "accounts");

routerAdd("POST", "/api/crm/sync/pos/cancel", e=>{
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  crm.requireAdministrator(e);
  const id = e.requestInfo().body.id;
  $app.runInTransaction(tx=>{
    const row = tx.findRecordsByFilter("kv","key = {:key}","",1,0,{key:"loyverse:job"})[0];
    const job = row && JSON.parse(row.getString("value"));
    if (!id || !job || job.id!==id || job.state!=="running") throw new BadRequestError("Refresh sync status first");
    crm.kvSet("loyverse:job",{...job,state:"cancelled",finished:Date.now(),cancelledBy:e.auth.id},tx);
  });
  return e.json(200,{cancelled:true});
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/sync/pos", (e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  const options=e.requestInfo().body || {};
  if (options.allHistory===true) crm.requireAdministrator(e);
  return e.json(200, crm.loyverseSync(options));
}, $apis.requireAuth());

// ---------------------------------------------------------------- record hooks
onRecordCreate((e) => {
  if (!e.record.getString("source")) e.record.set("source", "manual");
  if (!e.record.getString("occurred_at")) e.record.set("occurred_at", new Date().toISOString());
  e.next();
}, "touches");

onRecordCreateRequest((e) => {
  if (e.auth && e.auth.collection().name === "users") {
    if ((e.record.getString("source") && e.record.getString("source") !== "manual") ||
        e.record.getString("external_id") || e.record.getString("pos_lines")) throw new ForbiddenError("Integration provenance is server managed");
    e.record.set("user", e.auth.id);
  }
  e.next();
}, "touches");

onRecordUpdateRequest((e) => {
  if (e.auth && e.auth.collection().name === "users") {
    const before=e.record.original();
    if ((before.getString("source") && before.getString("source") !== "manual") || before.getString("external_id") ||
        (e.record.getString("source") && e.record.getString("source") !== "manual") ||
        e.record.getString("external_id") || e.record.getString("pos_lines") ||
        before.getString("user") !== e.record.getString("user")) throw new ForbiddenError("Integration provenance is server managed");
  }
  e.next();
}, "touches");

onRecordDeleteRequest((e) => {
  if (e.auth && e.auth.collection().name === "users" &&
      ((e.record.getString("source") && e.record.getString("source") !== "manual") || e.record.getString("external_id"))) throw new ForbiddenError("Imported and replayed visits cannot be deleted");
  e.next();
}, "touches");

onRecordAfterCreateSuccess((e) => {
  const crm = require(`${__hooks}/lib/crm.js`);
  try { crm.onTouchCreated(e.app, e.record); } catch (err) { crm.log("ERROR", "touch side-effects failed", err); }
  e.next();
}, "touches");

onRecordCreate((e) => {
  require(`${__hooks}/lib/deal-estimate.js`).calculate(e.record);
  if (!e.record.getString("stage")) e.record.set("stage", "prospect");
  require(`${__hooks}/lib/deal-estimate.js`).snapshot(e.record,null);
  e.record.set("stage_history", "[]");
  e.record.set("stage_changed_at", new Date().toISOString());
  e.next();
}, "deals");

onRecordUpdate((e) => {
  const before = e.record.original().getString("stage");
  const original = e.record.original();
  if (original.getString("package_estimate") && !e.record.getString("package_estimate")) throw new BadRequestError("Package estimate cannot be cleared; set quantities to zero instead");
  require(`${__hooks}/lib/deal-estimate.js`).calculate(e.record);
  require(`${__hooks}/lib/deal-estimate.js`).snapshot(e.record,original);
  const history = JSON.parse(original.getString("stage_history") || "[]");
  const entered = original.getString("stage_changed_at");
  const changed = before !== e.record.getString("stage");
  const now = new Date().toISOString();
  if (changed) history.push({ stage: before, entered, exited: now });
  e.record.set("stage_history", JSON.stringify(history));
  e.record.set("stage_changed_at", changed ? now : entered);
  e.next();
}, "deals");

// Re-linking an account to a different POS customer triggers a history backfill
onRecordUpdate((e) => {
  if (e.record.original().getString("pos_customer_id") !== e.record.getString("pos_customer_id")) {
    e.record.set("pos_backfilled", false);
  }
  e.next();
}, "accounts");

onRecordCreateRequest((e) => {
  if (e.auth && !e.record.getString("owner")) e.record.set("owner", e.auth.id);
  e.next();
}, "accounts", "deals");

// ---------------------------------------------------------------- cron
cronAdd("crm_gmail_sync", "*/15 * * * *", () => {
  const crm = require(`${__hooks}/lib/crm.js`);
  try { crm.log("INFO", "gmail sync", crm.gmailSync()); } catch (err) { crm.log("ERROR", "gmail sync failed", err); }
});

cronAdd("crm_pos_sync", "7 * * * *", () => {
  try { require(`${__hooks}/lib/customer-cache.js`).cleanup(); } catch (_) { /* Receipt sync must still run. */ }
  const crm = require(`${__hooks}/lib/crm.js`);
  try { crm.log("INFO", "loyverse sync", crm.loyverseSync()); } catch (err) { crm.log("ERROR", "loyverse sync failed", "Check sync status in Settings"); }
});

cronAdd("crm_dormant_sweep", "15 6 * * *", () => {
  const crm = require(`${__hooks}/lib/crm.js`);
  try { crm.log("INFO", "dormant sweep", crm.dormantSweep()); } catch (err) { crm.log("ERROR", "dormant sweep failed", err); }
});

routerAdd("GET", "/api/crm/reminders", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  return e.json(200, require(`${__hooks}/lib/reminders.js`).preference(e));
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/reminders", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  return e.json(200, require(`${__hooks}/lib/reminders.js`).preference(e, e.requestInfo().body || {}));
}, $apis.requireAuth());

cronAdd("crm_reminders", "*/15 * * * *", () => {
  require(`${__hooks}/lib/reminders.js`).run();
});

routerAdd("POST", "/api/crm/mailbox", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  if (e.auth.collection().name !== "users") throw new ForbiddenError("CRM users only");
  const id = e.auth.id;
  const action = e.requestInfo().body.action;
  if (action === "connect") return e.json(200, { url: crm.googleAuthUrl(id, "users", true) });
  if (action === "disconnect") {
    crm.kvDel("google:oauth_state:" + id);
    crm.kvDel("google:tokens:" + id);
    crm.kvDel("gmail:last_sync:" + id);
    return e.json(200, { connected: false });
  }
  if (action === "sync") {
    try { return e.json(200, crm.gmailSync(id)); }
    catch (_) { throw new BadRequestError("Mailbox sync failed. Reconnect Gmail and retry."); }
  }
  if (action !== "status") throw new BadRequestError("Invalid mailbox action");
  return e.json(200, { connected: !!crm.kvGet("google:tokens:" + id, null) });
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/products", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  return e.json(200, require(`${__hooks}/lib/products.js`).saveProduct(e.auth, e.requestInfo().body));
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/product-events", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  return e.json(200, require(`${__hooks}/lib/products.js`).event(e.requestInfo().body));
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/accounts/transfer", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  const body = e.requestInfo().body;
  const { transfer } = require(`${__hooks}/lib/transfer.js`);
  let result;
  $app.runInTransaction(tx => { result = transfer(tx,e.auth,body); });
  return e.json(200,result);
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/v1/wholesale", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  crm.requireAdministrator(e);
  return e.json(200,require(`${__hooks}/lib/forecast.js`).wholesale(e.requestInfo().body || {}));
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/v1/orders", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  const body = e.requestInfo().body || {};
  let result;
  $app.runInTransaction(tx => { result = require(`${__hooks}/lib/order-ledger.js`).ledger(tx,e.auth,body); });
  return e.json(200,result);
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/field/visit", e => {
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  let result;
  $app.runInTransaction(tx => { result = require(`${__hooks}/lib/offline-visit.js`).visit(tx,e.auth,e.requestInfo().body || {}); });
  return e.json(200,result);
}, $apis.requireAuth());

// Account deletion cascades to product_events. Preserve the quote and account
// used to interpret historical payments, even when wholesale is later disabled.
onRecordDelete(e => {
  const quotes = e.app.findRecordsByFilter("product_events","account = {:id} && kind = 'quote'","",0,0,{id:e.record.id});
  for (const quote of quotes) {
    if (e.app.findRecordsByFilter("wholesale_ledger","quote = {:id}","",1,0,{id:quote.id}).length) {
      throw new ForbiddenError("Account has wholesale history and cannot be deleted");
    }
  }
  e.next();
}, "accounts");

routerAdd("POST", "/api/crm/variant-history", e=>{
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  crm.requireAdministrator(e);
  return e.json(200, require(`${__hooks}/lib/variant-history.js`).save(e.auth,e.requestInfo().body));
}, $apis.requireAuth());

routerAdd("POST", "/api/crm/opportunities", e=>{
  const crm = require(`${__hooks}/lib/crm.js`);
  crm.requireActive(e);
  return e.json(200,require(`${__hooks}/lib/opportunities.js`).opportunities(e.auth,e.requestInfo().body));
}, $apis.requireAuth());
