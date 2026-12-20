const { env } = require(`${__hooks}/lib/shared.js`);

function reject(message) { throw new BadRequestError(message); }
function safeInt(n, min = 0) { return Number.isSafeInteger(n) && n >= min; }
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const time=Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value;
}
function entries(app,quote) {
  return app.findRecordsByFilter("wholesale_ledger", quote?"quote = {:quote}":"", "sequence", 0, 0,{quote:quote||""}).map(row => ({
    key:row.getString("event_key"), quote:row.getString("quote"), actor:row.getString("actor"),
    sequence:row.getFloat("sequence"), ...JSON.parse(row.getString("payload")),
  }));
}

function snapshot(events, quote, now) {
  const state = { paid_minor:0, held_minor:0, committed:0, delivered:0, cancelled:0, refunded_minor:0, deposit_minor:0, currency:"", unit_minor:0, assets:[], overdue:[], delivery_date:null };
  for (const event of events.filter(e => e.quote === quote)) {
    if (event.kind === "commit") {
      state.committed = event.quantity;
      state.currency = event.currency;
      state.unit_minor = event.unit_minor;
      state.delivery_date = event.delivery_date || null;
    } else if (event.kind === "delivery_date") {
      state.delivery_date = event.delivery_date;
    } else if (event.kind === "deliver") {
      state.delivered += event.quantity;
      if (event.asset) state.assets.push({ delivery:event.key, id:event.asset, due:event.due, deposit_minor:event.deposit_minor, held_minor:0, returned:false });
      state.deposit_minor += event.deposit_minor;
    } else if (event.kind === "cancel") state.cancelled += event.quantity;
    else if (event.kind === "refund") state.refunded_minor += event.amount_minor;
    else if (event.kind === "payment") state.paid_minor += event.amount_minor;
    else if (event.kind === "collect" || event.kind === "release") {
      const asset = state.assets.find(a => a.delivery === event.delivery);
      const delta = event.kind === "collect" ? event.amount_minor : -event.amount_minor;
      asset.held_minor += delta;
      state.held_minor += delta;
    } else if (event.kind === "return") {
      const asset = state.assets.find(a => a.id === event.asset && !a.returned);
      asset.returned = true;
      state.deposit_minor -= asset.deposit_minor;
    }
  }
  state.due_minor = state.delivered * state.unit_minor - state.paid_minor;
  state.remaining = state.committed - state.delivered - state.cancelled;
  state.overdue = state.assets.filter(a => !a.returned && Date.parse(a.due) < now).map(a => a.id);
  return state;
}

// Match only receipts imported from Loyverse for the same account, variant and currency.
// Deliberately do not create receipts or adjust inventory from the CRM.
function receiptMatch(app, q, event, variant) {
  const rows = app.findRecordsByFilter("touches", "external_id = {:key}", "", 1, 0, {key:"loyverse:" + event.receipt});
  const row = rows[0];
  if (!row || row.getString("source") !== "loyverse" || row.getString("type") !== "order" ||
      row.getString("account") !== q.getString("account")) return false;
  let lines;
  try { lines = JSON.parse(row.getString("pos_lines")); } catch (_) { return false; }
  if (!Array.isArray(lines)) return false;
  const sign = event.kind === "refund" ? -1 : 1;
  const matched = lines.filter(line => line && line.variant === variant && line.currency === q.getString("currency") &&
    Number.isFinite(line.quantity) && sign * line.quantity > 0);
  if (sign === 1) return row.getFloat("amount") >= 0 && matched.reduce((sum,line)=>sum+line.quantity,0) >= event.quantity;
  return row.getFloat("amount") < 0 && matched.reduce((sum,line)=>sum+Math.round(-line.quantity * Number(line.unit) * 100),0) >= event.amount_minor &&
    Math.round(-row.getFloat("amount") * 100) >= event.amount_minor;
}

// Fold replacements over the original transaction without replaying custody or money.
function activeReceipts(all, q) {
  const active = new Map();
  for (const row of all.filter(e=>e.quote===q.id)) {
    if (["deliver","refund"].includes(row.kind)) active.set(row.receipt,row);
    if (row.kind==="reconcile") {
      const original = active.get(row.previous);
      active.delete(row.previous);
      active.set(row.receipt,{...original,receipt:row.receipt});
    }
  }
  return Array.from(active.values());
}
function mismatches(app,all,q,variant) {
  return activeReceipts(all,q).filter(row=>!receiptMatch(app,q,row,variant));
}
function linkedReceipts(app,allowed) {
  const groups=new Map(),result=new Set();
  for (const e of entries(app)) {
    if (!groups.has(e.quote)) groups.set(e.quote,[]);
    groups.get(e.quote).push(e);
  }
  for (const q of app.findRecordsByFilter("product_events","kind = 'quote'","id",0,0)) {
    const account=q.getString("account");
    if (!allowed.has(account) || !groups.has(q.id)) continue;
    const rows=groups.get(q.id),variant=rows.find(e=>e.kind==="commit")?.variant_id;
    for (const e of activeReceipts(rows,q)) {
      if (variant && receiptMatch(app,q,e,variant)) result.add(account+":loyverse:"+e.receipt);
    }
  }
  return result;
}

function projectionOrders(app, dated=false) {
  const all = entries(app);
  const orders = {};
  for (const e of all.filter(e=>e.kind==="commit")) {
    const q = app.findRecordById("product_events",e.quote);
    const variant = e.variant_id || app.findRecordById("products",q.getString("product")).getString("variant_key");
    const state = snapshot(all,e.quote,Date.now());
    // A later POS cancellation or correction must not silently produce an inaccurate projection.
    if (mismatches(app,all,q,variant).length) reject("Wholesale receipt reconciliation required");
    orders[e.quote] = {event_id:e.quote,variant_id:variant,quantity:state.remaining,package:q.getString("pack"),state:"committed",receipt:""};
    if (dated) orders[e.quote].delivery_date=state.delivery_date;
  }
  return orders;
}

// Group once per quote so dashboard cost scales with events, not quotes × events.
function attention(app,auth,scope) {
  const manager=["manager","administrator"].includes(auth.getString("role"));
  const owned=new Set(app.findRecordsByFilter("accounts",manager?"id != ''":"owner = {:owner}","id",0,0,{owner:auth.id}).map(a=>a.id));
  if (scope && !owned.has(scope)) return {status:"ok",items:[]};
  const groups=new Map(),items=[];
  for (const event of scope?[]:entries(app)) {
    if (!groups.has(event.quote)) groups.set(event.quote,[]);
    groups.get(event.quote).push(event);
  }
  for (const q of app.findRecordsByFilter("product_events",scope?"account = {:scope} && kind = 'quote'":"kind = 'quote'","id",0,0,{scope:scope||""})) {
    if (scope && q.getString("account")!==scope) continue;
    if (scope) groups.set(q.id,entries(app,q.id));
    const account=q.getString("account");
    if (!owned.has(account) || !groups.has(q.id)) continue;
    const state=snapshot(groups.get(q.id),q.id,Date.now());
    const item={account,quote:q.id,product:q.getString("product_name"),pack:q.getString("pack"),remaining:state.remaining};
    if (manager) {
      item.currency=state.currency;
      item.due=state.due_minor;
      item.held=state.held_minor;
      item.collect=state.assets.reduce((sum,a)=>sum+(a.returned?0:a.deposit_minor-a.held_minor),0);
      item.release=state.assets.reduce((sum,a)=>sum+(a.returned?a.held_minor:0),0);
      item.overdue=state.overdue.length;
    }
    if (item.remaining || item.due || item.held || item.collect || item.overdue) items.push(item);
  }
  return {status:"ok",items};
}

function ledger(app, auth, body) {
  if (env("WHOLESALE_ORDERS", "0") !== "1") return {status:"disabled"};
  if (body.kind==="attention" && auth && auth.collection().name==="users") return attention(app,auth,body.account);
  if (!auth || auth.collection().name !== "users" || !["administrator","manager"].includes(auth.getString("role"))) throw new ForbiddenError("Manager required");
  if (!/^[a-zA-Z0-9]{15}$/.test(String(body.quote || ""))) reject("Invalid quote ID");
  const all = entries(app);
  const now = Date.now();
  const prior = snapshot(all, body.quote, now);
  const history = all.filter(e=>e.quote===body.quote);
  const commitment = history.find(e=>e.kind==="commit");
  const conflicts = () => {
    const quote = app.findRecordById("product_events",body.quote);
    return mismatches(app,all,quote,commitment.variant_id || app.findRecordById("products",quote.getString("product")).getString("variant_key"));
  };
  if (body.kind === "status") return {status:"ok", ...prior, history, conflicts:commitment ? conflicts().map(row=>row.receipt) : []};
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(String(body.key || ""))) reject("Invalid event key");
  const event = {kind:body.kind, quantity:body.quantity ?? 0, asset:String(body.asset || "").trim(), due:String(body.due || ""), deposit_minor:body.deposit_minor ?? 0, amount_minor:body.amount_minor ?? 0, receipt:String(body.receipt || "").trim()};
  if (event.kind==="reconcile") event.previous=String(body.previous||"").trim();
  // Preserve historical fingerprints for clients that never supplied a date.
  if ((event.kind==="commit" || event.kind==="delivery_date") && body.delivery_date) {
    event.delivery_date=String(body.delivery_date);
    if (!validDate(event.delivery_date)) reject("Valid delivery date required");
  }
  const previous = all.find(e => e.key === body.key);
  // Replay must match exactly, including quote and actor; changed payload is a conflict.
  const fingerprint = JSON.stringify(event);
  if (previous) {
    if (previous.quote !== body.quote || previous.actor !== auth.id || previous.fingerprint !== fingerprint) reject("Event key conflict");
    return {status:"duplicate", ...prior};
  }
  if (!["commit","deliver","cancel","refund","return","payment","collect","release","reconcile","delivery_date"].includes(event.kind)) reject("Invalid order event");
  const q = app.findRecordById("product_events", body.quote);
  if (q.getString("kind") !== "quote") reject("Quote required");
  if (!safeInt(event.quantity) || !safeInt(event.amount_minor) || !safeInt(event.deposit_minor)) reject("Invalid quantities or amounts");
  const used = all.some(e=>["deliver","refund","reconcile"].includes(e.kind) && e.receipt===event.receipt);
  if (event.kind === "commit") {
    if (prior.committed || event.quantity !== q.getFloat("quantity") || !safeInt(event.quantity,1) ||
        !["CRC","USD"].includes(q.getString("currency")) || !safeInt(q.getFloat("unit_minor")) ||
        !Number.isSafeInteger(event.quantity * q.getFloat("unit_minor"))) reject("Invalid commitment");
    const product = app.findRecordById("products",q.getString("product"));
    if (!product.getString("variant_key")) reject("Map the product to a POS variant first");
    event.variant_id = product.getString("variant_key");
    event.currency = q.getString("currency");
    event.unit_minor = q.getFloat("unit_minor");
  } else {
    if (!prior.committed) reject("Commit the order first");
    if (event.kind==="delivery_date" && (!event.delivery_date || prior.remaining<=0)) reject("An outstanding commitment and confirmed delivery date are required");
    if (event.kind === "deliver" || event.kind === "cancel") {
      if (!safeInt(event.quantity,1) || event.quantity > prior.remaining) reject("Quantity exceeds remaining order");
    }
    if (event.kind === "deliver") {
      if (!event.receipt || used) reject("Unique POS receipt required");
      if (q.getString("pack") === "sixtel") {
        if (event.quantity !== 1 || !/^[A-Za-z0-9_-]{1,80}$/.test(event.asset) || !Number.isFinite(Date.parse(event.due))) reject("One identified keg and due date required");
        const custody = all.filter(e => e.asset === event.asset && ["deliver","return"].includes(e.kind));
        if (custody.length && custody[custody.length-1].kind === "deliver") reject("Keg already in custody");
      } else if (event.asset || event.deposit_minor || event.due) reject("Only keg deliveries may carry deposits");
      if (!Number.isSafeInteger(prior.deposit_minor + event.deposit_minor)) reject("Deposit out of range");
    } else if (["payment","collect","release"].includes(event.kind)) {
      if (!safeInt(event.amount_minor,1) || !/^[A-Za-z0-9_-]{1,80}$/.test(event.receipt) ||
          all.some(e=>["payment","collect","release"].includes(e.kind) && e.receipt === event.receipt)) reject("Unique settlement reference and positive amount required");
      if (event.kind === "payment") {
        if (event.amount_minor > prior.due_minor) reject("Payment exceeds balance");
      } else {
        const collecting = event.kind === "collect";
        const keg = prior.assets.find(a=>a.id===event.asset && (collecting ? !a.returned : a.returned && a.held_minor>0));
        if (!keg || event.amount_minor > (collecting ? keg.deposit_minor-keg.held_minor : keg.held_minor) ||
            (collecting && !safeInt(prior.held_minor+event.amount_minor))) reject("Invalid keg settlement");
        event.delivery = keg.delivery;
      }
    } else if (event.kind === "refund") {
      if (!event.receipt || used ||
          !safeInt(event.amount_minor,1) || event.amount_minor > prior.paid_minor - prior.refunded_minor) reject("Invalid refund");
    } else if (event.kind === "return") {
      if (!prior.assets.some(a => a.id === event.asset && !a.returned)) reject("Keg not in order custody");
    }
  }
  if (["deliver","refund","reconcile"].includes(event.kind)) {
    let match = event;
    if (event.kind==="reconcile") {
      const original = conflicts().find(row=>row.receipt===event.previous);
      if (!original || !event.receipt || used) reject("Select an unresolved receipt and an unused replacement");
      match = {...original,receipt:event.receipt};
    }
    const variant = commitment.variant_id || app.findRecordById("products",q.getString("product")).getString("variant_key");
    if (!receiptMatch(app,q,match,variant)) reject("POS receipt does not match account, product, currency or amount");
  }
  event.fingerprint = fingerprint;
  const row = new Record(app.findCollectionByNameOrId("wholesale_ledger"));
  row.set("event_key",body.key);
  row.set("quote",body.quote);
  row.set("actor",auth.id);
  row.set("sequence",all.length ? all[all.length-1].sequence+1 : 1);
  row.set("payload",JSON.stringify(event));
  app.save(row);
  return {status:"ok", ...snapshot(all.concat([{...event,key:body.key,quote:body.quote}]),body.quote,now)};
}

// Owner-scoped digest counts; no receipt, customer or keg identifiers in email.
function overdueFor(app,user,now) {
  if (env("WHOLESALE_ORDERS","0") !== "1") return 0;
  const all=entries(app);
  const owned=app.findRecordsByFilter("accounts","owner = {:owner}","id",0,0,{owner:user.id});
  const unassigned=user.getString("role")==="administrator" ? app.findRecordsByFilter("accounts","owner = ''","id",0,0) : [];
  const accounts=new Set(owned.concat(unassigned).map(a=>a.id));
  let count=0;
  for (const quote of app.findRecordsByFilter("product_events","kind = 'quote'","id",0,0)) {
    if (accounts.has(quote.getString("account"))) count+=snapshot(all,quote.id,now).overdue.length;
  }
  return count;
}


module.exports = { linkedReceipts, ledger, projectionOrders, overdueFor };
