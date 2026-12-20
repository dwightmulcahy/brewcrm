# Wholesale order ledger

Set `WHOLESALE_ORDERS=1` only after testing in a disposable environment. It is disabled by default, independent of the BrewForecast projection switch. Managers and administrators can POST to `/api/crm/v1/orders`. Use an existing quote ID; `kind: status` returns the current totals, custody, overdue asset IDs and immutable history. Each mutation needs a unique client-generated `key` (16–80 letters, digits, underscore or hyphen); identical retries by the same actor return duplicate, changes conflict. `commit` requires the full quote quantity, `deliver` and `cancel` consume remaining units. A delivery requires a unique POS receipt identifier. Sixtel deliveries take one physical asset ID, due date and integer deposit_minor in the quote currency; `return` clears that custody and deposit liability. `refund` records a unique refund receipt and integer amount_minor capped by collected payments less refunds. Amounts are in hundredths of CRC/USD, never mixed. The ledger does not write POS receipts or inventory. Delivery and refund require a previously imported, matching Loyverse order receipt for the same customer, mapped variant and quote currency. Run POS sync first. One receipt may be allocated to one delivery or refund; split shipments require separate receipts. If a receipt is subsequently cancelled or corrected, projections fail closed pending reconciliation. The ledger projects only outstanding committed quantity; it never posts inventory changes. See WHOLESALE.md for payment and deposit procedures. Back up the ledger before rollback; the migration refuses to drop nonempty history. Manual WhatsApp activity logging remains available; no messaging automation is enabled.

Receipt provenance is server managed. Ordinary CRM users (including CRM administrators) cannot create or rewrite imported receipt/Gmail origin fields, nor rewrite/delete imported or replayed visits. Native integration synchronization and trusted PocketBase superuser maintenance are separate. This prevents manually forging a POS receipt to authorize wholesale fulfillment. Existing manually created ordinary activity remains editable under its role rules.

## Overdue notifications
When both WHOLESALE_ORDERS and CRM_REMINDERS are enabled, a verified user who opted into reminders receives the overdue keg count for their owned accounts. Administrators additionally receive unassigned-account counts. Returns remove assets from future counts. The existing once-per-local-day reservation prevents repeated sends; emails contain totals and an application link, not customer names, asset IDs or receipts. Configure and test SMTP before enabling. Unassigned records require an administrator with opted-in reminders.

## Order management interface
Managers and administrators open an account and choose Wholesale orders. Select an existing quote; commit, record a delivery, cancel outstanding units, log a refund or return a keg. The screen shows remaining units, currency-specific deposit/refund totals, current and returned assets, overdue IDs and immutable history. Enter the POS receipt number after sync. A failed request retains the exact event key and offers Retry pending order event. Do not navigate away during an ambiguous request; refresh order history before recording a new event if the browser closes. Track cash collection and repayment separately from physical custody. Manual WhatsApp remains available; automated WhatsApp Business integration needs independent opt-in and consent design.

## Reconcile cancelled or corrected receipts
After a sync, open the order and check the action list for Reconcile. If the original POS record was restored, sync again. For a replacement, verify the original transaction actually occurred and enter the newly imported receipt number. The server requires the same customer, variant, currency and adequate quantity or refund amount. The original receipt stays reserved. History retains both references and the actor. Replacement never repeats fulfillment, refunds, keg movements or payments. If no legitimate replacement exists, leave projection blocked and investigate with the manager. Never enter a fictitious receipt.

Account deletion is blocked for any account with ledger history, even after cancellation, settlement or disabling wholesale. Retain the account and its original quotes for audit.

### Requested delivery dates

The manager may enter the customer-confirmed requested delivery date when
committing an order, or record a new date for an outstanding commitment
using Set delivery date. This appends an auditable ledger event; replays
retain the original idempotency guarantees. The date is distinct from a keg
return due date. Older commitments remain undated until explicitly confirmed
by the operator. The legacy BrewForecast v1 projection remains unchanged;
the ledger exposes dated projection data for a future v2 consumer. No date is
inferred from a quote, receipt, due date or today's date.
