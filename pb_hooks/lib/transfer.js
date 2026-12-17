const columns = ["name","area","address","phone","contact","email","contact_phone"];
const norm = s => s.trim().toLowerCase();
const related = (db,name,id) => db.findRecordsByFilter(name,"account = {:id}","id",0,0,{id});

function parse(text) {
  if (typeof text !== "string" || text.length > 1000000) throw new BadRequestError("Invalid CSV size");
  const rows = [];
  let row = [], value = "", quoted = false, closed = false;
  text = text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n") + "\n";
  for (let i=0; i<text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (text[i+1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (ch === "," || ch === "\n") {
      row.push(value.trim());
      value = ""; closed = false;
      if (ch === "\n") {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (ch === '"' && !value && !closed) quoted = true;
    else if (ch === '"' || closed) throw new BadRequestError("Unexpected CSV quote");
    else value += ch;
  }
  if (quoted || rows.length < 2 || rows.length > 1001) throw new BadRequestError("Expected a header and 1–1000 complete rows");
  return rows;
}

function encode(value) {
  const safe = /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replace(/"/g,'""') + '"';
}

function exportRows(db,owner) {
  const out = [columns.join(",")];
  for (const a of db.findRecordsByFilter("accounts",owner ? "owner = {:owner}" : "id != ''","name,id",0,0,{owner})) {
    const contacts = related(db,"contacts",a.id);
    if (!contacts.length) contacts.push(null);
    for (const c of contacts) {
      const fields = columns.slice(0,4).map(k=>a.getString(k));
      for (const key of ["name","email","phone"]) fields.push(c ? c.getString(key) : "");
      out.push(fields.map(encode).join(","));
    }
  }
  return {csv: out.join("\r\n")};
}

function volumeExport(db,allowed,body) {
  const history=new Map(),totals=new Map();
  for (const m of db.findRecordsByFilter("variant_history","","-effective",0,0)) {
    const variant=m.getString("variant");
    if (!history.has(variant)) history.set(variant,[]);
    history.get(variant).push(m);
  }
  const linked=require(`${__hooks}/lib/order-ledger.js`).linkedReceipts(db,allowed);
  for (let offset=0; ;offset+=500) {
    const rows=db.findRecordsByFilter("touches","source = 'loyverse' && type = 'order'","id",500,offset);
    for (const row of rows) {
      const a=allowed.get(row.getString("account")),ref=row.getString("external_id");
      if (!a || !ref.startsWith("loyverse:")) continue;
      const day=new Date(Date.parse(row.getString("occurred_at"))-21600000).toISOString().slice(0,10);
      if ((body.from && day<body.from) || (body.through && day>body.through)) continue;
      const channel=linked.has(a.id+":"+ref)?"wholesale-linked":"unclassified";
      if (body.channel && body.channel!==channel) continue;
      let lines;
      try {lines=JSON.parse(row.getString("pos_lines"));} catch (_) {lines=null;}
      for (const line of Array.isArray(lines)&&lines.length?lines:[null]) {
        const mapping=(history.get(line?.variant)||[]).find(m=>m.getString("effective")<=day);
        const product=mapping?.getString("product")||"",pack=mapping?.getString("pack")||"unmapped";
        if (["nonbeer","excluded"].includes(pack) || (body.product && body.product!==product) || (body.pack && body.pack!==pack)) continue;
        const ml=mapping?.getFloat("milliliters")||0;
        const fields=[day.slice(0,7),a.id,a.getString("name"),a.getString("owner"),channel,product,mapping?.getString("product_name")||"",pack,String(ml)];
        const key=fields.map(encode).join(",");
        const total=totals.get(key)||{units:0,ml:0,unknown:0};
        if (!ml || !Number.isFinite(line?.quantity)) total.unknown++;
        else {total.units+=line.quantity;total.ml+=ml*line.quantity;}
        totals.set(key,total);
      }
    }
    if (rows.length<500) break;
  }
  const out=["month,account_id,customer,current_owner_id,receipt_channel,product_id,product,package,unit_ml,known_units,known_liters,unknown_lines"];
  for (const key of [...totals.keys()].sort()) {
    const t=totals.get(key);
    out.push([key,t.units,(t.ml/1000).toFixed(3),t.unknown].join(","));
  }
  return {csv:out.join("\r\n")};
}

function outcomesExport(db,allowed,body) {
  const cycles=new Map(),now=Date.now();
  for (const e of db.findRecordsByFilter("opportunity_events","","sequence",0,0)) {
    const id=e.getString("account"),cycle=e.getString("cycle");
    if (!allowed.has(id)) continue;
    const key=id+":"+cycle,at=e.getString("created");
    const item=cycles.get(key)||{id,cycle,first:at,accepted:"",delays:0};
    item.action=e.getString("action");
    item.actor=e.getString("actor");
    if (item.action==="accept" && !item.accepted) item.accepted=at;
    if (item.action==="stock-delay") item.delays++;
    cycles.set(key,item);
  }
  const out=["account_id,customer,current_owner,cycle,first_decision,first_acceptance,last_action,last_actor,stock_delays,subsequent_purchase_30d"];
  for (const item of cycles.values()) {
    const a=allowed.get(item.id);
    const day=new Date(Date.parse(item.first)-21600000).toISOString().slice(0,10);
    if ((body.from && day<body.from) || (body.through && day>body.through)) continue;
    let outcome="not-accepted";
    if (item.accepted) {
      const end=Date.parse(item.accepted)+30*86400000;
      const sales=db.findRecordsByFilter("touches","account = {:id} && source = 'loyverse' && type = 'order' && amount > 0 && occurred_at > {:at}","occurred_at",1,0,{id:item.id,at:item.accepted});
      const next=Date.parse(sales[0]?.getString("occurred_at"));
      outcome=next<=Math.min(now,end)?"observed":now<end?"pending":"not-observed";
    }
    out.push([item.id,a.getString("name"),a.getString("owner"),item.cycle,item.first,item.accepted,item.action,item.actor,String(item.delays),outcome].map(encode).join(","));
  }
  return {csv:out.join("\r\n")};
}

function salesExport(db,owner,body) {
  const {env}=require(`${__hooks}/lib/shared.js`);
  const {from="",through="",account="",salesperson=""}=body;
  for (const day of [from,through]) {
    if (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) ||
        new Date(day).toISOString().slice(0,10)!==day)) throw new BadRequestError("Invalid calendar date");
  }
  if (from && through && through<from) throw new BadRequestError("Check date range");
  const allowed=new Map();
  for (const a of db.findRecordsByFilter("accounts",owner?"owner = {:owner}":"id != ''","id",0,0,{owner})) {
    if ((!account || a.id===account) && (!salesperson || a.getString("owner")===salesperson)) allowed.set(a.id,a);
  }
  if (body.report==="outcomes") return outcomesExport(db,allowed,body);
  if (body.report==="volume") return volumeExport(db,allowed,body);
  const totals=new Map(),history=new Map(),gross=new Map();
  for (let offset=0; ;offset+=500) {
    const rows=db.findRecordsByFilter("touches","source = 'loyverse' && type = 'order'","id",500,offset);
    for (const row of rows) {
      const a=allowed.get(row.getString("account"));
      if (!a || !row.getString("external_id").startsWith("loyverse:")) continue;
      const day=new Date(Date.parse(row.getString("occurred_at"))-21600000).toISOString().slice(0,10);
      if (through && day>through) continue;
      const index=Number(day.slice(0,4))*12+Number(day.slice(5,7));
      if (row.getFloat("amount")>0) {
        const prior=history.get(a.id)||{first:index,months:new Set()};
        prior.first=Math.min(prior.first,index);
        prior.months.add(index);
        history.set(a.id,prior);
      }
      if (from && day<from) continue;
      const month=day.slice(0,7),key=month+":"+a.id;
      const current=totals.get(key)||{month,index,a,count:0,sales:0,refunds:0};
      const cents=Math.round(row.getFloat("amount")*100);
      gross.set(month,(gross.get(month)||0)+Math.max(0,cents));
      current.count+=Number(cents>0);
      current.sales+=Math.max(0,cents);
      current.refunds+=Math.max(0,-cents);
      totals.set(key,current);
    }
    if (rows.length<500) break;
  }
  const out=["month,account_id,customer,current_owner_id,currency,orders,sales,refunds,net,buyer_status,gross_share_pct"];
  for (const key of [...totals.keys()].sort()) {
    const {month,index,a,count,sales,refunds}=totals.get(key);
    const prior=history.get(a.id);
    const status=!count?"no-purchase":prior.first===index?"first-observed":
      prior.months.has(index-1)?"retained":"reactivated";
    const share=gross.get(month)?(100*sales/gross.get(month)).toFixed(2):"";
    const fields=[month,a.id,a.getString("name"),a.getString("owner"),env("CURRENCY","CRC")].map(encode);
    out.push([...fields,count,(sales/100).toFixed(2),(refunds/100).toFixed(2),((sales-refunds)/100).toFixed(2),status,share].join(","));
  }
  return {csv:out.join("\r\n")};
}

function transfer(db,auth,body) {
  const manager = ["manager","administrator"].includes(auth.getString("role"));
  if (body.action==="balance-export") {
    if (!manager) throw new ForbiddenError("Manager required");
    const out=["account_id,quote_id,product,package,currency,outstanding_units,receivable,deposit_to_collect,deposit_held,deposit_to_return,overdue_kegs"];
    db.runInTransaction(tx=>{
      const report=require(`${__hooks}/lib/order-ledger.js`).ledger(tx,auth,{kind:"attention",account:body.account});
      if (!report.items) throw new BadRequestError("Wholesale orders are disabled");
      for (const row of report.items) {
        const fields=[row.account,row.quote,row.product,row.pack,row.currency].map(encode);
        const amounts=[row.due,row.collect,row.held,row.release].map(n=>(n/100).toFixed(2));
        out.push([...fields,row.remaining,...amounts,row.overdue].join(","));
      }
    });
    return {csv:out.join("\r\n")};
  }
  if (body.action==="sales-export") {
    let result;
    db.runInTransaction(tx=>{result=salesExport(tx,manager?"":auth.id,body);});
    return result;
  }
  if (body.action === "export") return exportRows(db,manager ? "" : auth.id);
  if (!manager) throw new ForbiddenError("Manager required");
  if (body.action === "merge") {
    const from = db.findRecordById("accounts",body.from);
    const into = db.findRecordById("accounts",body.into);
    if (from.id === into.id) throw new BadRequestError("Choose two accounts");
    for (const key of ["pos_customer_id","google_place_id"]) {
      const other = from.getString(key);
      if (other && into.getString(key) && other !== into.getString(key)) throw new BadRequestError("Conflicting external links");
      if (other) into.set(key,other);
    }
    for (const key of ["area","phone","address","website","owner","next_followup_at"]) {
      if (!into.getString(key) && from.getString(key)) into.set(key,from.getString(key));
    }
    into.set("notes",[into.getString("notes"),from.getString("notes")].filter(Boolean).join("\n"));
    if (from.getString("pos_pending") || into.getString("pos_pending")) throw new BadRequestError("Resolve pending claims first");
    if (from.getString("pos_customer_id")) {
      require(`${__hooks}/lib/directory.js`).journal(db,auth.id,{action:"merge",id:from.getString("pos_customer_id"),from:from.id,target:into.id});
      into.set("pos_code",from.getString("pos_code"));
      from.set("pos_customer_id","");
      db.save(from);
    }
    db.save(into);
    for (const name of ["contacts","deals","touches","leads","product_events"]) {
      for (const row of related(db,name,from.id)) {
        row.set("account",into.id);
        db.save(row);
      }
    }
    db.delete(from);
    if (into.getString("pos_customer_id")) require(`${__hooks}/lib/loyverse.js`).recalculate(db,into.id,false);
    return {id:into.id};
  }
  if (!["preview","import"].includes(body.action)) throw new BadRequestError("Unknown action");
  const rows = parse(body.csv);
  const headers = rows.shift().map(norm);
  if (new Set(headers).size !== headers.length) throw new BadRequestError("Duplicate headers");
  const indexes = columns.map(key=>headers.indexOf(norm((body.mapping || {})[key] || key)));
  if (indexes[0] < 0) throw new BadRequestError("Map the name column");
  const errors = [], preview = [], accounts = new Map(), contacts = new Set();
  for (const a of db.findRecordsByFilter("accounts","id != ''","id",0,0)) {
    const key = JSON.stringify([norm(a.getString("name")),norm(a.getString("area"))]);
    accounts.set(key,accounts.has(key) ? null : a);
  }
  for (const c of db.findRecordsByFilter("contacts","id != ''","id",0,0)) {
    contacts.add(JSON.stringify([c.getString("account"),norm(c.getString("email") || c.getString("name"))]));
  }
  rows.forEach((row,i)=>{
    const [name,area,address,phone,contact,email,contactPhone] = indexes.map(j=>row[j] || "");
    if (!name || row.length !== headers.length || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
        ((email || contactPhone) && !contact) || [name,contact,email].some(v=>v.length>200) ||
        area.length>120 || address.length>400 || phone.length>60 || contactPhone.length>60) {
      errors.push(i+2);
      return;
    }
    const key = JSON.stringify([norm(name),norm(area)]);
    let a = accounts.get(key);
    if (a === null) { errors.push(i+2); return; }
    const create = !a;
    if (create) {
      a = new Record(db.findCollectionByNameOrId("accounts"));
      for (const [k,v] of Object.entries({name,area,address,phone,owner:auth.id})) a.set(k,v);
      if (body.action === "import") db.save(a);
      accounts.set(key,a);
    }
    const identity = JSON.stringify([a.id || key,norm(email || contact)]);
    const add = !!contact && !contacts.has(identity);
    if (add) {
      contacts.add(identity);
      if (body.action === "import") {
        const c = new Record(db.findCollectionByNameOrId("contacts"));
        for (const [k,v] of Object.entries({account:a.id,name:contact,email,phone:contactPhone})) c.set(k,v);
        db.save(c);
      }
    }
    preview.push({name,contact,create,add});
  });
  if (errors.length && body.action === "import") throw new BadRequestError("Invalid CSV rows: " + errors.join(", "));
  return {preview,errors};
}

module.exports = { transfer };
