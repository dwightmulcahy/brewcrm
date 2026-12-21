const { credential } = require(`${__hooks}/lib/secret-files.js`);
const { env, kvGet, kvSet } = require(`${__hooks}/lib/shared.js`);

// Store only the latest verified observation per physical pool. Ignore
// duplicate or out-of-order responses from overlapping administrator checks.
function restocks(pools,at) {
  $app.runInTransaction(tx=>{
    for (const pool of pools) {
      if (pool.available_ml===null) continue;
      const key="stock-observation:"+pool.beer_id+":"+pool.stock_type;
      const rows=tx.findRecordsByFilter("kv","key = {:key}","",1,0,{key});
      const last=rows.length?JSON.parse(rows[0].getString("value")):null;
      if (last && at<=last.at) continue;
      const available=pool.available_ml>0;
      const recent=last && at-last.at<=30*86400000;
      const restored=available && recent ? (last.available?last.restored:at):0;
      if (restored && at-restored<=7*86400000) pool.restored_at=new Date(restored).toISOString();
      kvSet(key,{available,at,restored},tx);
    }
  });
}

function projection(events,base,secret,version=1) {
  const request = {
    url: base + "/api/v"+version+"/wholesale/projection", method: "POST", timeout: 5,
    headers: { Authorization: "Bearer " + secret, "Content-Type":"application/json", "X-BrewForecast-Request":"1" },
    body: JSON.stringify({events}),
  };
  for (let attempt=0; attempt<2; attempt++) {
    let response;
    try { response = $http.send(request); }
    catch (_) { continue; }
    if (response.statusCode >= 500 || response.statusCode === 429) continue;
    if (response.statusCode !== 200) return {status:"rejected",code:response.statusCode};
    const data = response.json;
    if (!data || data.version !== version || !Array.isArray(data.demand) || !Array.isArray(data.stocks) ||
        !Array.isArray(data.schedule) || (version===1 && !Array.isArray(data.capacity))) return {status:"invalid"};
    const age = Date.now() - Date.parse(data.generated_at);
    if (!Number.isFinite(age) || age < -60000 || age > 300000) return {status:"stale"};
    if (version===2) {
      const ids=new Set(events.map(e=>e.event_id));
      if (data.reservation_mode!=="caller_snapshot_only" || typeof data.fresh!=="boolean" ||
          data.demand.some(d=>!ids.delete(d.event_id) || !Number.isSafeInteger(d.committed_ml) || d.committed_ml<0) || ids.size) return {status:"invalid"};
      if (data.stocks.some(s=>s.available_to_promise_ml!==null && (!data.fresh || !Number.isSafeInteger(s.available_to_promise_ml) || s.available_to_promise_ml<0))) return {status:"invalid"};
      return {status:data.fresh?"ok":"stale-pos",data};
    }
    const watermark = Date.parse(data.receipt_watermark);
    const stale = !Number.isFinite(watermark) || Date.now() - watermark > 86400000;
    data.allocation=require(`${__hooks}/lib/supply.js`).allocate(data,events,stale);
    if (!stale && data.allocation?.length) restocks(data.allocation,Date.parse(data.generated_at));
    return {status:stale ? "stale-pos" : "ok",data};
  }
  return {status:"unavailable"};
}

function wholesale(body) {
  if (env("BREWFORECAST_WHOLESALE","0") !== "1") return {status:"disabled"};
  const base = env("BREWFORECAST_URL","").replace(/\/+$/,"");
  const secret = credential("BREWFORECAST_WHOLESALE_TOKEN","");
  if (!/^(https:\/\/[a-zA-Z0-9.-]+|http:\/\/127\.0\.0\.1)(:\d+)?$/.test(base) || secret.length < 32) return {status:"unconfigured"};
  const version=body.version ?? 1;
  if (![1,2].includes(version) || (version===2 && (body.id || body.probes))) throw new BadRequestError("Invalid projection version or dated request");
  if (body.probes && (body.id || !Array.isArray(body.probes) || body.probes.length>100)) throw new BadRequestError("Invalid availability check");
  const quotes = $app.findRecordsByFilter("product_events","kind = 'quote'","id",0,0);
  const orders = env("WHOLESALE_ORDERS","0") === "1" ? require(`${__hooks}/lib/order-ledger.js`).projectionOrders($app,version===2) : {};
  const events = [];
  if (body.id && !quotes.some(q=>q.id===body.id)) throw new BadRequestError("Unknown quote");
  for (const q of quotes) {
    if (orders[q.id]) {
      if (q.id === body.id) throw new BadRequestError("Manage this commitment in the order ledger");
      if (orders[q.id].quantity > 0) events.push(orders[q.id]);
      continue;
    }
    const key = "wholesale:" + q.id;
    let event = kvGet(key,null);
    if (q.id === body.id) {
      if (!["potential","committed","fulfilled","cancelled"].includes(body.state)) throw new BadRequestError("Invalid demand state");
      const receipt = String(body.receipt || "").trim();
      if (body.state === "fulfilled" && !receipt) throw new BadRequestError("Receipt required");
      const product = $app.findRecordById("products",q.getString("product"));
      const variant = event ? event.variant_id : product.getString("variant_key");
      if (!variant || product.getString("origin_kind") === "resold") throw new BadRequestError("Mapped house beer required");
      event = { event_id:q.id, variant_id:variant, quantity:q.getFloat("quantity"), package:q.getString("pack"), state:body.state, receipt };
      kvSet(key,event);
    }
    if (event) events.push(event);
  }
  for (const [index,id] of (body.probes||[]).entries()) {
    const row=$app.findRecordById("variant_history",id);
    const variant=row.getString("variant"),pack=row.getString("pack");
    const today=new Date(Date.now()-21600000).toISOString().slice(0,10);
    const active=$app.findRecordsByFilter("variant_history","variant = {:variant} && effective <= {:today}","-effective",1,0,{variant,today})[0];
    if (active?.id!==id || row.getString("origin_kind")!=="brewed" || !["draft","can12","can16","sixtel"].includes(pack)) throw new BadRequestError("Confirm current house beer mapping");
    events.push({event_id:"sample-"+index,variant_id:variant,quantity:1,package:pack.startsWith("can")?"can":pack,state:"potential",receipt:""});
  }
  if (version===2 && events.some(e=>!e.delivery_date)) return {status:"delivery-date-required"};
  return projection(events,base,secret,version);
}

module.exports = { wholesale, restocks };
