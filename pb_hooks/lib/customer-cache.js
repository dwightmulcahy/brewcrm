const { credential } = require(`${__hooks}/lib/secret-files.js`);
// A single encrypted review snapshot. Only provider fields are cached.
// CRM links, exclusions and permission checks always use live database state.
const {env}=require(`${__hooks}/lib/shared.js`);
const prefix="pos:directory:v1:";
const entries=db=>db.findRecordsByFilter("kv","key >= {:lo} && key < {:hi}","key",0,0,{lo:prefix,hi:prefix+"~"});
function purge(db) {
  for (const row of entries(db)) db.delete(row);
}
function cleanup() {
  $app.runInTransaction(tx=>{
    const first=entries(tx)[0];
    if (first && Number(first.getString("key").slice(prefix.length).split(":")[0])<=Date.now()) purge(tx);
  });
}
function customers(fetchAll,refresh) {
  const secret=env("CRM_TOKEN_ENCRYPTION_KEY","");
  const token=credential("LOYVERSE_ACCESS_TOKEN","");
  if (!token || !/^[!-~]{32}$/.test(secret)) return fetchAll();
  const key=$security.sha256("brewcrm:customer-cache:v1:"+secret).slice(0,32);
  const scope=$security.sha256(JSON.stringify([env("LOYVERSE_BASE_URL",""),token]));
  if (!refresh) {
    const rows=entries($app);
    if (rows.length) {
      try {
        const data=JSON.parse(rows.map(row=>toString($security.decrypt(row.getString("value"),key))).join(""));
        if (data.scope===scope && data.expires>Date.now() && data.expires<=Date.now()+300000) return data.rows;
      } catch (_) { /* Rotation or damaged ciphertext requires a fresh provider read. */ }
    }
  }
  const started=Date.now(),rows=fetchAll(),expires=started+300000;
  const json=JSON.stringify({scope,expires,rows});
  const chunks=[];
  for (let start=0;start<json.length;) {
    let end=Math.min(start+16000,json.length);
    if (/[\uD800-\uDBFF]/.test(json[end-1])) end--;
    chunks.push($security.encrypt(json.slice(start,end),key));
    start=end;
  }
  $app.runInTransaction(tx=>{
    purge(tx);
    for (let i=0;i<chunks.length;i++) {
      const row=new Record(tx.findCollectionByNameOrId("kv"));
      row.set("key",prefix+expires+":"+String(i).padStart(8,"0"));
      row.set("value",chunks[i]);
      tx.save(row);
    }
  });
  return rows;
}
module.exports={customers,cleanup};
