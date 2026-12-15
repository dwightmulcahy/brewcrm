# Deal package estimates

New deals calculate expected monthly volume and revenue from any mix of 12 US fl oz cans, 16 US fl oz cans, sixtels (1/6 US beer barrel), and half barrels (1/2 US beer barrel). Enter monthly unit quantities and the negotiated selling price per can or keg in the deal's selected CRC or USD currency. Prices are independent of the catalog and do not represent brewery production cost. Currency changes relabel prices; they do not convert them.

The system calculates liters using 0.35488235475, 0.473176473, 19.557960884, and 58.673882652 liters per unit respectively. Sum exact volumes before rounding to 0.01 L. Money is stored in integer minor units per package and summed before conversion to the existing monthly value field. No POS receipt, inventory reservation or wholesale order is created from an estimate.

Existing deals without a package breakdown retain their legacy manual totals. Enable Calculate from package quantities to explicitly convert; saving a converted deal makes the package breakdown authoritative. To represent zero demand, set all quantities to zero. Server record hooks recompute totals on every save so REST clients cannot override computed totals. The additive migration preserves legacy totals, and rollback preserves the last computed value/liters while dropping breakdown data; back up before rollback.

The CRM's existing pipeline and sales totals consume the same fields; no double-counting or change to forecast inventory occurs.

Below estimated monthly liters, the deal dialog also displays the same volume expressed as approximate 12 oz can equivalents, 16 oz can equivalents and sixtel equivalents. Cans are rounded to the nearest whole can and sixtels to two decimals using the displayed liters. These are alternative representations of the total, not additional quantities or inventory requirements. The display updates during package or legacy manual edits and does not change stored prices, quantities or revenue.
