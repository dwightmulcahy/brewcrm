const { credential } = require(`${__hooks}/lib/secret-files.js`);

const env = (k, d) => {
  const v = $os.getenv(k);
  return v === "" || v === undefined || v === null ? d : v;
};

// Base URLs (overridable only for testing against mocks)
const placesBase = () => env("PLACES_BASE_URL", "https://places.googleapis.com");
const gmailBase = () => env("GMAIL_BASE_URL", "https://gmail.googleapis.com");
const tokenUrl = () => env("GOOGLE_TOKEN_URL", "https://oauth2.googleapis.com/token");

const nowIso = () => new Date().toISOString();

// ------------------------------------------------------------ logging
// One JSON object per line on stdout (logwatch format). console.log would add a
// "2026/11/05 12:00:00 " prefix, so write raw when stdout is a pipe (Docker).
// $os.writeFile truncates, which only matters when stdout is a regular file.
function writeJsonLine(obj) {
  const json = JSON.stringify(obj);
  let raw = false;
  try { raw = !$os.stat("/dev/stdout").mode().isRegular(); } catch (_) {}
  if (raw) $os.writeFile("/dev/stdout", json + "\n", 0o644);
  else console.log(json);
}

// App message (no "path"): logwatch counts INFO/WARNING and flags ERROR/CRITICAL
function log(level, message, extra) {
  const line = { timestamp: nowIso(), level: level, message: String(message) };
  if (extra !== undefined) line.detail = extra instanceof Error || (extra && extra.message) ? String(extra.message || extra) : extra;
  try { writeJsonLine(line); } catch (_) {}
}
const monthKey = () => new Date().toISOString().slice(0, 7); // YYYY-MM

// PocketBase date strings look like "2026-11-04 12:00:00.000Z"
const parseDate = (s) => {
  if (!s) return null;
  const d = new Date(String(s).replace(" ", "T"));
  return isNaN(d.getTime()) ? null : d;
};
const appUrl = () => env("APP_URL", "http://localhost:8080").replace(/\/+$/, "");
// ---------------------------------------------------------------- kv store
// Gmail credentials are encrypted separately from PocketBase's built-in settings.
const TOKEN_KEY = "google:tokens";
const ENCRYPTED_PREFIX = "enc:v1:";
function credentialKey(name = "CRM_TOKEN_ENCRYPTION_KEY") {
  const key = credential(name);
  // ASCII ensures the JS character count is also the AES byte count.
  if (!/^[\x21-\x7e]{32}$/.test(key)) {
    throw new BadRequestError(name + " must contain 32 printable ASCII characters.");
  }
  return key;
}

function readCredentials(record, raw) {
  const key = credentialKey();
  let plain;
  let migrate = !raw.startsWith(ENCRYPTED_PREFIX);
  if (migrate) {
    plain = raw; // legacy JSON; persist ciphertext before returning the tokens
  } else {
    const cipher = raw.slice(ENCRYPTED_PREFIX.length);
    try {
      plain = toString($security.decrypt(cipher, key));
    } catch (_) {
      // Explicit, temporary previous key enables controlled rotation.
      const previous = credential("CRM_TOKEN_PREVIOUS_KEY");
      if (!previous) throw new BadRequestError("Stored Gmail credentials could not be decrypted.");
      try {
        plain = toString($security.decrypt(cipher, credentialKey("CRM_TOKEN_PREVIOUS_KEY")));
        migrate = true;
      } catch (_) {
        throw new BadRequestError("Stored Gmail credentials could not be decrypted.");
      }
    }
  }
  let value;
  try { value = JSON.parse(plain); }
  catch (_) { throw new BadRequestError("Stored Gmail credentials are invalid."); }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new BadRequestError("Stored Gmail credentials are invalid.");
  }
  if (migrate) {
    record.set("value", ENCRYPTED_PREFIX + $security.encrypt(JSON.stringify(value), key));
    $app.save(record);
  }
  return value;
}

function kvGet(key, def) {
  let r;
  try { r = $app.findFirstRecordByData("kv", "key", key); }
  catch (_) { return def; }
  const raw = r.getString("value");
  if (raw === "") return def;
  // Do not silently swallow credential errors or overwrite unreadable ciphertext.
  if (key === TOKEN_KEY || key.startsWith("google:tokens:")) return readCredentials(r, raw);
  try { return JSON.parse(raw); } catch (_) { return def; }
}

function kvSet(key, value, db = $app) {
  let r;
  try {
    r = db.findFirstRecordByData("kv", "key", key);
  } catch (_) {
    r = new Record(db.findCollectionByNameOrId("kv"));
    r.set("key", key);
  }
  r.set("value", key === TOKEN_KEY || key.startsWith("google:tokens:")
    ? ENCRYPTED_PREFIX + $security.encrypt(JSON.stringify(value), credentialKey())
    : JSON.stringify(value));
  db.save(r);
}

function kvDel(key) {
  try { $app.delete($app.findFirstRecordByData("kv", "key", key)); } catch (_) {}
}

// ------------------------------------------------------------- usage caps
function usage(kind) {
  return kvGet(`usage:${kind}:${monthKey()}`, 0);
}

function consume(kind, limit) {
  const used = usage(kind);
  if (used >= limit) {
    throw new BadRequestError(`Monthly ${kind} limit reached (${used}/${limit}). Raise the limit in .env if needed.`);
  }
  kvSet(`usage:${kind}:${monthKey()}`, used + 1);
}

const limits = () => ({
  places_search: parseInt(env("PLACES_SEARCH_MONTHLY_LIMIT", "4500"), 10),
  places_details: parseInt(env("PLACES_DETAILS_MONTHLY_LIMIT", "900"), 10),
});

// ------------------------------------------------------------ HTTP helper
function http(cfg) {
  let res;
  try {
    res = $http.send(Object.assign({ timeout: 30 }, cfg));
  } catch (_) {
    // Transport exceptions can contain credentials, URLs and request bodies.
    throw new BadRequestError(`Could not reach ${cfg.url.split("?")[0]}`);
  }
  if (res.statusCode < 200 || res.statusCode >= 300) {
    // Never propagate a provider-controlled body into application errors or logs.
    throw new BadRequestError(`${cfg.method || "GET"} ${cfg.url.split("?")[0]} -> ${res.statusCode}`);
  }
  return res.json;
}

const form = (obj) =>
  Object.keys(obj).map((k) => encodeURIComponent(k) + "=" + encodeURIComponent(obj[k])).join("&");

module.exports = { env, placesBase, gmailBase, tokenUrl, nowIso, writeJsonLine, log, monthKey, parseDate, appUrl, credentialKey, kvGet, kvSet, kvDel, usage, consume, limits, http, form };
