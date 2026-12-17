# Sales dashboard

Choose an account to see its monthly trend. Inclusive dates use the Costa Rica
timezone and apply only to POS purchases. Signed Loyverse order amounts
are summed in hundredths of the configured currency. Refunds reduce net
sales. Only positive receipts count as orders. No currency conversion occurs.

The current snapshot counts first order, recurring and dormant deals as
wins. Conversion divides wins by all deals and win rate divides wins by
wins plus losses. Estimated monthly values are separate from receipts.
Stage age uses only recorded entry timestamps. Unknown timestamps are
omitted from the average. The snapshot cannot reconstruct previous stages.
Follow-ups include due and overdue accounts and active deals.

From the history migration onward, each stage change stores the previous
stage and its entry/exit times on the same deal. Completed visits show
mean duration per stage, excluding unknown starts. Repeated visits count
separately. Removing a deal also removes its history. No older transitions
are inferred. The server replaces any client-supplied history or timestamp.

Monthly sales CSV uses the selected account and inclusive date range.
Managers and administrators can export all accounts. Representatives
can export their own accounts only. The owner is the current assignee,
not a historical commission attribution. Each row is one customer-month.
Refunds are positive deductions and net revenue may be negative.

### Customer health

Product history shows a descriptive score once four purchase days exist.
Set CRM_HEALTH_WEIGHTS to three or five comma-separated relative weights from 0
through 100 for recency, order frequency and net revenue. Two optional additional weights cover mapped volume trend and current deal volume pace. The default is 40,20,20,10,10. Both new ratios score 75 at parity and cap at 100. Pace is omitted during the first week. Incomplete mapping suppresses each affected volume factor. Invalid settings
or all zeroes use 50,25,25. Recency scores 130 minus 50 times the number
of typical intervals elapsed. Frequency and revenue score 75 times the
ratio of recent to preceding 90-day totals. Scores are clipped to 0–100.
Missing or nonpositive baselines and zero weights drop out of the weighted
average. Below 35 is at risk, below 60 needs attention, below 75 is stable.
Higher results are healthy, or growing at 80 or above with over 15% net
growth and no frequency decline. Three missed intervals and 90 days of
inactivity indicate dormancy. No account status is written. This is a
heuristic, not a calibrated churn probability.

Account seasonality compares repeated calendar months only, excluding the current month. Missing observations are never imputed as zero. Refunds reduce net totals. Average liters per positive receipt is withheld for incomplete mappings.

Monthly CSV includes each customer's percentage of selected gross positive sales before refunds. Selecting a single account gives 100% when it bought anything. A zero denominator produces an empty share. Buyer status uses all prior imported months even with a later start filter. First-observed means the earliest positive purchase month on file, retained means a purchase in the preceding calendar month, and reactivated means a return after one or more missing months. Refund-only periods are no-purchase. Missing imports can look like gaps. Use full calendar months for comparisons.

### Dashboard data budget

The dashboard requests full details for the last 180 days and compact receipt headers for earlier history. Older positive receipt details are requested in batches of 40 only where needed to complete the six most recent buying days per account. Sales dates use Costa Rica time. The account drill-down still requests complete history. Total header transfer therefore still grows with purchase history.

In the synthetic unit fixture, 50,000 older receipts across 100 accounts needed 600 line records in 15 batches. The local test took about 0.69 s including fixture creation, without database or network latency. A separate PocketBase directory benchmark with 12,501 simulated provider customers measured 1.725 s cold, 1.400 s warm, 1.610 s after restart and 1.559 s for forced refresh. Only the first and forced reads fetched provider pages (51 each). These are development measurements.

Today counts distinct accounts with due follow-ups, open contact recommendations or outstanding ledger items. Estimated opportunity values exclude customers more than two typical intervals inactive. High-value alerts compare typical sales with the top fifth of eligible accounts, require at least five accounts and an above-median amount. Overdue and at-risk contacts come first.
