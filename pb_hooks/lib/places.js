const { credential } = require(`${__hooks}/lib/secret-files.js`);
const { env, placesBase, nowIso, consume, limits, http } = require(`${__hooks}/lib/shared.js`);

// ------------------------------------------------------------ Places API
function areaFromAddress(addr) {
  if (!addr) return "";
  const parts = addr.split(",").map((s) => s.trim()).filter((s) => s && !/^costa rica$/i.test(s) && !/^\d+$/.test(s));
  // Typical CR address: "..., Escazú, San José Province, Costa Rica"
  const prov = parts.findIndex((p) => /province|provincia/i.test(p));
  if (prov > 0) return parts[prov - 1];
  return parts.length >= 2 ? parts[parts.length - 2] : parts[0] || "";
}

function placesSearch(query, pageToken, userId, bias) {
  const key = credential("GOOGLE_PLACES_API_KEY", "");
  if (!key) throw new BadRequestError("GOOGLE_PLACES_API_KEY is not set.");
  if (bias != null && (!Number.isFinite(bias.lat) || !Number.isFinite(bias.lng) || Math.abs(bias.lat) > 90 || Math.abs(bias.lng) > 180)) throw new BadRequestError("Invalid location bias");
  consume("places_search", limits().places_search);

  const body = {
    textQuery: query,
    regionCode: env("PLACES_REGION", "CR"),
    languageCode: env("PLACES_LANGUAGE", "es"),
    pageSize: 20,
  };
  if (pageToken) body.pageToken = pageToken;
  if (bias != null) body.locationBias = { circle: { center: { latitude: Math.round(bias.lat * 100) / 100, longitude: Math.round(bias.lng * 100) / 100 }, radius: 10000 } };

  const data = http({
    method: "POST",
    url: placesBase() + "/v1/places:searchText",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      // Pro-tier fields only (phone/website are Enterprise -> fetched on demand via enrich)
      "X-Goog-FieldMask":
        "places.id,places.displayName,places.formattedAddress,places.location,places.types,places.primaryType,places.googleMapsUri,places.businessStatus,nextPageToken",
    },
    body: JSON.stringify(body),
  }) || {};

  const leadsCol = $app.findCollectionByNameOrId("leads");
  let created = 0, skipped = 0;
  const items = [];
  for (const p of data.places || []) {
    if (p.businessStatus === "CLOSED_PERMANENTLY") { skipped++; continue; }
    const exists =
      $app.countRecords("leads", $dbx.hashExp({ place_id: p.id })) > 0 ||
      $app.countRecords("accounts", $dbx.hashExp({ google_place_id: p.id })) > 0;
    if (exists) { skipped++; continue; }
    const r = new Record(leadsCol);
    r.set("name", (p.displayName && p.displayName.text) || "(no name)");
    r.set("address", p.formattedAddress || "");
    r.set("area", areaFromAddress(p.formattedAddress || ""));
    if (p.location) { r.set("lat", p.location.latitude); r.set("lng", p.location.longitude); }
    r.set("primary_type", p.primaryType || "");
    r.set("types", (p.types || []).join(","));
    r.set("place_id", p.id);
    r.set("maps_url", p.googleMapsUri || "");
    r.set("query", query);
    r.set("status", "new");
    $app.save(r);
    created++;
    items.push(r.id);
  }
  return { created, skipped, nextPageToken: data.nextPageToken || "", ids: items };
}

function placeDetails(placeId) {
  const key = credential("GOOGLE_PLACES_API_KEY", "");
  if (!key) throw new BadRequestError("GOOGLE_PLACES_API_KEY is not set.");
  consume("places_details", limits().places_details);
  return http({
    url: placesBase() + "/v1/places/" + encodeURIComponent(placeId),
    headers: {
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask": "nationalPhoneNumber,internationalPhoneNumber,websiteUri",
    },
  }) || {};
}

const typeFromPlace = (primary, types) => {
  const t = (primary + "," + types).toLowerCase();
  if (/bar|pub|night_club|brewery|brewpub|wine_bar/.test(t)) return "bar";
  if (/hotel|lodging|resort|hostel|inn/.test(t)) return "hotel";
  if (/cafe|coffee/.test(t)) return "cafe";
  if (/supermarket|grocery/.test(t)) return "supermarket";
  if (/liquor|store|market|shop/.test(t)) return "retail";
  if (/restaurant|food/.test(t)) return "restaurant";
  if (/event|venue/.test(t)) return "event";
  return "other";
};

function convertLead(leadId, userId) {
  const lead = $app.findRecordById("leads", leadId);
  if (lead.getString("status") === "converted" && lead.getString("account")) {
    return { account: lead.getString("account"), existing: true };
  }
  let accountId = "";
  $app.runInTransaction((tx) => {
    const acc = new Record(tx.findCollectionByNameOrId("accounts"));
    acc.set("name", lead.getString("name"));
    acc.set("type", typeFromPlace(lead.getString("primary_type"), lead.getString("types")));
    acc.set("area", lead.getString("area"));
    acc.set("address", lead.getString("address"));
    acc.set("phone", lead.getString("phone"));
    acc.set("website", lead.getString("website"));
    acc.set("lat", lead.getFloat("lat"));
    acc.set("lng", lead.getFloat("lng"));
    acc.set("google_place_id", lead.getString("place_id"));
    acc.set("maps_url", lead.getString("maps_url"));
    if (userId) acc.set("owner", userId);
    tx.save(acc);

    const deal = new Record(tx.findCollectionByNameOrId("deals"));
    deal.set("account", acc.id);
    deal.set("title", "Draft placement");
    deal.set("stage", "prospect");
    deal.set("stage_changed_at", nowIso());
    if (userId) deal.set("owner", userId);
    tx.save(deal);

    const l = tx.findRecordById("leads", leadId);
    l.set("status", "converted");
    l.set("account", acc.id);
    tx.save(l);
    accountId = acc.id;
  });
  return { account: accountId, existing: false };
}

module.exports = { areaFromAddress, placesSearch, placeDetails, typeFromPlace, convertLead };
