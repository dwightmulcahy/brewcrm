const { env, kvGet, kvSet, log, appUrl } = require(`${__hooks}/lib/shared.js`);
const { mailConfigured } = require(`${__hooks}/lib/auth.js`);

function preference(e, body) {
  if (e.auth.collection().name !== "users") throw new ForbiddenError("CRM users only");
  const key = "reminders:" + e.auth.id;
  if (body) {
    if (typeof body.enabled !== "boolean" || !Number.isInteger(body.hour) || body.hour < 0 || body.hour > 23 ||
        !["America/Costa_Rica", "UTC"].includes(body.zone) || !["en", "es"].includes(body.language)) {
      throw new BadRequestError("Invalid reminder settings");
    }
    kvSet(key, { enabled: body.enabled, hour: body.hour, zone: body.zone, language: body.language });
  }
  return kvGet(key, { enabled: false, hour: 8, zone: "America/Costa_Rica", language: "en" });
}

function run(now = Date.now()) {
  if (env("CRM_REMINDERS", "0") !== "1" || !mailConfigured()) return;
  const meta = $app.settings().meta;
  for (const user of $app.findRecordsByFilter("users", "verified = true", "id", 0, 0)) {
    if (user.getBool("must_change_password") || !user.email()) continue;
    const pref = kvGet("reminders:" + user.id, null);
    if (!pref || !pref.enabled) continue;
    // Both supported zones have a fixed offset throughout the year.
    const offset = pref.zone === "America/Costa_Rica" ? -21600000 : 0;
    const local = new Date(now + offset);
    if (local.getUTCHours() !== pref.hour) continue;
    const day = local.toISOString().slice(0, 10);
    const key = "digest:" + user.id + ":" + day;
    if (kvGet(key, null)) continue;
    const totals = [0, 0, 0];
    for (const name of ["accounts", "deals"]) {
      const items = $app.findRecordsByFilter(name, "owner = {:owner}", "id", 0, 0, { owner: user.id });
      for (const item of items) {
        if (item.getString("stage") === "lost") continue;
        const at = item.getString("next_followup_at");
        if (at) {
          const due = new Date(Date.parse(at.replace(" ", "T")) + offset).toISOString().slice(0, 10);
          if (due <= day) totals[due === day ? 1 : 0]++;
        }
        const last = item.getString("last_order_at");
        if (last && now - Date.parse(last.replace(" ", "T")) >= Number(env("DORMANT_DAYS", "45")) * 86400000) totals[2]++;
      }
    }
    const overdueKegs = require(`${__hooks}/lib/order-ledger.js`).overdueFor($app,user,now);
    if (!totals.some(Boolean) && !overdueKegs) continue;
    const es = pref.language === "es";
    const labels = es ? ["Vencidos", "Hoy", "Cuentas inactivas"] : ["Overdue", "Today", "Dormant accounts"];
    const kegLine = overdueKegs ? "\n" + (es ? "Barriles vencidos" : "Overdue kegs") + ": " + overdueKegs + "\n" + appUrl() + "/#/accounts" : "";
    const text = labels.map((label, i) => label + ": " + totals[i]).join("\n") + "\n" + appUrl() + "/#/followups" + kegLine;
    // Reserve through the unique KV index before SMTP. Never retry an ambiguous send.
    const claim = new Record($app.findCollectionByNameOrId("kv"));
    claim.set("key", key);
    claim.set("value", JSON.stringify("reserved"));
    try {
      $app.save(claim);
      $app.newMailClient().send(new MailerMessage({
        from: { address: meta.senderAddress, name: meta.senderName },
        to: [{ address: user.email() }], subject: es ? "BrewCRM · Seguimientos" : "BrewCRM · Follow-ups", text,
      }));
      kvSet(key, "sent");
    } catch (_) {
      log("ERROR", "Reminder reservation or delivery failed");
    }
  }
}

module.exports = { preference, run };
