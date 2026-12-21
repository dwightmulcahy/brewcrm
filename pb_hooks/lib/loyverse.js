const { credential } = require(`${__hooks}/lib/secret-files.js`);
const { env, nowIso, parseDate, kvGet, kvSet, form } = require(`${__hooks}/lib/shared.js`);

// ------------------------------------------------------------ Loyverse POS
// API: https://api.loyverse.com/v1.0 (Bearer access token from Back Office > Access tokens)
// Receipts can't be filtered by customer server-side, so we page receipts by
// updated_at and match customer_id locally. Money values are decimals (not cents).
const loyBase = () => env("LOYVERSE_BASE_URL", "https://api.loyverse.com/v1.0").replace(/\/+$/, "");

function loyHeaders() {
  const tok = credential("LOYVERSE_ACCESS_TOKEN", "");
  if (!tok) throw new BadRequestError("LOYVERSE_ACCESS_TOKEN is not set.");
  return { Authorization: "Bearer " + tok, Accept: "application/json" };
}

// GET with retry on 429 (Loyverse: 300 requests / 300 s per account)
function loyGet(path, params) {
  const clean = {};
  for (const k of Object.keys(params || {})) {
    if (params[k] !== "" && params[k] !== undefined && params[k] !== null) clean[k] = params[k];
  }
  const url = loyBase() + path + (Object.keys(clean).length ? "?" + form(clean) : "");
  const headers = loyHeaders(); // validate local configuration before sanitizing transport errors
  for (let attempt = 0; attempt < 4; attempt++) {
    let res;
    try {
      res = $http.send({ url, headers, timeout: 30 });
    } catch (_) {
      if (attempt === 3) throw new BadRequestError("Could not reach Loyverse");
      sleep(1000 * 2 ** attempt);
      continue;
    }
    if (res.statusCode >= 500 && attempt < 3) { sleep(1000 * 2 ** attempt); continue; }
    if (res.statusCode === 429 && attempt === 3) break;
    if (res.statusCode === 429) { sleep(5000 * 2 ** attempt); continue; }
    if (res.statusCode === 401) throw new BadRequestError("Loyverse rejected the access token (401). Check LOYVERSE_ACCESS_TOKEN.");
    if (res.statusCode === 402) throw new BadRequestError("Loyverse API requires an active subscription/Integrations add-on (402).");
    if (res.statusCode < 200 || res.statusCode >= 300) {
      throw new BadRequestError(`Loyverse ${path} -> ${res.statusCode}`);
    }
    const data = res.json || {};
    const rows = data[path.slice(1)];
    if (typeof data !== "object" || Array.isArray(data) ||
        (!Array.isArray(rows) || rows.some(row => !row || typeof row !== "object" || Array.isArray(row))) ||
        (data.cursor != null && (typeof data.cursor !== "string" || data.cursor.trim()!==data.cursor || data.cursor.length>4096))) {
      throw new BadRequestError("Malformed Loyverse response for " + path);
    }
    return data;
  }
  throw new BadRequestError("Loyverse rate limit: try again in a few minutes.");
}

function loyverseCustomers(q) {
  const needle = String(q || "").toLowerCase().trim();
  const out = [];
  let cursor = "";
  const seen = new Set(), ids = new Set();
  do {
    const data = loyGet("/customers", { limit: 250, cursor });
    for (const c of data.customers || []) {
      if (!c.id || typeof c.id !== "string" || ids.has(c.id)) throw new BadRequestError("Invalid or duplicate customer ID");
      ids.add(c.id);
      const hay = [c.name, c.email, c.phone_number, c.customer_code].filter(Boolean).join(" ").toLowerCase();
      if (!needle || hay.indexOf(needle) >= 0) {
        out.push({
          id: c.id,
          label: c.name || c.email || c.customer_code || c.id,
          email: c.email || "",
          phone: c.phone_number || "",
          code: c.customer_code || "",
          total_visits: c.total_visits || 0,
          last_visit: c.last_visit || "",
        });
      }
    }
    cursor = data.cursor || "";
    if (seen.has(cursor)) throw new BadRequestError("Repeated customer cursor");
    seen.add(cursor);
  } while (cursor);
  return out;
}

// Stage automation based on order history
function applyOrderStage(tx, accountId, orderCount, lastOrder) {
  const dormantDays = parseInt(env("DORMANT_DAYS", "45"), 10);
  const lastMs = lastOrder ? lastOrder.getTime() : 0;
  const stale = lastMs && Date.now() - lastMs > dormantDays * 86400000;
  const deals = tx.findRecordsByFilter("deals", "account = {:a} && stage != 'lost'", "-updated", 0, 0, { a: accountId });
  for (const d of deals) {
    const s = d.getString("stage");
    let next = s;
    if (orderCount >= 1 && ["prospect", "contacted", "sampling", "proposal"].indexOf(s) >= 0) next = "first_order";
    if (orderCount >= 2 && (s === "first_order" || next === "first_order")) next = "recurring";
    if (stale && (next === "first_order" || next === "recurring")) next = "dormant";
    if (!stale && s === "dormant" && orderCount >= 1) next = "recurring";
    if (next !== s) {
      d.set("stage", next);
      d.set("stage_changed_at", nowIso());
      tx.save(d);
    }
  }
}

function recalculate(tx,id,backfilled) {
  const since = new Date(Date.now() - 365 * 86400000).toISOString().replace("T", " ");
  const a = tx.findRecordById("accounts", id);
  const orders = tx.findRecordsByFilter(
    "touches", "account = {:a} && source = 'loyverse' && type = 'order' && occurred_at >= {:s}",
    "-occurred_at", 0, 0, { a: a.id, s: since },
  );
  let count = 0, total = 0, last = null;
  for (const o of orders) {
    const amt = o.getFloat("amount");
    total += amt;
    if (amt > 0) {
      count++;
      const d = parseDate(o.getString("occurred_at"));
      if (d && (!last || d > last)) last = d;
    }
  }
  a.set("order_count", count);
  a.set("order_total", Math.round(total * 100) / 100);
  a.set("last_order_at", last ? last.toISOString() : "");
  a.set("pos_backfilled", backfilled);
  tx.save(a);
  applyOrderStage(tx, a.id, count, last);
}

// Acquire and renew in a write transaction. A superseded worker cannot write a page.
function lease(db, job, acquire) {
  const key = "loyverse:job";
  const existing = db.findRecordsByFilter("kv","key = {:key}","",1,0,{key})[0];
  const prev = existing ? JSON.parse(existing.getString("value")) : {};
  if (!acquire && prev.id===job.id && prev.state==="cancelled") throw new BadRequestError("Loyverse sync cancelled");
  if (acquire ? prev.state==="running" && prev.expires>Date.now() : prev.id!==job.id) {
    throw new BadRequestError("Another Loyverse sync owns the lease");
  }
  const row = existing || new Record(db.findCollectionByNameOrId("kv"));
  job.expires = Date.now()+300000;
  row.set("key",key);
  row.set("value",JSON.stringify(job));
  db.save(row);
}

function loyverseSync(options={}) {
  if (!credential("LOYVERSE_ACCESS_TOKEN", "")) return { skipped: "loyverse not configured" };
  if (options.allHistory===true && options.account) throw new BadRequestError("Choose account refresh or all history");
  const job = {id:$security.randomString(24),state:"running",started:Date.now(),pages:0,scanned:0,
    account:options.account || "",allHistory:options.allHistory===true,full:options.full===true || options.allHistory===true};
  $app.runInTransaction(db=>lease(db,job,true));
  try {
    return scan(job);
  } catch (err) {
    job.state = "failed";
    job.failedRecords = job.recordPosition ? 1 : 0;
    // Only persist fixed guidance, never provider payloads or exception details.
    const message = String(err.message || err);
    job.guidance = /401|402/.test(message) ? "Check Loyverse credentials and integration subscription."
      : /rate limit/.test(message) ? "Wait several minutes before retrying."
      : /receipt amount|receipt number|identity conflict/.test(message) ? "Check the first rejected receipt on the next page before retrying."
      : /duplicate|Ownership/i.test(message) ? "Review customer links before retrying."
      : "Check connectivity and retry the same operation.";
    job.finished = Date.now();
    $app.runInTransaction(db=>lease(db,job,false));
    throw err;
  }
}

function completeSync(tx,job) {
  job.state = "complete";
  job.finished = Date.now();
  lease(tx,job,false);
}

function scan(job) {
  if ($app.findRecordsByFilter("accounts","pos_pending != ''","",1,0).length) throw new BadRequestError("Resolve duplicate Loyverse claims first");
  const accounts = $app.findRecordsByFilter("accounts", "pos_customer_id != ''", "", 0, 0);
  if (!accounts.length) {
    $app.runInTransaction(tx=>completeSync(tx,job));
    return { updated: 0, note: "no accounts linked to Loyverse customers" };
  }

  const byCust = Object.create(null);
  let needBackfill = job.full || !!job.account;
  const affected = new Set([job.account]);
  if (job.account && !accounts.some(a=>a.id===job.account)) throw new BadRequestError("Unknown linked account");
  for (const a of accounts) {
    if (byCust[a.getString("pos_customer_id")]) throw new BadRequestError("Duplicate customer");
    byCust[a.getString("pos_customer_id")] = a.id;
    if (!a.getBool("pos_backfilled")) needBackfill = true;
  }

  function checkOwners(tx) {
    const current = tx.findRecordsByFilter("accounts","pos_customer_id != ''","",0,0);
    if (current.length!==accounts.length || current.some(a=>byCust[a.getString("pos_customer_id")]!==a.id)) {
      throw new Error("Ownership changed during sync");
    }
  }
  const lookbackDays = Number(env("LOYVERSE_LOOKBACK_DAYS", "365"));
  if (!Number.isSafeInteger(lookbackDays) || lookbackDays<1) throw new Error("Invalid LOYVERSE_LOOKBACK_DAYS");
  const backfillFrom = job.allHistory ? new Date(0).toISOString() : new Date(Date.now() - lookbackDays * 86400000).toISOString();
  const watermark = kvGet("loyverse:watermark", "");
  // new links need a scan of the full lookback window; otherwise only changes since last sync (1h overlap)
  const incremental = watermark && new Date(Date.parse(watermark)-3600000).toISOString();
  const requested = job.account || !watermark ? backfillFrom :
    needBackfill && backfillFrom<incremental ? backfillFrom : incremental;
  // Keep the earliest unfinished boundary even if the lookback moves on restart.
  // An account refresh must never consume a pending directory-wide reconciliation.
  const checkpoint = "loyverse:replay:" + (job.account || "global");
  const pending = kvGet(checkpoint,"");
  const from = pending && pending<requested ? pending : requested;
  const startedAt = new Date().toISOString();
  job.from = from;
  job.replaying = !!pending;
  job.customers = job.account ? 1 : accounts.length;
  $app.runInTransaction(tx=>{
    lease(tx,job,false);
    kvSet(checkpoint,from,tx);
  });

  const touchesCol = $app.findCollectionByNameOrId("touches");
  let created = 0, updatedTouches = 0, removed = 0, scanned = 0, pages = 0;
  const seen = new Set();
  let cursor = "";
  do {
    const data = loyGet("/receipts", { updated_at_min: from, limit: 250, cursor });
    if (data.cursor && seen.has(data.cursor)) throw new Error("Incomplete Loyverse receipt scan: repeated cursor");
    pages++;
    $app.runInTransaction(tx=>{
      // Publish the candidate counts only if the entire page commits.
      lease(tx,{...job,pages,scanned:scanned+data.receipts.length},false);
      checkOwners(tx);
      for (const r of data.receipts || []) {
        scanned++;
        job.recordPosition=scanned;
        const accId = r.customer_id && byCust[r.customer_id];
        if (!String(r.receipt_number ?? "").trim()) throw new Error("Missing Loyverse receipt number");
        const ext = "loyverse:" + r.receipt_number;
        let t = tx.findRecordsByFilter("touches","external_id = {:ext}","",1,0,{ext})[0];
        if (job.account && accId!==job.account && (!t || t.getString("account")!==job.account)) continue;
        if (t) affected.add(t.getString("account"));
        if (accId) affected.add(accId);
        if (t && (t.getString("source") !== "loyverse" || t.getString("type") !== "order")) {
          throw new Error("Loyverse receipt identity conflict");
        }
        if (r.cancelled_at || !accId) {
          if (t) { tx.delete(t); removed++; }
          continue;
        }
        const refund = r.receipt_type === "REFUND";
        const total = r.total_money;
        if (!(typeof total==="number" || (typeof total==="string" && /^-?\d+(?:\.\d+)?$/.test(total))) ||
            (!refund && Number(total)<0) || !Number.isSafeInteger(Math.round(Number(total)*100))) {
          throw new BadRequestError("Invalid Loyverse receipt amount. Check the source receipt and retry.");
        }
        const amt = Math.round(Math.abs(Number(total))*100) / 100 * (refund ? -1 : 1);
        const isNew = !t;
        if (isNew) t = new Record(touchesCol);
        t.set("account", accId);
        t.set("type", "order");
        t.set("direction", "in");
        t.set("occurred_at", new Date(r.receipt_date || r.created_at).toISOString());
        t.set("summary", `${refund ? "Refund" : "Loyverse receipt"} #${r.receipt_number}` +
          (r.line_items && r.line_items.length
            ? ": " + r.line_items.slice(0, 6).map((li) => `${li.quantity}× ${li.item_name}${li.variant_name ? " (" + li.variant_name + ")" : ""}`).join(", ")
            : ""));
        t.set("amount", amt);
        t.set("pos_lines", JSON.stringify((r.line_items || []).map(li => ({
          item: li.item_id, variant: li.variant_id, name: li.item_name,
          quantity: (refund ? -1 : 1) * Math.abs(Number(li.quantity)), unit: li.price, currency: env("CURRENCY", "CRC"),
        }))));
        t.set("source", "loyverse");
        t.set("external_id", ext);
        tx.save(t);
        if (isNew) created++; else updatedTouches++;
      }
      delete job.recordPosition;
    });
    job.pages=pages;
    job.scanned=scanned;
    cursor = data.cursor || "";
    seen.add(cursor);
  } while (cursor);

  let updated = 0;
  $app.runInTransaction(tx=>{
    lease(tx,job,false);
    checkOwners(tx);
    for (const a of accounts) {
      if (!job.account || affected.has(a.id)) {
        recalculate(tx,a.id,!job.account || a.id===job.account || a.getBool("pos_backfilled"));
        updated++;
      }
    }
    // Publish totals, progress and success under the same lease and SQLite commit.
    if (!job.account) {
      kvSet("loyverse:watermark", startedAt, tx);
      kvSet("loyverse:last_sync", Date.now(), tx);
    }
    job.processedCustomers=updated;
    kvSet(checkpoint,"",tx);
    completeSync(tx,job);
  });
  return { updated, created, updatedTouches, removed, scanned, pages, backfill: needBackfill || !watermark };
}

module.exports = { recalculate, loyverseCustomers, loyverseSync };
