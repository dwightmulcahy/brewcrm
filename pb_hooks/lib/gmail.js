const { credential } = require(`${__hooks}/lib/secret-files.js`);
const { env, gmailBase, tokenUrl, appUrl, credentialKey, kvGet, kvSet, http, form } = require(`${__hooks}/lib/shared.js`);
const { requireAdministrator, requireActive } = require(`${__hooks}/lib/auth.js`);

// ------------------------------------------------------------ Google OAuth / Gmail
const googleRedirect = () => appUrl() + "/api/crm/google/callback";

function googleAuthUrl(userId, collection = "users", personal = false) {
  const clientId = credential("GOOGLE_CLIENT_ID", "");
  if (!clientId) throw new BadRequestError("GOOGLE_CLIENT_ID is not set.");
  credentialKey(); // fail before starting OAuth if encrypted storage is unavailable
  const state = (personal ? "me." + userId + "." : "") + $security.randomString(40);
  kvSet("google:oauth_state" + (personal ? ":" + userId : ""), { state, user: userId, collection, exp: Date.now() + 10 * 60 * 1000 });
  return "https://accounts.google.com/o/oauth2/v2/auth?" + form({
    client_id: clientId,
    redirect_uri: googleRedirect(),
    response_type: "code",
    scope: "https://www.googleapis.com/auth/gmail.readonly",
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: personal ? "false" : "true",
    state,
  });
}

function googleCallback(code, state) {
  const match = /^me\.([a-zA-Z0-9_-]+)\.[a-zA-Z0-9_-]{40}$/.exec(state);
  const owner = match ? match[1] : "";
  const suffix = owner ? ":" + owner : "";
  let saved = null;
  // Match and consume in one transaction; an unrelated callback cannot destroy a valid state.
  $app.runInTransaction((tx) => {
    let row;
    try { row = tx.findFirstRecordByData("kv", "key", "google:oauth_state" + suffix); }
    catch (_) { return; }
    let candidate;
    try { candidate = JSON.parse(row.getString("value")); } catch (_) { return; }
    if (!candidate || !state || candidate.state !== state) return;
    tx.delete(row);
    saved = candidate;
  });
  if (!saved || Date.now() > saved.exp) {
    throw new BadRequestError("Invalid or expired OAuth state. Start the connection again.");
  }
  // Re-read the initiating account rather than trusting its earlier authorization.
  const checkInitiator = () => {
    let user;
    try {
      if (saved.collection !== "users" && saved.collection !== "_superusers") throw new Error("invalid collection");
      user = $app.findRecordById(saved.collection, saved.user);
    } catch (_) {
      throw new ForbiddenError("OAuth administrator access no longer valid.");
    }
    if (owner) {
      if (saved.collection !== "users" || user.id !== owner) throw new ForbiddenError("Invalid mailbox owner");
      requireActive({ auth: user });
    } else requireAdministrator({ auth: user });
  };
  checkInitiator();
  const tok = http({
    method: "POST",
    url: tokenUrl(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({
      code,
      client_id: credential("GOOGLE_CLIENT_ID", ""),
      client_secret: credential("GOOGLE_CLIENT_SECRET", ""),
      redirect_uri: googleRedirect(),
      grant_type: "authorization_code",
    }),
  });
  if (!tok.refresh_token) throw new BadRequestError("Google did not return a refresh token. Remove the app's access at myaccount.google.com/permissions and retry.");
  const profile = http({
    url: gmailBase() + "/gmail/v1/users/me/profile",
    headers: { Authorization: "Bearer " + tok.access_token },
  });
  checkInitiator();
  kvSet("google:tokens" + suffix, {
    refresh_token: tok.refresh_token,
    access_token: tok.access_token,
    expires_at: Date.now() + (tok.expires_in - 60) * 1000,
    email: (profile.emailAddress || "").toLowerCase(),
  });
  return owner;
}

function googleAccessToken(suffix) {
  const t = kvGet("google:tokens" + suffix, null);
  if (!t) return null;
  if (t.access_token && Date.now() < t.expires_at) return t;
  const tok = http({
    method: "POST",
    url: tokenUrl(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form({
      client_id: credential("GOOGLE_CLIENT_ID", ""),
      client_secret: credential("GOOGLE_CLIENT_SECRET", ""),
      refresh_token: t.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  t.access_token = tok.access_token;
  t.expires_at = Date.now() + (tok.expires_in - 60) * 1000;
  kvSet("google:tokens" + suffix, t);
  return t;
}

const extractEmails = (s) => (String(s || "").toLowerCase().match(/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/g) || []);

function gmailSync(owner = "") {
  const suffix = owner ? ":" + owner : "";
  const t = googleAccessToken(suffix);
  if (!t) return { skipped: "gmail not connected" };

  // contact email -> {contact, account}
  const map = {};
  const contacts = $app.findRecordsByFilter("contacts", "email != ''", "", 2000, 0);
  for (const c of contacts) {
    if (owner && $app.findRecordById("accounts", c.getString("account")).getString("owner") !== owner) continue;
    for (const em of extractEmails(c.getString("email"))) {
      map[em] = { contact: c.id, account: c.getString("account") };
    }
  }
  const emails = Object.keys(map);
  if (!emails.length) return { created: 0, note: "no contacts with email" };

  const lookbackDays = parseInt(env("GMAIL_LOOKBACK_DAYS", "30"), 10);
  const last = kvGet("gmail:last_sync" + suffix, 0);
  const afterSec = Math.floor((last ? last - 3600 * 1000 : Date.now() - lookbackDays * 86400000) / 1000);
  const startedAt = Date.now();
  const auth = { Authorization: "Bearer " + t.access_token };
  const touchesCol = $app.findCollectionByNameOrId("touches");
  let created = 0, seen = 0;

  for (let i = 0; i < emails.length; i += 15) {
    const chunk = emails.slice(i, i + 15);
    const q = `after:${afterSec} {${chunk.map((e) => `from:${e} to:${e} cc:${e}`).join(" ")}}`;
    let pageToken = "";
    for (let page = 0; page < 5; page++) {
      const list = http({
        url: gmailBase() + "/gmail/v1/users/me/messages?" +
          form(Object.assign({ q, maxResults: 100 }, pageToken ? { pageToken } : {})),
        headers: auth,
      });
      for (const m of list.messages || []) {
        seen++;
        const ext = "gmail" + suffix + ":" + m.id;
        if ($app.countRecords("touches", $dbx.hashExp({ external_id: ext })) > 0) continue;
        const msg = http({
          url: `${gmailBase()}/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Subject`,
          headers: auth,
        });
        const h = {};
        for (const x of (msg.payload && msg.payload.headers) || []) h[x.name.toLowerCase()] = x.value;
        const from = extractEmails(h.from)[0] || "";
        const outbound = from === t.email;
        const candidates = outbound ? extractEmails((h.to || "") + "," + (h.cc || "")) : [from];
        const hit = candidates.map((e) => map[e]).find(Boolean);
        if (!hit) continue;
        const r = new Record(touchesCol);
        r.set("account", hit.account);
        r.set("contact", hit.contact);
        r.set("type", "email");
        r.set("direction", outbound ? "out" : "in");
        r.set("occurred_at", new Date(parseInt(msg.internalDate, 10)).toISOString());
        r.set("summary", owner ? "Email" : (h.subject || "(no subject)").slice(0, 300) + (msg.snippet ? " — " + msg.snippet.slice(0, 200) : ""));
        r.set("source", "gmail");
        r.set("external_id", ext);
        if (!owner) r.set("link", "https://mail.google.com/mail/u/0/#all/" + msg.threadId);
        $app.save(r);
        created++;
      }
      pageToken = list.nextPageToken || "";
      if (!pageToken) break;
    }
  }
  kvSet("gmail:last_sync" + suffix, startedAt);
  return { created, seen };
}

module.exports = { googleAuthUrl, googleCallback, gmailSync };
