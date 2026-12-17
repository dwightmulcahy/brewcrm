# Accounts and contacts

A manager or administrator can upload UTF-8 CSV under Accounts. Use
1–1000 rows per batch (up to one million characters). Map your header
names to name, area, address, phone, contact, email and contact_phone.
Use one named contact per row, repeating the account as needed. Quote
commas and embedded line breaks. Double literal quotes in quoted fields.

Preview shows + for a proposed addition and = for reuse. Names and areas
match case-insensitively. Ambiguous matches and malformed rows block the
batch. Contacts match on email or, when absent, name within an account.
Retrying an identical batch leaves existing records unchanged. Import
revalidates inside a transaction and rolls back on error.

Export includes all accounts for managers and administrators and owned
accounts for other CRM users. It ignores list pagination and filters.
Formula-like values receive a leading apostrophe for spreadsheet safety.
The file contains customer data. Keep it private.

Merge accounts lists exact name matches and allows manual selection.
Confirm the survivor carefully. Its populated fields win, notes are joined,
and conflicting POS or Places IDs block deletion. Contacts, deals, activity,
product events and lead references move together. Back up first. Use the
Loyverse search to review name and phone suggestions marked with a check.

Current deal pace CSV compares active estimates through today with net POS purchases. It uses the account filter and ignores the historical date range. The first seven days are early. Below 70% or above 130% of the prorated target triggers a review. Percent achieved uses the full monthly target. Unavailable metrics have blank amounts. The current owner and account fields use record IDs.

Product volume CSV uses effective mappings on the Costa Rican sale date. Quantities are signed. Unknown lines are counted separately and excluded from known volume. Exclusions and non-beer items are omitted. Channel describes the entire receipt. Wholesale-linked requires a current matching delivery or refund for the account after corrections. Unclassified includes possible wholesale sales. No receipt revenue is allocated across products. Filters use current ownership.

Opportunity outcomes CSV filters by first decision date and current account ownership. One row per purchase cycle. Stock delay snoozes seven days. Lost to shortage closes that cycle. Subsequent purchase tracks the first positive POS order within 30 days after first acceptance. Exclude pending and never-accepted cycles when computing the observed conversion fraction. An observed order is not evidence that outreach caused it. Review sync completeness and corrections before using results.

Current wholesale balances CSV is restricted to managers and administrators. It uses the selected account and the current ledger state, independent of historical receipt filters. Group by currency. Held cash includes amounts due for return. Do not add held and refundable amounts together.
