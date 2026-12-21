// Keep secret-file values out of hook errors and logs. The container launcher
// validates all configured files before it makes any database changes.
function credential(name, fallback = "") {
  const direct = $os.getenv(name) || "";
  const path = $os.getenv(name + "_FILE");
  if (!path) return direct || fallback;
  if (direct) throw new Error("Conflicting " + name + " configuration");
  try {
    const info = $os.stat(path);
    if (!info.mode().isRegular() || info.size() > 16384) throw new Error();
    const value = toString($os.readFile(path)).replace(/\r?\n$/, "");
    if (!value.trim() || /[\x00-\x1f\x7f-\x9f]/.test(value)) throw new Error();
    return value;
  } catch (_) {
    throw new Error("Could not read a valid " + name + "_FILE");
  }
}

// A file-backed administrator must never be provisioned through the
// PocketBase CLI (where the password would be visible in the process args).
function provisionFileSuperuser(app) {
  if (!$os.getenv("PB_ADMIN_EMAIL_FILE") && !$os.getenv("PB_ADMIN_PASSWORD_FILE")) return;
  const email = credential("PB_ADMIN_EMAIL").replace(/\r/g, "").trim().toLowerCase();
  const password = credential("PB_ADMIN_PASSWORD").replace(/\r/g, "");
  if (!email || Array.from(password).length < 12) throw new Error("Incomplete PocketBase administrator file configuration");
  try {
    const collection = app.findCollectionByNameOrId("_superusers");
    let record;
    try { record = app.findAuthRecordByEmail("_superusers", email); } catch (_) { record = new Record(collection); }
    record.setEmail(email);
    record.setPassword(password);
    app.save(record);
  } catch (_) {
    throw new Error("Could not provision the file-backed PocketBase administrator");
  }
}

module.exports = { credential, provisionFileSuperuser };
