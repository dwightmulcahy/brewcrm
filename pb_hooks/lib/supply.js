// One allocation per physical pool. On-demand cans share the draft pool.
function allocate(data,events,stale) {
  const pools=new Map(), expected=new Set(events.map(e=>e.event_id));
  const key=(id,kind)=>id+":"+kind;
  for (const s of data.stocks) {
    if (!s.physical_pool) continue;
    const k=key(s.beer_id,s.stock_type);
    if (pools.has(k) || !Number.isSafeInteger(s.beer_id) || !["draft","can"].includes(s.stock_type)) return null;
    pools.set(k,{...s,reserved_ml:0});
  }
  for (const d of data.demand) {
    if (!expected.delete(d.event_id) || !Number.isSafeInteger(d.committed_ml) || d.committed_ml<0) return null;
    if (!d.committed_ml) continue;
    const can=key(d.beer_id,"can");
    const pool=pools.get(d.package==="can" && pools.has(can)?can:key(d.beer_id,"draft"));
    if (!pool || d.state!=="committed" || !Number.isSafeInteger(pool.reserved_ml+d.committed_ml)) return null;
    pool.reserved_ml+=d.committed_ml;
  }
  if (expected.size) return null;
  return Array.from(pools.values(),pool=>{
    const known=!stale && Number.isSafeInteger(pool.volume_ml);
    const balance=pool.volume_ml-pool.reserved_ml;
    return {...pool,available_ml:known?Math.max(0,balance):null,shortfall_ml:known?Math.max(0,-balance):null};
  });
}
module.exports={allocate};
