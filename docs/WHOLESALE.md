# BrewForecast projection v1

Wholesale is disabled by default. Configure BREWFORECAST_WHOLESALE=1,
BREWFORECAST_URL (a private HTTPS origin without a path), and a unique
BREWFORECAST_WHOLESALE_TOKEN of at least 32 random characters on BrewCRM.
Set the same token on BrewForecast. Only local loopback may use plain HTTP.
Use an origin without redirects. Both applications operate without the other.

Map each house product to a distinct Loyverse variant with the correct
package volume on BrewForecast. In Product history, administrators can use
Wholesale on a quote to save potential, committed, fulfilled or cancelled
demand. Enter the exact receipt number for fulfillment. One event represents
a whole quote. Split partial shipments into separate quotes. CRM keeps the
last saved state and initial variant under the quote ID in protected storage.
Refresh repeats a read-only projection. A remote outage does not erase the
local choice. Removing a quote removes it from future snapshots.

The authenticated POST /api/crm/v1/wholesale submits the complete snapshot
to POST /api/v1/wholesale/projection. It sends quote and variant IDs,
package, quantity, state and optional receipt number only. BrewForecast
maps packages to ml, suppresses fulfilled, cancelled and POS-matched demand,
and returns demand, physical stocks, equipment capacity and brewing schedule.
The projection cannot decrement inventory or change sales history.

The service retries a timeout, 429 or server error once with a five-second
timeout per request. Disabled and unconfigured make no request. Rejected
reports HTTP status (check token and mappings). Unavailable means retry
later. Invalid or stale snapshots are suppressed after five minutes.
Stale-pos means the last receipt watermark is absent or over 24 hours old.
Check POS sync before relying on those quantities. No automatic scheduling.

When WHOLESALE_ORDERS=1, ledger-managed quotes override legacy manual projection states. Only remaining committed units are projected, and completed/cancelled balances are omitted. A receipt that no longer matches after POS synchronization blocks projection instead of silently misrepresenting demand. No receipt creation, stock mutation, or duplicate inventory movement occurs. Manage ledger-backed demand through the order ledger, not legacy quote status controls.

## Settlement
Managers record actual receipts of funds after delivery. Use a distinct transaction reference per allocation and the quote currency. Payment applies to delivered goods. A POS refund cannot exceed recorded payments less prior refunds. Reconcile older deliveries against bank or cash records and enter historical payments before new refunds. Delivery never assumes payment.
Collect deposit against an outstanding keg. Deposit balance is the contractual amount on kegs out, while Held shows actual cash still owed back. Returning a keg does not move money. Record Refund deposit separately after return, oldest outstanding return for that ID first. No funds are transferred by CRM. Retry uncertain responses with the same key.

## Real service acceptance
Use a disposable test environment with BrewForecast checked out separately (verified at 8bfa2a81ca71fcf7785b848c377de968a2329c76). Install its Python requirements and BrewCRM's locked test dependencies and Playwright browser. From BrewCRM run

```sh
PB_BIN=$(scripts/fetch-pocketbase.sh) PYTHONPATH=../BrewForecast python tests/integration/forecast_service.py
```

The harness uses two loopback servers, fixture credentials and temporary databases. It verifies the stale-POS warning, three then two then zero committed sixtels, simultaneous delivery retries, and unchanged counted stock. Run separately from the mock-based suite.

## Receipt corrections
If a receipt is cancelled or moves to an unlinked customer, sync removes its imported order from CRM totals. Ledger history remains intact. A mismatched ledger receipt blocks projection. Verify customer assignment and original receipt in Loyverse, correct the source and sync again. A conflicting manual record or incomplete 400-page scan stops watermark advancement.

### Remaining stock by physical pool

BrewForecast owns physical counts, POS consumption and scheduled batches.
BrewCRM subtracts only remaining committed milliliters from each physical
pool. Quotes, cancellations and matched sales reserve nothing. Sixtels
use draft stock. Cans use the physical can pool when present and otherwise
draw from draft. The result is before packaging loss and safety stock.
Scheduled batches do not increase current availability.

The projection must account for every request event ID exactly once.
Duplicate, missing or unmatched allocations suppress availability. With
an unknown count or stale POS watermark, show reservations without an
available quantity. The result is advisory and does not reserve stock
inside BrewForecast or write any inventory transaction.

Administrators can check delivery stock on demand from Sales. Pool shortages affect every commitment drawing from that pool. No order is given priority. For non-can orders, a possible alternative must cover the full remaining quantity from another draft pool after reservations. Confirm packaging, preferences and yield manually. Batch dates are advisory. Failure clears earlier suggestions.

Sales administrators can compare likely reorders with stock under Potential reorders. The service sends one anonymous potential unit per distinct current house variant (up to 100) alongside real commitments. The sample IDs contain no customer data. BrewForecast maps the variants to beer IDs. Samples have zero committed volume and never change the ledger. BrewCRM groups recent typical quantities into physical pools before comparing them with unreserved stock. The scenario excludes dormant forecasts beyond two typical intervals and current delivery commitments. It covers recurring mapped draft, sixtel and can formats only. Treat alternative pools as discussion prompts and verify packaging. Refresh before promising stock. No production batch is counted as ready.

Fresh administrator checks retain the latest timestamp, availability flag and transition timestamp per physical pool. No customer or receipt data is stored in these observations. A positive balance after a verified zero within 30 days marks availability restored for seven days. The dashboard links eligible customers when recurring demand fits. This can reflect released reservations as well as production. Missing counts and stale responses cannot establish a transition. A scheduled date is advisory only.

### Version 2 dated projection (API)

An administrator can request `{"version":2}` from the existing CRM wholesale
endpoint. The CRM sends the remaining ledger commitments with explicitly
recorded delivery dates to BrewForecast /api/v2/wholesale/projection. If any
active commitment lacks a date, it returns delivery-date-required without
contacting BrewForecast. Version 2 is read-only: quote state mutation and
undated availability probes remain on the legacy v1 route. The raw v2 report
includes freshness and available-to-promise qualification. No durable
reservation or confirmed delivery is created. Default dashboard behavior and
the v1 integration remain unchanged.
