function opportunities(auth,body) {
  const manager=["administrator","manager"].includes(auth.getString("role"));
  const {account,cycle,action,sequence}=body;
  if (action==="list") {
    const allowed=new Set($app.findRecordsByFilter("accounts",manager?"id != ''":"owner = {:owner}","id",0,0,{owner:auth.id}).map(a=>a.id));
    return $app.findRecordsByFilter("opportunity_events","id != ''","-sequence",0,0)
      .filter(r=>allowed.has(r.getString("account")))
      .map(r=>({account:r.getString("account"),cycle:r.getString("cycle"),action:r.getString("action"),
        sequence:r.getFloat("sequence"),until:r.getFloat("until_ms"),actor:r.getString("actor"),at:r.getString("created")}));
  }
  if (!["accept","dismiss","resolve","snooze","stock-delay","stock-lost"].includes(action) || !/^reorder:\d{4}-\d\d-\d\d$/.test(cycle))
    throw new BadRequestError("Invalid opportunity action");
  $app.runInTransaction(tx=>{
    const a=tx.findRecordById("accounts",account);
    if (!manager && a.getString("owner")!==auth.id) throw new ForbiddenError("Account owner required");
    const sales=tx.findRecordsByFilter("touches","account = {:account} && type = 'order' && source = 'loyverse' && amount > 0","-occurred_at",1,0,{account});
    if (!sales.length || cycle!=="reorder:"+new Date(Date.parse(sales[0].getString("occurred_at"))-21600000).toISOString().slice(0,10))
      throw new BadRequestError("Purchase history changed. Refresh sales.");
    const last=tx.findRecordsByFilter("opportunity_events","account = {:account} && cycle = {:cycle}","-sequence",1,0,{account,cycle})[0];
    if ((last?last.getFloat("sequence"):0)!==sequence || (last && ["resolve","dismiss","stock-lost"].includes(last.getString("action"))))
      throw new BadRequestError("Opportunity changed. Refresh sales.");
    const event=new Record(tx.findCollectionByNameOrId("opportunity_events"));
    const values={account,cycle,action,sequence:sequence+1,actor:auth.id,owner:a.getString("owner"),
      until_ms:["snooze","stock-delay"].includes(action)?Date.now()+7*86400000:0};
    for (const key of Object.keys(values)) event.set(key,values[key]);
    tx.save(event);
  });
  return {ok:true};
}
module.exports={opportunities};
