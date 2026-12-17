const { loyverseCustomers, recalculate } = require(`${__hooks}/lib/loyverse.js`);
const all = (db, table) => db.findRecordsByFilter(table,"id != ''","id",0,0);
const norm = s => String(s || "").trim().toLowerCase();
const phone = s => String(s || "").replace(/\D/g,"").replace(/^(?:00)?506(?=\d{8}$)/,"");
const business = s => norm(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]/g,"");

function journal(db, actor, change) {
  const row = new Record(db.findCollectionByNameOrId("kv"));
  row.set("key","pos:audit:"+$security.randomString(26));
  row.set("value",JSON.stringify({at:new Date().toISOString(),actor,...change}));
  db.save(row);
}

function review(db, customers) {
  const accounts = all(db,"accounts");
  const index = new Map();
  function add(reason, value, id) {
    if (!value) return;
    const key = reason+":"+value;
    if (!index.has(key)) index.set(key,new Set());
    index.get(key).add(id);
  }
  for (const a of accounts) {
    add("ID",a.getString("pos_customer_id"),a.id);
    add("Conflict",a.getString("pos_pending"),a.id);
    add("Name",business(a.getString("name")),a.id);
    add("Phone",phone(a.getString("phone")),a.id);
    add("Code",norm(a.getString("pos_code")),a.id);
  }
  for (const c of all(db,"contacts")) {
    add("Email",norm(c.getString("email")),c.getString("account"));
    add("Phone",phone(c.getString("phone")),c.getString("account"));
  }
  const excluded = new Set(db.findRecordsByFilter("kv","key ~ 'pos:exclude:'","",0,0).map(r=>r.getString("key")));
  const rows = customers.map(c=>{
    const hits = new Map();
    const keys = {ID:c.id,Conflict:c.id,Code:norm(c.code),Email:norm(c.email),Phone:phone(c.phone),Name:business(c.label)};
    for (const reason of Object.keys(keys)) {
      for (const id of index.get(reason+":"+keys[reason]) || []) {
        if (!hits.has(id)) hits.set(id,[]);
        hits.get(id).push(reason);
      }
    }
    const matches = Array.from(hits, ([id,reasons])=>({id,reasons,
      confidence:reasons.includes("ID") ? "Linked" : reasons.length>1 ? "High" : "Review"}));
    const owner = matches.find(m=>m.reasons.includes("ID"));
    const status = owner ? "Linked" : excluded.has("pos:exclude:"+c.id) ? "Excluded" : (matches.length || c.peers.length) ? "Potential duplicate" : "Unlinked";
    return {...c,status,owner:owner ? owner.id : "",matches};
  });
  return {rows,accounts:accounts.map(a=>({id:a.id,name:a.getString("name"),customer:a.getString("pos_customer_id"),pending:a.getString("pos_pending")}))};
}

// Count matching provider identities before selection, including across pages.
// Keep only counts so repeated placeholder names cannot create quadratic output.
function flagPeers(customers) {
  const counts=new Map();
  const keys=c=>[["Name",business(c.label)],["Email",norm(c.email)],["Phone",phone(c.phone)],["Code",norm(c.code)]]
    .filter(([,value])=>value).map(([field,value])=>field+":"+value);
  for (const c of customers) for (const k of keys(c)) counts.set(k,(counts.get(k)||0)+1);
  for (const c of customers) c.peers=keys(c).filter(k=>counts.get(k)>1)
    .map(k=>k.split(":")[0]+" ("+(counts.get(k)-1)+" other "+(counts.get(k)===2?"ID":"IDs")+")");
}

function directory(auth, body) {
  const manager = ["manager","administrator"].includes(auth.getString("role"));
  const changes = body.changes;
  const customers = require(`${__hooks}/lib/customer-cache.js`).customers(()=>loyverseCustomers(""),!!changes || body.refresh===true);
  flagPeers(customers);
  const known = new Set(customers.map(c=>c.id));
  // A deleted provider customer must not strand the migration or prevent unlinking.
  for (const a of all($app,"accounts")) {
    const id = a.getString("pos_pending") || a.getString("pos_customer_id");
    if (id && !known.has(id)) {
      customers.push({id,peers:[],label:"Missing in Loyverse: "+id,email:"",phone:"",code:"",total_visits:0,last_visit:""});
      known.add(id);
    }
  }
  if (!changes) return review($app,customers);
  if (!Array.isArray(changes) || !changes.length || new Set(changes.map(x=>x.id)).size !== changes.length) throw new BadRequestError("Invalid selection");
  const ids = new Set(changes.map(x=>x.id));
  const selected = customers.filter(c=>ids.has(c.id));
  if (selected.length !== changes.length) throw new BadRequestError("Refresh the customer list");
  $app.runInTransaction(db=>{
    const rows = new Map(review(db,selected).rows.map(c=>[c.id,c]));
    for (const change of changes) {
      const {id,action,target,owner} = change;
      const c = rows.get(id);
      if (action==="import" && c.owner) continue;
      if (change.snapshot && change.snapshot!==JSON.stringify([c.label,c.email,c.phone,c.code,c.status,c.matches.map(m=>[m.id,m.reasons]),c.peers])) throw new BadRequestError("Preview changed. Refresh first.");
      if ((owner || "")!==c.owner) throw new BadRequestError("Ownership changed. Refresh first.");
      const conflicts = c.matches.filter(m=>m.reasons.includes("Conflict")).map(m=>m.id);
      if (!manager && (changes.length>1 || conflicts.length || !["link","unlink"].includes(action) || (c.owner && action==="link"))) throw new ForbiddenError("Manager required");
      const key = "pos:exclude:"+id;
      if (action==="exclude" || action==="restore") {
        if (c.owner || conflicts.length) throw new BadRequestError("Resolve ownership first");
        if (action==="exclude" && c.status!=="Excluded") {
          const flag = new Record(db.findCollectionByNameOrId("kv"));
          flag.set("key",key);
          flag.set("value","true");
          db.save(flag);
        } else if (action==="restore" && c.status==="Excluded") db.delete(db.findFirstRecordByData("kv","key",key));
        journal(db,auth.id,{id,action});
        continue;
      }
      if (c.status==="Excluded") throw new BadRequestError("Restore excluded customer first");
      let dest;
      if (action==="import") {
        if (conflicts.length || ((c.matches.length || c.peers.length) && change.confirm!==true)) throw new BadRequestError("Confirm possible duplicate");
        dest = new Record(db.findCollectionByNameOrId("accounts"));
        dest.set("name",c.label);
        dest.set("phone",c.phone);
        dest.set("owner",auth.id);
      } else if (action==="link") {
        dest = db.findRecordById("accounts",target);
        if (dest.getString("pos_customer_id") || (dest.getString("pos_pending") && !conflicts.includes(target))) throw new BadRequestError("Account already associated");
      } else if (action!=="unlink" || !c.owner) throw new BadRequestError("Invalid action");
      const sources = c.owner ? [c.owner] : conflicts;
      for (const source of sources) {
        const old = db.findRecordById("accounts",source);
        old.set("pos_pending","");
        old.set("pos_customer_id","");
        if (dest) old.set("pos_code","");
        old.set("pos_backfilled",false);
        db.save(old);
      }
      if (dest) {
        dest.set("pos_pending","");
        dest.set("pos_customer_id",id);
        dest.set("pos_code",c.code);
        dest.set("pos_backfilled",false);
        db.save(dest);
        if (action==="import" && c.email) {
          const contact = new Record(db.findCollectionByNameOrId("contacts"));
          contact.set("account",dest.id);
          contact.set("name",c.label);
          contact.set("email",c.email);
          db.save(contact);
        }
      }
      for (const source of sources) {
        const orders = db.findRecordsByFilter("touches","account = {:a} && source = 'loyverse' && type = 'order'","",0,0,{a:source});
        for (const order of orders) {
          if (dest) {
            order.set("account",dest.id);
            db.save(order);
          } else {
            journal(db,auth.id,{id,action,receipt:order.publicExport()});
            db.delete(order);
          }
        }
        recalculate(db,source,false);
      }
      if (dest) recalculate(db,dest.id,false);
      journal(db,auth.id,{id,action,sources,target:dest ? dest.id : ""});
    }
  });
  return {ok:true};
}
module.exports = { directory, journal };
