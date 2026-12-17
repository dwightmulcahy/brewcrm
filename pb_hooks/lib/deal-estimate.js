// US liquid measure, 31 US gallons per beer barrel.
const volumes = {can12:0.35488235475,can16:0.473176473,sixtel:19.557960884,half_bbl:58.673882652};

function calculate(record) {
  const raw=record.getString("package_estimate");
  if (!raw) return; // Existing manual estimates remain unchanged until explicitly converted.
  let rows;
  try { rows=JSON.parse(raw); } catch (_) { throw new BadRequestError("Invalid package estimate"); }
  if (!rows || typeof rows !== "object" || Array.isArray(rows) || Object.keys(rows).some(k=>k!=="custom" && !Object.prototype.hasOwnProperty.call(volumes,k)) ||
      Object.keys(volumes).some(key=>!Object.prototype.hasOwnProperty.call(rows,key))) throw new BadRequestError("Four package formats required");
  if (!["CRC","USD"].includes(record.getString("currency"))) throw new BadRequestError("Package estimate requires CRC or USD");
  let liters=0, minor=0;
  const normalized={};
  for (const [key,volume] of Object.entries(volumes)) {
    const row=rows[key];
    if (!row || !Number.isSafeInteger(row.quantity) || row.quantity<0 || row.quantity>1000000 ||
        !Number.isSafeInteger(row.unit_minor) || row.unit_minor<0 || row.unit_minor>1000000000) throw new BadRequestError("Invalid package quantity or price");
    normalized[key]={quantity:row.quantity,unit_minor:row.unit_minor};
    liters+=row.quantity*volume;
    minor+=row.quantity*row.unit_minor;
  }
  if ("custom" in rows) {
    if (!Array.isArray(rows.custom) || rows.custom.length>6) throw new BadRequestError("Up to six custom formats");
    normalized.custom=rows.custom.map(row=>{
      if (!row || typeof row.label!=="string" || !row.label.trim() || row.label.length>60 ||
          !Number.isSafeInteger(row.ml) || row.ml<1 || row.ml>1000000 ||
          !Number.isSafeInteger(row.quantity) || row.quantity<0 || row.quantity>1000000 ||
          !Number.isSafeInteger(row.unit_minor) || row.unit_minor<0 || row.unit_minor>1000000000)
        throw new BadRequestError("Invalid custom package");
      liters+=row.quantity*row.ml/1000;
      minor+=row.quantity*row.unit_minor;
      return {label:row.label.trim(),ml:row.ml,quantity:row.quantity,unit_minor:row.unit_minor};
    });
  }
  if (!Number.isSafeInteger(minor)) throw new BadRequestError("Estimate exceeds supported range");
  record.set("package_estimate",JSON.stringify(normalized));
  record.set("est_liters_month",Math.round(liters*100)/100);
  record.set("value",minor/100);
}

// Store the last estimate each local day. Never accept a client-supplied history.
function snapshot(record,original) {
  const day=new Date(Date.now()-21600000).toISOString().slice(0,10);
  const history=original
    ? JSON.parse(original.getString("estimate_history") || "[]") : [];
  const entry={day,account:record.getString("account"),stage:record.getString("stage"),currency:record.getString("currency"),
    value:record.getFloat("value"),est_liters_month:record.getFloat("est_liters_month"),
    packages:record.getString("package_estimate")};
  const latest=history[history.length-1];
  if (latest && latest.day===day && latest.account===entry.account) history.pop();
  history.push(entry);
  record.set("estimate_history",JSON.stringify(history));
}
module.exports={calculate,snapshot};
