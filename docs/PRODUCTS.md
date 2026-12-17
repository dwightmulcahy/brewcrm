# Products, prices and account history

Managers and administrators can create and edit products, including a
Loyverse item and unique variant identifier. Use brewed or resold for
production origin and select draft, sixtel or can. Deactivate retired
products to prevent new quotes. Each price is entered independently in
CRC and USD. The server rounds positive half cents up to integer minor
units and rejects invalid or unsafe totals.

Open Product history on an account for single-product quotations and
tap changes. Each entry keeps the original name, package, quantity,
currency and unit price. Tap entries are operational records, never
POS sales. A quote does not place an order or reserve inventory.
Deleting the account deletes these entries. Direct REST writes are locked.

Receipt lines are captured on subsequent Loyverse syncs with refunds
shown as negative quantities. Old summaries are not parsed into guessed
prices. Deal values use their selected currency, with legacy values
falling back to the installation currency. Totals group currencies separately.

### Observed purchase interval

Product history groups positive Loyverse orders by Costa Rican calendar
day. Four purchase days provide three intervals. The estimate adds the
rounded median interval to the latest day. Confidence is moderate only
with at least six intervals, mean absolute deviation from the median at
most one third of that median, and elapsed time at most twice the median.
It is otherwise low. This heuristic has no calibrated probability.

Use only as a conversation prompt. Incomplete imports, temporary closures,
seasonality, shortages and open orders can invalidate the date. A refund
does not count as another purchase. Wholesale commitments are separate.
The walk-forward unit fixture scores nine held-out dates per series.
On a fixed fortnightly schedule all three methods have zero error.
With periodic missed orders mean absolute errors in days are 3.11 for
median, 7.78 for last interval and 5.36 for mean. These synthetic results
do not establish accuracy on real customer histories.

### Dated Loyverse packaging

Administrators can open Products → POS mappings to review variant IDs seen
on imported orders. Select Map to start on the earliest uncovered receipt
date, or Add effective date for a subsequent packaging change. Dates use
Costa Rica time. Use Correct only to fix an existing period. The latest
entry on or before the receipt date determines the package. Receipt lines
and their original unit prices stay unchanged. Earlier unmapped sales
remain visible for review. Missing variant identifiers cannot be inferred
from names. Legacy product links remain in use for wholesale matching.

Choose a catalog product for beer, including resold beer. Specify actual
milliliters for draft or custom sizes. Non-beer and excluded classifications
need no product and contribute no beer liters. Review scans receipt pages
on demand. Product history shows signed liters for mapped lines. Corrections
replace that period's mapping, including actor and update time.

Expand Purchase totals and monthly receipts in Product history for signed
POS revenue over the latest 30, 60, 90 and 365 local calendar days including
today. All imported covers retained receipts only. Revenue uses the store
currency, assumes a single POS currency throughout the imported history
and excludes quotes and unfulfilled commitments. A sale counts once per
positive receipt. Refunds reduce net revenue and mapped liters. Partial
volume marks receipts missing a line breakdown, variant mapping or quantity.
Product rankings count distinct positive receipts per product and format.
Expand any month for source references. No cost or profit is inferred.

Month to date compares current deal estimates (all stages except dormant
and lost) with the current Costa Rican calendar month's imported POS net
sales. Through-today pace assumes uniform daily demand and includes today.
It never modifies deals. A mixed-currency target suppresses the revenue
comparison. Unmapped receipt volumes suppress volume achievement. No
historical estimate is inferred from today's deal values.

From the estimate history upgrade onward, creating or updating a deal
records the current terms and account at the end of each edit. The last
edit of a local day wins. Clients cannot rewrite history. Existing deals
start recording on their next edit. No prior figures are fabricated.

Completed months with imported sales show percentage variance against the
last terms recorded before the month began. A comparison requires an
opening snapshot for each retained deal under the same account. Missing
volume and mixed currencies are omitted. Deleted deals are not retained,
so this view is operational and cannot reconstruct deleted portfolios.

Deals also accept up to six named beer/package lines. Enter the size in mL, monthly unit count and negotiated price in the deal currency. The server recomputes the combined total with the four standard formats. A named line is an estimate and does not create a POS mapping or reserve inventory.
