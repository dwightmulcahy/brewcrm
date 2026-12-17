# Reorder follow-ups

When POS status is consistent, Sales lists eligible accounts due in the
next seven days or overdue. Representatives see their assignments and
managers see the team. A minimum of four purchase days is required.
Accounts with only dormant or lost deals are omitted. Verify availability
and open orders before contacting anyone. No messages are sent.

Accept records intent. Snooze hides the item for seven days. Dismiss and
Resolve suppress that purchase cycle. A new positive purchase day starts
a new cycle. Settings, dates and account status are never modified by
these decisions. The event log records the actor, action and timestamp.
The server rejects changed ownership, newer purchases and stale decisions.

When the wholesale ledger is enabled, an outstanding delivery suppresses
the account's next reorder suggestion until the committed units are
delivered or cancelled. Deliveries and balances lists open quantities.
Managers can open the ledger and see outstanding payments, uncollected
deposits, held funds, refunds due on returned assets and overdue returns.
Representatives receive only open quantities on their assigned accounts.
These operational amounts are separate from imported POS revenue.

The dashboard shows net current and prior calendar month receipts and
distinct current-month buyers. The overlapping 7, 14 and 30 day scenarios
count one potential purchase per eligible customer using the median of
their last six positive purchase days. The scenarios omit pending orders,
snoozed or closed cycles and customers more than two intervals inactive.
A missing package mapping makes the volume partial. The historical
one-week comparison counts gaps at least as long as the current elapsed
time and appears only with five comparable observations. No probability
calibration is implied. Do not add these windows together.

A single contact prompt can include several reasons. Compare consecutive
90-day periods for at least a 30% drop in order frequency (minimum three
previous orders) or mapped volume. Skip volume comparisons with incomplete
mappings. Flag a skipped product after at least two earlier purchase receipts
and no new purchase of that product in any package. From the eighth day of
the month, flag mapped volume below 70% of prorated active deal estimates.
After at least 90 days and three typical intervals, verify that the business
is operating before discussing a restock. These are review prompts only.

The Product history window shows the proportion of comparable historical gaps ending by the selected horizon, with at least five examples. Products must appear on a majority of the last six purchase days. Quantities use the lower median on buying days per product, format and size, aggregating variants on the same day. Never add these suggestions to reserved demand.

Reorder accuracy CSV is available after a consistent sync. It uses the selected customer and actual next-purchase dates in the filter. It trains on all earlier distinct positive purchase dates, starting after three gaps, then evaluates the next date before adding it to training. Compare mean absolute calendar-day error of rounded median, last gap and rounded mean. Count is the number of held-out dates. IDs use current ownership. No result is available for customers without a fifth date. Only observed returns can be evaluated, so these errors do not measure churn or probability calibration.

For a usual interval of at most 31 days, the same empty calendar month in both prior years with activity immediately before and after each gap suggests seasonality if no purchase has arrived this month. Exclude those accounts from projected windows and check operating dates. A 50% or greater shift between the medians of the latest three intervals and the preceding three also lowers confidence. Neither rule edits customer status or changes the historical median.
