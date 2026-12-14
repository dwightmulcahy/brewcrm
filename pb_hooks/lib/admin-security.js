const { env } = require(`${__hooks}/lib/shared.js`);

// Admin allowlists refer to the actual socket peer, never forwarded headers.
// IPv4 CIDRs and the IPv6 loopback address are supported; other IPv6 peers
// are denied when this policy is enabled.
function ipv4(address) {
  const parts = String(address).split(".");
  if (parts.length !== 4 || parts.some(p => !/^(0|[1-9][0-9]{0,2})$/.test(p) || Number(p) > 255)) return null;
  return parts.reduce((n, p) => n * 256 + Number(p), 0);
}

function networks(raw) {
  if (!raw.trim()) return [];
  return raw.split(",").map(entry => {
    const value = entry.trim();
    if (value === "::1") return { value, loopback: true };
    const parts = value.split("/");
    const address = ipv4(parts[0]);
    const prefix = parts.length === 1 ? 32 : Number(parts[1]);
    if (address === null || parts.length > 2 || (parts.length === 2 && !/^(?:[1-9]|[12][0-9]|3[0-2])$/.test(parts[1]))) {
      throw new BadRequestError("ADMIN_ALLOWED_NETWORKS requires IPv4 addresses or /1-/32 CIDRs, or ::1.");
    }
    const size = Math.pow(2, 32 - prefix);
    return { value, size, block: Math.floor(address / size) };
  });
}

function allowed(peer, list) {
  const address = ipv4(peer);
  return list.some(n => n.loopback ? peer === "::1" || peer === "0:0:0:0:0:0:0:1" :
    address !== null && Math.floor(address / n.size) === n.block);
}

function configureAdminSecurity(app) {
  const list = networks(env("ADMIN_ALLOWED_NETWORKS", ""));
  const mfa = env("ADMIN_MFA", "");
  if (mfa !== "" && mfa !== "1") throw new BadRequestError("ADMIN_MFA must be empty or 1.");
  if (list.length) {
    const s = app.settings();
    const values = list.map(n => n.value);
    if (JSON.stringify(Array.from(s.superuserIPs || [])) !== JSON.stringify(values) ||
        (s.trustedProxy.headers || []).length || s.trustedProxy.useLeftmostIP) {
      s.superuserIPs = values;
      s.trustedProxy.headers = [];
      s.trustedProxy.useLeftmostIP = false;
      app.save(s);
    }
  }
  if (mfa === "1") {
    if (!app.settings().smtp.enabled) throw new BadRequestError("ADMIN_MFA requires configured SMTP.");
    const c = app.findCollectionByNameOrId("_superusers");
    if (!c.mfa.enabled || !c.otp.enabled) {
      c.otp.enabled = true;
      c.mfa.enabled = true;
      app.save(c);
    }
  }
}

function protectRequest(e) {
  const list = networks(env("ADMIN_ALLOWED_NETWORKS", ""));
  const path = e.request.url.path;
  if (list.length && (path === "/_" || path.startsWith("/_/") ||
      path.startsWith("/api/collections/_superusers/") || e.hasSuperuserAuth()) &&
      !allowed(e.remoteIP(), list)) {
    throw new ForbiddenError("Administrative access is restricted to trusted networks.");
  }
  const header = e.response.header();
  header.set("Referrer-Policy", "no-referrer");
  header.set("X-Content-Type-Options", "nosniff");
  header.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)");
  // Do not replace the native PocketBase dashboard CSP; it has its own frontend.
  if (path === "/" || path === "/index.html") {
    header.set("X-Frame-Options", "DENY");
    header.set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  }
  e.next();
}

module.exports = { configureAdminSecurity, protectRequest };
