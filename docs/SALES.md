# Sales dashboard

Choose an account to see its monthly trend. Inclusive dates use the browser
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
