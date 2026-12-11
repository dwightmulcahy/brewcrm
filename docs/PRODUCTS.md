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
