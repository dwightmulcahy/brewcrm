const { credential } = require(`${__hooks}/lib/secret-files.js`);
const { env, nowIso, writeJsonLine, log, monthKey, parseDate, appUrl, kvGet, kvSet, kvDel, usage, limits } = require(`${__hooks}/lib/shared.js`);
const { PASSWORD_MIN, PASSWORD_LONG, passwordProblems, assertPassword, requireActive, requireAdministrator, applyEnvSettings, mailConfigured } = require(`${__hooks}/lib/auth.js`);
const { areaFromAddress, placesSearch, placeDetails, typeFromPlace, convertLead } = require(`${__hooks}/lib/places.js`);
const { googleAuthUrl, googleCallback, gmailSync } = require(`${__hooks}/lib/gmail.js`);
const { loyverseCustomers, loyverseSync } = require(`${__hooks}/lib/loyverse.js`);

// Daily: mark accounts with stale orders dormant even without new POS data
function dormantSweep() {
  const dormantDays = parseInt(env("DORMANT_DAYS", "45"), 10);
  const cutoff = new Date(Date.now() - dormantDays * 86400000).toISOString().replace("T", " ");
  const deals = $app.findRecordsByFilter(
    "deals",
    "(stage = 'recurring' || stage = 'first_order') && account.last_order_at != '' && account.last_order_at < {:c}",
    "", 1000, 0, { c: cutoff },
  );
  for (const d of deals) {
    d.set("stage", "dormant");
    d.set("stage_changed_at", nowIso());
    $app.save(d);
  }
  return { dormant: deals.length };
}

// ------------------------------------------------------------ touch side effects
function onTouchCreated(app, touch) {
  const acc = app.findRecordById("accounts", touch.getString("account"));
  const occurred = parseDate(touch.getString("occurred_at"));
  const lastTouch = parseDate(acc.getString("last_touch_at"));
  let dirty = false;
  if (occurred && (!lastTouch || occurred > lastTouch) && touch.getString("type") !== "order") {
    acc.set("last_touch_at", occurred.toISOString());
    dirty = true;
  }
  const fu = touch.getString("next_followup_at");
  if (fu) { acc.set("next_followup_at", fu); dirty = true; }
  if (dirty) app.save(acc);

  // nudge stage forward on manual activity
  if (touch.getString("source") === "loyverse") return;
  const type = touch.getString("type");
  let deals = [];
  if (touch.getString("deal")) {
    try { deals = [app.findRecordById("deals", touch.getString("deal"))]; } catch (_) {}
  } else {
    deals = app.findRecordsByFilter("deals", "account = {:a} && stage != 'lost'", "-updated", 1, 0, { a: acc.id });
  }
  for (const d of deals) {
    const s = d.getString("stage");
    let next = s;
    if (s === "prospect" && touch.getString("direction") !== "in") next = "contacted";
    if (type === "tasting" && (s === "prospect" || s === "contacted")) next = "sampling";
    if (fu) d.set("next_followup_at", fu);
    if (next !== s) { d.set("stage", next); d.set("stage_changed_at", nowIso()); }
    if (next !== s || fu) app.save(d);
  }
}

function status() {
  let g = null, credentialError = false;
  try { g = kvGet("google:tokens", null); }
  catch (_) { credentialError = true; }
  const l = limits();
  return {
    google: {
      configured: !!credential("GOOGLE_CLIENT_ID", ""),
      connected: !!g,
      credential_error: credentialError,
      email: g ? g.email : "",
      last_sync: kvGet("gmail:last_sync", 0),
    },
    places: {
      configured: !!credential("GOOGLE_PLACES_API_KEY", ""),
      month: monthKey(),
      search_used: usage("places_search"),
      search_limit: l.places_search,
      details_used: usage("places_details"),
      details_limit: l.places_details,
    },
    pos: {
      job: kvGet("loyverse:job", null),
      pendingGlobal: !!kvGet("loyverse:replay:global", ""),
      name: "Loyverse",
      configured: !!credential("LOYVERSE_ACCESS_TOKEN", ""),
      last_sync: kvGet("loyverse:last_sync", 0),
    },
    mail: { configured: mailConfigured(), sender: (() => { try { return $app.settings().meta.senderAddress; } catch (_) { return ""; } })() },
    health_weights: env("CRM_HEALTH_WEIGHTS","40,20,20,10,10"),
    dormant_days: parseInt(env("DORMANT_DAYS", "45"), 10),
    currency: env("CURRENCY", "CRC"),
    app_url: appUrl(),
  };
}

// ---------------------------------------------------------------- build info
// build.json is written by scripts/build.mjs next to pb_hooks. It names dependency versions, so
// it's served to signed-in users only (/api/crm/build); the public version.json has just
// version + commit.
function markStarted() {
  try { $app.store().set("crm:started_at", new Date().toISOString()); } catch (_) { /* best effort */ }
}

function buildInfo() {
  let b = {};
  try { b = JSON.parse(toString($os.readFile(`${__hooks}/../build.json`))) || {}; } catch (_) { /* missing in dev */ }
  let started = "";
  try { started = $app.store().get("crm:started_at") || ""; } catch (_) { /* best effort */ }
  return {
    version: typeof b.version === "string" && b.version ? b.version : "dev",
    commit: typeof b.commit === "string" ? b.commit : "",
    edition: typeof b.edition === "string" ? b.edition : "",
    pocketbase: typeof b.pocketbase === "string" ? b.pocketbase : "",
    built_at: typeof b.builtAt === "string" ? b.builtAt : "",
    started_at: started,
  };
}

module.exports = {
  writeJsonLine, log,
  PASSWORD_MIN, PASSWORD_LONG, passwordProblems, assertPassword, requireActive, requireAdministrator, applyEnvSettings, mailConfigured,
  env, kvGet, kvSet, kvDel, placesSearch, placeDetails, convertLead,
  googleAuthUrl, googleCallback, gmailSync, loyverseCustomers, loyverseSync,
  dormantSweep, onTouchCreated, status, appUrl, areaFromAddress, typeFromPlace,
  markStarted, buildInfo,
};
